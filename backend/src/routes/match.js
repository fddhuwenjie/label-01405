/**
 * 匹配路由
 * 包含推荐、喜欢、收藏、访客等功能
 * 支持每日匹配次数限制和跨语言匹配
 */
const express = require('express');
const { db } = require('../config/supabase');
const { authenticate, requireVip } = require('../middleware/auth');
const logger = require('../utils/logger');
const { success, errors } = require('../utils/response');
const { notifyNewMatch, notifyNewVisitor } = require('../utils/wechat');

const router = express.Router();

// 每日免费匹配次数
const DAILY_FREE_MATCHES = 5;

/**
 * 检查并更新每日匹配次数
 */
async function checkDailyMatches(user) {
  // VIP 用户无限制
  if (user.member_level === 'vip') {
    // 检查 VIP 是否过期
    if (user.member_expires_at && new Date(user.member_expires_at) < new Date()) {
      await db.update('users', { id: user.id }, { member_level: 'free', daily_matches: DAILY_FREE_MATCHES });
      return { canMatch: true, remaining: DAILY_FREE_MATCHES, isVip: false };
    }
    return { canMatch: true, remaining: -1, isVip: true }; // -1 表示无限
  }
  
  // 检查是否需要重置每日次数（新的一天）
  const lastUpdate = user.updated_at ? new Date(user.updated_at) : new Date(0);
  const today = new Date();
  const isNewDay = lastUpdate.toDateString() !== today.toDateString();
  
  let remaining = user.daily_matches ?? DAILY_FREE_MATCHES;
  
  if (isNewDay) {
    remaining = DAILY_FREE_MATCHES;
    await db.update('users', { id: user.id }, { 
      daily_matches: remaining,
      updated_at: today.toISOString()
    });
  }
  
  return { canMatch: remaining > 0, remaining, isVip: false };
}

/**
 * 获取匹配状态（剩余次数）
 * GET /api/match/status
 */
router.get('/status', authenticate, async (req, res) => {
  try {
    const status = await checkDailyMatches(req.user);
    success(res, {
      canMatch: status.canMatch,
      remaining: status.remaining,
      isVip: status.isVip,
      dailyLimit: DAILY_FREE_MATCHES
    });
  } catch (err) {
    logger.error('获取匹配状态失败', { error: err.message });
    errors.serverError(res);
  }
});

/**
 * 获取推荐用户列表
 * GET /api/match/recommendations
 * 支持跨语言匹配开关
 */
router.get('/recommendations', authenticate, async (req, res) => {
  try {
    const { page = 1, limit = 10, type = 'recommend' } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    
    // 获取用户的跨语言匹配设置
    const crossLanguageMatch = req.user.cross_language_match !== false;
    
    // 获取已操作过的用户ID（喜欢和不喜欢）
    const likes = await db.findMany('likes', { user_id: req.userId });
    const dislikes = await db.findMany('dislikes', { user_id: req.userId });
    const excludeIds = [
      ...likes.map(a => a.target_user_id),
      ...dislikes.map(a => a.target_user_id)
    ];
    excludeIds.push(req.userId); // 排除自己
    
    // 获取推荐用户
    let users;
    if (db.isSupabase) {
      // Supabase 查询
      let query = db.client
        .from('users')
        .select('*, user_profiles(*)')
        .eq('status', 'active')
        .not('id', 'in', `(${excludeIds.join(',')})`);
      
      // 如果不开启跨语言匹配，只推荐同语言用户
      if (!crossLanguageMatch) {
        query = query.eq('language', req.user.language);
      }
      
      query = query.limit(parseInt(limit)).range(offset, offset + parseInt(limit) - 1);
      
      const { data, error } = await query;
      if (error) throw error;
      users = data || [];
    } else {
      // SQLite 查询
      const { db: sqlite } = require('../db');
      const excludeList = excludeIds.map(() => '?').join(',');
      
      // 构建语言过滤条件
      let languageFilter = '';
      const params = [...excludeIds];
      
      if (!crossLanguageMatch) {
        languageFilter = 'AND u.language = ?';
        params.push(req.user.language);
      }
      
      const sql = `
        SELECT u.*, p.birth_year, p.height, p.city, p.introduction
        FROM users u
        LEFT JOIN user_profiles p ON u.id = p.user_id
        WHERE u.status = 'active' AND u.id NOT IN (${excludeList}) ${languageFilter}
        ORDER BY u.created_at DESC
        LIMIT ? OFFSET ?
      `;
      params.push(parseInt(limit), offset);
      
      users = sqlite.prepare(sql).all(...params);
      
      // 格式化数据
      users = users.map(u => ({
        ...u,
        profiles: {
          birth_year: u.birth_year,
          height: u.height,
          city: u.city,
          introduction: u.introduction
        }
      }));
    }
    
    success(res, { list: users, page: parseInt(page), limit: parseInt(limit) });
  } catch (err) {
    logger.error('获取推荐列表失败', { error: err.message, userId: req.userId });
    errors.serverError(res);
  }
});

/**
 * 喜欢用户
 * POST /api/match/like/:targetId
 */
router.post('/like/:targetId', authenticate, async (req, res) => {
  try {
    const targetId = parseInt(req.params.targetId, 10);
    
    if (isNaN(targetId)) {
      return errors.badRequest(res, '无效的用户ID');
    }
    
    if (targetId === req.userId) {
      return errors.badRequest(res, '不能喜欢自己');
    }
    
    // 检查匹配次数
    const matchStatus = await checkDailyMatches(req.user);
    if (!matchStatus.canMatch) {
      return errors.forbidden(res, '今日匹配次数已用完，升级VIP享受无限匹配');
    }
    
    // 检查目标用户是否存在
    const targetUser = await db.findOne('users', { id: targetId });
    if (!targetUser) {
      return errors.notFound(res, '用户不存在');
    }
    
    // 检查是否已经喜欢过
    const existing = await db.findOne('likes', {
      user_id: req.userId,
      target_user_id: targetId
    });
    
    if (existing) {
      return errors.badRequest(res, '已经喜欢过该用户');
    }
    
    // 添加喜欢记录
    await db.insert('likes', {
      user_id: req.userId,
      target_user_id: targetId,
      created_at: new Date().toISOString()
    });
    
    // 扣减匹配次数（非VIP用户）
    if (!matchStatus.isVip && matchStatus.remaining > 0) {
      await db.update('users', { id: req.userId }, {
        daily_matches: matchStatus.remaining - 1
      });
    }
    
    // 检查是否互相喜欢
    const mutualLike = await db.findOne('likes', {
      user_id: targetId,
      target_user_id: req.userId
    });
    
    let isMatch = false;
    if (mutualLike) {
      isMatch = true;
      
      // 创建匹配记录
      const user1 = Math.min(req.userId, targetId);
      const user2 = Math.max(req.userId, targetId);
      
      try {
        await db.insert('matches', {
          user1_id: user1,
          user2_id: user2,
          created_at: new Date().toISOString()
        });
      } catch (e) {
        // 匹配记录可能已存在
      }
      
      // 创建聊天会话
      try {
        await db.insert('conversations', {
          user1_id: user1,
          user2_id: user2,
          last_message: '',
          last_time: new Date().toISOString(),
          created_at: new Date().toISOString()
        });
      } catch (e) {
        // 会话可能已存在
      }
      
      logger.info('匹配成功', { userId: req.userId, targetId });
      
      // 发送匹配成功通知（异步）
      if (targetUser.wechat_openid) {
        notifyNewMatch(targetUser.wechat_openid, req.user)
          .catch(err => logger.warn('发送匹配通知失败', { error: err.message }));
      }
      if (req.user.wechat_openid) {
        notifyNewMatch(req.user.wechat_openid, targetUser)
          .catch(err => logger.warn('发送匹配通知失败', { error: err.message }));
      }
    }
    
    // 返回剩余次数
    const newRemaining = matchStatus.isVip ? -1 : matchStatus.remaining - 1;
    
    success(res, { 
      isMatch, 
      targetUser: isMatch ? targetUser : null,
      remaining: newRemaining,
      isVip: matchStatus.isVip
    });
  } catch (err) {
    logger.error('喜欢操作失败', { error: err.message, userId: req.userId });
    errors.serverError(res);
  }
});

/**
 * 不喜欢用户
 * POST /api/match/dislike/:targetId
 * 记录不喜欢，避免重复推荐
 */
router.post('/dislike/:targetId', authenticate, async (req, res) => {
  try {
    const targetId = parseInt(req.params.targetId, 10);
    
    if (isNaN(targetId)) {
      return errors.badRequest(res, '无效的用户ID');
    }
    
    if (targetId === req.userId) {
      return errors.badRequest(res, '不能操作自己');
    }
    
    // 检查是否已经记录过
    const existing = await db.findOne('dislikes', {
      user_id: req.userId,
      target_user_id: targetId
    });
    
    if (!existing) {
      // 记录不喜欢
      await db.insert('dislikes', {
        user_id: req.userId,
        target_user_id: targetId,
        created_at: new Date().toISOString()
      });
    }
    
    success(res, null, '操作成功');
  } catch (err) {
    logger.error('不喜欢操作失败', { error: err.message });
    errors.serverError(res);
  }
});

/**
 * 获取我喜欢的列表
 * GET /api/match/liked
 */
router.get('/liked', authenticate, async (req, res) => {
  try {
    const likes = await db.findMany('likes', { user_id: req.userId }, {
      order: { column: 'created_at', ascending: false }
    });
    
    const users = [];
    for (const like of likes) {
      const user = await db.findOne('users', { id: like.target_user_id });
      if (user) {
        const profile = await db.findOne('user_profiles', { user_id: user.id });
        
        // 检查是否互相喜欢
        const mutualLike = await db.findOne('likes', {
          user_id: like.target_user_id,
          target_user_id: req.userId
        });
        
        users.push({
          ...user,
          profiles: profile || {},
          isMatched: !!mutualLike
        });
      }
    }
    
    success(res, { list: users });
  } catch (err) {
    logger.error('获取喜欢列表失败', { error: err.message, userId: req.userId });
    errors.serverError(res);
  }
});

/**
 * 标星收藏
 * POST /api/match/star/:targetId
 */
router.post('/star/:targetId', authenticate, async (req, res) => {
  try {
    const targetId = parseInt(req.params.targetId, 10);
    
    if (isNaN(targetId)) {
      return errors.badRequest(res, '无效的用户ID');
    }
    
    const existing = await db.findOne('stars', {
      user_id: req.userId,
      target_user_id: targetId
    });
    
    if (existing) {
      // 取消收藏
      await db.delete('stars', { id: existing.id });
      success(res, { starred: false }, '已取消收藏');
    } else {
      // 添加收藏
      await db.insert('stars', {
        user_id: req.userId,
        target_user_id: targetId,
        created_at: new Date().toISOString()
      });
      success(res, { starred: true }, '已收藏');
    }
  } catch (err) {
    logger.error('收藏操作失败', { error: err.message });
    errors.serverError(res);
  }
});

/**
 * 获取收藏列表
 * GET /api/match/starred
 */
router.get('/starred', authenticate, async (req, res) => {
  try {
    const stars = await db.findMany('stars', { user_id: req.userId }, {
      order: { column: 'created_at', ascending: false }
    });
    
    const users = [];
    for (const star of stars) {
      const user = await db.findOne('users', { id: star.target_user_id });
      if (user) {
        const profile = await db.findOne('user_profiles', { user_id: user.id });
        users.push({ ...user, profiles: profile || {} });
      }
    }
    
    success(res, { list: users });
  } catch (err) {
    logger.error('获取收藏列表失败', { error: err.message });
    errors.serverError(res);
  }
});

/**
 * 获取访客列表
 * GET /api/match/visitors
 * 非VIP用户只能看到模糊信息
 */
router.get('/visitors', authenticate, async (req, res) => {
  try {
    const visitors = await db.findMany('visitors', { user_id: req.userId }, {
      order: { column: 'visited_at', ascending: false },
      limit: 50
    });
    
    const isVip = req.user.member_level === 'vip' && 
      (!req.user.member_expires_at || new Date(req.user.member_expires_at) > new Date());
    
    const users = [];
    for (const v of visitors) {
      const user = await db.findOne('users', { id: v.visitor_id });
      if (user) {
        const profile = await db.findOne('user_profiles', { user_id: user.id });
        
        if (isVip) {
          // VIP 用户可以看到完整信息
          users.push({
            ...user,
            profiles: profile || {},
            visitTime: formatVisitTime(v.visited_at)
          });
        } else {
          // 非VIP用户只能看到模糊信息
          users.push({
            id: user.id,
            nickname: user.nickname ? user.nickname[0] + '**' : '***',
            avatar: user.avatar, // 头像可以显示
            gender: user.gender,
            isBlurred: true, // 标记为模糊
            profiles: {
              city: profile?.city ? profile.city.slice(0, 2) + '**' : null,
              birth_year: profile?.birth_year ? Math.floor(profile.birth_year / 10) * 10 + '后' : null
            },
            visitTime: formatVisitTime(v.visited_at)
          });
        }
      }
    }
    
    success(res, { 
      list: users, 
      isVip,
      total: visitors.length,
      message: isVip ? null : '升级VIP查看完整访客信息'
    });
  } catch (err) {
    logger.error('获取访客列表失败', { error: err.message });
    errors.serverError(res);
  }
});

/**
 * 获取统计数据
 * GET /api/match/stats
 */
router.get('/stats', authenticate, async (req, res) => {
  try {
    const likes = await db.findMany('likes', { user_id: req.userId });
    const stars = await db.findMany('stars', { user_id: req.userId });
    const visitors = await db.findMany('visitors', { user_id: req.userId });
    
    success(res, {
      likedCount: likes.length,
      starredCount: stars.length,
      visitorsCount: visitors.length
    });
  } catch (err) {
    logger.error('获取统计数据失败', { error: err.message });
    errors.serverError(res);
  }
});

// 格式化访问时间
function formatVisitTime(timeStr) {
  const date = new Date(timeStr);
  const now = new Date();
  const diff = now - date;
  
  if (diff < 60000) return '刚刚';
  if (diff < 3600000) return Math.floor(diff / 60000) + '分钟前';
  if (diff < 86400000) return Math.floor(diff / 3600000) + '小时前';
  return Math.floor(diff / 86400000) + '天前';
}

module.exports = router;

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
 * 根据请求语言本地化用户数据
 */
function localizeUser(user, lang) {
  if (lang === 'ug') {
    return {
      ...user,
      nickname: user.nickname_ug || user.nickname,
      profiles: user.profiles ? {
        ...user.profiles,
        city: user.profiles.city_ug || user.profiles.city,
        introduction: user.profiles.introduction_ug || user.profiles.introduction
      } : user.profiles
    };
  }
  return user;
}

/**
 * 获取推荐用户列表
 * GET /api/match/recommendations
 * 智能匹配：根据年龄、地域、学历、收入等条件推荐
 * VIP 用户优先展示
 */
router.get('/recommendations', authenticate, async (req, res) => {
  try {
    const { page = 1, limit = 10 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);
    
    // 获取当前用户资料
    const myProfile = await db.findOne('user_profiles', { user_id: req.userId });
    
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
      // Supabase 查询 - 智能匹配 + VIP 优先
      let query = db.client
        .from('users')
        .select('*, user_profiles(*)')
        .eq('status', 'active')
        .neq('gender', req.user.gender || ''); // 推荐异性
      
      if (excludeIds.length > 0) {
        query = query.not('id', 'in', `(${excludeIds.join(',')})`);
      }
      
      // 如果不开启跨语言匹配，只推荐同语言用户
      if (!crossLanguageMatch) {
        query = query.eq('language', req.user.language);
      }
      
      // VIP 优先排序，然后按创建时间
      query = query
        .order('member_level', { ascending: false }) // VIP 优先
        .order('created_at', { ascending: false })
        .range(offset, offset + parseInt(limit) - 1);
      
      const { data, error } = await query;
      if (error) throw error;
      users = data || [];
      
      // 格式化 profiles
      users = users.map(u => ({
        ...u,
        profiles: u.user_profiles || {}
      }));
    } else {
      // SQLite 查询 - 智能匹配 + VIP 优先
      const { db: sqlite } = require('../db');
      
      // 构建排除列表
      let excludeClause = '';
      const params = [];
      if (excludeIds.length > 0) {
        excludeClause = `AND u.id NOT IN (${excludeIds.map(() => '?').join(',')})`;
        params.push(...excludeIds);
      }
      
      // 构建语言过滤条件
      let languageFilter = '';
      if (!crossLanguageMatch) {
        languageFilter = 'AND u.language = ?';
        params.push(req.user.language);
      }
      
      // 构建性别过滤（推荐异性）
      let genderFilter = '';
      if (req.user.gender) {
        genderFilter = "AND u.gender != ? AND u.gender != ''";
        params.push(req.user.gender);
      }
      
      // 智能匹配评分 SQL
      // 评分规则：
      // - 同城 +10 分
      // - 年龄差 5 岁以内 +5 分
      // - 学历相同 +3 分
      // - 收入相近 +2 分
      // - VIP 用户 +100 分（优先展示）
      const myBirthYear = myProfile?.birth_year || 0;
      const myCity = myProfile?.city || '';
      const myEducation = myProfile?.education || '';
      const myIncome = myProfile?.income || '';
      
      const sql = `
        SELECT u.*, p.birth_year, p.height, p.weight, p.city, p.city_ug, p.hometown, 
               p.introduction, p.introduction_ug, p.education, p.occupation, p.income,
               (
                 CASE WHEN u.member_level = 'vip' THEN 100 ELSE 0 END +
                 CASE WHEN p.city = ? THEN 10 ELSE 0 END +
                 CASE WHEN p.birth_year > 0 AND ABS(p.birth_year - ?) <= 5 THEN 5 ELSE 0 END +
                 CASE WHEN p.education = ? AND p.education != '' THEN 3 ELSE 0 END +
                 CASE WHEN p.income = ? AND p.income != '' THEN 2 ELSE 0 END
               ) as match_score
        FROM users u
        LEFT JOIN user_profiles p ON u.id = p.user_id
        WHERE u.status = 'active' ${excludeClause} ${languageFilter} ${genderFilter}
        ORDER BY match_score DESC, u.created_at DESC
        LIMIT ? OFFSET ?
      `;
      
      // 合并所有参数：评分参数 + 过滤参数 + 分页参数
      const scoreParams = [myCity, myBirthYear, myEducation, myIncome];
      const allParams = [...scoreParams, ...params, parseInt(limit), offset];
      
      // 调试日志
      logger.debug('SQL Query', { sql: sql.replace(/\s+/g, ' ').trim(), params: allParams });
      
      users = sqlite.prepare(sql).all(...allParams);
      
      // 格式化数据
      users = users.map(u => ({
        id: u.id,
        phone: u.phone,
        nickname: u.nickname,
        nickname_ug: u.nickname_ug || '',
        avatar: u.avatar,
        gender: u.gender,
        language: u.language,
        status: u.status,
        member_level: u.member_level,
        profiles: {
          birth_year: u.birth_year,
          height: u.height,
          weight: u.weight,
          city: u.city,
          city_ug: u.city_ug || '',
          hometown: u.hometown,
          introduction: u.introduction,
          introduction_ug: u.introduction_ug || '',
          education: u.education,
          occupation: u.occupation,
          income: u.income
        },
        match_score: u.match_score
      }));
    }
    
    // 根据请求语言本地化
    const lang = req.headers['accept-language'] || req.user.language || 'zh';
    users = users.map(u => localizeUser(u, lang));
    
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
    
    // 根据请求语言本地化
    const lang = req.headers['accept-language'] || req.user.language || 'zh';
    const localizedUsers = users.map(u => localizeUser({ ...u, profiles: u.profiles || {} }, lang));
    
    success(res, { list: localizedUsers });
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
    
    // 根据请求语言本地化
    const lang = req.headers['accept-language'] || req.user.language || 'zh';
    const localizedUsers = users.map(u => localizeUser({ ...u, profiles: u.profiles || {} }, lang));
    
    success(res, { list: localizedUsers });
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
    
    // 根据请求语言本地化
    const lang = req.headers['accept-language'] || req.user.language || 'zh';
    const localizedUsers = users.map(u => {
      if (u.isBlurred) return u; // 模糊用户不需要本地化
      return localizeUser({ ...u, profiles: u.profiles || {} }, lang);
    });
    
    success(res, { 
      list: localizedUsers, 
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

/**
 * 聊天路由
 * 包含会话列表、消息收发、未读统计等功能
 */
const express = require('express');
const { db } = require('../config/supabase');
const { authenticate } = require('../middleware/auth');
const logger = require('../utils/logger');
const { success, errors } = require('../utils/response');
const { sanitize } = require('../utils/validator');
const { notifyNewMessage } = require('../utils/wechat');

const router = express.Router();

/**
 * 获取会话列表
 * GET /api/chat/conversations
 */
router.get('/conversations', authenticate, async (req, res) => {
  try {
    // 获取用户参与的所有会话
    let conversations;
    
    if (db.isSupabase) {
      const { data, error } = await db.client
        .from('conversations')
        .select('*')
        .or(`user1_id.eq.${req.userId},user2_id.eq.${req.userId}`)
        .order('last_time', { ascending: false });
      
      if (error) throw error;
      conversations = data || [];
    } else {
      const { db: sqlite } = require('../db');
      conversations = sqlite.prepare(`
        SELECT * FROM conversations 
        WHERE user1_id = ? OR user2_id = ?
        ORDER BY last_time DESC
      `).all(req.userId, req.userId);
    }
    
    // 获取对方用户信息和未读消息数
    const result = [];
    for (const conv of conversations) {
      const partnerId = conv.user1_id === req.userId ? conv.user2_id : conv.user1_id;
      const partner = await db.findOne('users', { id: partnerId });
      
      if (partner) {
        // 获取未读消息数
        let unreadCount = 0;
        if (db.isSupabase) {
          const { count } = await db.client
            .from('messages')
            .select('*', { count: 'exact', head: true })
            .eq('conversation_id', conv.id)
            .eq('sender_id', partnerId)
            .eq('is_read', false);
          unreadCount = count || 0;
        } else {
          const { db: sqlite } = require('../db');
          const row = sqlite.prepare(`
            SELECT COUNT(*) as count FROM messages 
            WHERE conversation_id = ? AND sender_id = ? AND is_read = 0
          `).get(conv.id, partnerId);
          unreadCount = row?.count || 0;
        }
        
        result.push({
          id: conv.id,
          matchId: partnerId,
          user: {
            id: partner.id,
            nickname: partner.nickname,
            avatar: partner.avatar
          },
          lastMessage: conv.last_message,
          lastTime: conv.last_time,
          unreadCount
        });
      }
    }
    
    success(res, result);
  } catch (err) {
    logger.error('获取会话列表失败', { error: err.message, userId: req.userId });
    errors.serverError(res);
  }
});

/**
 * 获取聊天消息
 * GET /api/chat/messages/:matchId
 */
router.get('/messages/:matchId', authenticate, async (req, res) => {
  try {
    const { matchId } = req.params;
    const { page = 1, limit = 50 } = req.query;
    
    // 查找会话
    const user1 = Math.min(req.userId, parseInt(matchId));
    const user2 = Math.max(req.userId, parseInt(matchId));
    
    let conversation;
    if (db.isSupabase) {
      const { data } = await db.client
        .from('conversations')
        .select('*')
        .eq('user1_id', user1)
        .eq('user2_id', user2)
        .single();
      conversation = data;
    } else {
      const { db: sqlite } = require('../db');
      conversation = sqlite.prepare(`
        SELECT * FROM conversations WHERE user1_id = ? AND user2_id = ?
      `).get(user1, user2);
    }
    
    if (!conversation) {
      return success(res, { list: [] });
    }
    
    // 获取消息
    const messages = await db.findMany('messages', { conversation_id: conversation.id }, {
      order: { column: 'created_at', ascending: true },
      limit: parseInt(limit)
    });
    
    // 标记消息为已读
    if (db.isSupabase) {
      await db.client
        .from('messages')
        .update({ is_read: true })
        .eq('conversation_id', conversation.id)
        .eq('sender_id', matchId)
        .eq('is_read', false);
    } else {
      const { db: sqlite } = require('../db');
      sqlite.prepare(`
        UPDATE messages SET is_read = 1 
        WHERE conversation_id = ? AND sender_id = ? AND is_read = 0
      `).run(conversation.id, matchId);
    }
    
    // 格式化消息
    const list = messages.map(m => ({
      id: m.id,
      senderId: m.sender_id,
      content: m.content,
      type: m.type,
      createdAt: m.created_at
    }));
    
    success(res, { list });
  } catch (err) {
    logger.error('获取消息失败', { error: err.message, userId: req.userId });
    errors.serverError(res);
  }
});

/**
 * 发送消息
 * POST /api/chat/send/:matchId
 * 
 * 规则：
 * 1. 收藏的用户可以直接聊天（自动创建会话）
 * 2. 非会员在对方未回复时限制3条消息
 */
router.post('/send/:matchId', authenticate, async (req, res) => {
  try {
    const { matchId } = req.params;
    const { content, type = 'text' } = req.body;
    const targetId = parseInt(matchId);
    
    if (!content || !content.trim()) {
      return errors.badRequest(res, '消息内容不能为空');
    }
    
    // 检查是否收藏了对方
    const starred = await db.findOne('stars', { user_id: req.userId, target_user_id: targetId });
    
    // 查找或创建会话
    const user1 = Math.min(req.userId, targetId);
    const user2 = Math.max(req.userId, targetId);
    
    let conversation;
    if (db.isSupabase) {
      const { data } = await db.client
        .from('conversations')
        .select('*')
        .eq('user1_id', user1)
        .eq('user2_id', user2)
        .single();
      conversation = data;
    } else {
      const { db: sqlite } = require('../db');
      conversation = sqlite.prepare(`
        SELECT * FROM conversations WHERE user1_id = ? AND user2_id = ?
      `).get(user1, user2);
    }
    
    // 如果会话不存在，检查是否可以创建
    if (!conversation) {
      // 必须收藏了对方才能发起聊天
      if (!starred) {
        return errors.badRequest(res, '请先收藏对方才能发起聊天');
      }
      
      // 创建新会话
      const now = new Date().toISOString();
      conversation = await db.insert('conversations', {
        user1_id: user1,
        user2_id: user2,
        last_message: '',
        last_time: now,
        created_at: now
      });
    }
    
    // 检查非会员消息限制（对方未回复时限制3条）
    const user = await db.findOne('users', { id: req.userId });
    const isVip = user && user.is_vip && new Date(user.vip_expire_at) > new Date();
    
    if (!isVip) {
      // 检查对方是否回复过
      let partnerReplied = false;
      let myUnrepliedCount = 0;
      
      if (db.isSupabase) {
        // 检查对方是否有回复
        const { count: replyCount } = await db.client
          .from('messages')
          .select('*', { count: 'exact', head: true })
          .eq('conversation_id', conversation.id)
          .eq('sender_id', targetId);
        partnerReplied = (replyCount || 0) > 0;
        
        if (!partnerReplied) {
          // 统计我发送的未被回复的消息数
          const { count } = await db.client
            .from('messages')
            .select('*', { count: 'exact', head: true })
            .eq('conversation_id', conversation.id)
            .eq('sender_id', req.userId);
          myUnrepliedCount = count || 0;
        }
      } else {
        const { db: sqlite } = require('../db');
        // 检查对方是否有回复
        const replyRow = sqlite.prepare(`
          SELECT COUNT(*) as count FROM messages 
          WHERE conversation_id = ? AND sender_id = ?
        `).get(conversation.id, targetId);
        partnerReplied = (replyRow?.count || 0) > 0;
        
        if (!partnerReplied) {
          // 统计我发送的未被回复的消息数
          const myRow = sqlite.prepare(`
            SELECT COUNT(*) as count FROM messages 
            WHERE conversation_id = ? AND sender_id = ?
          `).get(conversation.id, req.userId);
          myUnrepliedCount = myRow?.count || 0;
        }
      }
      
      // 非会员在对方未回复时限制3条消息
      if (!partnerReplied && myUnrepliedCount >= 3) {
        return errors.badRequest(res, '对方未回复，非会员最多发送3条消息，开通会员可无限发送');
      }
    }
    
    const now = new Date().toISOString();
    const sanitizedContent = sanitize(content).slice(0, 1000);
    
    // 保存消息
    const message = await db.insert('messages', {
      conversation_id: conversation.id,
      sender_id: req.userId,
      content: sanitizedContent,
      type,
      is_read: 0,
      created_at: now
    });
    
    // 更新会话最后消息
    await db.update('conversations', { id: conversation.id }, {
      last_message: sanitizedContent.slice(0, 100),
      last_time: now
    });
    
    // 发送模板消息通知（异步，不阻塞响应）
    const receiver = await db.findOne('users', { id: targetId });
    if (receiver && receiver.wechat_openid) {
      notifyNewMessage(receiver.wechat_openid, req.user, sanitizedContent)
        .catch(err => logger.warn('发送消息通知失败', { error: err.message }));
    }
    
    success(res, {
      id: message.id,
      senderId: req.userId,
      content: sanitizedContent,
      type,
      createdAt: now
    });
  } catch (err) {
    logger.error('发送消息失败', { error: err.message, userId: req.userId });
    errors.serverError(res);
  }
});

/**
 * 获取未读消息数
 * GET /api/chat/unread
 */
router.get('/unread', authenticate, async (req, res) => {
  try {
    let count = 0;
    
    if (db.isSupabase) {
      // 获取用户的所有会话
      const { data: conversations } = await db.client
        .from('conversations')
        .select('id')
        .or(`user1_id.eq.${req.userId},user2_id.eq.${req.userId}`);
      
      if (conversations && conversations.length > 0) {
        const convIds = conversations.map(c => c.id);
        const { count: unread } = await db.client
          .from('messages')
          .select('*', { count: 'exact', head: true })
          .in('conversation_id', convIds)
          .neq('sender_id', req.userId)
          .eq('is_read', false);
        count = unread || 0;
      }
    } else {
      const { db: sqlite } = require('../db');
      const row = sqlite.prepare(`
        SELECT COUNT(*) as count FROM messages m
        JOIN conversations c ON m.conversation_id = c.id
        WHERE (c.user1_id = ? OR c.user2_id = ?)
        AND m.sender_id != ? AND m.is_read = 0
      `).get(req.userId, req.userId, req.userId);
      count = row?.count || 0;
    }
    
    success(res, { count });
  } catch (err) {
    logger.error('获取未读消息数失败', { error: err.message });
    errors.serverError(res);
  }
});

module.exports = router;

/**
 * 认证路由
 * 处理登录、注册、验证码等
 */
const express = require('express');
const jwt = require('jsonwebtoken');
const { db } = require('../config/supabase');
const logger = require('../utils/logger');
const { success, errors } = require('../utils/response');
const { isValidPhone, isValidCode, sanitize } = require('../utils/validator');

const router = express.Router();

// 速率限制存储
const rateLimits = new Map();

// 速率限制中间件
function rateLimit(key, maxRequests, windowMs) {
  return (req, res, next) => {
    const identifier = req.body.phone || req.ip;
    const limitKey = `${key}:${identifier}`;
    const now = Date.now();
    
    const record = rateLimits.get(limitKey) || { count: 0, resetAt: now + windowMs };
    
    if (now > record.resetAt) {
      record.count = 0;
      record.resetAt = now + windowMs;
    }
    
    record.count++;
    rateLimits.set(limitKey, record);
    
    if (record.count > maxRequests) {
      logger.warn('Rate limit exceeded', { key, identifier });
      return errors.tooManyRequests(res, '请求过于频繁，请稍后再试');
    }
    
    next();
  };
}

/**
 * 发送验证码
 * POST /api/auth/send-code
 */
router.post('/send-code', rateLimit('send-code', 5, 60000), async (req, res) => {
  try {
    const { phone } = req.body;
    
    if (!phone || !isValidPhone(phone)) {
      return errors.badRequest(res, '请输入正确的手机号');
    }
    
    // 生成6位验证码
    const code = String(Math.floor(100000 + Math.random() * 900000));
    const expiresAt = new Date(Date.now() + 5 * 60 * 1000).toISOString();
    
    // 删除旧验证码
    await db.delete('verification_codes', { phone });
    
    // 保存新验证码
    await db.insert('verification_codes', {
      phone,
      code,
      expires_at: expiresAt
    });
    
    // TODO: 实际发送短信
    // 开发环境下打印验证码
    if (process.env.NODE_ENV !== 'production') {
      logger.info('验证码', { phone, code });
    }
    
    success(res, null, '验证码已发送');
  } catch (err) {
    logger.error('发送验证码失败', { error: err.message });
    errors.serverError(res);
  }
});

/**
 * 手机号登录/注册
 * POST /api/auth/login
 */
router.post('/login', rateLimit('login', 10, 60000), async (req, res) => {
  try {
    const { phone, code } = req.body;
    
    if (!phone || !isValidPhone(phone)) {
      return errors.badRequest(res, '请输入正确的手机号');
    }
    
    if (!code || !isValidCode(code)) {
      return errors.badRequest(res, '请输入6位验证码');
    }
    
    // 开发环境允许测试验证码
    const isTestCode = process.env.NODE_ENV !== 'production' && code === '123456';
    
    if (!isTestCode) {
      // 验证验证码
      const record = await db.findOne('verification_codes', { phone });
      
      if (!record) {
        return errors.badRequest(res, '请先获取验证码');
      }
      
      if (record.code !== code) {
        return errors.badRequest(res, '验证码错误');
      }
      
      if (new Date(record.expires_at) < new Date()) {
        return errors.badRequest(res, '验证码已过期');
      }
      
      // 删除已使用的验证码
      await db.delete('verification_codes', { phone });
    }
    
    // 查找或创建用户
    let user = await db.findOne('users', { phone });
    let isNewUser = false;
    
    if (!user) {
      isNewUser = true;
      user = await db.insert('users', {
        phone,
        nickname: `用户${phone.slice(-4)}`,
        avatar: '',
        gender: '',
        language: 'zh',
        status: 'active',
        member_level: 'free',
        daily_matches: 5
      });
      
      // 创建用户资料（所有字段给默认值）
      await db.insert('user_profiles', {
        user_id: user.id,
        birth_year: 0,
        height: 0,
        weight: 0,
        education: '',
        occupation: '',
        income: '',
        city: '',
        hometown: '',
        introduction: '',
        requirements: ''
      });
      
      logger.info('新用户注册', { userId: user.id, phone });
    }
    
    // 更新最后登录时间
    await db.update('users', { id: user.id }, {
      updated_at: new Date().toISOString()
    });
    
    // 获取用户资料
    const profile = await db.findOne('user_profiles', { user_id: user.id });
    
    // 生成 JWT
    const token = jwt.sign(
      { userId: user.id, phone: user.phone },
      process.env.JWT_SECRET || 'aiyuan-secret-key',
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );
    
    logger.info('用户登录成功', { userId: user.id, isNewUser });
    
    success(res, {
      token,
      userInfo: {
        id: user.id,
        phone: user.phone,
        nickname: user.nickname,
        avatar: user.avatar,
        gender: user.gender,
        language: user.language,
        member_level: user.member_level,
        profiles: profile || {}
      },
      isNewUser
    });
  } catch (err) {
    logger.error('登录失败', { error: err.message, stack: err.stack });
    errors.serverError(res);
  }
});

/**
 * 微信登录
 * POST /api/auth/wechat-login
 * 支持模拟登录（code 以 mock_code 开头）和真实微信登录
 */
router.post('/wechat-login', async (req, res) => {
  try {
    const { code, userInfo } = req.body;
    
    if (!code) {
      return errors.badRequest(res, '缺少微信授权码');
    }
    
    let openid;
    let wxUserInfo = userInfo;
    
    // 模拟登录：code 以 mock_code 开头时使用模拟 openid
    if (code.startsWith('mock_code')) {
      // 生成模拟 openid
      openid = 'mock_openid_' + Date.now();
      logger.info('模拟微信登录', { openid });
    } else {
      // 真实微信登录
      const appid = process.env.WECHAT_APPID;
      const secret = process.env.WECHAT_SECRET;
      
      if (!appid || !secret || appid.includes('your-')) {
        return errors.badRequest(res, '微信登录未配置，请使用手机号登录');
      }
      
      // 调用微信接口获取 openid 和 session_key
      const wxUrl = `https://api.weixin.qq.com/sns/jscode2session?appid=${appid}&secret=${secret}&js_code=${code}&grant_type=authorization_code`;
      
      const wxRes = await fetch(wxUrl);
      const wxData = await wxRes.json();
      
      if (wxData.errcode) {
        logger.error('微信登录失败', { errcode: wxData.errcode, errmsg: wxData.errmsg });
        return errors.badRequest(res, `微信登录失败: ${wxData.errmsg}`);
      }
      
      if (!wxData.openid) {
        return errors.badRequest(res, '获取微信用户信息失败');
      }
      
      openid = wxData.openid;
    }
    
    // 查找或创建用户
    let user = await db.findOne('users', { wechat_openid: openid });
    let isNewUser = false;
    
    if (!user) {
      isNewUser = true;
      const nickname = wxUserInfo?.nickName || `微信用户${openid.slice(-4)}`;
      const avatar = wxUserInfo?.avatarUrl || 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400&h=400&fit=crop&crop=face';
      const gender = wxUserInfo?.gender === 1 ? 'male' : wxUserInfo?.gender === 2 ? 'female' : '';
      
      user = await db.insert('users', {
        phone: null,  // 微信登录用户没有手机号
        wechat_openid: openid,
        nickname: sanitize(nickname),
        avatar,
        gender,
        language: 'zh',
        status: 'active',
        member_level: 'free',
        daily_matches: 5
      });
      
      // 创建用户资料（所有字段给默认值）
      await db.insert('user_profiles', {
        user_id: user.id,
        birth_year: 0,
        height: 0,
        weight: 0,
        education: '',
        occupation: '',
        income: '',
        city: '',
        hometown: '',
        introduction: '',
        requirements: ''
      });
      
      logger.info('微信新用户注册', { userId: user.id, openid });
    }
    
    // 更新最后登录时间
    await db.update('users', { id: user.id }, {
      updated_at: new Date().toISOString()
    });
    
    // 获取用户资料
    const profile = await db.findOne('user_profiles', { user_id: user.id });
    
    // 生成 JWT
    const token = jwt.sign(
      { userId: user.id, openid },
      process.env.JWT_SECRET || 'aiyuan-secret-key',
      { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
    );
    
    logger.info('微信用户登录成功', { userId: user.id, isNewUser });
    
    success(res, {
      token,
      userInfo: {
        id: user.id,
        phone: user.phone,
        nickname: user.nickname,
        avatar: user.avatar,
        gender: user.gender,
        language: user.language,
        member_level: user.member_level,
        daily_matches: user.daily_matches,
        profiles: profile || {}
      },
      isNewUser
    });
  } catch (err) {
    logger.error('微信登录失败', { error: err.message, stack: err.stack });
    errors.serverError(res);
  }
});

/**
 * 刷新 Token
 * POST /api/auth/refresh
 */
router.post('/refresh', async (req, res) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return errors.unauthorized(res);
    }
    
    const token = authHeader.split(' ')[1];
    
    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'aiyuan-secret-key', {
        ignoreExpiration: true
      });
      
      // 检查用户是否存在
      const user = await db.findOne('users', { id: decoded.userId });
      if (!user || user.status !== 'active') {
        return errors.unauthorized(res, '用户不存在或已被禁用');
      }
      
      // 生成新 Token
      const newToken = jwt.sign(
        { userId: user.id, phone: user.phone },
        process.env.JWT_SECRET || 'aiyuan-secret-key',
        { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
      );
      
      success(res, { token: newToken });
    } catch (err) {
      return errors.unauthorized(res, 'Token 无效');
    }
  } catch (err) {
    logger.error('刷新 Token 失败', { error: err.message });
    errors.serverError(res);
  }
});

module.exports = router;

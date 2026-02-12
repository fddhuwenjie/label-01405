/**
 * 认证中间件
 * 处理 JWT Token 验证、用户状态检查、VIP 权限验证
 */
const jwt = require('jsonwebtoken');
const { db } = require('../config/supabase');
const logger = require('../utils/logger');
const { errors } = require('../utils/response');

// JWT 配置
const JWT_SECRET = process.env.JWT_SECRET || 'aiyuan-secret-key-change-in-production';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '7d';
const JWT_REFRESH_THRESHOLD = 24 * 60 * 60 * 1000; // 24小时内过期则刷新

/**
 * 生成 JWT Token
 * @param {object} payload - Token 载荷
 * @returns {string} JWT Token
 */
function generateToken(payload) {
  return jwt.sign(payload, JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
}

/**
 * 验证 JWT Token
 * @param {string} token - JWT Token
 * @returns {object|null} 解码后的载荷或 null
 */
function verifyToken(token) {
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch (err) {
    return null;
  }
}

/**
 * JWT 认证中间件
 * 验证请求头中的 Bearer Token
 */
async function authenticate(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    
    // 检查 Authorization 头
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return errors.unauthorized(res, '请先登录');
    }
    
    const token = authHeader.split(' ')[1];
    
    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      
      // 获取用户信息
      const user = await db.findOne('users', { id: decoded.userId });
      
      if (!user) {
        return errors.unauthorized(res, '用户不存在');
      }
      
      // 检查用户状态
      if (user.status === 'banned') {
        return errors.forbidden(res, '账号已被封禁');
      }
      
      if (user.status === 'suspended') {
        return errors.forbidden(res, '账号已被暂停');
      }
      
      // 将用户信息附加到请求对象
      req.user = user;
      req.userId = user.id;
      
      // 检查 Token 是否即将过期，如果是则在响应头中返回新 Token
      const tokenExp = decoded.exp * 1000;
      const now = Date.now();
      if (tokenExp - now < JWT_REFRESH_THRESHOLD) {
        const newToken = generateToken({ userId: user.id });
        res.setHeader('X-New-Token', newToken);
        logger.info('Token 即将过期，已生成新 Token', { userId: user.id });
      }
      
      next();
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        return errors.unauthorized(res, '登录已过期，请重新登录');
      }
      if (err.name === 'JsonWebTokenError') {
        return errors.unauthorized(res, 'Token 无效');
      }
      return errors.unauthorized(res, '认证失败');
    }
  } catch (err) {
    logger.error('认证中间件错误', { error: err.message });
    errors.serverError(res);
  }
}

/**
 * 可选认证中间件
 * 不强制要求登录，但如果有 Token 则验证
 */
async function optionalAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    
    if (authHeader && authHeader.startsWith('Bearer ')) {
      const token = authHeader.split(' ')[1];
      
      try {
        const decoded = jwt.verify(token, JWT_SECRET);
        const user = await db.findOne('users', { id: decoded.userId });
        
        if (user && user.status === 'active') {
          req.user = user;
          req.userId = user.id;
        }
      } catch (err) {
        // 忽略 token 错误，继续处理请求
      }
    }
    
    next();
  } catch (err) {
    next();
  }
}

/**
 * VIP 会员检查中间件
 * 验证用户是否为有效的 VIP 会员
 */
async function requireVip(req, res, next) {
  if (!req.user) {
    return errors.unauthorized(res);
  }
  
  // 检查会员等级
  if (req.user.member_level !== 'vip') {
    return errors.forbidden(res, '此功能需要 VIP 会员');
  }
  
  // 检查会员是否过期
  if (req.user.member_expires_at && new Date(req.user.member_expires_at) < new Date()) {
    // 更新会员状态为免费用户
    await db.update('users', { id: req.user.id }, { member_level: 'free' });
    return errors.forbidden(res, 'VIP 会员已过期');
  }
  
  next();
}

/**
 * 管理员认证中间件
 * 验证管理员 Token
 */
async function authenticateAdmin(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return errors.unauthorized(res, '请先登录');
    }
    
    const token = authHeader.split(' ')[1];
    
    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      
      // 检查是否为管理员 Token
      if (!decoded.isAdmin) {
        return errors.forbidden(res, '需要管理员权限');
      }
      
      const admin = await db.findOne('admins', { id: decoded.adminId });
      
      if (!admin) {
        return errors.unauthorized(res, '管理员不存在');
      }
      
      req.admin = admin;
      req.adminId = admin.id;
      
      next();
    } catch (err) {
      if (err.name === 'TokenExpiredError') {
        return errors.unauthorized(res, '登录已过期');
      }
      return errors.unauthorized(res, 'Token 无效');
    }
  } catch (err) {
    logger.error('管理员认证错误', { error: err.message });
    errors.serverError(res);
  }
}

module.exports = { 
  authenticate, 
  optionalAuth, 
  requireVip, 
  authenticateAdmin,
  generateToken,
  verifyToken,
  JWT_SECRET,
  JWT_EXPIRES_IN
};

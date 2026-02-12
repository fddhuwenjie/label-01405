/**
 * 管理后台路由
 * 处理用户管理、数据统计等接口
 */
const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { db } = require('../config/supabase');
const logger = require('../utils/logger');
const { success, errors } = require('../utils/response');

const router = express.Router();

/**
 * 管理员登录
 * POST /api/admin/login
 */
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return errors.badRequest(res, '请输入邮箱和密码');
    }

    const admin = await db.findOne('admins', { email });

    if (!admin) {
      return errors.unauthorized(res, '账号或密码错误');
    }

    const isValid = await bcrypt.compare(password, admin.password);
    if (!isValid) {
      return errors.unauthorized(res, '账号或密码错误');
    }

    const token = jwt.sign(
      { adminId: admin.id, email: admin.email, role: 'admin' },
      process.env.JWT_SECRET || 'aiyuan-secret-key',
      { expiresIn: '24h' }
    );

    logger.info('管理员登录', { adminId: admin.id, email: admin.email });

    success(res, {
      token,
      admin: {
        id: admin.id,
        email: admin.email,
        name: admin.name
      }
    });
  } catch (err) {
    logger.error('管理员登录失败', { error: err.message });
    errors.serverError(res);
  }
});

/**
 * 验证管理员权限中间件
 */
async function verifyAdmin(req, res, next) {
  try {
    const authHeader = req.headers.authorization;
    
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return errors.unauthorized(res, '请先登录');
    }

    const token = authHeader.split(' ')[1];

    try {
      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'aiyuan-secret-key');
      
      if (decoded.role !== 'admin') {
        return errors.forbidden(res, '无管理员权限');
      }

      req.admin = decoded;
      next();
    } catch (err) {
      return errors.unauthorized(res, 'Token 无效或已过期');
    }
  } catch (err) {
    logger.error('管理员验证失败', { error: err.message });
    errors.serverError(res);
  }
}

/**
 * 获取统计数据
 * GET /api/admin/stats
 */
router.get('/stats', verifyAdmin, async (req, res) => {
  try {
    const users = await db.findMany('users');
    const matches = await db.findMany('matches');
    const orders = await db.findMany('orders', { status: 'paid' });

    const today = new Date().toISOString().split('T')[0];
    const todayUsers = users.filter(u => u.created_at && u.created_at.startsWith(today));
    const vipUsers = users.filter(u => u.member_level === 'vip');
    const todayOrders = orders.filter(o => o.paid_at && o.paid_at.startsWith(today));
    const todayRevenue = todayOrders.reduce((sum, o) => sum + (o.amount || 0), 0);

    success(res, {
      totalUsers: users.length,
      todayUsers: todayUsers.length,
      vipUsers: vipUsers.length,
      totalMatches: matches.length,
      todayRevenue
    });
  } catch (err) {
    logger.error('获取统计数据失败', { error: err.message });
    errors.serverError(res);
  }
});

/**
 * 获取用户列表
 * GET /api/admin/users
 */
router.get('/users', verifyAdmin, async (req, res) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    const users = await db.findMany('users', {}, {
      order: { column: 'created_at', ascending: false },
      limit: parseInt(limit),
      offset
    });

    const allUsers = await db.findMany('users');

    success(res, {
      list: users,
      total: allUsers.length,
      page: parseInt(page),
      limit: parseInt(limit)
    });
  } catch (err) {
    logger.error('获取用户列表失败', { error: err.message });
    errors.serverError(res);
  }
});

/**
 * 更新用户状态
 * PUT /api/admin/users/:userId/status
 */
router.put('/users/:userId/status', verifyAdmin, async (req, res) => {
  try {
    const { userId } = req.params;
    const { status } = req.body;

    if (!['active', 'banned', 'suspended'].includes(status)) {
      return errors.badRequest(res, '无效的状态');
    }

    await db.update('users', { id: userId }, {
      status,
      updated_at: new Date().toISOString()
    });

    logger.info('用户状态更新', { userId, status, adminId: req.admin.adminId });
    success(res, null, '更新成功');
  } catch (err) {
    logger.error('更新用户状态失败', { error: err.message });
    errors.serverError(res);
  }
});

/**
 * 获取订单列表
 * GET /api/admin/orders
 */
router.get('/orders', verifyAdmin, async (req, res) => {
  try {
    const { page = 1, limit = 20, status } = req.query;
    const offset = (parseInt(page) - 1) * parseInt(limit);

    const conditions = status ? { status } : {};
    const orders = await db.findMany('orders', conditions, {
      order: { column: 'created_at', ascending: false },
      limit: parseInt(limit),
      offset
    });

    // 获取订单关联的用户信息
    const result = [];
    for (const order of orders) {
      const user = await db.findOne('users', { id: order.user_id });
      result.push({
        ...order,
        user: user ? { id: user.id, nickname: user.nickname, phone: user.phone } : null
      });
    }

    const allOrders = await db.findMany('orders', conditions);

    success(res, {
      list: result,
      total: allOrders.length,
      page: parseInt(page),
      limit: parseInt(limit)
    });
  } catch (err) {
    logger.error('获取订单列表失败', { error: err.message });
    errors.serverError(res);
  }
});

module.exports = router;

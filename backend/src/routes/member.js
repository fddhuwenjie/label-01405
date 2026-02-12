/**
 * 会员路由
 * 包含套餐查询、订单创建、微信支付等功能
 */
const express = require('express');
const crypto = require('crypto');
const { db } = require('../config/supabase');
const { authenticate } = require('../middleware/auth');
const logger = require('../utils/logger');
const { success, errors } = require('../utils/response');

const router = express.Router();

// 会员套餐配置
const PLANS = [
  { id: 'monthly', name: '月度会员', nameUg: 'ئايلىق ئەزا', price: 68, days: 30 },
  { id: 'quarterly', name: '季度会员', nameUg: 'پەسىللىق ئەزا', price: 168, days: 90 },
  { id: 'yearly', name: '年度会员', nameUg: 'يىللىق ئەزا', price: 498, days: 365 }
];

/**
 * 生成微信支付签名
 * @param {object} params - 签名参数
 * @param {string} key - 商户 API 密钥
 * @returns {string} 签名
 */
function generateWechatSign(params, key) {
  // 按字典序排序参数
  const sortedKeys = Object.keys(params).sort();
  const stringA = sortedKeys
    .filter(k => params[k] !== '' && params[k] !== undefined)
    .map(k => `${k}=${params[k]}`)
    .join('&');
  
  const stringSignTemp = `${stringA}&key=${key}`;
  return crypto.createHash('md5').update(stringSignTemp).digest('hex').toUpperCase();
}

/**
 * 生成随机字符串
 * @param {number} length - 长度
 * @returns {string} 随机字符串
 */
function generateNonceStr(length = 32) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

/**
 * 获取会员套餐列表
 * GET /api/member/plans
 */
router.get('/plans', async (req, res) => {
  success(res, PLANS);
});

/**
 * 获取会员状态
 * GET /api/member/status
 */
router.get('/status', authenticate, async (req, res) => {
  try {
    const user = req.user;
    
    const isVip = user.member_level === 'vip';
    let expiresAt = user.member_expires_at;
    
    // 检查是否过期
    if (isVip && expiresAt && new Date(expiresAt) < new Date()) {
      await db.update('users', { id: user.id }, { member_level: 'free' });
      success(res, { isVip: false, expiresAt: null });
      return;
    }
    
    success(res, {
      isVip,
      expiresAt: isVip ? expiresAt : null,
      level: user.member_level
    });
  } catch (err) {
    logger.error('获取会员状态失败', { error: err.message });
    errors.serverError(res);
  }
});

/**
 * 创建订单
 * POST /api/member/order
 * 支持真实微信支付和模拟支付
 */
router.post('/order', authenticate, async (req, res) => {
  try {
    const { planId } = req.body;
    
    const plan = PLANS.find(p => p.id === planId);
    if (!plan) {
      return errors.badRequest(res, '套餐不存在');
    }
    
    // 生成订单号
    const orderId = `AY${Date.now()}${Math.random().toString(36).slice(2, 8).toUpperCase()}`;
    
    // 创建订单记录
    await db.insert('orders', {
      id: orderId,
      user_id: req.userId,
      plan_id: planId,
      amount: plan.price,
      status: 'pending',
      created_at: new Date().toISOString()
    });
    
    logger.info('订单创建', { orderId, userId: req.userId, planId });
    
    // 检查是否配置了微信支付
    const mchId = process.env.WECHAT_MCH_ID;
    const apiKey = process.env.WECHAT_API_KEY;
    const appId = process.env.WECHAT_APPID;
    
    if (mchId && apiKey && appId && !mchId.includes('your-')) {
      // 真实微信支付
      try {
        const paymentParams = await createWechatPayment(orderId, plan, req.user, appId, mchId, apiKey);
        success(res, { orderId, paymentParams, isRealPay: true });
      } catch (payErr) {
        logger.error('创建微信支付失败', { error: payErr.message, orderId });
        // 降级到模拟支付
        success(res, {
          orderId,
          paymentParams: generateMockPaymentParams(),
          isRealPay: false,
          message: '微信支付暂不可用，请使用模拟支付'
        });
      }
    } else {
      // 模拟支付参数
      success(res, {
        orderId,
        paymentParams: generateMockPaymentParams(),
        isRealPay: false
      });
    }
  } catch (err) {
    logger.error('创建订单失败', { error: err.message });
    errors.serverError(res);
  }
});

/**
 * 创建微信支付统一下单
 */
async function createWechatPayment(orderId, plan, user, appId, mchId, apiKey) {
  const nonceStr = generateNonceStr();
  const notifyUrl = process.env.WECHAT_NOTIFY_URL || 'https://your-domain.com/api/member/notify';
  
  // 统一下单参数
  const params = {
    appid: appId,
    mch_id: mchId,
    nonce_str: nonceStr,
    body: `爱缘-${plan.name}`,
    out_trade_no: orderId,
    total_fee: Math.round(plan.price * 100), // 单位：分
    spbill_create_ip: '127.0.0.1',
    notify_url: notifyUrl,
    trade_type: 'JSAPI',
    openid: user.wechat_openid
  };
  
  params.sign = generateWechatSign(params, apiKey);
  
  // 构建 XML 请求
  const xml = Object.entries(params)
    .map(([k, v]) => `<${k}>${v}</${k}>`)
    .join('');
  const requestXml = `<xml>${xml}</xml>`;
  
  // 调用微信统一下单接口
  const response = await fetch('https://api.mch.weixin.qq.com/pay/unifiedorder', {
    method: 'POST',
    headers: { 'Content-Type': 'application/xml' },
    body: requestXml
  });
  
  const responseText = await response.text();
  
  // 解析响应（简单解析）
  const prepayIdMatch = responseText.match(/<prepay_id><!\[CDATA\[(.*?)\]\]><\/prepay_id>/);
  if (!prepayIdMatch) {
    throw new Error('获取 prepay_id 失败');
  }
  
  const prepayId = prepayIdMatch[1];
  const timeStamp = String(Math.floor(Date.now() / 1000));
  const payNonceStr = generateNonceStr();
  
  // 生成小程序支付签名
  const payParams = {
    appId: appId,
    timeStamp: timeStamp,
    nonceStr: payNonceStr,
    package: `prepay_id=${prepayId}`,
    signType: 'MD5'
  };
  
  payParams.paySign = generateWechatSign(payParams, apiKey);
  
  return {
    timeStamp,
    nonceStr: payNonceStr,
    package: `prepay_id=${prepayId}`,
    signType: 'MD5',
    paySign: payParams.paySign
  };
}

/**
 * 生成模拟支付参数
 */
function generateMockPaymentParams() {
  return {
    timeStamp: String(Math.floor(Date.now() / 1000)),
    nonceStr: generateNonceStr(),
    package: `prepay_id=wx${Date.now()}`,
    signType: 'MD5',
    paySign: 'mock_sign_' + generateNonceStr(16)
  };
}

/**
 * 支付回调（微信支付通知）
 * POST /api/member/notify
 */
router.post('/notify', async (req, res) => {
  try {
    // TODO: 验证微信支付签名
    const { out_trade_no, result_code } = req.body;
    
    if (result_code !== 'SUCCESS') {
      return res.send('<xml><return_code>FAIL</return_code></xml>');
    }
    
    // 查找订单
    const order = await db.findOne('orders', { id: out_trade_no });
    if (!order || order.status !== 'pending') {
      return res.send('<xml><return_code>SUCCESS</return_code></xml>');
    }
    
    // 更新订单状态
    await db.update('orders', { id: out_trade_no }, {
      status: 'paid',
      paid_at: new Date().toISOString()
    });
    
    // 更新用户会员状态
    const plan = PLANS.find(p => p.id === order.plan_id);
    const user = await db.findOne('users', { id: order.user_id });
    
    let expiresAt;
    if (user.member_level === 'vip' && user.member_expires_at) {
      // 续费：在原有基础上增加
      expiresAt = new Date(user.member_expires_at);
      expiresAt.setDate(expiresAt.getDate() + plan.days);
    } else {
      // 新开通
      expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + plan.days);
    }
    
    await db.update('users', { id: order.user_id }, {
      member_level: 'vip',
      member_expires_at: expiresAt.toISOString()
    });
    
    logger.info('会员开通成功', { userId: order.user_id, planId: order.plan_id });
    
    res.send('<xml><return_code>SUCCESS</return_code></xml>');
  } catch (err) {
    logger.error('支付回调处理失败', { error: err.message });
    res.send('<xml><return_code>FAIL</return_code></xml>');
  }
});

/**
 * 模拟支付成功（开发测试用）
 * POST /api/member/mock-pay
 * 注意：生产环境应配置真实微信支付，此接口仅用于开发测试
 */
router.post('/mock-pay', authenticate, async (req, res) => {
  // 检查是否配置了真实微信支付，如果配置了则禁用模拟支付
  const mchId = process.env.WECHAT_MCH_ID;
  const apiKey = process.env.WECHAT_API_KEY;
  const isRealPayConfigured = mchId && apiKey && !mchId.includes('your-') && !apiKey.includes('your-');
  
  if (isRealPayConfigured) {
    return errors.forbidden(res, '已配置真实支付，模拟支付不可用');
  }
  
  try {
    const { orderId } = req.body;
    
    if (!orderId) {
      return errors.badRequest(res, '缺少订单ID');
    }
    
    const order = await db.findOne('orders', { id: orderId });
    if (!order) {
      return errors.notFound(res, '订单不存在');
    }
    
    if (order.user_id !== req.userId) {
      return errors.forbidden(res, '无权操作此订单');
    }
    
    if (order.status === 'paid') {
      return errors.badRequest(res, '订单已支付');
    }
    
    // 更新订单状态
    await db.update('orders', { id: orderId }, {
      status: 'paid',
      paid_at: new Date().toISOString()
    });
    
    // 更新会员状态
    const plan = PLANS.find(p => p.id === order.plan_id);
    const user = req.user;
    
    let expiresAt;
    if (user.member_level === 'vip' && user.member_expires_at && new Date(user.member_expires_at) > new Date()) {
      // 续费：在原有基础上增加
      expiresAt = new Date(user.member_expires_at);
      expiresAt.setDate(expiresAt.getDate() + plan.days);
    } else {
      // 新开通
      expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + plan.days);
    }
    
    await db.update('users', { id: req.userId }, {
      member_level: 'vip',
      member_expires_at: expiresAt.toISOString()
    });
    
    logger.info('模拟支付成功', { userId: req.userId, orderId, planId: order.plan_id });
    
    success(res, { 
      memberLevel: 'vip',
      expiresAt: expiresAt.toISOString()
    }, '开通成功');
  } catch (err) {
    logger.error('模拟支付失败', { error: err.message, stack: err.stack });
    errors.serverError(res);
  }
});

module.exports = router;

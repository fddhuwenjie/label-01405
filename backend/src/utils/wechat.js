/**
 * 微信相关工具函数
 * 包含模板消息推送、access_token 管理等
 */
const logger = require('./logger');

// 缓存 access_token
let accessTokenCache = {
  token: null,
  expiresAt: 0
};

/**
 * 获取微信 access_token
 * 自动缓存，过期前自动刷新
 * @returns {Promise<string>} access_token
 */
async function getAccessToken() {
  const now = Date.now();
  
  // 如果缓存有效（提前5分钟刷新）
  if (accessTokenCache.token && accessTokenCache.expiresAt > now + 300000) {
    return accessTokenCache.token;
  }
  
  const appId = process.env.WECHAT_APPID;
  const appSecret = process.env.WECHAT_SECRET;
  
  if (!appId || !appSecret) {
    throw new Error('微信 AppID 或 AppSecret 未配置');
  }
  
  try {
    const response = await fetch(
      `https://api.weixin.qq.com/cgi-bin/token?grant_type=client_credential&appid=${appId}&secret=${appSecret}`
    );
    const data = await response.json();
    
    if (data.errcode) {
      throw new Error(`获取 access_token 失败: ${data.errmsg}`);
    }
    
    // 缓存 token
    accessTokenCache = {
      token: data.access_token,
      expiresAt: now + (data.expires_in * 1000)
    };
    
    logger.info('微信 access_token 获取成功');
    return data.access_token;
  } catch (err) {
    logger.error('获取微信 access_token 失败', { error: err.message });
    throw err;
  }
}

/**
 * 发送订阅消息（小程序）
 * 需要用户授权订阅
 * @param {string} openid - 用户 openid
 * @param {string} templateId - 模板 ID
 * @param {object} data - 模板数据
 * @param {string} page - 跳转页面路径（可选）
 * @returns {Promise<object>} 发送结果
 */
async function sendSubscribeMessage(openid, templateId, data, page = '') {
  try {
    const accessToken = await getAccessToken();
    
    const response = await fetch(
      `https://api.weixin.qq.com/cgi-bin/message/subscribe/send?access_token=${accessToken}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          touser: openid,
          template_id: templateId,
          page: page,
          data: data,
          miniprogram_state: process.env.NODE_ENV === 'production' ? 'formal' : 'developer'
        })
      }
    );
    
    const result = await response.json();
    
    if (result.errcode !== 0) {
      logger.warn('发送订阅消息失败', { openid, errcode: result.errcode, errmsg: result.errmsg });
      return { success: false, error: result.errmsg };
    }
    
    logger.info('订阅消息发送成功', { openid, templateId });
    return { success: true };
  } catch (err) {
    logger.error('发送订阅消息异常', { error: err.message, openid });
    return { success: false, error: err.message };
  }
}

/**
 * 模板消息类型定义
 * 需要在微信公众平台配置对应的模板
 */
const MessageTemplates = {
  // 新匹配通知
  NEW_MATCH: {
    // 模板 ID 需要在微信公众平台获取
    templateId: process.env.TEMPLATE_NEW_MATCH || '',
    // 数据格式化函数
    format: (matchUser) => ({
      thing1: { value: matchUser.nickname || '新用户' },  // 匹配用户昵称
      time2: { value: new Date().toLocaleString('zh-CN') },  // 匹配时间
      thing3: { value: '你们互相喜欢，快去打个招呼吧！' }  // 提示语
    }),
    page: '/pages/chat/list/index'
  },
  
  // 新消息通知
  NEW_MESSAGE: {
    templateId: process.env.TEMPLATE_NEW_MESSAGE || '',
    format: (sender, content) => ({
      thing1: { value: sender.nickname || '用户' },  // 发送者昵称
      thing2: { value: content.length > 20 ? content.slice(0, 20) + '...' : content },  // 消息内容
      time3: { value: new Date().toLocaleString('zh-CN') }  // 发送时间
    }),
    page: '/pages/chat/list/index'
  },
  
  // 访客通知
  NEW_VISITOR: {
    templateId: process.env.TEMPLATE_NEW_VISITOR || '',
    format: (visitor) => ({
      thing1: { value: visitor.nickname || '有人' },  // 访客昵称
      time2: { value: new Date().toLocaleString('zh-CN') },  // 访问时间
      thing3: { value: '查看了你的主页' }  // 提示语
    }),
    page: '/pages/profile/visitors/index'
  },
  
  // 会员到期提醒
  VIP_EXPIRING: {
    templateId: process.env.TEMPLATE_VIP_EXPIRING || '',
    format: (expiresAt) => ({
      time1: { value: new Date(expiresAt).toLocaleDateString('zh-CN') },  // 到期时间
      thing2: { value: '您的VIP会员即将到期，续费享受更多特权' }  // 提示语
    }),
    page: '/pages/member/index'
  }
};

/**
 * 发送新匹配通知
 * @param {string} openid - 接收者 openid
 * @param {object} matchUser - 匹配的用户信息
 */
async function notifyNewMatch(openid, matchUser) {
  const template = MessageTemplates.NEW_MATCH;
  if (!template.templateId) {
    logger.warn('新匹配通知模板未配置');
    return { success: false, error: '模板未配置' };
  }
  
  return sendSubscribeMessage(
    openid,
    template.templateId,
    template.format(matchUser),
    template.page
  );
}

/**
 * 发送新消息通知
 * @param {string} openid - 接收者 openid
 * @param {object} sender - 发送者信息
 * @param {string} content - 消息内容
 */
async function notifyNewMessage(openid, sender, content) {
  const template = MessageTemplates.NEW_MESSAGE;
  if (!template.templateId) {
    logger.warn('新消息通知模板未配置');
    return { success: false, error: '模板未配置' };
  }
  
  return sendSubscribeMessage(
    openid,
    template.templateId,
    template.format(sender, content),
    template.page
  );
}

/**
 * 发送访客通知
 * @param {string} openid - 接收者 openid
 * @param {object} visitor - 访客信息
 */
async function notifyNewVisitor(openid, visitor) {
  const template = MessageTemplates.NEW_VISITOR;
  if (!template.templateId) {
    logger.warn('访客通知模板未配置');
    return { success: false, error: '模板未配置' };
  }
  
  return sendSubscribeMessage(
    openid,
    template.templateId,
    template.format(visitor),
    template.page
  );
}

/**
 * 发送 VIP 到期提醒
 * @param {string} openid - 接收者 openid
 * @param {string} expiresAt - 到期时间
 */
async function notifyVipExpiring(openid, expiresAt) {
  const template = MessageTemplates.VIP_EXPIRING;
  if (!template.templateId) {
    logger.warn('VIP到期提醒模板未配置');
    return { success: false, error: '模板未配置' };
  }
  
  return sendSubscribeMessage(
    openid,
    template.templateId,
    template.format(expiresAt),
    template.page
  );
}

module.exports = {
  getAccessToken,
  sendSubscribeMessage,
  notifyNewMatch,
  notifyNewMessage,
  notifyNewVisitor,
  notifyVipExpiring,
  MessageTemplates
};

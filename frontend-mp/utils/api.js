/**
 * API 请求封装
 * 统一处理请求、响应、错误和 Token
 */

const config = require('../config');

// API 基础地址
const BASE_URL = config.API_BASE_URL;

/**
 * 发起 HTTP 请求
 */
function request(options) {
  return new Promise((resolve, reject) => {
    const token = wx.getStorageSync('token');
    
    wx.request({
      url: `${BASE_URL}${options.url}`,
      method: options.method || 'GET',
      data: options.data,
      header: {
        'Content-Type': 'application/json',
        'Authorization': token ? `Bearer ${token}` : '',
        'Accept-Language': wx.getStorageSync('language') || 'zh',
        ...options.header
      },
      success(res) {
        if (res.statusCode === 200) {
          if (res.data.code === 0) {
            resolve(res.data);
          } else {
            if (!options.silent) {
              wx.showToast({ title: res.data.message || '请求失败', icon: 'none' });
            }
            reject(res.data);
          }
        } else if (res.statusCode === 401) {
          wx.removeStorageSync('token');
          wx.removeStorageSync('userInfo');
          const app = getApp();
          const lang = app.globalData.language || 'zh';
          wx.reLaunch({ url: `/pages/login/${lang}/index` });
          reject({ code: 401, message: '登录已过期' });
        } else {
          if (!options.silent) {
            wx.showToast({ title: res.data.message || '请求失败', icon: 'none' });
          }
          reject(res.data);
        }
      },
      fail(err) {
        if (!options.silent) {
          wx.showToast({ title: '网络错误', icon: 'none' });
        }
        reject(err);
      }
    });
  });
}

// 认证相关 API
const auth = {
  // 发送验证码
  sendCode(phone) {
    return request({
      url: '/auth/send-code',
      method: 'POST',
      data: { phone }
    });
  },
  
  // 手机号登录 - 对应后端 POST /api/auth/login
  loginByPhone(phone, code, language) {
    return request({
      url: '/auth/login',
      method: 'POST',
      data: { phone, code, language }
    });
  },
  
  // 微信登录 - 对应后端 POST /api/auth/wechat-login
  loginByWechat(code, userInfo) {
    return request({
      url: '/auth/wechat-login',
      method: 'POST',
      data: { code, userInfo }
    });
  },

  // 刷新 Token
  refreshToken() {
    return request({ url: '/auth/refresh', method: 'POST' });
  }
};

// 用户相关 API
const user = {
  getProfile() {
    return request({ url: '/user/profile' });
  },
  
  updateProfile(data) {
    return request({ url: '/user/profile', method: 'PUT', data });
  },
  
  updateProfileDetail(data) {
    return request({ url: '/user/profile/detail', method: 'PUT', data });
  },
  
  getUserProfile(userId) {
    return request({ url: `/user/${userId}` });
  },

  uploadAvatar(filePath) {
    return new Promise((resolve, reject) => {
      const token = wx.getStorageSync('token');
      wx.uploadFile({
        url: `${BASE_URL}/user/avatar`,
        filePath,
        name: 'avatar',
        header: { 'Authorization': `Bearer ${token}` },
        success(res) {
          const data = JSON.parse(res.data);
          if (data.code === 0) {
            resolve(data);
          } else {
            reject(data);
          }
        },
        fail: reject
      });
    });
  }
};

// 匹配相关 API
const match = {
  getRecommendations(page = 1, limit = 10) {
    return request({ url: '/match/recommendations', data: { page, limit } });
  },
  
  getStatus() {
    return request({ url: '/match/status' });
  },
  
  like(targetUserId) {
    return request({ url: `/match/like/${targetUserId}`, method: 'POST' });
  },
  
  dislike(targetUserId) {
    return request({ url: `/match/dislike/${targetUserId}`, method: 'POST' });
  },
  
  star(targetUserId) {
    return request({ url: `/match/star/${targetUserId}`, method: 'POST' });
  },
  
  getVisitors() {
    return request({ url: '/match/visitors' });
  },

  getStats() {
    return request({ url: '/match/stats' });
  },

  getLikedList() {
    return request({ url: '/match/liked' });
  },

  getStarredList() {
    return request({ url: '/match/starred' });
  }
};

// 聊天相关 API
const chat = {
  getConversations() {
    return request({ url: '/chat/conversations' });
  },
  
  getMessages(matchId, page = 1, limit = 50) {
    return request({ url: `/chat/messages/${matchId}`, data: { page, limit } });
  },
  
  // 发送消息 - 对应后端 POST /api/chat/send/:matchId
  sendMessage(matchId, content, type = 'text') {
    return request({
      url: `/chat/send/${matchId}`,
      method: 'POST',
      data: { content, type }
    });
  },
  
  getUnreadCount() {
    return request({ url: '/chat/unread', silent: true });
  }
};

// 会员相关 API
const member = {
  getPlans() {
    return request({ url: '/member/plans' });
  },
  
  getStatus() {
    return request({ url: '/member/status' });
  },
  
  // 创建订单 - 对应后端 POST /api/member/order
  createOrder(planId) {
    return request({ url: '/member/order', method: 'POST', data: { planId } });
  },

  // 模拟支付（仅开发环境）
  mockPay(orderId) {
    return request({ url: '/member/mock-pay', method: 'POST', data: { orderId } });
  }
};

module.exports = { request, auth, user, match, chat, member };

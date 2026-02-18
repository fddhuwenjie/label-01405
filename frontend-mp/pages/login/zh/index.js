/**
 * 汉语登录页
 * 手机号验证码登录 + 微信授权登录
 */
const app = getApp();
const api = require('../../../utils/api');
const i18n = require('../../../utils/i18n');
const { isValidPhone } = require('../../../utils/util');

Page({
  data: {
    phone: '',
    code: '',
    countdown: 0,
    isAgreed: false,
    loading: false,
    canLogin: false,
    wechatLoading: false
  },

  onLoad() {
    i18n.setLanguage('zh');
  },

  onPhoneInput(e) {
    this.setData({ 
      phone: e.detail.value,
      canLogin: e.detail.value.length === 11 && this.data.code.length === 6
    });
  },

  onCodeInput(e) {
    this.setData({ 
      code: e.detail.value,
      canLogin: this.data.phone.length === 11 && e.detail.value.length === 6
    });
  },

  async sendCode() {
    const { phone, countdown } = this.data;
    if (countdown > 0) return;
    
    if (!isValidPhone(phone)) {
      wx.showToast({ title: i18n.t('login.invalidPhone'), icon: 'none' });
      return;
    }

    try {
      await api.auth.sendCode(phone);
      wx.showToast({ title: i18n.t('login.codeSent'), icon: 'success' });
      
      this.setData({ countdown: 60 });
      const timer = setInterval(() => {
        if (this.data.countdown <= 1) {
          clearInterval(timer);
          this.setData({ countdown: 0 });
        } else {
          this.setData({ countdown: this.data.countdown - 1 });
        }
      }, 1000);
    } catch (err) {
      console.error('发送验证码失败:', err);
    }
  },

  toggleAgreement() {
    this.setData({ isAgreed: !this.data.isAgreed });
  },

  async loginByPhone() {
    const { phone, code, isAgreed, loading } = this.data;
    
    if (loading) return;
    
    if (!isAgreed) {
      wx.showToast({ title: i18n.t('login.agreeFirst'), icon: 'none' });
      return;
    }
    
    if (!isValidPhone(phone)) {
      wx.showToast({ title: i18n.t('login.invalidPhone'), icon: 'none' });
      return;
    }
    
    if (!code || code.length !== 6) {
      wx.showToast({ title: i18n.t('login.invalidCode'), icon: 'none' });
      return;
    }

    this.setData({ loading: true });

    try {
      const res = await api.auth.loginByPhone(phone, code, 'zh');
      app.setLoginState(res.data.token, res.data.userInfo);
      
      if (res.data.isNewUser) {
        wx.redirectTo({ url: '/pages/register/index' });
      } else {
        wx.switchTab({ url: '/pages/home/index' });
      }
    } catch (err) {
      console.error('登录失败:', err);
    } finally {
      this.setData({ loading: false });
    }
  },

  // 微信授权登录
  async loginByWechat() {
    const { isAgreed, wechatLoading } = this.data;
    
    if (wechatLoading) return;
    
    if (!isAgreed) {
      wx.showToast({ title: i18n.t('login.agreeFirst'), icon: 'none' });
      return;
    }

    this.setData({ wechatLoading: true });

    try {
      const config = require('../../../config');
      
      // 开发环境使用模拟登录
      if (config.isDev) {
        await this.mockWechatLogin();
        return;
      }
      
      // 生产环境使用真实微信登录
      await this.realWechatLogin();
    } catch (err) {
      console.error('微信登录失败:', err);
      wx.showToast({ title: err.message || i18n.t('login.loginFailed'), icon: 'none' });
    } finally {
      this.setData({ wechatLoading: false });
    }
  },

  // 模拟微信登录（开发环境）
  async mockWechatLogin() {
    const res = await api.auth.loginByWechat('mock_code_dev', {
      nickName: '测试用户',
      avatarUrl: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400&h=400&fit=crop&crop=face',
      gender: 1
    });
    
    app.setLoginState(res.data.token, res.data.userInfo);
    
    wx.showToast({ title: i18n.t('login.mockLoginSuccess'), icon: 'success' });
    
    setTimeout(() => {
      if (res.data.isNewUser) {
        wx.redirectTo({ url: '/pages/register/index' });
      } else {
        wx.switchTab({ url: '/pages/home/index' });
      }
    }, 1000);
  },

  // 真实微信登录（生产环境）
  async realWechatLogin() {
    // 获取微信登录 code
    const loginRes = await new Promise((resolve, reject) => {
      wx.login({
        success: resolve,
        fail: reject
      });
    });

    if (!loginRes.code) {
      throw new Error('微信登录失败');
    }

    // 获取用户信息（可选，用于头像昵称）
    let userInfo = null;
    try {
      const profileRes = await new Promise((resolve, reject) => {
        wx.getUserProfile({
          desc: '用于完善用户资料',
          success: resolve,
          fail: reject
        });
      });
      userInfo = profileRes.userInfo;
    } catch (e) {
      // 用户拒绝授权，继续登录
    }

    // 调用后端微信登录接口
    const res = await api.auth.loginByWechat(loginRes.code, userInfo);
    app.setLoginState(res.data.token, res.data.userInfo);
    
    if (res.data.isNewUser) {
      wx.redirectTo({ url: '/pages/register/index' });
    } else {
      wx.switchTab({ url: '/pages/home/index' });
    }
  },

  switchToUg() {
    app.switchLanguage('ug');
    wx.redirectTo({ url: '/pages/login/ug/index' });
  },

  viewUserAgreement() {
    wx.showModal({
      title: '用户协议',
      content: '用户协议内容...',
      showCancel: false
    });
  },

  viewPrivacyPolicy() {
    wx.showModal({
      title: '隐私政策',
      content: '隐私政策内容...',
      showCancel: false
    });
  }
});

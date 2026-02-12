/**
 * 爱缘小程序入口
 * 处理全局初始化、语言检测、登录状态管理、自动跳转
 */
const i18n = require('./utils/i18n');

App({
  globalData: {
    userInfo: null,
    token: null,
    language: 'zh',
    isLoggedIn: false
  },

  onLaunch() {
    // 自动检测并初始化语言
    this.globalData.language = i18n.initLanguage();
    // 检查登录状态
    this.checkLoginStatus();
    // 更新 tabBar 语言
    this.updateTabBar(this.globalData.language);
  },

  onShow() {
    // 检查是否需要跳转到登录页
    this.checkAndRedirectToLogin();
  },

  /**
   * 检查登录状态，未登录则跳转到对应语言的登录页
   */
  checkAndRedirectToLogin() {
    const token = wx.getStorageSync('token');
    if (!token) {
      const lang = this.globalData.language || 'zh';
      const pages = getCurrentPages();
      const currentPage = pages[pages.length - 1];
      
      // 如果当前不在登录页，则跳转
      if (currentPage && !currentPage.route.includes('login')) {
        wx.reLaunch({ url: `/pages/login/${lang}/index` });
      }
    }
  },

  /**
   * 切换语言
   * @param {string} lang - 目标语言 'zh' 或 'ug'
   */
  switchLanguage(lang) {
    this.globalData.language = lang;
    wx.setStorageSync('language', lang);
    i18n.setLanguage(lang);
    this.updateTabBar(lang);
  },

  /**
   * 更新 tabBar 语言和主题色
   * @param {string} lang - 当前语言
   */
  updateTabBar(lang) {
    i18n.setLanguage(lang);
    const tabTexts = [
      i18n.t('tabbar.home'),
      i18n.t('tabbar.match'),
      i18n.t('tabbar.chat'),
      i18n.t('tabbar.profile')
    ];
    
    tabTexts.forEach((text, index) => {
      wx.setTabBarItem({ index, text });
    });

    // 更新 tabBar 选中颜色（中文红色，维语蓝色）
    wx.setTabBarStyle({
      selectedColor: lang === 'ug' ? '#3498db' : '#FF5A5F'
    });
  },

  /**
   * 检查登录状态
   */
  checkLoginStatus() {
    const token = wx.getStorageSync('token');
    const userInfo = wx.getStorageSync('userInfo');

    if (token && userInfo) {
      this.globalData.token = token;
      this.globalData.userInfo = userInfo;
      this.globalData.isLoggedIn = true;
      if (userInfo.language) {
        this.globalData.language = userInfo.language;
        i18n.setLanguage(userInfo.language);
      }
    }
  },

  /**
   * 登录成功后保存状态
   * @param {string} token - JWT Token
   * @param {object} userInfo - 用户信息
   */
  setLoginState(token, userInfo) {
    this.globalData.token = token;
    this.globalData.userInfo = userInfo;
    this.globalData.isLoggedIn = true;
    if (userInfo && userInfo.language) {
      this.globalData.language = userInfo.language;
      i18n.setLanguage(userInfo.language);
    }

    wx.setStorageSync('token', token);
    wx.setStorageSync('userInfo', userInfo);
  },

  /**
   * 退出登录
   */
  logout() {
    this.globalData.token = null;
    this.globalData.userInfo = null;
    this.globalData.isLoggedIn = false;

    wx.removeStorageSync('token');
    wx.removeStorageSync('userInfo');

    const lang = this.globalData.language;
    wx.reLaunch({ url: `/pages/login/${lang}/index` });
  },

  /**
   * 获取当前语言文本
   * @param {string} key - 翻译键
   */
  t(key) {
    return i18n.t(key);
  }
});

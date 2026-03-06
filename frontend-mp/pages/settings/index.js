/**
 * 设置页
 * 包含语言切换、隐私设置、跨语言匹配等功能
 */
const app = getApp();
const i18n = require('../../utils/i18n');
const api = require('../../utils/api');

Page({
  data: {
    currentLang: 'zh',
    isRTL: false,
    t: {},
    privacySettings: {
      showOnline: true,
      showDistance: true,
      showVisitors: true
    },
    // 跨语言匹配开关
    crossLanguageMatch: true
  },

  onLoad() {
    this.initLanguage();
    this.loadPrivacySettings();
    this.loadCrossLanguageSetting();
  },

  /**
   * 初始化语言设置
   */
  initLanguage() {
    const lang = app.globalData.language || 'zh';
    i18n.setLanguage(lang);
    
    this.setData({
      currentLang: lang,
      isRTL: lang === 'ug',
      t: {
        title: i18n.t('settings.title'),
        language: i18n.t('settings.language'),
        chinese: i18n.t('settings.chinese'),
        uyghur: i18n.t('settings.uyghur'),
        privacy: i18n.t('settings.privacy'),
        showOnline: i18n.t('settings.showOnline'),
        showDistance: i18n.t('settings.showDistance'),
        showVisitors: i18n.t('settings.showVisitors'),
        matchSettings: i18n.t('settings.matchSettings'),
        crossLanguageMatch: i18n.t('settings.crossLanguageMatch'),
        crossLanguageMatchDesc: i18n.t('settings.crossLanguageMatchDesc'),
        notification: i18n.t('settings.notification'),
        about: i18n.t('settings.about'),
        feedback: i18n.t('settings.feedback'),
        clearCache: i18n.t('settings.clearCache')
      }
    });

    wx.setNavigationBarTitle({ title: i18n.t('settings.title') });
    wx.setNavigationBarColor({
      frontColor: '#ffffff',
      backgroundColor: lang === 'ug' ? '#3498db' : '#e74c3c'
    });
  },

  /**
   * 加载隐私设置
   */
  loadPrivacySettings() {
    const settings = wx.getStorageSync('privacySettings');
    if (settings) {
      this.setData({ privacySettings: settings });
    }
  },

  /**
   * 加载跨语言匹配设置
   */
  loadCrossLanguageSetting() {
    const crossLang = wx.getStorageSync('crossLanguageMatch');
    // 默认开启跨语言匹配
    this.setData({ crossLanguageMatch: crossLang !== false });
  },

  /**
   * 切换语言
   */
  switchLanguage(e) {
    const lang = e.currentTarget.dataset.lang;
    console.log('switchLanguage called, lang:', lang, 'currentLang:', this.data.currentLang);
    
    if (!lang) {
      console.log('lang is undefined');
      return;
    }
    
    if (lang === this.data.currentLang) {
      console.log('same language, skip');
      return;
    }
    
    const that = this;
    wx.showModal({
      title: i18n.t('settings.switchLangTitle'),
      content: lang === 'ug' ? i18n.t('settings.switchToUg') : i18n.t('settings.switchToZh'),
      confirmText: i18n.t('common.confirm'),
      cancelText: i18n.t('common.cancel'),
      success: function(res) {
        console.log('modal result:', res);
        if (res.confirm) {
          // 保存语言设置
          app.globalData.language = lang;
          wx.setStorageSync('language', lang);
          
          i18n.setLanguage(lang);
          wx.showToast({
            title: i18n.t('settings.langSwitched'),
            icon: 'success'
          });

          setTimeout(function() {
            wx.reLaunch({ url: '/pages/home/index' });
          }, 1000);
        }
      }
    });
  },

  /**
   * 切换隐私设置
   */
  togglePrivacy(e) {
    const key = e.currentTarget.dataset.key;
    const newSettings = { ...this.data.privacySettings };
    newSettings[key] = !newSettings[key];
    
    this.setData({ privacySettings: newSettings });
    wx.setStorageSync('privacySettings', newSettings);
    
    wx.showToast({
      title: i18n.t('settings.saved'),
      icon: 'success'
    });
  },

  /**
   * switch 组件的 change 事件
   */
  onPrivacyChange(e) {
    const key = e.currentTarget.dataset.key;
    const value = e.detail.value;
    const newSettings = { ...this.data.privacySettings };
    newSettings[key] = value;
    
    this.setData({ privacySettings: newSettings });
    wx.setStorageSync('privacySettings', newSettings);
  },

  /**
   * 切换跨语言匹配
   * 开启后可以匹配不同语言的用户
   */
  onCrossLanguageChange(e) {
    const value = e.detail.value;
    this.setData({ crossLanguageMatch: value });
    wx.setStorageSync('crossLanguageMatch', value);
    
    // 同步到服务器（可选）
    api.user.updateProfile({ cross_language_match: value }).catch(() => {});
    
    wx.showToast({
      title: i18n.t('settings.saved'),
      icon: 'success'
    });
  },

  /**
   * 消息通知设置
   */
  openNotification() {
    wx.openSetting();
  },

  /**
   * 关于我们
   */
  openAbout() {
    wx.showModal({
      title: this.data.t.about,
      content: i18n.t('settings.aboutContent'),
      showCancel: false,
      confirmText: i18n.t('common.confirm')
    });
  },

  /**
   * 意见反馈
   */
  openFeedback() {
    wx.showModal({
      title: this.data.t.feedback,
      content: i18n.t('settings.feedbackContent'),
      showCancel: false,
      confirmText: i18n.t('common.confirm')
    });
  },

  /**
   * 清除缓存
   * 保留登录信息和语言设置
   */
  clearCache() {
    wx.showModal({
      title: i18n.t('common.confirm'),
      content: i18n.t('settings.clearConfirm'),
      confirmText: i18n.t('common.confirm'),
      cancelText: i18n.t('common.cancel'),
      success: (res) => {
        if (res.confirm) {
          // 保留登录信息和语言设置
          const token = wx.getStorageSync('token');
          const userInfo = wx.getStorageSync('userInfo');
          const language = wx.getStorageSync('language');
          
          wx.clearStorageSync();
          
          // 恢复登录信息
          if (token) wx.setStorageSync('token', token);
          if (userInfo) wx.setStorageSync('userInfo', userInfo);
          if (language) wx.setStorageSync('language', language);
          
          wx.showToast({
            title: i18n.t('settings.clearSuccess'),
            icon: 'success'
          });
        }
      }
    });
  }
});

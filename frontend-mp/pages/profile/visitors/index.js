/**
 * 访客列表
 */
const app = getApp();
const api = require('../../../utils/api');
const i18n = require('../../../utils/i18n');

Page({
  data: {
    users: [],
    loading: false,
    isRTL: false,
    isVip: false,
    t: {}
  },

  onLoad() {
    this.initLanguage();
    this.loadData();
  },

  initLanguage() {
    const lang = app.globalData.language || wx.getStorageSync('language') || 'zh';
    const isRTL = lang === 'ug';
    i18n.setLanguage(lang);
    
    this.setData({
      isRTL: isRTL,
      t: {
        title: i18n.t('profile.visitorsTitle'),
        empty: i18n.t('profile.visitorsEmpty'),
        loading: i18n.t('common.loading'),
        age: i18n.t('profile.age'),
        justNow: i18n.t('profile.visitorsJustNow'),
        hourAgo: i18n.t('profile.visitorsHourAgo'),
        vipTip: i18n.t('profile.visitorsVipTip'),
        upgradeVip: i18n.t('profile.visitorsUpgradeVip')
      }
    });

    wx.setNavigationBarTitle({ title: this.data.t.title });
    wx.setNavigationBarColor({
      frontColor: '#ffffff',
      backgroundColor: isRTL ? '#3498db' : '#e74c3c'
    });
  },

  async loadData() {
    this.setData({ loading: true });
    try {
      const res = await api.match.getVisitors();
      this.setData({ 
        users: res.data?.list || [],
        isVip: res.data?.isVip || false
      });
    } catch (err) {
      console.error('加载访客失败:', err);
    } finally {
      this.setData({ loading: false });
    }
  },

  viewUser(e) {
    const user = e.currentTarget.dataset.user;
    
    // 非VIP用户点击模糊用户时提示升级
    if (user.isBlurred) {
      wx.showModal({
        title: this.data.t.vipTip,
        confirmText: this.data.t.upgradeVip,
        cancelText: i18n.t('common.cancel'),
        success: (res) => {
          if (res.confirm) {
            wx.navigateTo({ url: '/pages/member/index' });
          }
        }
      });
      return;
    }
    
    wx.navigateTo({
      url: `/pages/chat/detail/index?matchId=${user.id}&nickname=${encodeURIComponent(user.nickname)}&avatar=${encodeURIComponent(user.avatar)}`
    });
  },

  goVip() {
    wx.navigateTo({ url: '/pages/member/index' });
  }
});

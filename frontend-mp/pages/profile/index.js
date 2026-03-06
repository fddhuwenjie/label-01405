/**
 * 个人中心页
 */
const app = getApp();
const api = require('../../utils/api');
const i18n = require('../../utils/i18n');

Page({
  data: {
    userInfo: null,
    loading: false,
    likedCount: 0,
    starredCount: 0,
    visitorsCount: 0,
    isRTL: false,
    t: {}
  },

  onLoad() {
    this.initLanguage();
  },

  onShow() {
    this.initLanguage();
    this.loadProfile();
    this.loadStats();
  },

  initLanguage() {
    const lang = app.globalData.language || wx.getStorageSync('language') || 'zh';
    const isRTL = lang === 'ug';
    i18n.setLanguage(lang);
    
    this.setData({
      isRTL: isRTL,
      t: {
        title: i18n.t('profile.title'),
        noNickname: i18n.t('profile.noNickname'),
        age: i18n.t('profile.age'),
        edit: i18n.t('profile.edit'),
        vip: i18n.t('profile.vip'),
        joinVip: i18n.t('profile.joinVip'),
        liked: i18n.t('profile.liked'),
        starred: i18n.t('profile.starred'),
        visitors: i18n.t('profile.visitors'),
        starredList: i18n.t('profile.starredList'),
        memberCenter: i18n.t('profile.member'),
        settings: i18n.t('profile.settings'),
        logout: i18n.t('profile.logout'),
        logoutConfirm: i18n.t('profile.logoutConfirm'),
        confirm: i18n.t('profile.confirm')
      }
    });

    wx.setNavigationBarTitle({ title: this.data.t.title });
    wx.setNavigationBarColor({
      frontColor: '#ffffff',
      backgroundColor: isRTL ? '#3498db' : '#e74c3c'
    });
  },

  async loadProfile() {
    this.setData({ loading: true });

    try {
      const res = await api.user.getProfile();
      this.setData({ userInfo: res.data });
    } catch (err) {
      console.error('加载用户信息失败:', err);
    } finally {
      this.setData({ loading: false });
    }
  },

  async loadStats() {
    try {
      const res = await api.match.getStats();
      this.setData({
        likedCount: res.data?.likedCount || 0,
        starredCount: res.data?.starredCount || 0,
        visitorsCount: res.data?.visitorsCount || 0
      });
    } catch (err) {
      // 使用模拟数据（与列表数量一致）
      this.setData({
        likedCount: 2,
        starredCount: 1,
        visitorsCount: 2
      });
    }
  },

  goEdit() {
    wx.navigateTo({ url: '/pages/profile/edit/index' });
  },

  goMember() {
    wx.navigateTo({ url: '/pages/member/index' });
  },

  goSettings() {
    wx.navigateTo({ url: '/pages/settings/index' });
  },

  goLikedList() {
    wx.navigateTo({ url: '/pages/profile/liked/index' });
  },

  goStarredList() {
    wx.navigateTo({ url: '/pages/profile/starred/index' });
  },

  goVisitors() {
    wx.navigateTo({ url: '/pages/profile/visitors/index' });
  },

  logout() {
    const t = this.data.t;
    wx.showModal({
      title: t.confirm,
      content: t.logoutConfirm,
      success: (res) => {
        if (res.confirm) {
          app.logout();
        }
      }
    });
  }
});

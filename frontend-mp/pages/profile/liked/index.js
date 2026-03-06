/**
 * 我喜欢的列表
 */
const app = getApp();
const api = require('../../../utils/api');
const i18n = require('../../../utils/i18n');

Page({
  data: {
    users: [],
    loading: false,
    isRTL: false,
    t: {}
  },

  onLoad() {
    this.initLanguage();
  },

  onShow() {
    this.loadData();
  },

  initLanguage() {
    const lang = app.globalData.language || wx.getStorageSync('language') || 'zh';
    const isRTL = lang === 'ug';
    i18n.setLanguage(lang);
    
    this.setData({
      isRTL: isRTL,
      t: {
        title: i18n.t('profile.liked'),
        chat: i18n.t('profile.likedChat'),
        waiting: i18n.t('profile.likedWaiting'),
        empty: i18n.t('profile.likedEmpty'),
        loading: i18n.t('common.loading'),
        age: i18n.t('profile.age')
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
      const res = await api.match.getLikedList();
      this.setData({ users: res.data?.list || [] });
    } catch (err) {
      console.error('加载失败:', err);
      this.setData({ users: [] });
    } finally {
      this.setData({ loading: false });
    }
  },

  goChat(e) {
    const user = e.currentTarget.dataset.user;
    wx.navigateTo({
      url: `/pages/chat/detail/index?matchId=${user.id}&nickname=${encodeURIComponent(user.nickname)}&avatar=${encodeURIComponent(user.avatar)}`
    });
  }
});

/**
 * 我喜欢的列表
 */
const app = getApp();
const api = require('../../../utils/api');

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
    
    this.setData({
      isRTL: isRTL,
      t: {
        title: isRTL ? 'ياقتۇرغانلىرىم' : '我喜欢的',
        chat: isRTL ? 'پاراڭ' : '聊天',
        waiting: isRTL ? 'ساقلاۋاتىدۇ' : '等待回应',
        empty: isRTL ? 'ياقتۇرغان كىشى يوق' : '还没有喜欢的人',
        loading: isRTL ? 'يۈكلىنىۋاتىدۇ...' : '加载中...',
        age: isRTL ? ' ياش' : '岁'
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

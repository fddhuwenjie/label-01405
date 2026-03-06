/**
 * 标星收藏列表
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
    this.loadData();
  },

  initLanguage() {
    const lang = app.globalData.language || wx.getStorageSync('language') || 'zh';
    const isRTL = lang === 'ug';
    i18n.setLanguage(lang);
    
    this.setData({
      isRTL: isRTL,
      t: {
        title: i18n.t('profile.starredList'),
        chat: i18n.t('profile.starredChat'),
        empty: i18n.t('profile.starredEmpty'),
        loading: i18n.t('common.loading'),
        age: i18n.t('profile.age'),
        confirm: i18n.t('profile.confirm'),
        cancelStar: i18n.t('profile.cancelStarSuffix'),
        cancelStarPrefix: i18n.t('profile.cancelStarPrefix'),
        canceled: i18n.t('profile.cancelStarDone')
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
      const res = await api.match.getStarredList();
      this.setData({ users: res.data?.list || [] });
    } catch (err) {
      // 模拟数据
      this.setData({
        users: [
          { id: '103', nickname: '小红', avatar: 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=400&h=400&fit=crop&crop=face', profiles: { birth_year: 1999, city: '上海' } }
        ]
      });
    } finally {
      this.setData({ loading: false });
    }
  },

  viewUser(e) {
    const user = e.currentTarget.dataset.user;
    wx.navigateTo({
      url: `/pages/chat/detail/index?matchId=${user.id}&nickname=${encodeURIComponent(user.nickname)}&avatar=${encodeURIComponent(user.avatar)}`
    });
  },

  removeStar(e) {
    const user = e.currentTarget.dataset.user;
    const t = this.data.t;
    const content = this.data.isRTL 
      ? `${user.nickname} ${t.cancelStar}`
      : `${t.cancelStarPrefix}${user.nickname} ${t.cancelStar}`;
    
    wx.showModal({
      title: t.confirm,
      content: content,
      success: (res) => {
        if (res.confirm) {
          const users = this.data.users.filter(u => u.id !== user.id);
          this.setData({ users });
          wx.showToast({ title: t.canceled, icon: 'success' });
        }
      }
    });
  }
});

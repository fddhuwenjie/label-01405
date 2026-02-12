/**
 * 访客列表
 */
const app = getApp();
const api = require('../../../utils/api');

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
    
    this.setData({
      isRTL: isRTL,
      t: {
        title: isRTL ? 'زىيارەتچىلەر' : '访客记录',
        empty: isRTL ? 'زىيارەتچى يوق' : '还没有访客',
        loading: isRTL ? 'يۈكلىنىۋاتىدۇ...' : '加载中...',
        age: isRTL ? ' ياش' : '岁',
        justNow: isRTL ? 'ھازىر' : '刚刚',
        hourAgo: isRTL ? 'سائەت ئىلگىرى' : '小时前',
        vipTip: isRTL ? 'VIP گە يۈكسىلىپ تولۇق ئۇچۇرنى كۆرۈڭ' : '升级VIP查看完整访客信息',
        upgradeVip: isRTL ? 'VIP گە يۈكسىلىش' : '升级VIP'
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
        cancelText: this.data.isRTL ? 'بىكار' : '取消',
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

/**
 * 个人中心页
 */
const app = getApp();
const api = require('../../utils/api');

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
    
    this.setData({
      isRTL: isRTL,
      t: {
        title: isRTL ? 'مېنىڭ' : '我的',
        noNickname: isRTL ? 'تەخەللۇس يوق' : '未设置昵称',
        age: isRTL ? ' ياش' : '岁',
        edit: isRTL ? 'تەھرىرلەش' : '编辑',
        vip: isRTL ? 'VIP ئەزا' : 'VIP会员',
        joinVip: isRTL ? 'ئەزا بولۇپ كۆپ ئىمتىيازغا ئېرىشىڭ' : '开通会员享更多特权',
        liked: isRTL ? 'ياقتۇرغانلىرىم' : '我喜欢的',
        starred: isRTL ? 'يۇلتۇز' : '标星',
        visitors: isRTL ? 'زىيارەتچىلەر' : '访客',
        starredList: isRTL ? 'يۇلتۇز قويغانلار' : '标星收藏',
        memberCenter: isRTL ? 'ئەزالىق مەركىزى' : '会员中心',
        settings: isRTL ? 'تەڭشەك' : '设置',
        logout: isRTL ? 'چېكىنىش' : '退出登录',
        logoutConfirm: isRTL ? 'چېكىنەمسىز؟' : '确定要退出登录吗？',
        confirm: isRTL ? 'جەزملەش' : '提示'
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

/**
 * 首页 - 发现用户
 * 包含推荐、附近、新人三个标签页
 */
const app = getApp();
const api = require('../../utils/api');
const i18n = require('../../utils/i18n');

Page({
  data: {
    tabs: ['推荐', '附近', '新人'],
    activeTab: 0,
    users: [],
    loading: false,
    refreshing: false,
    isRTL: false,
    t: {}
  },

  onLoad() {
    this.initLanguage();
    this.loadUsers();
  },

  onShow() {
    this.initLanguage();
    // 更新 tabBar
    app.updateTabBar(app.globalData.language);
  },

  /**
   * 初始化语言设置
   * 根据当前语言设置页面标题、导航栏颜色和标签文字
   */
  initLanguage() {
    const lang = app.globalData.language || wx.getStorageSync('language') || 'zh';
    const isRTL = lang === 'ug';
    
    i18n.setLanguage(lang);
    
    this.setData({
      isRTL: isRTL,
      tabs: [i18n.t('home.recommend'), i18n.t('home.nearby'), i18n.t('home.new')],
      t: {
        newBadge: i18n.t('home.new'),
        noData: i18n.t('home.noData'),
        loading: i18n.t('common.loading'),
        age: i18n.t('home.age')
      }
    });

    wx.setNavigationBarTitle({ title: i18n.t('home.title') });
    wx.setNavigationBarColor({
      frontColor: '#ffffff',
      backgroundColor: isRTL ? '#3498db' : '#e74c3c'
    });
  },

  /**
   * 切换语言
   * 点击右上角语言按钮时触发
   */
  switchLanguage() {
    const currentLang = app.globalData.language || 'zh';
    const newLang = currentLang === 'zh' ? 'ug' : 'zh';
    
    wx.showModal({
      title: i18n.t('settings.switchLangTitle'),
      content: newLang === 'ug' ? i18n.t('settings.switchToUg') : i18n.t('settings.switchToZh'),
      confirmText: i18n.t('common.confirm'),
      cancelText: i18n.t('common.cancel'),
      success: (res) => {
        if (res.confirm) {
          app.globalData.language = newLang;
          wx.setStorageSync('language', newLang);
          
          // 切换后用新语言显示提示
          i18n.setLanguage(newLang);
          wx.showToast({
            title: i18n.t('settings.langSwitched'),
            icon: 'success'
          });

          setTimeout(() => {
            wx.reLaunch({ url: '/pages/home/index' });
          }, 1000);
        }
      }
    });
  },

  /**
   * 切换标签页
   */
  switchTab(e) {
    const index = parseInt(e.currentTarget.dataset.index);
    if (index === this.data.activeTab) return;
    
    this.setData({ activeTab: index, users: [] });
    this.loadUsers();
  },

  /**
   * 加载用户列表
   * 根据当前标签页类型获取推荐/附近/新人用户
   */
  async loadUsers() {
    if (this.data.loading) return;
    this.setData({ loading: true });

    const types = ['recommend', 'nearby', 'new'];
    const type = types[this.data.activeTab];

    try {
      const res = await api.match.getRecommendations(1, 10, type);
      this.setData({ users: res.data?.list || [] });
    } catch (err) {
      console.error('加载失败:', err);
      this.setData({ users: [] });
    } finally {
      this.setData({ loading: false, refreshing: false });
    }
  },

  /**
   * 下拉刷新
   */
  onRefresh() {
    this.setData({ refreshing: true });
    this.loadUsers();
  },

  /**
   * 查看用户详情
   */
  viewUser(e) {
    const user = e.currentTarget.dataset.user;
    // 直接在匹配页查看
    wx.switchTab({ url: '/pages/match/index' });
  }
});

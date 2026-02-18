/**
 * 会员中心页
 * 展示会员套餐、会员特权、支付功能
 */
const app = getApp();
const api = require('../../utils/api');
const i18n = require('../../utils/i18n');

Page({
  data: {
    plans: [],
    selectedPlan: 'monthly',
    isVip: false,
    expiresAt: '',
    loading: false,
    isRTL: false,
    t: {},
    // 会员特权列表
    benefits: []
  },

  onLoad() {
    this.initLanguage();
    this.loadData();
  },

  onShow() {
    // 每次显示时刷新会员状态
    this.loadMemberStatus();
  },

  /**
   * 初始化语言设置
   */
  initLanguage() {
    const lang = app.globalData.language || wx.getStorageSync('language') || 'zh';
    i18n.setLanguage(lang);
    const isRTL = lang === 'ug';
    
    this.setData({
      isRTL,
      t: {
        title: i18n.t('member.title'),
        currentLevel: i18n.t('member.currentLevel'),
        benefits: i18n.t('member.benefits'),
        unlimitedMatch: i18n.t('member.unlimitedMatch'),
        viewVisitors: i18n.t('member.viewVisitors'),
        priorityShow: i18n.t('member.priorityShow'),
        monthly: i18n.t('member.monthly'),
        quarterly: i18n.t('member.quarterly'),
        yearly: i18n.t('member.yearly'),
        subscribe: i18n.t('member.subscribe'),
        renew: i18n.t('common.renew'),
        vip: i18n.t('profile.vip'),
        free: i18n.t('profile.free'),
        selectPlan: i18n.t('member.selectPlan'),
        bestValue: i18n.t('member.bestValue'),
        days: i18n.t('common.days'),
        processing: i18n.t('common.processing'),
        noAutoRenew: i18n.t('common.noAutoRenew'),
        expiresAt: isRTL ? 'ۋاقتى:' : '到期时间:'
      },
      benefits: [
        { icon: '💕', text: i18n.t('member.unlimitedMatch'), desc: isRTL ? 'چەكسىز ماسلاشتۇرۇش' : '每日无限次匹配机会' },
        { icon: '👀', text: i18n.t('member.viewVisitors'), desc: isRTL ? 'زىيارەتچىلەرنى كۆرۈش' : '查看完整访客信息' },
        { icon: '⭐', text: i18n.t('member.priorityShow'), desc: isRTL ? 'ئالدىنقى قاتاردا كۆرسىتىش' : '推荐列表优先展示' },
        { icon: '💬', text: isRTL ? 'چەكسىز ئۇچۇر' : '无限消息', desc: isRTL ? 'چەكسىز ئۇچۇر ئەۋەتىش' : '不限制消息发送数量' },
        { icon: '🎁', text: isRTL ? 'ئالاھىدە بەلگە' : '专属标识', desc: isRTL ? 'VIP ئالاھىدە بەلگىسى' : 'VIP专属身份标识' }
      ]
    });

    wx.setNavigationBarTitle({ title: i18n.t('member.title') });
    wx.setNavigationBarColor({
      frontColor: '#ffffff',
      backgroundColor: lang === 'ug' ? '#3498db' : '#e74c3c'
    });
  },

  /**
   * 加载套餐和会员状态
   */
  async loadData() {
    try {
      const [plansRes, statusRes] = await Promise.all([
        api.member.getPlans(),
        api.member.getStatus()
      ]);

      // 格式化到期时间
      let expiresAt = '';
      if (statusRes.data.expiresAt) {
        const date = new Date(statusRes.data.expiresAt);
        expiresAt = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      }

      this.setData({
        plans: plansRes.data || [],
        isVip: statusRes.data.isVip,
        expiresAt
      });
    } catch (err) {
      console.error('加载数据失败:', err);
      wx.showToast({ title: i18n.t('member.loadFailed'), icon: 'none' });
    }
  },

  /**
   * 刷新会员状态
   */
  async loadMemberStatus() {
    try {
      const res = await api.member.getStatus();
      let expiresAt = '';
      if (res.data.expiresAt) {
        const date = new Date(res.data.expiresAt);
        expiresAt = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
      }
      this.setData({
        isVip: res.data.isVip,
        expiresAt
      });
    } catch (err) {
      console.error('刷新会员状态失败:', err);
    }
  },

  /**
   * 选择套餐
   */
  selectPlan(e) {
    const planId = e.currentTarget.dataset.id;
    this.setData({ selectedPlan: planId });
  },

  /**
   * 开通会员
   * 支持真实微信支付和模拟支付
   */
  async subscribe() {
    if (this.data.loading) return;
    
    // 检查是否选择了套餐
    if (!this.data.selectedPlan) {
      wx.showToast({ title: i18n.t('member.selectPlanTip'), icon: 'none' });
      return;
    }
    
    // 检查套餐列表是否加载
    if (!this.data.plans || this.data.plans.length === 0) {
      wx.showToast({ title: i18n.t('member.planLoadFailed'), icon: 'none' });
      this.loadData();
      return;
    }
    
    this.setData({ loading: true });

    try {
      const res = await api.member.createOrder(this.data.selectedPlan);
      const { orderId, paymentParams, isRealPay } = res.data;

      if (isRealPay) {
        // 真实微信支付
        wx.requestPayment({
          ...paymentParams,
          success: () => {
            wx.showToast({ title: i18n.t('member.paySuccess'), icon: 'success' });
            this.loadMemberStatus();
          },
          fail: (err) => {
            if (err.errMsg !== 'requestPayment:fail cancel') {
              wx.showToast({ title: i18n.t('member.payFailed'), icon: 'none' });
            }
          }
        });
      } else {
        // 模拟支付（开发环境）
        this.showMockPayDialog(orderId);
      }
    } catch (err) {
      console.error('创建订单失败:', err);
      wx.showToast({ title: i18n.t('member.orderFailed'), icon: 'none' });
    } finally {
      this.setData({ loading: false });
    }
  },

  /**
   * 显示模拟支付对话框（开发环境）
   */
  showMockPayDialog(orderId) {
    const that = this;
    wx.showModal({
      title: i18n.t('member.mockPayTitle'),
      content: i18n.t('member.mockPayContent'),
      confirmText: i18n.t('member.mockPayConfirm'),
      cancelText: i18n.t('common.cancel'),
      success: async function(res) {
        if (res.confirm) {
          try {
            await api.member.mockPay(orderId);
            wx.showToast({ title: i18n.t('member.paySuccess'), icon: 'success' });
            that.loadMemberStatus();
            
            // 更新全局用户信息
            const userInfo = app.globalData.userInfo || {};
            userInfo.member_level = 'vip';
            app.globalData.userInfo = userInfo;
            wx.setStorageSync('userInfo', userInfo);
          } catch (err) {
            wx.showToast({ title: i18n.t('member.payFailed'), icon: 'none' });
          }
        }
      }
    });
  }
});

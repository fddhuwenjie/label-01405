/**
 * 消息列表页
 */
const app = getApp();
const api = require('../../../utils/api');
const i18n = require('../../../utils/i18n');

Page({
  data: {
    conversations: [],
    loading: false,
    isRTL: false,
    t: {}
  },

  onLoad() {
    this.initLanguage();
  },

  onShow() {
    this.initLanguage();
    this.loadConversations();
  },

  initLanguage() {
    const lang = app.globalData.language || wx.getStorageSync('language') || 'zh';
    const isRTL = lang === 'ug';
    i18n.setLanguage(lang);
    
    this.setData({
      isRTL: isRTL,
      t: {
        title: i18n.t('chat.title'),
        empty: i18n.t('chat.noConversation'),
        emptyDesc: i18n.t('chat.emptyDesc'),
        loading: i18n.t('common.loading'),
        justNow: i18n.t('chat.justNow'),
        minAgo: i18n.t('chat.minAgo'),
        hourAgo: i18n.t('chat.hourAgo'),
        mock: i18n.t('chat.mock')
      }
    });

    wx.setNavigationBarTitle({ title: this.data.t.title });
    wx.setNavigationBarColor({
      frontColor: '#ffffff',
      backgroundColor: isRTL ? '#3498db' : '#e74c3c'
    });
  },

  async loadConversations() {
    this.setData({ loading: true });

    try {
      const res = await api.chat.getConversations();
      let realList = (res.data || []).map(item => ({
        ...item,
        timeText: this.formatTime(item.lastTime),
        isMock: false  // 真实数据标识
      }));
      
      // 模拟数据放在前面
      const mockList = this.getMockConversations();
      const list = [...mockList, ...realList];
      
      this.setData({ conversations: list });
    } catch (err) {
      console.error('加载会话失败:', err);
      // 只显示模拟数据
      this.setData({ conversations: this.getMockConversations() });
    } finally {
      this.setData({ loading: false });
    }
  },

  // 模拟会话数据（带标识）
  getMockConversations() {
    const isRTL = this.data.isRTL;
    return [
      {
        id: 'mock_1',
        matchId: 'mock_1',
        isMock: true,  // 模拟数据标识
        user: {
          id: 'mock_user_1',
          nickname: isRTL ? 'كىچىك گۈزەل' : '小美',
          avatar: 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=400&h=400&fit=crop&crop=face'
        },
        lastMessage: isRTL ? 'ياخشىمۇسىز، تونۇشقىنىمدىن خۇشال 😊' : '你好，很高兴认识你 😊',
        lastTime: new Date(Date.now() - 5 * 60000).toISOString(),
        timeText: this.formatTime(new Date(Date.now() - 5 * 60000).toISOString()),
        unreadCount: 2
      },
      {
        id: 'mock_2',
        matchId: 'mock_2',
        isMock: true,
        user: {
          id: 'mock_user_2',
          nickname: isRTL ? 'ئايگۈل' : '阿依古丽',
          avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&h=400&fit=crop&crop=face'
        },
        lastMessage: isRTL ? 'بۈگۈن ھاۋا ناھايىتى ياخشى 🌸' : '今天天气真好呀 🌸',
        lastTime: new Date(Date.now() - 2 * 3600000).toISOString(),
        timeText: this.formatTime(new Date(Date.now() - 2 * 3600000).toISOString()),
        unreadCount: 0
      }
    ];
  },

  formatTime(timeStr) {
    if (!timeStr) return '';
    const date = new Date(timeStr);
    const now = new Date();
    const diff = now - date;
    const t = this.data.t;
    
    if (diff < 60000) return t.justNow || '刚刚';
    if (diff < 3600000) return Math.floor(diff / 60000) + (t.minAgo || '分钟前');
    if (diff < 86400000) return Math.floor(diff / 3600000) + (t.hourAgo || '小时前');
    return (date.getMonth() + 1) + '/' + date.getDate();
  },

  enterChat(e) {
    const item = e.currentTarget.dataset.item;
    
    // 标记为已读
    if (item.unreadCount > 0) {
      const conversations = this.data.conversations.map(c => {
        if (c.id === item.id) {
          return { ...c, unreadCount: 0 };
        }
        return c;
      });
      this.setData({ conversations });
    }
    
    // 传递 isMock 参数
    wx.navigateTo({
      url: `/pages/chat/detail/index?matchId=${item.matchId}&nickname=${encodeURIComponent(item.user.nickname)}&avatar=${encodeURIComponent(item.user.avatar)}&isMock=${item.isMock ? '1' : '0'}`
    });
  }
});

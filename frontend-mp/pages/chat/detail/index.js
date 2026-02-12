/**
 * 聊天详情页
 * 支持消息收发、自动轮询刷新
 */
const app = getApp();
const api = require('../../../utils/api');

Page({
  data: {
    matchId: '',
    partnerAvatar: '',
    myAvatar: '',
    visitorId: '',
    messages: [],
    inputValue: '',
    toView: '',
    isRTL: false,
    t: {}
  },

  // 轮询定时器
  pollTimer: null,
  // 轮询间隔（毫秒）
  pollInterval: 3000,

  onLoad: function(options) {
    this.initLanguage();
    
    var matchId = options.matchId || '';
    var partnerAvatar = '';
    var nickname = '';
    
    try {
      partnerAvatar = decodeURIComponent(options.avatar || '');
      nickname = decodeURIComponent(options.nickname || '');
    } catch (e) {
      partnerAvatar = options.avatar || '';
      nickname = options.nickname || '';
    }

    var userInfo = app.globalData.userInfo || wx.getStorageSync('userInfo') || {};

    this.setData({
      matchId: matchId,
      partnerAvatar: partnerAvatar,
      myAvatar: userInfo.avatar || '',
      visitorId: userInfo.id || '1'
    });

    wx.setNavigationBarTitle({ title: nickname || this.data.t.chat });
    this.loadMessages();
  },

  onShow: function() {
    // 页面显示时开始轮询
    this.startPolling();
  },

  onHide: function() {
    // 页面隐藏时停止轮询
    this.stopPolling();
  },

  onUnload: function() {
    // 页面卸载时停止轮询
    this.stopPolling();
  },

  /**
   * 初始化语言设置
   */
  initLanguage: function() {
    var lang = app.globalData.language || wx.getStorageSync('language') || 'zh';
    var isRTL = lang === 'ug';
    
    this.setData({
      isRTL: isRTL,
      t: {
        chat: isRTL ? 'پاراڭ' : '聊天',
        placeholder: isRTL ? 'ئۇچۇر يېزىڭ...' : '输入消息...',
        send: isRTL ? 'يوللاش' : '发送'
      }
    });

    wx.setNavigationBarColor({
      frontColor: '#ffffff',
      backgroundColor: isRTL ? '#3498db' : '#e74c3c'
    });
  },

  /**
   * 加载消息列表
   */
  loadMessages: function() {
    var that = this;
    api.chat.getMessages(this.data.matchId).then(function(res) {
      var list = res.data && res.data.list ? res.data.list : [];
      that.setData({ messages: list });
      that.scrollToBottom();
    }).catch(function(err) {
      console.log('加载消息失败:', err);
    });
  },

  /**
   * 开始消息轮询
   * 每隔一定时间自动刷新消息
   */
  startPolling: function() {
    var that = this;
    // 先停止已有的轮询
    this.stopPolling();
    
    // 开始新的轮询
    this.pollTimer = setInterval(function() {
      that.pollMessages();
    }, this.pollInterval);
  },

  /**
   * 停止消息轮询
   */
  stopPolling: function() {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  },

  /**
   * 轮询获取新消息
   */
  pollMessages: function() {
    var that = this;
    api.chat.getMessages(this.data.matchId).then(function(res) {
      var list = res.data && res.data.list ? res.data.list : [];
      // 只有消息数量变化时才更新
      if (list.length !== that.data.messages.length) {
        that.setData({ messages: list });
        that.scrollToBottom();
      }
    }).catch(function(err) {
      // 静默失败，不影响用户体验
    });
  },

  /**
   * 输入框内容变化
   */
  onInput: function(e) {
    this.setData({ inputValue: e.detail.value });
  },

  /**
   * 发送消息
   */
  sendMessage: function() {
    var that = this;
    var text = this.data.inputValue;
    if (!text || !text.trim()) return;

    // 先在本地显示消息（乐观更新）
    var newMsg = {
      id: String(Date.now()),
      senderId: this.data.visitorId,
      content: text,
      type: 'text'
    };

    var messages = this.data.messages.concat([newMsg]);
    this.setData({ messages: messages, inputValue: '' });
    this.scrollToBottom();

    // 发送到服务器
    api.chat.sendMessage(this.data.matchId, text).then(function(res) {
      // 发送成功，可以更新消息ID
    }).catch(function(err) {
      console.log('发送失败:', err);
      wx.showToast({ 
        title: that.data.isRTL ? 'ئەۋەتىش مەغلۇپ' : '发送失败', 
        icon: 'none' 
      });
    });
  },

  /**
   * 滚动到底部
   */
  scrollToBottom: function() {
    var that = this;
    setTimeout(function() {
      that.setData({ toView: 'bottom' });
    }, 100);
  }
});

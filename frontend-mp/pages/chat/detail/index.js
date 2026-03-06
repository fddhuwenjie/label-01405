/**
 * 聊天详情页
 * 支持模拟会话和真实会话
 * - 模拟会话：不轮询，发消息本地模拟
 * - 真实会话：轮询刷新，发消息走接口
 */
const app = getApp();
const api = require('../../../utils/api');
const i18n = require('../../../utils/i18n');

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
    isMock: false,  // 是否是模拟会话
    t: {}
  },

  pollTimer: null,
  pollInterval: 3000,

  onLoad: function(options) {
    this.initLanguage();
    
    var matchId = options.matchId || '';
    var isMock = options.isMock === '1';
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
      isMock: isMock,
      partnerAvatar: partnerAvatar,
      myAvatar: userInfo.avatar || 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400&h=400&fit=crop&crop=face',
      visitorId: String(userInfo.id || '1')
    });

    wx.setNavigationBarTitle({ title: nickname || this.data.t.chat });
    this.loadMessages();
  },

  onShow: function() {
    // 只有真实会话才轮询
    if (!this.data.isMock) {
      this.startPolling();
    }
  },

  onHide: function() {
    this.stopPolling();
  },

  onUnload: function() {
    this.stopPolling();
  },

  initLanguage: function() {
    var lang = app.globalData.language || wx.getStorageSync('language') || 'zh';
    var isRTL = lang === 'ug';
    i18n.setLanguage(lang);
    
    this.setData({
      isRTL: isRTL,
      t: {
        chat: i18n.t('chat.title'),
        placeholder: i18n.t('chat.inputPlaceholder'),
        send: i18n.t('chat.send')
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
    
    // 模拟会话使用模拟数据
    if (this.data.isMock) {
      this.setData({ messages: this.getMockMessages() });
      this.scrollToBottom();
      return;
    }
    
    // 真实会话从接口获取
    api.chat.getMessages(this.data.matchId).then(function(res) {
      var list = res.data && res.data.list ? res.data.list : [];
      // 确保 senderId 是字符串以便与 visitorId 比较
      list = list.map(function(msg) {
        return {
          ...msg,
          senderId: String(msg.senderId || msg.sender_id)
        };
      });
      that.setData({ messages: list });
      that.scrollToBottom();
    }).catch(function(err) {
      console.log('加载消息失败:', err);
      that.setData({ messages: [] });
    });
  },

  /**
   * 获取模拟消息
   */
  getMockMessages: function() {
    var isRTL = this.data.isRTL;
    var visitorId = this.data.visitorId;
    var partnerId = 'partner';
    
    return [
      { id: '1', senderId: partnerId, content: isRTL ? 'ياخشىمۇسىز! 👋' : '你好呀！👋', type: 'text' },
      { id: '2', senderId: visitorId, content: isRTL ? 'ياخشىمۇسىز، تونۇشقىنىمدىن خۇشال 😊' : '你好，很高兴认识你 😊', type: 'text' },
      { id: '3', senderId: partnerId, content: isRTL ? 'مەنمۇ ناھايىتى خۇشال، قانداق ئىش قىلىسىز؟' : '我也很高兴，你是做什么工作的呀？', type: 'text' },
      { id: '4', senderId: visitorId, content: isRTL ? 'مەن پروگراممېر، سىز چۇ؟' : '我是程序员，你呢？', type: 'text' },
      { id: '5', senderId: partnerId, content: isRTL ? 'ۋاي، ناھايىتى ياخشى! مەن لايىھەلىگۈچى 🎨' : '哇，好厉害！我是设计师 🎨', type: 'text' }
    ];
  },

  startPolling: function() {
    var that = this;
    this.stopPolling();
    this.pollTimer = setInterval(function() {
      that.pollMessages();
    }, this.pollInterval);
  },

  stopPolling: function() {
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  },

  pollMessages: function() {
    var that = this;
    if (this.data.isMock) return;
    
    api.chat.getMessages(this.data.matchId).then(function(res) {
      var list = res.data && res.data.list ? res.data.list : [];
      if (list.length > 0 && list.length !== that.data.messages.length) {
        list = list.map(function(msg) {
          return { ...msg, senderId: String(msg.senderId || msg.sender_id) };
        });
        that.setData({ messages: list });
        that.scrollToBottom();
      }
    }).catch(function() {});
  },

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

    var newMsg = {
      id: String(Date.now()),
      senderId: this.data.visitorId,
      content: text,
      type: 'text'
    };

    // 先在本地显示
    var messages = this.data.messages.concat([newMsg]);
    this.setData({ messages: messages, inputValue: '' });
    this.scrollToBottom();

    // 模拟会话：模拟对方回复
    if (this.data.isMock) {
      setTimeout(function() {
        var replyMsg = {
          id: String(Date.now()),
          senderId: 'partner',
          content: that.data.isRTL ? 'ياخشى، چۈشەندىم 😊' : '好的，收到啦 😊',
          type: 'text'
        };
        that.setData({ messages: that.data.messages.concat([replyMsg]) });
        that.scrollToBottom();
      }, 1000);
      return;
    }

    // 真实会话：发送到服务器
    api.chat.sendMessage(this.data.matchId, text).then(function() {
      // 发送成功
    }).catch(function(err) {
      console.log('发送失败:', err);
      wx.showToast({ 
        title: i18n.t('chat.sendFailed'), 
        icon: 'none' 
      });
    });
  },

  scrollToBottom: function() {
    var that = this;
    setTimeout(function() {
      that.setData({ toView: 'bottom' });
    }, 100);
  }
});

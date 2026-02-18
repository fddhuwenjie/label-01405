/**
 * 匹配页 - 卡片滑动
 */
const app = getApp();
const api = require('../../utils/api');
const i18n = require('../../utils/i18n');

Page({
  data: {
    users: [],
    currentIndex: 0,
    currentUser: null,
    loading: false,
    showMatch: false,
    matchedUser: null,
    myAvatar: '',
    startX: 0,
    moveX: 0,
    cardStyle: '',
    isRTL: false,
    t: {},
    // 匹配次数
    remaining: 5,
    isVip: false,
    dailyLimit: 5,
    showVipTip: false
  },

  onLoad() {
    this.initLanguage();
    this.loadMatchStatus();
    this.loadUsers();
  },

  onShow() {
    this.initLanguage();
    this.loadMatchStatus();
    // 获取当前用户头像
    const userInfo = app.globalData.userInfo;
    if (userInfo && userInfo.avatar) {
      this.setData({ myAvatar: userInfo.avatar });
    } else {
      this.setData({ myAvatar: 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400&h=400&fit=crop&crop=face' });
    }
  },

  initLanguage() {
    const lang = app.globalData.language || wx.getStorageSync('language') || 'zh';
    const isRTL = lang === 'ug';
    i18n.setLanguage(lang);
    
    this.setData({
      isRTL: isRTL,
      t: {
        title: isRTL ? 'ماسلاشتۇرۇش' : '匹配',
        emptyTitle: isRTL ? 'بۈگۈنكى تەۋسىيە تامام' : '今日推荐已看完',
        emptyDesc: isRTL ? 'ئەتە يەنە كېلىڭ' : '明天再来发现更多有缘人',
        emptyTitleVip: isRTL ? 'ئەتراپتا ئادەم يوق' : '附近暂无更多用户',
        emptyDescVip: isRTL ? 'كېيىن قايتا سىناڭ' : '稍后再来看看吧',
        refresh: isRTL ? 'قايتا سىناش' : '刷新试试',
        matchSuccess: isRTL ? 'ماسلاشتى' : '配对成功',
        matchDesc: isRTL ? 'سىز بىلەن ئۆزئارا ياقتۇرىسىلەر' : '互相喜欢',
        sayHi: isRTL ? 'سالام ئېيتىش' : '打个招呼',
        sendMsg: isRTL ? 'ئۇچۇر يوللاش' : '发消息',
        continue: isRTL ? 'داۋاملاشتۇرۇش' : '继续匹配',
        age: isRTL ? ' ياش' : '岁',
        remaining: isRTL ? 'بۈگۈن قالغان سانى' : '今日剩余',
        times: isRTL ? ' قېتىم' : '次',
        unlimited: isRTL ? 'چەكسىز' : '无限',
        noRemaining: isRTL ? 'بۈگۈنكى سانىڭىز تۈگىدى' : '今日匹配次数已用完',
        upgradeVip: isRTL ? 'VIP گە يۈكسىلىپ چەكسىز ماسلاشتۇرۇڭ' : '升级VIP享受无限匹配',
        sayHiSent: i18n.t('match.sayHiSent')
      }
    });

    wx.setNavigationBarTitle({ title: this.data.t.title });
    wx.setNavigationBarColor({
      frontColor: '#ffffff',
      backgroundColor: isRTL ? '#3498db' : '#e74c3c'
    });
  },

  // 加载匹配状态
  async loadMatchStatus() {
    try {
      const res = await api.match.getStatus();
      if (res.data) {
        this.setData({
          remaining: res.data.remaining,
          isVip: res.data.isVip,
          dailyLimit: res.data.dailyLimit || 5
        });
      }
    } catch (err) {
      console.error('获取匹配状态失败:', err);
    }
  },

  async loadUsers() {
    this.setData({ loading: true });
    try {
      const res = await api.match.getRecommendations(1, 10);
      const users = res.data?.list || [];
      this.setData({
        users,
        currentIndex: 0,
        currentUser: users[0] || null
      });
    } catch (err) {
      console.error('加载失败:', err);
    } finally {
      this.setData({ loading: false });
    }
  },

  reload() {
    this.loadMatchStatus();
    this.loadUsers();
  },

  // 触摸事件
  onTouchStart(e) {
    this.setData({ startX: e.touches[0].clientX, moveX: 0 });
  },

  onTouchMove(e) {
    const moveX = e.touches[0].clientX - this.data.startX;
    const rotate = moveX / 12;
    this.setData({
      moveX,
      cardStyle: `transform: translateX(${moveX}px) rotate(${rotate}deg);`
    });
  },

  onTouchEnd() {
    const { moveX } = this.data;
    if (moveX > 100) {
      this.doLike();
    } else if (moveX < -100) {
      this.doNope();
    } else {
      this.setData({ cardStyle: '', moveX: 0 });
    }
  },

  // 喜欢
  async doLike() {
    const { currentUser, remaining, isVip } = this.data;
    if (!currentUser) return;

    // 检查剩余次数
    if (!isVip && remaining <= 0) {
      this.setData({ showVipTip: true });
      return;
    }

    this.setData({
      cardStyle: 'transform: translateX(600px) rotate(30deg); opacity: 0; transition: all 0.3s;'
    });

    try {
      const res = await api.match.like(currentUser.id);
      
      // 更新剩余次数
      if (res.data?.remaining !== undefined) {
        this.setData({ remaining: res.data.remaining });
      } else if (!isVip) {
        this.setData({ remaining: remaining - 1 });
      }
      
      if (res.data?.isMatch) {
        setTimeout(() => {
          this.setData({ showMatch: true, matchedUser: currentUser });
        }, 300);
      }
    } catch (err) {
      console.error('操作失败:', err);
      // 如果是次数用完的错误
      if (err.message && err.message.includes('次数')) {
        this.setData({ showVipTip: true, remaining: 0 });
        return;
      }
    }

    setTimeout(() => this.nextCard(), 300);
  },

  // 不喜欢
  async doNope() {
    const { currentUser } = this.data;
    if (!currentUser) return;

    this.setData({
      cardStyle: 'transform: translateX(-600px) rotate(-30deg); opacity: 0; transition: all 0.3s;'
    });

    try {
      await api.match.dislike(currentUser.id);
    } catch (err) {
      console.error('操作失败:', err);
    }

    setTimeout(() => this.nextCard(), 300);
  },

  nextCard() {
    const { currentIndex, users } = this.data;
    const nextIndex = currentIndex + 1;
    
    if (nextIndex >= users.length) {
      this.setData({ currentUser: null, cardStyle: '', moveX: 0 });
      return;
    }

    this.setData({
      currentIndex: nextIndex,
      currentUser: users[nextIndex],
      cardStyle: '',
      moveX: 0
    });
  },

  onLike() { this.doLike(); },
  onNope() { this.doNope(); },
  
  // 收藏/标星
  async onSuper() {
    const { currentUser, isRTL } = this.data;
    if (!currentUser) return;
    
    try {
      const res = await api.match.star(currentUser.id);
      const isStarred = res.data?.starred;
      wx.showToast({ 
        title: isStarred 
          ? (isRTL ? 'ساقلاندى' : '已收藏') 
          : (isRTL ? 'ئۆچۈرۈلدى' : '已取消收藏'), 
        icon: 'success' 
      });
    } catch (err) {
      console.error('收藏失败:', err);
      // 模拟成功
      wx.showToast({ 
        title: isRTL ? 'ساقلاندى' : '已收藏', 
        icon: 'success' 
      });
    }
  },

  closeMatch() {
    this.setData({ showMatch: false, matchedUser: null });
  },

  closeVipTip() {
    this.setData({ showVipTip: false });
  },

  goVip() {
    this.setData({ showVipTip: false });
    wx.navigateTo({ url: '/pages/member/index' });
  },

  // 打招呼
  sendHello() {
    const { matchedUser, t } = this.data;
    if (!matchedUser) return;
    
    // 发送打招呼消息
    api.chat.sendMessage(matchedUser.id, '👋 你好，很高兴认识你！').then(() => {
      wx.showToast({ title: t.sayHiSent || i18n.t('match.sayHiSent'), icon: 'success' });
      this.closeMatch();
    }).catch(() => {
      // 即使失败也跳转到聊天
      this.goChat();
    });
  },

  goChat() {
    const { matchedUser } = this.data;
    this.closeMatch();
    if (matchedUser) {
      wx.navigateTo({
        url: `/pages/chat/detail/index?matchId=${matchedUser.id}&nickname=${encodeURIComponent(matchedUser.nickname)}&avatar=${encodeURIComponent(matchedUser.avatar)}`
      });
    } else {
      wx.switchTab({ url: '/pages/chat/list/index' });
    }
  }
});

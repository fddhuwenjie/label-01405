/**
 * 注册完善资料页
 * 新用户选择性别和填写基本资料
 */
const app = getApp();
const api = require('../../utils/api');
const i18n = require('../../utils/i18n');

Page({
  data: {
    step: 1, // 1: 选择性别, 2: 填写昵称
    gender: '',
    nickname: '',
    loading: false,
    isRTL: false,
    t: {}
  },

  onLoad() {
    const lang = app.globalData.language;
    i18n.setLanguage(lang);
    
    this.setData({
      isRTL: lang === 'ug',
      t: {
        title: i18n.t('register.title'),
        selectGender: i18n.t('register.selectGender'),
        male: i18n.t('register.male'),
        female: i18n.t('register.female'),
        nickname: i18n.t('register.nickname'),
        nicknamePlaceholder: i18n.t('register.nicknamePlaceholder'),
        next: i18n.t('register.next'),
        complete: i18n.t('register.complete')
      }
    });
  },

  // 选择性别
  selectGender(e) {
    const gender = e.currentTarget.dataset.gender;
    this.setData({ gender });
  },

  // 下一步
  nextStep() {
    if (!this.data.gender) {
      wx.showToast({ 
        title: this.data.isRTL ? 'جىنسىڭىزنى تاللاڭ' : '请选择性别', 
        icon: 'none' 
      });
      return;
    }
    this.setData({ step: 2 });
  },

  // 输入昵称
  onNicknameInput(e) {
    this.setData({ nickname: e.detail.value });
  },

  // 完成注册
  async complete() {
    const { nickname, gender, loading } = this.data;
    
    if (loading) return;
    
    if (!nickname || nickname.length < 2) {
      wx.showToast({ 
        title: this.data.isRTL ? 'تەخەللۇس 2 ھەرپتىن كەم بولمىسۇن' : '昵称至少2个字符', 
        icon: 'none' 
      });
      return;
    }

    this.setData({ loading: true });

    try {
      await api.user.updateProfile({ nickname, gender });
      
      // 更新本地用户信息
      const userInfo = app.globalData.userInfo;
      userInfo.nickname = nickname;
      userInfo.gender = gender;
      userInfo.isProfileComplete = true;
      app.globalData.userInfo = userInfo;
      wx.setStorageSync('userInfo', userInfo);
      
      wx.showToast({ 
        title: this.data.isRTL ? 'مۇۋەپپەقىيەتلىك' : '注册成功', 
        icon: 'success' 
      });
      
      setTimeout(() => {
        wx.switchTab({ url: '/pages/home/index' });
      }, 1500);
    } catch (err) {
      console.error('完善资料失败:', err);
    } finally {
      this.setData({ loading: false });
    }
  }
});

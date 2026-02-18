/**
 * 编辑资料页
 */
const app = getApp();
const api = require('../../../utils/api');
const i18n = require('../../../utils/i18n');

Page({
  data: {
    userInfo: {},
    profile: {},
    isRTL: false,
    loading: false,
    t: {},
    educationOptions: [],
    incomeOptions: [],
    educationIndex: 0,
    incomeIndex: 0
  },

  onLoad() {
    this.initLanguage();
    this.loadProfile();
  },

  initLanguage() {
    const lang = app.globalData.language || wx.getStorageSync('language') || 'zh';
    i18n.setLanguage(lang);
    
    const educationOptions = [
      i18n.t('education.highSchool'),
      i18n.t('education.college'),
      i18n.t('education.bachelor'),
      i18n.t('education.master'),
      i18n.t('education.doctor')
    ];

    const incomeOptions = [
      i18n.t('income.level1'),
      i18n.t('income.level2'),
      i18n.t('income.level3'),
      i18n.t('income.level4'),
      i18n.t('income.level5')
    ];

    this.setData({
      isRTL: lang === 'ug',
      educationOptions,
      incomeOptions,
      t: {
        title: i18n.t('profileEdit.title'),
        avatar: i18n.t('profileEdit.avatar'),
        nickname: i18n.t('profileEdit.nickname'),
        birthYear: i18n.t('profileEdit.birthYear'),
        height: i18n.t('profileEdit.height'),
        education: i18n.t('profileEdit.education'),
        occupation: i18n.t('profileEdit.occupation'),
        income: i18n.t('profileEdit.income'),
        city: i18n.t('profileEdit.city'),
        introduction: i18n.t('profileEdit.introduction'),
        requirements: i18n.t('profileEdit.requirements'),
        save: i18n.t('profileEdit.save')
      }
    });

    wx.setNavigationBarTitle({ title: i18n.t('profileEdit.title') });
    wx.setNavigationBarColor({
      frontColor: '#ffffff',
      backgroundColor: lang === 'ug' ? '#3498db' : '#e74c3c'
    });
  },

  async loadProfile() {
    try {
      const res = await api.user.getProfile();
      this.setData({
        userInfo: res.data,
        profile: res.data.profile || {}
      });
    } catch (err) {
      console.error('加载资料失败:', err);
    }
  },

  // 选择头像
  chooseAvatar() {
    wx.chooseMedia({
      count: 1,
      mediaType: ['image'],
      success: async (res) => {
        const tempFilePath = res.tempFiles[0].tempFilePath;
        
        wx.showLoading({ title: i18n.t('common.loading') });
        
        try {
          const uploadRes = await new Promise((resolve, reject) => {
            wx.uploadFile({
              url: 'http://localhost:3000/api/user/avatar',
              filePath: tempFilePath,
              name: 'avatar',
              header: {
                'Authorization': `Bearer ${wx.getStorageSync('token')}`
              },
              success: resolve,
              fail: reject
            });
          });

          const data = JSON.parse(uploadRes.data);
          if (data.code === 0) {
            this.setData({ 'userInfo.avatar': data.data.url });
            wx.showToast({ title: i18n.t('profileEdit.uploadSuccess'), icon: 'success' });
          }
        } catch (err) {
          console.error('上传失败:', err);
          wx.showToast({ title: i18n.t('profileEdit.uploadFailed'), icon: 'none' });
        } finally {
          wx.hideLoading();
        }
      }
    });
  },

  // 输入处理
  onInput(e) {
    const { field, type } = e.currentTarget.dataset;
    const value = e.detail.value;
    
    if (type === 'profile') {
      this.setData({ [`profile.${field}`]: value });
    } else {
      this.setData({ [`userInfo.${field}`]: value });
    }
  },

  // 选择器变化
  onPickerChange(e) {
    const { field } = e.currentTarget.dataset;
    const index = e.detail.value;
    
    if (field === 'education') {
      this.setData({
        educationIndex: index,
        'profile.education': this.data.educationOptions[index]
      });
    } else if (field === 'income') {
      this.setData({
        incomeIndex: index,
        'profile.income': this.data.incomeOptions[index]
      });
    }
  },

  // 保存
  async save() {
    if (this.data.loading) return;
    
    this.setData({ loading: true });

    try {
      // 更新基本信息
      await api.user.updateProfile({
        nickname: this.data.userInfo.nickname
      });

      // 更新详细资料
      await api.user.updateProfileDetail({
        birthYear: this.data.profile.birth_year,
        height: this.data.profile.height,
        education: this.data.profile.education,
        occupation: this.data.profile.occupation,
        income: this.data.profile.income,
        city: this.data.profile.city,
        introduction: this.data.profile.introduction,
        requirements: this.data.profile.requirements
      });

      wx.showToast({ 
        title: i18n.t('profileEdit.saveSuccess'), 
        icon: 'success' 
      });

      setTimeout(() => {
        wx.navigateBack();
      }, 1500);
    } catch (err) {
      console.error('保存失败:', err);
    } finally {
      this.setData({ loading: false });
    }
  }
});

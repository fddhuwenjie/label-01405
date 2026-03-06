/**
 * 注册完善资料页
 * 新用户选择性别和填写基本资料
 * 流程：选择性别 → 填写昵称 → 填写基础资料
 */
const app = getApp();
const api = require('../../utils/api');
const i18n = require('../../utils/i18n');

Page({
  data: {
    step: 1, // 1: 选择性别, 2: 填写昵称, 3: 填写基础资料
    gender: '',
    nickname: '',
    birthYear: '',
    city: '',
    introduction: '',
    loading: false,
    isRTL: false,
    t: {},
    // 出生年份选项
    yearOptions: [],
    yearIndex: -1,
    // 城市选项
    cityOptions: [],
    cityIndex: -1
  },

  onLoad() {
    const lang = app.globalData.language;
    i18n.setLanguage(lang);
    
    // 生成出生年份选项 (1970-2006)
    const years = [];
    for (let y = 2006; y >= 1970; y--) {
      years.push(String(y));
    }
    
    // 城市中维映射表（索引对应）
    const citiesZh = ['乌鲁木齐', '北京', '上海', '广州', '深圳', '杭州', '成都', '武汉', '西安', '喀什', '和田', '阿克苏', '哈密', '吐鲁番', '库尔勒', '伊犁', '其他'];
    const citiesUg = ['ئۈرۈمچى', 'بېيجىڭ', 'شاڭخەي', 'گۇاڭجۇ', 'شېنجېن', 'خەنجۇ', 'چېڭدۇ', 'ۋۇخان', 'شىئان', 'قەشقەر', 'خوتەن', 'ئاقسۇ', 'قۇمۇل', 'تۇرپان', 'قورلا', 'ئىلى', 'باشقا'];
    
    const displayCities = lang === 'ug' ? citiesUg : citiesZh;
    
    this.cityMapZh = citiesZh;
    this.cityMapUg = citiesUg;
    
    this.setData({
      isRTL: lang === 'ug',
      yearOptions: years,
      cityOptions: displayCities,
      t: {
        title: i18n.t('register.title'),
        selectGender: i18n.t('register.selectGender'),
        male: i18n.t('register.male'),
        female: i18n.t('register.female'),
        nickname: i18n.t('register.nickname'),
        nicknamePlaceholder: i18n.t('register.nicknamePlaceholder'),
        next: i18n.t('register.next'),
        complete: i18n.t('register.complete'),
        basicInfo: i18n.t('register.basicInfo'),
        birthYear: i18n.t('register.birthYear'),
        birthYearPlaceholder: i18n.t('register.birthYearPlaceholder'),
        city: i18n.t('register.city'),
        cityPlaceholder: i18n.t('register.cityPlaceholder'),
        introduction: i18n.t('register.introduction'),
        introPlaceholder: i18n.t('register.introPlaceholder'),
        skip: i18n.t('register.skip')
      }
    });
  },

  // 选择性别
  selectGender(e) {
    const gender = e.currentTarget.dataset.gender;
    this.setData({ gender });
  },

  // 下一步（性别 → 昵称）
  nextStep() {
    if (!this.data.gender) {
      wx.showToast({ 
        title: i18n.t('register.selectGenderTip'), 
        icon: 'none' 
      });
      return;
    }
    this.setData({ step: 2 });
  },

  // 下一步（昵称 → 基础资料）
  nextToBasicInfo() {
    const { nickname } = this.data;
    if (!nickname || nickname.length < 2) {
      wx.showToast({ 
        title: i18n.t('register.nicknameTooShort'), 
        icon: 'none' 
      });
      return;
    }
    this.setData({ step: 3 });
  },

  // 输入昵称
  onNicknameInput(e) {
    this.setData({ nickname: e.detail.value });
  },

  // 选择出生年份
  onYearChange(e) {
    const index = e.detail.value;
    this.setData({
      yearIndex: index,
      birthYear: this.data.yearOptions[index]
    });
  },

  // 选择城市
  onCityChange(e) {
    const index = e.detail.value;
    this.setData({
      cityIndex: index,
      city: this.data.cityOptions[index]
    });
    // 记录双语城市值
    this._cityZh = this.cityMapZh[index];
    this._cityUg = this.cityMapUg[index];
  },

  // 输入自我介绍
  onIntroInput(e) {
    this.setData({ introduction: e.detail.value });
  },

  // 跳过基础资料，直接完成
  skipBasicInfo() {
    this.complete();
  },

  // 完成注册
  async complete() {
    const { nickname, gender, birthYear, city, introduction, loading } = this.data;
    
    if (loading) return;
    
    if (!nickname || nickname.length < 2) {
      wx.showToast({ 
        title: i18n.t('register.nicknameTooShort'), 
        icon: 'none' 
      });
      return;
    }

    this.setData({ loading: true });

    try {
      // 更新基本信息（昵称同时存中文和维语）
      const lang = app.globalData.language || 'zh';
      const profileUpdate = { nickname, gender };
      if (lang === 'ug') {
        profileUpdate.nickname_ug = nickname;
      }
      await api.user.updateProfile(profileUpdate);
      
      // 如果填写了详细资料，也一并更新
      if (birthYear || city || introduction) {
        const profileData = {};
        if (birthYear) profileData.birth_year = parseInt(birthYear);
        if (city) {
          profileData.city = this._cityZh || city;
          profileData.city_ug = this._cityUg || city;
        }
        if (introduction) {
          profileData.introduction = introduction;
          if (lang === 'ug') {
            profileData.introduction_ug = introduction;
          }
        }
        
        await api.user.updateProfileDetail(profileData);
      }
      
      // 更新本地用户信息
      const userInfo = app.globalData.userInfo || {};
      userInfo.nickname = nickname;
      userInfo.gender = gender;
      userInfo.isProfileComplete = true;
      if (birthYear) userInfo.profiles = { ...userInfo.profiles, birth_year: parseInt(birthYear) };
      if (city) userInfo.profiles = { ...userInfo.profiles, city };
      if (introduction) userInfo.profiles = { ...userInfo.profiles, introduction };
      app.globalData.userInfo = userInfo;
      wx.setStorageSync('userInfo', userInfo);
      
      wx.showToast({ 
        title: i18n.t('register.success'), 
        icon: 'success' 
      });
      
      setTimeout(() => {
        wx.switchTab({ url: '/pages/home/index' });
      }, 1500);
    } catch (err) {
      console.error('完善资料失败:', err);
      wx.showToast({ 
        title: i18n.t('register.failed'), 
        icon: 'none' 
      });
    } finally {
      this.setData({ loading: false });
    }
  }
});

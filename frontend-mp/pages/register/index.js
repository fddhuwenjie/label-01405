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
    
    // 城市选项
    const cities = lang === 'ug' 
      ? ['ئۈرۈمچى', 'بېيجىڭ', 'شاڭخەي', 'گۇاڭجۇ', 'شېنجېن', 'خەنجۇ', 'چېڭدۇ', 'ۋۇخان', 'شىئان', 'قەشقەر', 'خوتەن', 'ئاقسۇ', 'قۇمۇل', 'تۇرپان', 'قورلا', 'ئىلى', 'باشقا']
      : ['北京', '上海', '广州', '深圳', '杭州', '成都', '武汉', '西安', '南京', '重庆', '天津', '苏州', '乌鲁木齐', '喀什', '和田', '阿克苏', '其他'];
    
    this.setData({
      isRTL: lang === 'ug',
      yearOptions: years,
      cityOptions: cities,
      t: {
        title: i18n.t('register.title'),
        selectGender: i18n.t('register.selectGender'),
        male: i18n.t('register.male'),
        female: i18n.t('register.female'),
        nickname: i18n.t('register.nickname'),
        nicknamePlaceholder: i18n.t('register.nicknamePlaceholder'),
        next: i18n.t('register.next'),
        complete: i18n.t('register.complete'),
        // 基础资料
        basicInfo: lang === 'ug' ? 'ئاساسىي ئۇچۇر' : '基础资料',
        birthYear: lang === 'ug' ? 'تۇغۇلغان يىل' : '出生年份',
        birthYearPlaceholder: lang === 'ug' ? 'تۇغۇلغان يىلنى تاللاڭ' : '请选择出生年份',
        city: lang === 'ug' ? 'تۇرۇۋاتقان شەھەر' : '所在城市',
        cityPlaceholder: lang === 'ug' ? 'شەھەرنى تاللاڭ' : '请选择所在城市',
        introduction: lang === 'ug' ? 'ئۆزىنى تونۇشتۇرۇش' : '自我介绍',
        introPlaceholder: lang === 'ug' ? 'ئۆزىڭىزنى قىسقىچە تونۇشتۇرۇڭ' : '简单介绍一下自己',
        skip: lang === 'ug' ? 'ئاتلاش' : '跳过'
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
        title: this.data.isRTL ? 'جىنسىڭىزنى تاللاڭ' : '请选择性别', 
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
        title: this.data.isRTL ? 'تەخەللۇس 2 ھەرپتىن كەم بولمىسۇن' : '昵称至少2个字符', 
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
        title: this.data.isRTL ? 'تەخەللۇس 2 ھەرپتىن كەم بولمىسۇن' : '昵称至少2个字符', 
        icon: 'none' 
      });
      return;
    }

    this.setData({ loading: true });

    try {
      // 更新基本信息
      await api.user.updateProfile({ nickname, gender });
      
      // 如果填写了详细资料，也一并更新
      if (birthYear || city || introduction) {
        const profileData = {};
        if (birthYear) profileData.birth_year = parseInt(birthYear);
        if (city) profileData.city = city;
        if (introduction) profileData.introduction = introduction;
        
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
        title: this.data.isRTL ? 'مۇۋەپپەقىيەتلىك' : '注册成功', 
        icon: 'success' 
      });
      
      setTimeout(() => {
        wx.switchTab({ url: '/pages/home/index' });
      }, 1500);
    } catch (err) {
      console.error('完善资料失败:', err);
      wx.showToast({ 
        title: this.data.isRTL ? 'مەغلۇپ بولدى' : '保存失败', 
        icon: 'none' 
      });
    } finally {
      this.setData({ loading: false });
    }
  }
});

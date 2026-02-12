/**
 * 国际化工具
 * 支持维吾尔语和汉语双语切换
 */
const zhLang = require('../locales/zh.js');
const ugLang = require('../locales/ug.js');

const languages = { zh: zhLang, ug: ugLang };
let currentLang = 'zh';

/**
 * 设置当前语言
 */
function setLanguage(lang) {
  if (languages[lang]) {
    currentLang = lang;
  }
}

/**
 * 获取当前语言
 */
function getLanguage() {
  return currentLang;
}

/**
 * 获取翻译文本
 * @param {string} key - 翻译键，支持点号分隔，如 'login.title'
 */
function t(key) {
  const keys = key.split('.');
  let value = languages[currentLang];
  
  for (const k of keys) {
    if (value && typeof value === 'object') {
      value = value[k];
    } else {
      return key;
    }
  }
  
  return value || key;
}

/**
 * 判断当前是否为 RTL 语言
 */
function isRTL() {
  return currentLang === 'ug';
}

/**
 * 获取当前语言的主题类名
 */
function getThemeClass() {
  return `theme-${currentLang}`;
}

/**
 * 获取当前语言的方向类名
 */
function getDirectionClass() {
  return isRTL() ? 'rtl' : 'ltr';
}

/**
 * 自动检测系统语言
 * 根据微信系统语言自动选择
 */
function detectLanguage() {
  try {
    const systemInfo = wx.getSystemInfoSync();
    const sysLang = systemInfo.language || '';
    
    // 检测维吾尔语相关语言代码
    if (sysLang.includes('ug') || sysLang.includes('uighur')) {
      return 'ug';
    }
    return 'zh';
  } catch (e) {
    return 'zh';
  }
}

/**
 * 初始化语言设置
 * 优先级：本地存储 > 系统语言 > 默认中文
 */
function initLanguage() {
  const savedLang = wx.getStorageSync('language');
  if (savedLang && languages[savedLang]) {
    currentLang = savedLang;
  } else {
    currentLang = detectLanguage();
    wx.setStorageSync('language', currentLang);
  }
  return currentLang;
}

module.exports = {
  setLanguage,
  getLanguage,
  t,
  isRTL,
  getThemeClass,
  getDirectionClass,
  detectLanguage,
  initLanguage
};

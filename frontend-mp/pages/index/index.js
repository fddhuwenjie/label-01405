/**
 * 启动页
 * 检测语言并跳转到对应登录页或首页
 */
const app = getApp();

Page({
  onLoad() {
    // 检查登录状态
    if (app.globalData.isLoggedIn) {
      // 已登录，跳转首页
      wx.switchTab({
        url: '/pages/home/index'
      });
    } else {
      // 未登录，跳转对应语言登录页
      const lang = app.globalData.language;
      wx.redirectTo({
        url: `/pages/login/${lang}/index`
      });
    }
  }
});

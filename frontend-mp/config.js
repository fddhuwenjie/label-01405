/**
 * 小程序环境配置
 * 
 * 重要说明：
 * - 开发环境需要将 API_BASE_URL 中的 IP 地址改为你的电脑 IP
 * - 获取本机 IP 方法：
 *   macOS/Linux: ifconfig | grep "inet " | grep -v 127.0.0.1
 *   Windows: ipconfig（查找 IPv4 地址）
 * - 小程序真机调试不支持 localhost，必须使用局域网 IP
 * - 手机和电脑需在同一 WiFi 网络下
 */

// ============ 开发环境配置 ============
const devConfig = {
  // API 地址 - 请替换为你的本机 IP 地址
  // 示例: 'http://192.168.1.100:3000/api'
  // 注意: 不能使用 localhost，真机调试无法访问
  API_BASE_URL: 'http://localhost:3000/api',
  
  // 开发环境标识 - 启用模拟登录等开发功能
  isDev: true
};

// ============ 生产环境配置 ============
const prodConfig = {
  // API 地址 - 替换为正式域名（必须 HTTPS）
  API_BASE_URL: 'https://your-domain.com/api',
  
  // 生产环境标识 - 使用真实微信登录和支付
  isDev: false
};

// ============ 环境切换 ============
// false = 开发环境（使用 devConfig）
// true = 生产环境（使用 prodConfig）
const isProd = false;

module.exports = isProd ? prodConfig : devConfig;

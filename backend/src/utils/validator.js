/**
 * 输入验证工具
 */

// 手机号验证（中国大陆）
function isValidPhone(phone) {
  return /^1[3-9]\d{9}$/.test(phone);
}

// 验证码验证（6位数字）
function isValidCode(code) {
  return /^\d{6}$/.test(code);
}

// 昵称验证（2-20字符）
function isValidNickname(nickname) {
  return nickname && nickname.length >= 2 && nickname.length <= 20;
}

// 年份验证
function isValidBirthYear(year) {
  const currentYear = new Date().getFullYear();
  return year >= 1950 && year <= currentYear - 18;
}

// 身高验证（cm）
function isValidHeight(height) {
  return height >= 100 && height <= 250;
}

// UUID 验证
function isValidUUID(uuid) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(uuid);
}

// 清理 HTML 标签（防 XSS）
function sanitize(str) {
  if (!str) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#x27;');
}

// 验证中间件生成器
function validate(rules) {
  return (req, res, next) => {
    const errors = [];
    
    for (const [field, rule] of Object.entries(rules)) {
      const value = req.body[field] || req.query[field] || req.params[field];
      
      if (rule.required && !value) {
        errors.push(`${field} 是必填项`);
        continue;
      }
      
      if (value && rule.validator && !rule.validator(value)) {
        errors.push(rule.message || `${field} 格式不正确`);
      }
    }
    
    if (errors.length > 0) {
      return res.json({ code: 400, message: errors.join(', ') });
    }
    
    next();
  };
}

module.exports = {
  isValidPhone,
  isValidCode,
  isValidNickname,
  isValidBirthYear,
  isValidHeight,
  isValidUUID,
  sanitize,
  validate
};

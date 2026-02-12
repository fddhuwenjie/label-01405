/**
 * 统一响应格式
 */

// 成功响应
function success(res, data = null, message = '操作成功') {
  return res.json({
    code: 0,
    message,
    data,
    timestamp: Date.now()
  });
}

// 错误响应
function error(res, message = '操作失败', code = 400, data = null) {
  // 返回正确的 HTTP 状态码
  const httpStatus = code >= 400 && code < 600 ? code : 400;
  return res.status(httpStatus).json({
    code,
    message,
    data,
    timestamp: Date.now()
  });
}

// 常见错误
const errors = {
  unauthorized: (res, msg = '未授权，请先登录') => error(res, msg, 401),
  forbidden: (res, msg = '无权限访问') => error(res, msg, 403),
  notFound: (res, msg = '资源不存在') => error(res, msg, 404),
  badRequest: (res, msg = '请求参数错误') => error(res, msg, 400),
  serverError: (res, msg = '服务器内部错误') => error(res, msg, 500),
  tooManyRequests: (res, msg = '请求过于频繁') => error(res, msg, 429)
};

module.exports = { success, error, errors };

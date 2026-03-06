/**
 * 用户路由
 */
const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { db } = require('../config/supabase');
const { authenticate } = require('../middleware/auth');
const logger = require('../utils/logger');
const { success, errors } = require('../utils/response');
const { sanitize, isValidNickname, isValidBirthYear, isValidHeight } = require('../utils/validator');
const { notifyNewVisitor } = require('../utils/wechat');

const router = express.Router();

// 头像上传配置
const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = 'uploads/avatars';
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${req.userId}-${Date.now()}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB
  fileFilter: (req, file, cb) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error('只支持 JPG、PNG、GIF、WebP 格式'));
    }
  }
});

/**
 * 获取当前用户信息
 * GET /api/user/profile
 */
router.get('/profile', authenticate, async (req, res) => {
  try {
    const user = req.user;
    const profile = await db.findOne('user_profiles', { user_id: user.id });
    
    success(res, {
      id: user.id,
      phone: user.phone,
      nickname: user.nickname,
      avatar: user.avatar,
      gender: user.gender,
      language: user.language,
      member_level: user.member_level,
      member_expires_at: user.member_expires_at,
      profiles: profile || {},
      profile: profile || {} // 兼容旧版
    });
  } catch (err) {
    logger.error('获取用户信息失败', { error: err.message, userId: req.userId });
    errors.serverError(res);
  }
});

/**
 * 更新用户基本信息
 * PUT /api/user/profile
 */
router.put('/profile', authenticate, async (req, res) => {
  try {
    const { nickname, nickname_ug, gender, language, cross_language_match } = req.body;
    const updates = { updated_at: new Date().toISOString() };
    
    if (nickname !== undefined) {
      if (!isValidNickname(nickname)) {
        return errors.badRequest(res, '昵称长度应为2-20个字符');
      }
      updates.nickname = sanitize(nickname);
    }
    
    if (nickname_ug !== undefined) {
      updates.nickname_ug = sanitize(nickname_ug);
    }
    
    if (gender !== undefined) {
      if (!['male', 'female'].includes(gender)) {
        return errors.badRequest(res, '性别参数错误');
      }
      updates.gender = gender;
    }
    
    if (language !== undefined) {
      if (!['zh', 'ug'].includes(language)) {
        return errors.badRequest(res, '语言参数错误');
      }
      updates.language = language;
    }
    
    // 跨语言匹配设置
    if (cross_language_match !== undefined) {
      updates.cross_language_match = cross_language_match ? 1 : 0;
    }
    
    await db.update('users', { id: req.userId }, updates);
    
    logger.info('用户信息更新', { userId: req.userId, updates });
    success(res, null, '更新成功');
  } catch (err) {
    logger.error('更新用户信息失败', { error: err.message, userId: req.userId });
    errors.serverError(res);
  }
});

/**
 * 更新用户详细资料
 * PUT /api/user/profile/detail
 */
router.put('/profile/detail', authenticate, async (req, res) => {
  try {
    const {
      birthYear, height, weight, education, occupation,
      income, city, city_ug, hometown, introduction, introduction_ug, requirements
    } = req.body;
    
    const updates = { updated_at: new Date().toISOString() };
    
    if (birthYear !== undefined) {
      if (!isValidBirthYear(birthYear)) {
        return errors.badRequest(res, '出生年份不正确');
      }
      updates.birth_year = birthYear;
    }
    
    if (height !== undefined) {
      if (!isValidHeight(height)) {
        return errors.badRequest(res, '身高应在100-250cm之间');
      }
      updates.height = height;
    }
    
    if (weight !== undefined) updates.weight = weight;
    if (education !== undefined) updates.education = sanitize(education);
    if (occupation !== undefined) updates.occupation = sanitize(occupation);
    if (income !== undefined) updates.income = sanitize(income);
    if (city !== undefined) updates.city = sanitize(city);
    if (city_ug !== undefined) updates.city_ug = sanitize(city_ug);
    if (hometown !== undefined) updates.hometown = sanitize(hometown);
    if (introduction !== undefined) updates.introduction = sanitize(introduction).slice(0, 500);
    if (introduction_ug !== undefined) updates.introduction_ug = sanitize(introduction_ug).slice(0, 500);
    if (requirements !== undefined) updates.requirements = sanitize(requirements).slice(0, 500);
    
    // 检查是否存在资料记录
    const existing = await db.findOne('user_profiles', { user_id: req.userId });
    
    if (existing) {
      await db.update('user_profiles', { user_id: req.userId }, updates);
    } else {
      await db.insert('user_profiles', { user_id: req.userId, ...updates });
    }
    
    logger.info('用户资料更新', { userId: req.userId });
    success(res, null, '更新成功');
  } catch (err) {
    logger.error('更新用户资料失败', { error: err.message, userId: req.userId });
    errors.serverError(res);
  }
});

/**
 * 上传头像
 * POST /api/user/avatar
 */
router.post('/avatar', authenticate, upload.single('avatar'), async (req, res) => {
  try {
    if (!req.file) {
      return errors.badRequest(res, '请选择图片');
    }
    
    const avatarUrl = `${req.protocol}://${req.get('host')}/uploads/avatars/${req.file.filename}`;
    
    // 删除旧头像文件
    if (req.user.avatar && req.user.avatar.includes('/uploads/avatars/')) {
      const oldPath = req.user.avatar.split('/uploads/avatars/')[1];
      const fullPath = path.join('uploads/avatars', oldPath);
      if (fs.existsSync(fullPath)) {
        fs.unlinkSync(fullPath);
      }
    }
    
    await db.update('users', { id: req.userId }, {
      avatar: avatarUrl,
      updated_at: new Date().toISOString()
    });
    
    logger.info('头像上传成功', { userId: req.userId });
    success(res, { url: avatarUrl });
  } catch (err) {
    logger.error('头像上传失败', { error: err.message, userId: req.userId });
    errors.serverError(res);
  }
});

/**
 * 获取其他用户信息
 * GET /api/user/:id
 * 记录访客并发送通知
 */
router.get('/:id', authenticate, async (req, res) => {
  try {
    const targetId = parseInt(req.params.id, 10);
    
    if (isNaN(targetId)) {
      return errors.badRequest(res, '无效的用户ID');
    }
    
    const user = await db.findOne('users', { id: targetId });
    if (!user) {
      return errors.notFound(res, '用户不存在');
    }
    
    const profile = await db.findOne('user_profiles', { user_id: targetId });
    
    // 记录访客（不是自己访问自己）
    if (targetId !== req.userId) {
      try {
        await db.insert('visitors', {
          user_id: targetId,
          visitor_id: req.userId,
          visited_at: new Date().toISOString()
        });
        
        // 发送访客通知（异步，不阻塞响应）
        if (user.wechat_openid) {
          notifyNewVisitor(user.wechat_openid, req.user)
            .catch(err => logger.warn('发送访客通知失败', { error: err.message }));
        }
        
        logger.info('访客记录', { userId: targetId, visitorId: req.userId });
      } catch (e) {
        // 忽略重复访问错误
      }
    }
    
    success(res, {
      id: user.id,
      nickname: user.nickname,
      avatar: user.avatar,
      gender: user.gender,
      language: user.language,
      member_level: user.member_level,
      is_verified: user.is_verified || false,
      profiles: profile || {}
    });
  } catch (err) {
    logger.error('获取用户信息失败', { error: err.message });
    errors.serverError(res);
  }
});

/**
 * 提交实名认证
 * POST /api/user/verify
 * 上传身份证照片进行实名认证（预留接口）
 */
router.post('/verify', authenticate, upload.fields([
  { name: 'idCardFront', maxCount: 1 },
  { name: 'idCardBack', maxCount: 1 }
]), async (req, res) => {
  try {
    const { realName, idNumber } = req.body;
    
    // 验证参数
    if (!realName || !idNumber) {
      return errors.badRequest(res, '请填写真实姓名和身份证号');
    }
    
    // 验证身份证号格式（简单验证）
    const idRegex = /^[1-9]\d{5}(19|20)\d{2}(0[1-9]|1[0-2])(0[1-9]|[12]\d|3[01])\d{3}[\dXx]$/;
    if (!idRegex.test(idNumber)) {
      return errors.badRequest(res, '身份证号格式不正确');
    }
    
    // 检查是否上传了身份证照片
    const files = req.files || {};
    const frontImage = files.idCardFront ? files.idCardFront[0] : null;
    const backImage = files.idCardBack ? files.idCardBack[0] : null;
    
    // 保存认证信息（实际项目中应调用第三方实名认证API）
    const verificationData = {
      user_id: req.userId,
      real_name: realName,
      id_number: idNumber.slice(0, 6) + '********' + idNumber.slice(-4), // 脱敏存储
      front_image: frontImage ? frontImage.path : null,
      back_image: backImage ? backImage.path : null,
      status: 'pending', // pending, approved, rejected
      submitted_at: new Date().toISOString()
    };
    
    // 检查是否已提交过认证
    const existing = await db.findOne('user_verifications', { user_id: req.userId });
    
    if (existing) {
      if (existing.status === 'approved') {
        return errors.badRequest(res, '您已完成实名认证');
      }
      await db.update('user_verifications', { user_id: req.userId }, verificationData);
    } else {
      await db.insert('user_verifications', verificationData);
    }
    
    logger.info('实名认证提交', { userId: req.userId });
    
    // 开发环境自动通过认证
    if (process.env.NODE_ENV !== 'production') {
      await db.update('users', { id: req.userId }, { is_verified: true });
      await db.update('user_verifications', { user_id: req.userId }, { status: 'approved' });
      success(res, { status: 'approved' }, '认证成功（开发环境自动通过）');
    } else {
      success(res, { status: 'pending' }, '认证信息已提交，请等待审核');
    }
  } catch (err) {
    logger.error('实名认证失败', { error: err.message, userId: req.userId });
    errors.serverError(res);
  }
});

/**
 * 获取实名认证状态
 * GET /api/user/verify/status
 */
router.get('/verify/status', authenticate, async (req, res) => {
  try {
    const verification = await db.findOne('user_verifications', { user_id: req.userId });
    
    if (!verification) {
      success(res, { 
        status: 'none',
        isVerified: false,
        message: '未提交实名认证'
      });
      return;
    }
    
    success(res, {
      status: verification.status,
      isVerified: verification.status === 'approved',
      submittedAt: verification.submitted_at,
      message: verification.status === 'approved' ? '已完成实名认证' :
               verification.status === 'pending' ? '认证审核中' : '认证未通过'
    });
  } catch (err) {
    logger.error('获取认证状态失败', { error: err.message });
    errors.serverError(res);
  }
});

module.exports = router;

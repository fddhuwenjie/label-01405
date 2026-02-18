/**
 * SQLite 数据库管理
 */
const Database = require('better-sqlite3');
const path = require('path');

const dbPath = path.join(__dirname, '../../data/aiyuan.db');
const db = new Database(dbPath);

// 启用外键约束
db.pragma('foreign_keys = ON');

// 初始化数据库表
function initDatabase() {
  // 用户表 - phone 允许为空（微信登录用户可能没有手机号）
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      phone TEXT DEFAULT NULL,
      wechat_openid TEXT DEFAULT NULL,
      nickname TEXT NOT NULL DEFAULT '',
      avatar TEXT NOT NULL DEFAULT '',
      gender TEXT NOT NULL DEFAULT '',
      language TEXT NOT NULL DEFAULT 'zh',
      status TEXT NOT NULL DEFAULT 'active',
      member_level TEXT NOT NULL DEFAULT 'free',
      member_expires_at TEXT NOT NULL DEFAULT '',
      daily_matches INTEGER NOT NULL DEFAULT 5,
      cross_language_match INTEGER NOT NULL DEFAULT 0,
      is_verified INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);
  
  // 为 phone 和 wechat_openid 创建唯一索引（允许 NULL）
  db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_users_phone ON users(phone) WHERE phone IS NOT NULL AND phone != ''`);
  db.exec(`CREATE UNIQUE INDEX IF NOT EXISTS idx_users_wechat ON users(wechat_openid) WHERE wechat_openid IS NOT NULL AND wechat_openid != ''`);

  // 用户详细资料表 - 所有字段都不允许 NULL
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER UNIQUE NOT NULL,
      birth_year INTEGER NOT NULL DEFAULT 0,
      height INTEGER NOT NULL DEFAULT 0,
      weight INTEGER NOT NULL DEFAULT 0,
      education TEXT NOT NULL DEFAULT '',
      occupation TEXT NOT NULL DEFAULT '',
      income TEXT NOT NULL DEFAULT '',
      city TEXT NOT NULL DEFAULT '',
      hometown TEXT NOT NULL DEFAULT '',
      introduction TEXT NOT NULL DEFAULT '',
      requirements TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);

  // 喜欢记录表
  db.exec(`
    CREATE TABLE IF NOT EXISTS likes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      target_user_id INTEGER NOT NULL,
      is_super INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, target_user_id),
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (target_user_id) REFERENCES users(id)
    )
  `);

  // 匹配表（双向喜欢）
  db.exec(`
    CREATE TABLE IF NOT EXISTS matches (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user1_id INTEGER NOT NULL,
      user2_id INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user1_id, user2_id),
      FOREIGN KEY (user1_id) REFERENCES users(id),
      FOREIGN KEY (user2_id) REFERENCES users(id)
    )
  `);

  // 标星收藏表
  db.exec(`
    CREATE TABLE IF NOT EXISTS stars (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      target_user_id INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, target_user_id),
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (target_user_id) REFERENCES users(id)
    )
  `);

  // 访客记录表
  db.exec(`
    CREATE TABLE IF NOT EXISTS visitors (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      visitor_id INTEGER NOT NULL,
      visited_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (visitor_id) REFERENCES users(id)
    )
  `);

  // 聊天会话表
  db.exec(`
    CREATE TABLE IF NOT EXISTS conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user1_id INTEGER NOT NULL,
      user2_id INTEGER NOT NULL,
      last_message TEXT NOT NULL DEFAULT '',
      last_time TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user1_id, user2_id),
      FOREIGN KEY (user1_id) REFERENCES users(id),
      FOREIGN KEY (user2_id) REFERENCES users(id)
    )
  `);

  // 消息表
  db.exec(`
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER NOT NULL,
      sender_id INTEGER NOT NULL,
      content TEXT NOT NULL DEFAULT '',
      type TEXT NOT NULL DEFAULT 'text',
      is_read INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (conversation_id) REFERENCES conversations(id),
      FOREIGN KEY (sender_id) REFERENCES users(id)
    )
  `);

  // 验证码表
  db.exec(`
    CREATE TABLE IF NOT EXISTS verification_codes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      phone TEXT NOT NULL,
      code TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 订单表
  db.exec(`
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      plan_id TEXT NOT NULL,
      amount REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      paid_at TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);

  // 不喜欢记录表（用于避免重复推荐）
  db.exec(`
    CREATE TABLE IF NOT EXISTS dislikes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      target_user_id INTEGER NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, target_user_id),
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (target_user_id) REFERENCES users(id)
    )
  `);

  // 实名认证表
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_verifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER UNIQUE NOT NULL,
      real_name TEXT NOT NULL DEFAULT '',
      id_number TEXT NOT NULL DEFAULT '',
      front_image TEXT NOT NULL DEFAULT '',
      back_image TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending',
      reject_reason TEXT NOT NULL DEFAULT '',
      submitted_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      reviewed_at TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);

  // 管理员表
  db.exec(`
    CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      name TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 插入默认管理员（密码: admin123456）
  const existingAdmin = db.prepare('SELECT id FROM admins WHERE email = ?').get('admin@aiyuan.com');
  if (!existingAdmin) {
    const bcrypt = require('bcryptjs');
    const hashedPassword = bcrypt.hashSync('admin123456', 10);
    db.prepare('INSERT INTO admins (email, password, name) VALUES (?, ?, ?)').run(
      'admin@aiyuan.com',
      hashedPassword,
      '系统管理员'
    );
  }

  // 插入测试用户数据
  initTestData();
}

// 初始化测试数据
function initTestData() {
  // 如果设置了 SKIP_TEST_DATA=true，跳过测试数据初始化
  if (process.env.SKIP_TEST_DATA === 'true') {
    console.log('跳过测试数据初始化');
    return;
  }
  
  // 检查是否已有足够的测试用户（至少9个）
  const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get().count;
  if (userCount >= 9) {
    console.log('测试数据已存在，跳过初始化');
    return;
  }

  console.log('开始初始化测试数据...');
  
  // 清空现有数据重新初始化
  db.exec('DELETE FROM messages');
  db.exec('DELETE FROM conversations');
  db.exec('DELETE FROM matches');
  db.exec('DELETE FROM likes');
  db.exec('DELETE FROM dislikes');
  db.exec('DELETE FROM stars');
  db.exec('DELETE FROM visitors');
  db.exec('DELETE FROM user_profiles');
  db.exec("DELETE FROM users WHERE phone LIKE '1380013800%'");

  // 插入测试用户
  const insertUser = db.prepare(`
    INSERT INTO users (phone, nickname, avatar, gender, language, member_level, daily_matches)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);

  const insertProfile = db.prepare(`
    INSERT INTO user_profiles (user_id, birth_year, height, education, occupation, income, city, hometown, introduction, requirements)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  // 测试用户1（当前登录用户）
  const user1 = insertUser.run('13800138001', '测试用户', 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=400&h=400&fit=crop&crop=face', 'male', 'zh', 'free', 5);
  const testUserId = user1.lastInsertRowid;
  insertProfile.run(testUserId, 1995, 175, 'bachelor', '程序员', 'level3', '北京', '山东', '热爱生活，喜欢旅行', '希望找到志同道合的人');

  // 推荐用户
  const users = [
    ['13800138002', '小美', 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=400&h=400&fit=crop&crop=face', 'female', 'zh', 1998, 165, '北京', '喜欢旅行和美食，希望遇到有趣的灵魂 ✨'],
    ['13800138003', '阿依古丽', 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&h=400&fit=crop&crop=face', 'female', 'ug', 1996, 168, '乌鲁木齐', 'سەيھەت ۋە تاماقنى ياخشى كۆرىمەن 🌸'],
    ['13800138004', '小红', 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=400&h=400&fit=crop&crop=face', 'female', 'zh', 1999, 162, '上海', '热爱生活，期待遇见对的人 💕'],
    ['13800138005', '古丽娜', 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=400&h=400&fit=crop&crop=face', 'female', 'ug', 1997, 170, '喀什', 'ھايات ياخشى كۆرىمەن 🌷'],
    ['13800138006', '小雪', 'https://images.unsplash.com/photo-1488426862026-3ee34a7d66df?w=400&h=400&fit=crop&crop=face', 'female', 'zh', 2000, 160, '杭州', '爱笑的女孩运气不会太差 😊'],
    ['13800138007', '帕提曼', 'https://images.unsplash.com/photo-1502823403499-6ccfcf4fb453?w=400&h=400&fit=crop&crop=face', 'female', 'ug', 1998, 165, '和田', 'ئاددىي ھايات ياخشى كۆرىمەن 🌺'],
    ['13800138008', '小丽', 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=400&h=400&fit=crop&crop=face', 'female', 'zh', 1997, 163, '北京朝阳', '就在你附近，缘分让我们相遇 🌟'],
    ['13800138009', '茹仙古丽', 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=400&h=400&fit=crop&crop=face', 'female', 'ug', 1999, 167, '北京海淀', 'يېقىن ئەتراپتا 💫']
  ];

  const userIds = [testUserId]; // 存储所有用户ID
  
  users.forEach(([phone, nickname, avatar, gender, lang, birthYear, height, city, intro]) => {
    const result = insertUser.run(phone, nickname, avatar, gender, lang, 'free', 5);
    const userId = result.lastInsertRowid;
    userIds.push(userId);
    insertProfile.run(userId, birthYear, height, 'bachelor', '', '', city, '', intro, '');
  });

  // 使用实际的用户ID
  const [id1, id2, id3, id4, id5, id6, id7, id8, id9] = userIds;
  const now = new Date().toISOString();
  
  // 初始化互相喜欢数据（测试用户与小美、阿依古丽互相喜欢）
  // 测试用户(id1) 喜欢 小美(id2) 和 阿依古丽(id3)
  db.prepare('INSERT INTO likes (user_id, target_user_id, created_at) VALUES (?, ?, ?)').run(id1, id2, now);
  db.prepare('INSERT INTO likes (user_id, target_user_id, created_at) VALUES (?, ?, ?)').run(id1, id3, now);
  
  // 小美(id2) 和 阿依古丽(id3) 也喜欢测试用户(id1) - 形成互相喜欢
  db.prepare('INSERT INTO likes (user_id, target_user_id, created_at) VALUES (?, ?, ?)').run(id2, id1, now);
  db.prepare('INSERT INTO likes (user_id, target_user_id, created_at) VALUES (?, ?, ?)').run(id3, id1, now);
  
  // 创建匹配记录
  const match1User1 = Math.min(id1, id2);
  const match1User2 = Math.max(id1, id2);
  const match2User1 = Math.min(id1, id3);
  const match2User2 = Math.max(id1, id3);
  
  db.prepare('INSERT INTO matches (user1_id, user2_id, created_at) VALUES (?, ?, ?)').run(match1User1, match1User2, now);
  db.prepare('INSERT INTO matches (user1_id, user2_id, created_at) VALUES (?, ?, ?)').run(match2User1, match2User2, now);
  
  // 创建聊天会话
  const conv1 = db.prepare('INSERT INTO conversations (user1_id, user2_id, last_message, last_time, created_at) VALUES (?, ?, ?, ?, ?)').run(match1User1, match1User2, '你好，很高兴认识你！', now, now);
  const conv2 = db.prepare('INSERT INTO conversations (user1_id, user2_id, last_message, last_time, created_at) VALUES (?, ?, ?, ?, ?)').run(match2User1, match2User2, 'ياخشىمۇسىز!', now, now);
  
  // 添加初始消息
  db.prepare('INSERT INTO messages (conversation_id, sender_id, content, type, created_at) VALUES (?, ?, ?, ?, ?)').run(conv1.lastInsertRowid, id2, '你好，很高兴认识你！', 'text', now);
  db.prepare('INSERT INTO messages (conversation_id, sender_id, content, type, created_at) VALUES (?, ?, ?, ?, ?)').run(conv2.lastInsertRowid, id3, 'ياخشىمۇسىز!', 'text', now);
  
  // 初始化标星数据（测试用户收藏了小红）
  db.prepare('INSERT INTO stars (user_id, target_user_id, created_at) VALUES (?, ?, ?)').run(id1, id4, now);
  
  // 初始化访客数据（小雪和帕提曼访问过测试用户）
  db.prepare('INSERT INTO visitors (user_id, visitor_id, visited_at) VALUES (?, ?, ?)').run(id1, id6, now);
  db.prepare('INSERT INTO visitors (user_id, visitor_id, visited_at) VALUES (?, ?, ?)').run(id1, id7, now);

  console.log('测试数据初始化完成');
  console.log(`测试用户ID: ${testUserId}, 手机号: 13800138001`);
  console.log('互相喜欢: 小美(id:' + id2 + '), 阿依古丽(id:' + id3 + ')');
}

module.exports = { db, initDatabase };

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
  // 用户表
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      phone TEXT UNIQUE,
      wechat_openid TEXT UNIQUE,
      nickname TEXT DEFAULT '',
      avatar TEXT DEFAULT '',
      gender TEXT,
      language TEXT DEFAULT 'zh',
      status TEXT DEFAULT 'active',
      member_level TEXT DEFAULT 'free',
      member_expires_at TEXT,
      daily_matches INTEGER DEFAULT 5,
      cross_language_match INTEGER DEFAULT 0,
      is_verified INTEGER DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 用户详细资料表
  db.exec(`
    CREATE TABLE IF NOT EXISTS user_profiles (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER UNIQUE NOT NULL,
      birth_year INTEGER,
      height INTEGER,
      weight INTEGER,
      education TEXT,
      occupation TEXT,
      income TEXT,
      city TEXT,
      hometown TEXT,
      introduction TEXT,
      requirements TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);

  // 喜欢记录表
  db.exec(`
    CREATE TABLE IF NOT EXISTS likes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      target_user_id INTEGER NOT NULL,
      is_super INTEGER DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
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
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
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
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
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
      visited_at TEXT DEFAULT CURRENT_TIMESTAMP,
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
      last_message TEXT,
      last_time TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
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
      content TEXT NOT NULL,
      type TEXT DEFAULT 'text',
      is_read INTEGER DEFAULT 0,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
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
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // 订单表
  db.exec(`
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL,
      plan_id TEXT NOT NULL,
      amount REAL NOT NULL,
      status TEXT DEFAULT 'pending',
      paid_at TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);

  // 不喜欢记录表（用于避免重复推荐）
  db.exec(`
    CREATE TABLE IF NOT EXISTS dislikes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      target_user_id INTEGER NOT NULL,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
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
      real_name TEXT,
      id_number TEXT,
      front_image TEXT,
      back_image TEXT,
      status TEXT DEFAULT 'pending',
      reject_reason TEXT,
      submitted_at TEXT DEFAULT CURRENT_TIMESTAMP,
      reviewed_at TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `);

  // 管理员表
  db.exec(`
    CREATE TABLE IF NOT EXISTS admins (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      name TEXT,
      created_at TEXT DEFAULT CURRENT_TIMESTAMP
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
  
  const checkUser = db.prepare('SELECT id FROM users WHERE phone = ?').get('13800138001');
  if (checkUser) return;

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
  insertProfile.run(user1.lastInsertRowid, 1995, 175, 'bachelor', '程序员', 'level3', '北京', '山东', '热爱生活，喜欢旅行', '希望找到志同道合的人');

  // 推荐用户
  const users = [
    ['13800138002', '小美', 'https://images.unsplash.com/photo-1494790108377-be9c29b29330?w=400&h=400&fit=crop&crop=face', 'female', 'zh', 1998, '北京', '喜欢旅行和美食，希望遇到有趣的灵魂 ✨'],
    ['13800138003', '阿依古丽', 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=400&h=400&fit=crop&crop=face', 'female', 'ug', 1996, '乌鲁木齐', 'سەيھەت ۋە تاماقنى ياخشى كۆرىمەن 🌸'],
    ['13800138004', '小红', 'https://images.unsplash.com/photo-1517841905240-472988babdf9?w=400&h=400&fit=crop&crop=face', 'female', 'zh', 1999, '上海', '热爱生活，期待遇见对的人 💕'],
    ['13800138005', '古丽娜', 'https://images.unsplash.com/photo-1524504388940-b1c1722653e1?w=400&h=400&fit=crop&crop=face', 'female', 'ug', 1997, '喀什', 'ھايات ياخشى كۆرىمەن 🌷'],
    ['13800138006', '小雪', 'https://images.unsplash.com/photo-1488426862026-3ee34a7d66df?w=400&h=400&fit=crop&crop=face', 'female', 'zh', 2000, '杭州', '爱笑的女孩运气不会太差 😊'],
    ['13800138007', '帕提曼', 'https://images.unsplash.com/photo-1502823403499-6ccfcf4fb453?w=400&h=400&fit=crop&crop=face', 'female', 'ug', 1998, '和田', 'ئاددىي ھايات ياخشى كۆرىمەن 🌺'],
    ['13800138008', '小丽', 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=400&h=400&fit=crop&crop=face', 'female', 'zh', 1997, '北京朝阳', '就在你附近，缘分让我们相遇 🌟'],
    ['13800138009', '茹仙古丽', 'https://images.unsplash.com/photo-1544005313-94ddf0286df2?w=400&h=400&fit=crop&crop=face', 'female', 'ug', 1999, '北京海淀', 'يېقىن ئەتراپتا 💫']
  ];

  users.forEach(([phone, nickname, avatar, gender, lang, birthYear, city, intro]) => {
    const result = insertUser.run(phone, nickname, avatar, gender, lang, 'free', 5);
    insertProfile.run(result.lastInsertRowid, birthYear, 165, 'bachelor', '', '', city, '', intro, '');
  });

  // 初始化互相喜欢数据（测试用户与小美、阿依古丽互相喜欢）
  const now = new Date().toISOString();
  
  // 测试用户(1) 喜欢 小美(2) 和 阿依古丽(3)
  db.prepare('INSERT INTO likes (user_id, target_user_id, created_at) VALUES (?, ?, ?)').run(1, 2, now);
  db.prepare('INSERT INTO likes (user_id, target_user_id, created_at) VALUES (?, ?, ?)').run(1, 3, now);
  
  // 小美(2) 和 阿依古丽(3) 也喜欢测试用户(1) - 形成互相喜欢
  db.prepare('INSERT INTO likes (user_id, target_user_id, created_at) VALUES (?, ?, ?)').run(2, 1, now);
  db.prepare('INSERT INTO likes (user_id, target_user_id, created_at) VALUES (?, ?, ?)').run(3, 1, now);
  
  // 创建匹配记录
  db.prepare('INSERT INTO matches (user1_id, user2_id, created_at) VALUES (?, ?, ?)').run(1, 2, now);
  db.prepare('INSERT INTO matches (user1_id, user2_id, created_at) VALUES (?, ?, ?)').run(1, 3, now);
  
  // 创建聊天会话
  const conv1 = db.prepare('INSERT INTO conversations (user1_id, user2_id, last_message, last_time, created_at) VALUES (?, ?, ?, ?, ?)').run(1, 2, '你好，很高兴认识你！', now, now);
  const conv2 = db.prepare('INSERT INTO conversations (user1_id, user2_id, last_message, last_time, created_at) VALUES (?, ?, ?, ?, ?)').run(1, 3, 'ياخشىمۇسىز!', now, now);
  
  // 添加初始消息
  db.prepare('INSERT INTO messages (conversation_id, sender_id, content, type, created_at) VALUES (?, ?, ?, ?, ?)').run(conv1.lastInsertRowid, 2, '你好，很高兴认识你！', 'text', now);
  db.prepare('INSERT INTO messages (conversation_id, sender_id, content, type, created_at) VALUES (?, ?, ?, ?, ?)').run(conv2.lastInsertRowid, 3, 'ياخشىمۇسىز!', 'text', now);
  
  // 初始化标星数据（测试用户收藏了小红）
  db.prepare('INSERT INTO stars (user_id, target_user_id, created_at) VALUES (?, ?, ?)').run(1, 4, now);
  
  // 初始化访客数据（小雪和帕提曼访问过测试用户）
  db.prepare('INSERT INTO visitors (user_id, visitor_id, visited_at) VALUES (?, ?, ?)').run(1, 6, now);
  db.prepare('INSERT INTO visitors (user_id, visitor_id, visited_at) VALUES (?, ?, ?)').run(1, 7, now);

  console.log('测试数据初始化完成（包含互相喜欢、标星、访客数据）');
}

module.exports = { db, initDatabase };

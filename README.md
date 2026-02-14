# 爱缘 - 维汉双语相亲小程序

一款支持维吾尔语和汉语双语的微信相亲小程序，具备智能匹配、实时聊天、会员系统等完整功能。

---

## 📋 项目题目要求

### 题目：维汉双语相亲小程序

#### 功能需求

1. **双语支持**
   - 支持中文和维吾尔语两种语言
   - 用户可自由切换语言
   - 维语界面支持 RTL（从右到左）布局

2. **用户系统**
   - 手机号+验证码登录
   - 微信一键登录
   - 注册流程：手机号验证 → 选择性别 → 填写基础资料（支持双语输入）
   - 用户资料管理（头像、昵称、年龄、身高、学历、职业等）
   - 实名认证功能

3. **匹配功能**
   - 智能推荐算法
   - 卡片滑动式匹配（左滑跳过，右滑喜欢）
   - 互相喜欢才能聊天
   - 跨语言匹配开关
   - 每日匹配次数限制（VIP无限）

4. **聊天功能**
   - 实时消息（HTTP轮询/WebSocket）
   - 消息列表
   - 聊天详情页

5. **会员系统**
   - 多种会员套餐（月度/季度/年度）
   - 会员特权（无限匹配、查看访客、优先展示等）
   - 微信支付集成

6. **其他功能**
   - 收藏/标星用户
   - 访客记录
   - 隐私设置
   - 消息通知

#### 技术要求

- 前端：微信小程序原生开发
- 后端：Node.js + Express
- 数据库：SQLite（开发）/ Supabase PostgreSQL（生产）
- 认证：JWT Token
- 支持 Docker 部署

---

## 🚀 快速启动指南

### 一、后端服务启动

#### 方式1：Docker 启动（推荐）

```bash
# 1. 克隆项目后进入目录
cd aiyuan

# 2. 启动服务
docker-compose up -d --build

# 3. 查看日志确认启动成功
docker-compose logs -f

# 4. 停止服务
docker-compose down
```

#### 方式2：本地 Node.js 启动

```bash
# 1. 进入后端目录
cd backend

# 2. 确保 Node.js 版本 >= 20
node -v  # 应显示 v20.x.x 或更高
# 如果版本不对，使用 nvm 切换
nvm use 20

# 3. 安装依赖
npm install

# 4. 复制环境变量配置
cp .env.example .env

# 5. 启动服务
npm start

# 服务启动后显示：
# 🚀 服务已启动: http://localhost:3000
# 📦 数据库: SQLite (本地开发模式)
```

### 二、微信小程序启动

#### 步骤1：安装微信开发者工具

1. 访问 [微信开发者工具下载页](https://developers.weixin.qq.com/miniprogram/dev/devtools/download.html)
2. 下载对应系统版本（Windows/macOS）
3. 安装并使用微信扫码登录

#### 步骤2：获取本机 IP 地址

小程序真机调试需要使用本机 IP（不能用 localhost）：

```bash
# macOS / Linux
ifconfig | grep "inet " | grep -v 127.0.0.1
# 或
ipconfig getifaddr en0

# Windows
ipconfig
# 查找 "IPv4 地址" 行
```

#### 步骤3：配置 API 地址和环境

编辑 `frontend-mp/config.js`：

```javascript
// 开发环境配置
const devConfig = {
  API_BASE_URL: 'http://192.168.1.100:3000/api',  // 替换为你的本机 IP
  isDev: true  // 开发环境标识
};

// 生产环境配置
const prodConfig = {
  API_BASE_URL: 'https://your-domain.com/api',  // 替换为正式域名
  isDev: false  // 生产环境标识
};

// 切换环境：false=开发环境，true=生产环境
const isProd = false;

module.exports = isProd ? prodConfig : devConfig;
```

#### 步骤4：导入项目

1. 打开微信开发者工具
2. 点击「+」或「导入项目」
3. 项目目录：选择 `frontend-mp` 文件夹（注意是 frontend-mp，不是根目录）
4. AppID：
   - 有自己的 AppID：填入你的 AppID
   - 没有 AppID：点击「使用测试号」

#### 步骤5：开启开发模式（重要！）

在微信开发者工具中：
1. 点击右上角「详情」按钮
2. 选择「本地设置」标签
3. **必须勾选**：「不校验合法域名、web-view（业务域名）、TLS 版本以及 HTTPS 证书」

> ⚠️ 不勾选此选项会导致无法连接本地后端服务

#### 步骤6：编译运行

1. 点击工具栏的「编译」按钮
2. 等待编译完成，模拟器中显示小程序
3. 如果显示登录页，说明启动成功

#### 常见问题排查

| 问题 | 解决方案 |
|------|----------|
| 网络请求失败 | 1. 检查后端是否启动 2. 检查 IP 地址是否正确 3. 检查是否勾选「不校验合法域名」 |
| 页面空白 | 查看控制台是否有报错，通常是 API 地址配置问题 |
| 登录失败 | 确保后端服务正常运行，验证码使用 123456 |
| 真机调试失败 | 手机和电脑需在同一 WiFi 网络下 |

#### 真机调试

1. 点击工具栏「预览」或「真机调试」
2. 用微信扫描二维码
3. 确保手机和电脑在同一局域网

---

## 🧪 测试账号

### 手机号登录

| 手机号 | 验证码 | 说明 |
|--------|--------|------|
| 13800138001 | 123456 | 预置测试用户（男）- 仅 SQLite 模式 |
| 任意11位手机号 | 123456 | 自动注册新用户 |

> 💡 验证码 `123456` 在开发环境始终有效，无需真实短信。
> 
> ⚠️ 注意：测试账号 13800138001 仅在 SQLite 模式下自动创建。如果使用 Supabase，需要手动创建测试数据或使用任意手机号注册新用户。

### 重置测试数据（SQLite 模式）

如果测试账号无法登录，可以删除数据库文件重新初始化：

```bash
# 停止服务后执行
rm backend/data/aiyuan.db

# 重新启动服务，会自动创建测试数据
npm start
```

### 微信一键登录

开发环境和生产环境的微信登录行为不同：

| 环境 | 行为 | 配置 |
|------|------|------|
| 开发环境 (`isDev: true`) | 模拟登录，无需真实微信授权 | 无需配置 |
| 生产环境 (`isDev: false`) | 真实微信登录 | 需配置 AppID/Secret |

**开发环境**：点击「微信一键登录」会直接模拟登录成功，自动创建测试用户。

**生产环境**：需要在 `backend/.env` 中配置：
```env
WECHAT_APPID=wxxxxxxxxxxx
WECHAT_SECRET=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx
```

### 预置测试数据

| 用户 | 语言 | 与测试用户关系 |
|------|------|----------------|
| 小美 | 中文 | ✅ 互相喜欢，可聊天 |
| 阿依古丽 | 维语 | ✅ 互相喜欢，可聊天 |
| 小红 | 中文 | ⭐ 被收藏 |
| 小雪 | 中文 | 👀 访问过测试用户 |
| 帕提曼 | 维语 | 👀 访问过测试用户 |

---

## ✅ 功能实现状态

### 核心功能

| 功能 | 状态 | 说明 |
|------|------|------|
| 双语登录系统 | ✅ 完成 | 中文/维语独立登录页，自动跳转 |
| 手机号+验证码登录 | ✅ 完成 | 测试码 123456 始终有效 |
| 微信授权登录 | ✅ 完成 | 开发环境模拟登录，生产环境真实登录 |
| 自动语言识别 | ✅ 完成 | 根据系统语言自动选择 |
| RTL 布局支持 | ✅ 完成 | 维语页面 direction: rtl |
| 用户资料管理 | ✅ 完成 | 头像、基础信息、详细资料 |
| 实名认证 | ✅ 完成 | 身份证上传、审核流程（开发环境自动通过） |
| 智能匹配推荐 | ✅ 完成 | 排除已操作用户（喜欢/不喜欢） |
| 跨语言匹配 | ✅ 完成 | 设置页可开启/关闭 |
| 喜欢/匹配系统 | ✅ 完成 | 互相喜欢才能聊天 |
| 实时聊天 | ✅ 完成 | HTTP 轮询方式（可升级为 WebSocket） |
| 会员系统 | ✅ 完成 | 套餐、支付、权限控制 |
| 匹配次数限制 | ✅ 完成 | 免费5次/天，VIP无限 |
| 访客查看限制 | ✅ 完成 | 非VIP看模糊信息 |
| 收藏/标星 | ✅ 完成 | 收藏喜欢的用户 |
| 访客记录 | ✅ 完成 | 查看谁访问了你 |

### 后端功能

| 功能 | 状态 | 说明 |
|------|------|------|
| JWT Token 认证 | ✅ 完成 | 自动刷新机制 |
| 密码加密存储 | ✅ 完成 | bcrypt 加密 |
| 接口权限控制 | ✅ 完成 | 认证中间件 |
| 速率限制 | ✅ 完成 | 防止暴力请求 |
| 统一错误处理 | ✅ 完成 | response.js |
| 日志系统 | ✅ 完成 | logger.js |
| 微信支付 | ✅ 完成 | 真实支付+模拟支付 |
| 模板消息推送 | ✅ 完成 | 需配置模板ID |
| Supabase 支持 | ✅ 完成 | 默认优先使用 |

### 界面功能

| 功能 | 状态 | 说明 |
|------|------|------|
| 语言切换按钮 | ✅ 完成 | 首页右上角、设置页、登录页 |
| 主题色区分 | ✅ 完成 | 中文红色、维语蓝色 |
| TabBar 动态切换 | ✅ 完成 | 文字和颜色 |
| 卡片滑动动画 | ✅ 完成 | 匹配页 |
| 消息气泡样式 | ✅ 完成 | 聊天页 |

---

## 🗄️ 数据库配置

### 默认：SQLite（无需配置）

项目默认使用 SQLite 数据库，**无需任何配置**即可启动：

- 数据文件：`backend/data/aiyuan.db`
- 自动创建表结构和测试数据
- 适合开发和测试环境

```bash
# 启动后日志显示：
# 📦 数据库: SQLite (本地开发模式)
```

> ⚠️ SQLite 仅适合开发环境，生产环境请使用 Supabase（PostgreSQL）

### 生产环境：Supabase（需要配置）

如需使用 Supabase，请按以下步骤配置：

#### 步骤1：创建 Supabase 项目

1. 访问 [supabase.com](https://supabase.com) 注册
2. 创建新项目，选择离用户最近的区域
3. 等待初始化完成（约2分钟）

#### 步骤2：创建数据库表

1. 进入 Dashboard → SQL Editor
2. 复制 `backend/database/schema.sql` 全部内容
3. 点击 Run 执行

#### 步骤3：获取连接凭证

1. 进入 Settings → API
2. 复制：
   - Project URL: `https://xxx.supabase.co`
   - service_role key（**不是** anon key）

#### 步骤4：配置环境变量

编辑 `backend/.env`：

```env
SUPABASE_URL=https://your-project-id.supabase.co
SUPABASE_SERVICE_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

#### 步骤5：重启服务

```bash
# Docker
docker-compose restart

# 本地
npm start
# 日志应显示：📦 数据库: Supabase (PostgreSQL)
```

### 数据备份

```bash
# 手动备份
pg_dump -h db.xxx.supabase.co -U postgres -d postgres > backup.sql

# 定时备份（Linux crontab）
0 2 * * * pg_dump -h db.xxx.supabase.co -U postgres -d postgres > /backups/$(date +\%Y\%m\%d).sql
```

---

## 🔧 环境变量配置

完整配置参考 `backend/.env.example`：

```env
# ========== 基础配置 ==========
PORT=3000
NODE_ENV=development

# ========== JWT 配置 ==========
JWT_SECRET=your-secret-key-change-in-production
JWT_EXPIRES_IN=7d

# ========== Supabase（生产环境必须）==========
SUPABASE_URL=https://xxx.supabase.co
SUPABASE_SERVICE_KEY=your-service-role-key

# ========== 微信小程序 ==========
WECHAT_APPID=wxxxxxxxxxxx
WECHAT_SECRET=xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx

# ========== 微信支付 ==========
WECHAT_MCH_ID=商户号
WECHAT_API_KEY=API密钥
WECHAT_NOTIFY_URL=https://your-domain.com/api/member/notify

# ========== 模板消息 ==========
TEMPLATE_NEW_MATCH=模板ID
TEMPLATE_NEW_MESSAGE=模板ID
TEMPLATE_NEW_VISITOR=模板ID
TEMPLATE_VIP_EXPIRING=模板ID

# ========== 短信服务（阿里云）==========
SMS_ACCESS_KEY_ID=xxx
SMS_ACCESS_KEY_SECRET=xxx
SMS_SIGN_NAME=爱缘
SMS_TEMPLATE_CODE=SMS_123456789
```

---

## 📋 微信小程序审核注意事项

### 审核前必须完成

1. **域名备案**：API 服务器域名必须完成 ICP 备案
2. **HTTPS 证书**：所有接口必须使用 HTTPS
3. **隐私协议**：登录页已有用户协议和隐私政策勾选

### 配置合法域名

微信公众平台 → 开发管理 → 开发设置 → 服务器域名：

```
request合法域名: https://your-api-domain.com
uploadFile合法域名: https://your-api-domain.com
downloadFile合法域名: https://your-api-domain.com
```

### 审核常见问题及解决方案

| 问题 | 解决方案 |
|------|----------|
| 登录方式单一 | ✅ 已支持手机号+微信双登录 |
| 缺少用户协议 | ✅ 登录页已有协议勾选 |
| 测试账号无效 | 提供 13800138001 / 123456 |
| 内容涉及婚恋 | 需要《增值电信业务经营许可证》 |
| 用户隐私问题 | ✅ 已有隐私设置功能 |

### 类目选择

- **主类目**：社交 → 婚恋
- **需要资质**：《增值电信业务经营许可证》（ICP证）

### 审核材料清单

- [ ] 营业执照
- [ ] ICP 备案号
- [ ] 增值电信业务经营许可证（婚恋类必须）
- [ ] 用户协议和隐私政策 URL
- [ ] 测试账号信息

### 提交审核时的说明

```
测试账号：13800138001
验证码：123456
说明：这是一款维汉双语相亲小程序，支持中文和维吾尔语两种语言。
```

---

## � API 接口文档

### 认证接口 `/api/auth`

| 方法 | 路径 | 说明 | 参数 |
|------|------|------|------|
| POST | /send-code | 发送验证码 | phone |
| POST | /login | 手机号登录 | phone, code |
| POST | /wechat-login | 微信登录 | code, userInfo |
| POST | /refresh | 刷新Token | - |

### 用户接口 `/api/user`

| 方法 | 路径 | 说明 | 认证 |
|------|------|------|------|
| GET | /profile | 获取个人资料 | ✅ |
| PUT | /profile | 更新基本信息 | ✅ |
| PUT | /profile/detail | 更新详细资料 | ✅ |
| POST | /avatar | 上传头像 | ✅ |
| GET | /:id | 获取其他用户信息 | ✅ |
| POST | /verify | 提交实名认证 | ✅ |
| GET | /verify/status | 获取认证状态 | ✅ |

### 匹配接口 `/api/match`

| 方法 | 路径 | 说明 | 认证 |
|------|------|------|------|
| GET | /recommendations | 获取推荐用户 | ✅ |
| GET | /status | 获取匹配状态 | ✅ |
| POST | /like/:id | 喜欢用户 | ✅ |
| POST | /dislike/:id | 不喜欢 | ✅ |
| POST | /star/:id | 标星/取消 | ✅ |
| GET | /liked | 我喜欢的列表 | ✅ |
| GET | /starred | 收藏列表 | ✅ |
| GET | /visitors | 访客列表 | ✅ |
| GET | /stats | 统计数据 | ✅ |

### 聊天接口 `/api/chat`

| 方法 | 路径 | 说明 | 认证 |
|------|------|------|------|
| GET | /conversations | 会话列表 | ✅ |
| GET | /messages/:matchId | 聊天记录 | ✅ |
| POST | /send/:matchId | 发送消息 | ✅ |
| GET | /unread | 未读消息数 | ✅ |

### 会员接口 `/api/member`

| 方法 | 路径 | 说明 | 认证 |
|------|------|------|------|
| GET | /plans | 套餐列表 | - |
| GET | /status | 会员状态 | ✅ |
| POST | /order | 创建订单 | ✅ |
| POST | /mock-pay | 模拟支付 | ✅ |
| POST | /notify | 支付回调 | - |

---

## 📁 项目结构

```
├── backend/                    # 后端服务
│   ├── src/
│   │   ├── config/
│   │   │   └── supabase.js    # 数据库配置
│   │   ├── db/
│   │   │   └── index.js       # SQLite 初始化
│   │   ├── middleware/
│   │   │   └── auth.js        # JWT 认证
│   │   ├── routes/
│   │   │   ├── auth.js        # 认证路由
│   │   │   ├── user.js        # 用户路由
│   │   │   ├── match.js       # 匹配路由
│   │   │   ├── chat.js        # 聊天路由
│   │   │   ├── member.js      # 会员路由
│   │   │   └── admin.js       # 管理路由
│   │   ├── utils/
│   │   │   ├── logger.js      # 日志工具
│   │   │   ├── response.js    # 响应格式
│   │   │   ├── validator.js   # 输入验证
│   │   │   └── wechat.js      # 微信工具
│   │   └── index.js           # 入口文件
│   ├── database/
│   │   └── schema.sql         # 数据库结构
│   ├── .env.example           # 环境变量示例
│   └── Dockerfile
├── frontend-mp/                # 微信小程序
│   ├── pages/
│   │   ├── login/zh/          # 中文登录
│   │   ├── login/ug/          # 维语登录
│   │   ├── home/              # 首页
│   │   ├── match/             # 匹配
│   │   ├── chat/              # 聊天
│   │   ├── profile/           # 个人中心
│   │   ├── member/            # 会员中心
│   │   └── settings/          # 设置
│   ├── locales/
│   │   ├── zh.json            # 中文语言包
│   │   └── ug.json            # 维语语言包
│   ├── utils/
│   │   ├── api.js             # API 封装
│   │   ├── i18n.js            # 国际化
│   │   └── util.js            # 工具函数
│   ├── app.js                 # 小程序入口
│   ├── app.wxss               # 全局样式
│   └── config.js              # 配置文件
└── docker-compose.yml
```

---

## 🔐 安全机制

### JWT Token 认证

- 登录成功后返回 JWT Token
- Token 有效期 7 天
- 即将过期时自动刷新
- 响应头 `X-New-Token` 返回新 Token

### 密码加密

- 管理员密码使用 bcrypt 加密
- 用户通过验证码登录，无密码存储

### 接口权限控制

- `authenticate` 中间件验证登录状态
- `requireVip` 中间件验证 VIP 权限
- 速率限制防止暴力请求

### 输入验证

- 手机号格式验证
- 验证码格式验证
- XSS 防护（sanitize）

---

## � 后续开发计划

以下功能已预留接口或基础实现，可根据需要进一步完善：

### 已实现（可直接使用）

| 功能 | 说明 | 文件位置 |
|------|------|----------|
| 实名认证 | 身份证上传接口已实现，开发环境自动通过 | `backend/src/routes/user.js` |
| 微信支付 | 统一下单接口已实现，需配置商户信息 | `backend/src/routes/member.js` |
| 模板消息 | 推送接口已实现，需配置模板ID | `backend/src/utils/wechat.js` |
| 跨语言匹配 | 设置页开关已实现，后端已支持 | `frontend-mp/pages/settings/` |

### 待完善（需要第三方服务）

| 功能 | 所需服务 | 说明 |
|------|----------|------|
| 真实短信验证码 | 阿里云/腾讯云短信 | 当前使用固定验证码 123456 |
| 实名认证审核 | 第三方实名认证API | 当前开发环境自动通过 |
| 微信支付 | 微信支付商户号 | 当前使用模拟支付 |
| 模板消息推送 | 微信订阅消息模板 | 需在公众平台申请模板 |
| 图片存储 | 云存储服务 | 当前存储在本地 uploads 目录 |
| WebSocket 实时聊天 | Socket.io / ws | 当前使用 HTTP 轮询，可升级 |

### 配置说明

1. **短信服务**：在 `.env` 中配置 `SMS_ACCESS_KEY_ID` 等参数
2. **微信支付**：配置 `WECHAT_MCH_ID`、`WECHAT_API_KEY`
3. **模板消息**：配置 `TEMPLATE_NEW_MATCH` 等模板ID
4. **Supabase**：配置 `SUPABASE_URL`、`SUPABASE_SERVICE_KEY`

---

## 📄 License

MIT

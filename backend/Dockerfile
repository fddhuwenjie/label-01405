# 使用 Node.js 18 Alpine 镜像
FROM node:18-alpine

# 安装编译依赖（better-sqlite3 需要）
RUN apk add --no-cache python3 make g++

WORKDIR /app

# 创建非 root 用户
RUN addgroup -g 1001 -S nodejs && adduser -S nodejs -u 1001

# 复制 package 文件
COPY package*.json ./

# 安装依赖（在容器内编译 better-sqlite3）
RUN npm ci --build-from-source

# 复制源代码
COPY . .

# 创建数据目录
RUN mkdir -p data uploads && chown -R nodejs:nodejs /app

USER nodejs

EXPOSE 3000

# 健康检查
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD node -e "require('http').get('http://localhost:3000/health', (r) => process.exit(r.statusCode === 200 ? 0 : 1))"

CMD ["node", "src/index.js"]

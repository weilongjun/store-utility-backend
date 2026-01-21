# Railway 部署操作指南

## 📋 前置准备

### 1. 确保代码已推送到 GitHub
```bash
git add .
git commit -m "配置Railway部署"
git push origin main
```

### 2. 注册 Railway 账号
- 访问 https://railway.app
- 使用 GitHub 账号登录（推荐）
- 新用户自动获得 **$5 免费额度**（约可运行 20-30 天）

---

## 🚀 部署步骤

### 步骤 1：创建新项目

1. 登录 Railway Dashboard
2. 点击 **"New Project"**
3. 选择 **"Deploy from GitHub repo"**
4. 授权 Railway 访问你的 GitHub 仓库
5. 选择包含此项目的仓库

### 步骤 2：配置部署设置

Railway 会自动检测到 `Dockerfile`，选择以下设置：

| 设置项 | 值 |
|--------|-----|
| Root Directory | `/backend` |
| Builder | Dockerfile |

### 步骤 3：添加 MySQL 数据库

**方案 A：使用 Railway MySQL 插件（简单但消耗额度）**
1. 在项目中点击 **"+ New"**
2. 选择 **"Database"** → **"MySQL"**
3. Railway 会自动设置 `MYSQL_URL` 环境变量

**方案 B：使用 PlanetScale（免费，推荐）**
1. 访问 https://planetscale.com 注册
2. 创建免费数据库
3. 获取连接字符串
4. 在 Railway 中手动设置 `DATABASE_URL`

### 步骤 4：配置环境变量

在 Railway 项目设置中添加以下变量：

| 变量名 | 值 | 说明 |
|--------|-----|------|
| `JWT_SECRET` | `your-secret-key-here` | **必须修改**，用于 JWT 加密 |
| `NODE_ENV` | `production` | 生产环境标识 |
| `UPLOAD_PATH` | `uploads` | 文件上传路径 |

> ⚠️ **注意**：`PORT` 由 Railway 自动提供，无需手动设置

### 步骤 5：初始化数据库

部署成功后，需要创建数据库表：

1. 在 Railway 中打开 MySQL 服务的 **"Data"** 选项卡
2. 或使用连接信息通过 MySQL 客户端连接
3. 执行 `database/basic-create-tables.sql` 中的建表语句

### 步骤 6：创建管理员账户

通过 Railway 的 **"Connect"** 功能连接到数据库，执行：

```sql
-- 创建管理员用户（密码: admin123）
INSERT INTO users (username, password_hash, real_name, role, status) 
VALUES (
  'admin',
  '$2a$10$N9qo8uLOickgx2ZMRZoMye1Z6tn1Q9F5RQGEoK5k.0e1Z5yU4qPl6',
  '系统管理员',
  'admin',
  'active'
);
```

---

## ✅ 验证部署

### 检查健康状态
访问：`https://你的项目名.up.railway.app/health`

应返回：
```json
{
  "status": "ok",
  "timestamp": "2025-01-21T...",
  "uptime": 123.456
}
```

### 检查 API
访问：`https://你的项目名.up.railway.app/api`

---

## 💰 费用优化建议

### 如何延长免费使用时间

1. **使用外部免费 MySQL**
   - PlanetScale：免费 5GB 存储
   - Aiven：免费 1GB 存储

2. **减少资源消耗**
   - 在 Railway 设置中限制内存使用
   - 关闭不必要的日志输出

3. **睡眠模式**
   - 低流量时自动休眠可节省费用

### 费用监控
- Railway Dashboard 会实时显示剩余额度
- 设置账单提醒避免超支

---

## 🔧 常见问题

### Q: 部署失败，显示 "Build failed"
**A:** 检查 Dockerfile 和 package.json 是否正确，查看构建日志

### Q: 数据库连接失败
**A:** 确认 MYSQL_URL 或 DATABASE_URL 环境变量已正确设置

### Q: 访问返回 502 错误
**A:** 查看 Railway 日志，可能是启动时数据库连接失败

### Q: 如何查看实时日志
**A:** 在 Railway Dashboard 选择服务 → "Deployments" → 点击部署记录

---

## 📝 后续维护

### 重新部署
推送代码到 GitHub 后，Railway 会自动触发重新部署

### 回滚
在 Deployments 页面选择历史版本进行回滚

### 域名绑定
1. Settings → Domains
2. 添加自定义域名
3. 配置 DNS 记录

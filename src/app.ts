import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import compression from 'compression';
import rateLimit from 'express-rate-limit';
import dotenv from 'dotenv';
import path from 'path';

import { errorHandler } from './middleware/errorHandler';
import { notFoundHandler } from './middleware/notFoundHandler';
import authRoutes from './routes/auth';
import storeRoutes from './routes/stores';
import utilityRoutes from './routes/utilities';
import userRoutes from './routes/users';
import statisticsRoutes from './routes/statistics';
import rentRoutes from './routes/rents';
import contractRoutes from './routes/contracts';
import backupRoutes from './routes/backupRoutes';
import importExportRoutes from './routes/importExportRoutes';
import permissionRoutes from './routes/permissions';
import { connectDatabase } from './config/database';
import { connectRedis } from './config/redis';

// 加载环境变量
dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;

// 安全中间件
app.use(helmet());

// CORS配置
app.use(cors({
  origin: process.env.NODE_ENV === 'production' 
    ? ['http://117.72.56.210:8080', 'http://117.72.56.210:3000', 'http://117.72.56.210']
    : ['http://localhost:8080', 'http://localhost:8081', 'http://localhost:3000', 'http://localhost:5173', 'http://192.168.10.94:8080', 'http://192.168.10.94:5173', 'http://192.168.10.94:3000'],
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  exposedHeaders: ['Content-Disposition']
}));

// 请求限制
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15分钟
  max: process.env.NODE_ENV === 'production' ? 100 : 1000, // 开发环境1000个请求，生产环境100个请求
  message: '请求过于频繁，请稍后再试',
  skip: (req) => {
    // 在开发环境中跳过本地请求的限制
    if (process.env.NODE_ENV !== 'production') {
      const ip = req.ip || req.connection.remoteAddress;
      return ip === '127.0.0.1' || ip === '::1' || (ip && ip.includes('localhost')) || false;
    }
    return false;
  }
});
app.use('/api', limiter);

// 基础中间件
app.use(compression());
app.use(morgan('combined'));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// 静态文件服务
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// API路由
app.use('/api/auth', authRoutes);
app.use('/api/stores', storeRoutes);
app.use('/api/utilities', utilityRoutes);
app.use('/api/users', userRoutes);
app.use('/api/statistics', statisticsRoutes);
app.use('/api/rents', rentRoutes);
app.use('/api/contracts', contractRoutes);
app.use('/api/backup', backupRoutes);
app.use('/api/import-export', importExportRoutes);
app.use('/api/permissions', permissionRoutes);

// API根路径
app.get('/api', (req, res) => {
  res.json({
    success: true,
    message: '门店水电费管理系统API',
    version: '1.0.0',
    endpoints: {
      auth: '/api/auth',
      stores: '/api/stores', 
      utilities: '/api/utilities',
      users: '/api/users',
      statistics: '/api/statistics',
      rents: '/api/rents',
      contracts: '/api/contracts',
      backup: '/api/backup',
      importExport: '/api/import-export',
      permissions: '/api/permissions',
      health: '/api/health'
    }
  });
});

// 健康检查
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

// 根路径提示（避免访问后端根路径返回404引起困惑）
app.get('/', (req, res) => {
  const port = process.env.PORT || 3000;
  res.json({
    success: true,
    message: '门店水电费管理系统后端运行中',
    endpoints: {
      health: `/health`,
      apiDocs: `/api-docs`,
      apiBase: `/api`
    },
    tips: `前端管理端请访问 http://localhost:8080`
  });
});

// 错误处理中间件
app.use(notFoundHandler);
app.use(errorHandler);

// 启动服务器
async function startServer() {
  try {
    // 连接数据库
    await connectDatabase();
    console.log('✅ 数据库连接成功');

    // 连接Redis（可选，失败不影响启动）
    try {
      await connectRedis();
      console.log('✅ Redis连接成功');
    } catch (redisError) {
      console.warn('⚠️ Redis连接失败，部分缓存功能将不可用:', redisError instanceof Error ? redisError.message : String(redisError));
    }

    // 启动服务器
    app.listen(Number(PORT), '0.0.0.0', () => {
      console.log(`🚀 服务器运行在端口 ${PORT}`);
      console.log(`📍 本地访问: http://localhost:${PORT}`);
      console.log(`📍 服务器访问: http://117.72.56.210:${PORT}`);
      console.log(`🏥 健康检查: http://117.72.56.210:${PORT}/api/health`);
    });
  } catch (error) {
    console.error('❌ 服务器启动失败:', error);
    process.exit(1);
  }
}

// 优雅关闭
process.on('SIGTERM', () => {
  console.log('收到SIGTERM信号，正在关闭服务器...');
  process.exit(0);
});

process.on('SIGINT', () => {
  console.log('收到SIGINT信号，正在关闭服务器...');
  process.exit(0);
});

startServer();

export default app;

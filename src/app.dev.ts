import express from 'express';
import cors from 'cors';
import morgan from 'morgan';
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
import permissionRoutes from './routes/permissions';
import { connectDatabase } from './config/database';

// 加载开发环境变量
dotenv.config({ path: '.env.development' });

const app = express();
const PORT = process.env.PORT || 3000;

// 简化的CORS配置 - 开发环境
app.use(cors({
  origin: true, // 开发环境允许所有来源
  credentials: true,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With']
}));

// 简化的中间件 - 仅开发必需
app.use(morgan('dev')); // 使用简化的日志格式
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
app.use('/api/permissions', permissionRoutes);

// 健康检查
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    mode: 'development',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

// 根路径
app.get('/', (req, res) => {
  res.json({
    success: true,
    message: '门店水电费管理系统后端 - 开发模式',
    mode: 'development',
    frontend: 'http://localhost:5173',
    endpoints: {
      health: '/health',
      api: '/api'
    }
  });
});

// 错误处理
app.use(notFoundHandler);
app.use(errorHandler);

// 快速启动服务器
async function startDevServer() {
  try {
    // 仅连接数据库，跳过Redis
    await connectDatabase();
    console.log('✅ 数据库连接成功');

    // 启动服务器
    app.listen(Number(PORT), '127.0.0.1', () => {
      console.log(`🚀 开发服务器运行在 http://localhost:${PORT}`);
      console.log(`🏥 健康检查: http://localhost:${PORT}/health`);
      console.log(`🎯 前端地址: http://localhost:5173`);
    });
  } catch (error) {
    console.error('❌ 开发服务器启动失败:', error);
    // 开发环境不退出，便于调试
    console.log('⚠️  继续运行，请检查数据库连接');
  }
}

startDevServer();

export default app;

import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import morgan from 'morgan';
import rateLimit from 'express-rate-limit';
import path from 'path';

// 导入配置
import { connectDatabase } from './config/database';

// 导入路由
import authRoutes from './routes/auth';
import storeRoutes from './routes/stores';
import utilityRoutes from './routes/utilities';
import statisticsRoutes from './routes/statistics';
import userRoutes from './routes/users';
import rentRoutes from './routes/rents';
import contractRoutes from './routes/contracts';
import backupRoutes from './routes/backupRoutes';
import importExportRoutes from './routes/importExportRoutes';
import permissionRoutes from './routes/permissions';

// 导入中间件
import { errorHandler } from './middleware/errorHandler';

const app = express();

// 基础中间件
app.use(helmet({
  crossOriginResourcePolicy: { policy: "cross-origin" }
}));
app.use(cors({
  origin: ['http://localhost:5173', 'http://127.0.0.1:5173',
           'http://localhost:8080', 'http://localhost:3000',
           'http://192.168.10.94:5173', 'http://192.168.10.94:8080', 'http://192.168.10.94:3000'],
  credentials: true
}));

// 请求限制 - 本地开发更宽松
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  message: '请求过于频繁，请稍后重试'
});
app.use('/api', limiter);

app.use(compression());
app.use(morgan('dev'));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// 静态文件服务
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// API路由
app.use('/api/auth', authRoutes);
app.use('/api/stores', storeRoutes);
app.use('/api/utilities', utilityRoutes);
app.use('/api/statistics', statisticsRoutes);
app.use('/api/users', userRoutes);
app.use('/api/rents', rentRoutes);
app.use('/api/contracts', contractRoutes);
app.use('/api/backup', backupRoutes);
app.use('/api/import-export', importExportRoutes);
app.use('/api/permissions', permissionRoutes);

// 健康检查端点
app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    message: '服务运行正常',
    timestamp: new Date().toISOString(),
    version: '1.0.0'
  });
});

// 根路径
app.get('/', (req, res) => {
  res.json({
    success: true,
    message: '门店水电费管理系统API服务',
    version: '1.0.0',
    docs: '/api/health'
  });
});

// 错误处理中间件
app.use(errorHandler);

// 启动服务器
async function startServer() {
  try {
    // 连接数据库
    await connectDatabase();
    console.log('✅ 数据库连接成功');
    
    console.log('ℹ️ 跳过Redis连接（本地开发模式）');

    // 启动服务器
    const PORT = 3000;
    app.listen(PORT, '0.0.0.0', () => {
      console.log(`🚀 本地开发服务器运行在端口 ${PORT}`);
      console.log(`📍 本地访问: http://localhost:${PORT}`);
      console.log(`📍 内网访问: http://192.168.10.94:${PORT}`);
      console.log(`🏥 健康检查: http://localhost:${PORT}/api/health`);
    });
  } catch (error) {
    console.error('❌ 服务器启动失败:', error);
    process.exit(1);
  }
}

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

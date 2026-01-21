import { Request, Response, NextFunction } from 'express';
import { AppError } from '../types';

export const errorHandler = (
  error: Error | AppError,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  let statusCode = 500;
  let message = '服务器内部错误';

  // 处理自定义错误
  if (error instanceof AppError) {
    statusCode = error.statusCode;
    message = error.message;
  }

  // 处理数据库错误
  if (error.message.includes('ER_DUP_ENTRY')) {
    statusCode = 400;
    message = '数据已存在，请检查输入';
  }

  if (error.message.includes('ER_NO_REFERENCED_ROW')) {
    statusCode = 400;
    message = '关联数据不存在';
  }

  // 处理JWT错误
  if (error.name === 'JsonWebTokenError') {
    statusCode = 401;
    message = '无效的访问令牌';
  }

  if (error.name === 'TokenExpiredError') {
    statusCode = 401;
    message = '访问令牌已过期';
  }

  // 处理验证错误
  if (error.name === 'ValidationError') {
    statusCode = 400;
    message = error.message;
  }

  // 记录错误日志
  console.error(`[${new Date().toISOString()}] ${error.stack}`);

  // 返回错误响应
  res.status(statusCode).json({
    success: false,
    message,
    error: process.env.NODE_ENV === 'development' ? error.stack : undefined
  });
};

import { Response } from 'express';
import { ApiResponse, PaginationResponse } from '../types';

// 成功响应
export const successResponse = <T>(
  res: Response,
  data?: T,
  message: string = '操作成功',
  statusCode: number = 200
): Response => {
  const response: ApiResponse<T> = {
    success: true,
    message,
    data
  };
  return res.status(statusCode).json(response);
};

// 错误响应
export const errorResponse = (
  res: Response,
  message: string = '操作失败',
  statusCode: number = 400,
  error?: string
): Response => {
  const response: ApiResponse = {
    success: false,
    message,
    error
  };
  return res.status(statusCode).json(response);
};

// 分页响应
export const paginationResponse = <T>(
  res: Response,
  items: T[],
  total: number,
  page: number,
  limit: number,
  message: string = '查询成功'
): Response => {
  const totalPages = Math.ceil(total / limit);
  
  const response: ApiResponse<PaginationResponse<T>> = {
    success: true,
    message,
    data: {
      items,
      total,
      page,
      limit,
      totalPages
    }
  };
  
  return res.status(200).json(response);
};

// 创建响应
export const createdResponse = <T>(
  res: Response,
  data: T,
  message: string = '创建成功'
): Response => {
  return successResponse(res, data, message, 201);
};

// 无内容响应
export const noContentResponse = (
  res: Response,
  message: string = '删除成功'
): Response => {
  return res.status(204).json({
    success: true,
    message
  });
};

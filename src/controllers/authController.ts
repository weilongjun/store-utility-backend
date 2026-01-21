import { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import { AppError, LoginRequest, CreateUserRequest } from '../types';
import { UserService } from '../services/userService';
import { generateToken } from '../utils/jwt';
import { successResponse, errorResponse } from '../utils/response';
import { JwtPayload } from '../types';
import { validatePasswordStrength } from '../utils/password';
import { RedisService } from '../config/redis';

export class AuthController {
  private userService: UserService;

  constructor() {
    this.userService = new UserService();
  }

  // 用户登录
  login = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { username, password }: LoginRequest = req.body;

      // 验证用户凭据
      const user = await this.userService.validateUser(username, password);
      if (!user) {
        throw new AppError('用户名或密码错误', 401);
      }

      // 生成JWT令牌
      const tokenPayload: Omit<JwtPayload, 'iat' | 'exp'> = {
        user_id: user.user_id,
        username: user.username,
        role: user.role,
        store_id: user.store_id
      };

      const token = generateToken(tokenPayload);

      // 将令牌存储到Redis（可选，用于令牌管理）
      try {
        await RedisService.set(`token:${user.user_id}`, token, 7 * 24 * 60 * 60); // 7天过期
      } catch (redisError) {
        console.warn('Redis存储令牌失败:', redisError);
      }

      // 返回登录成功响应
      const { password_hash, ...userWithoutPassword } = user;
      
      successResponse(res, {
        token,
        user: userWithoutPassword
      }, '登录成功');

    } catch (error) {
      next(error);
    }
  };

  // 用户登出
  logout = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = req.user!;
      const authHeader = req.headers.authorization;
      const token = authHeader && authHeader.split(' ')[1];

      if (token) {
        try {
          // 将令牌加入黑名单
          await RedisService.set(`blacklist:${token}`, 'true', 7 * 24 * 60 * 60);
          // 删除用户令牌
          await RedisService.del(`token:${user.user_id}`);
        } catch (redisError) {
          console.warn('Redis操作失败:', redisError);
        }
      }

      successResponse(res, null, '登出成功');

    } catch (error) {
      next(error);
    }
  };

  // 刷新令牌
  refreshToken = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const user = req.user!;

      // 生成新的令牌
      const tokenPayload: Omit<JwtPayload, 'iat' | 'exp'> = {
        user_id: user.user_id,
        username: user.username,
        role: user.role,
        store_id: user.store_id
      };

      const newToken = generateToken(tokenPayload);

      // 更新Redis中的令牌
      try {
        await RedisService.set(`token:${user.user_id}`, newToken, 7 * 24 * 60 * 60);

        // 将旧令牌加入黑名单
        const authHeader = req.headers.authorization;
        const oldToken = authHeader && authHeader.split(' ')[1];
        if (oldToken) {
          await RedisService.set(`blacklist:${oldToken}`, 'true', 7 * 24 * 60 * 60);
        }
      } catch (redisError) {
        console.warn('Redis操作失败:', redisError);
      }

      successResponse(res, { token: newToken }, '令牌刷新成功');

    } catch (error) {
      next(error);
    }
  };

  // 获取当前用户信息
  getProfile = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.user_id;

      const user = await this.userService.findById(userId);
      if (!user) {
        throw new AppError('用户不存在', 404);
      }

      const { password_hash, ...userWithoutPassword } = user;
      successResponse(res, userWithoutPassword, '获取用户信息成功');

    } catch (error) {
      next(error);
    }
  };

  // 更新用户信息
  updateProfile = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.user_id;
      const updateData = req.body;

      // 不允许通过此接口修改敏感字段
      const forbiddenFields = ['user_id', 'username', 'password_hash', 'role', 'status'];
      forbiddenFields.forEach(field => {
        if (updateData[field] !== undefined) {
          delete updateData[field];
        }
      });

      const updatedUser = await this.userService.updateUser(userId, updateData);
      const { password_hash, ...userWithoutPassword } = updatedUser;

      successResponse(res, userWithoutPassword, '更新用户信息成功');

    } catch (error) {
      next(error);
    }
  };

  // 修改密码
  changePassword = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user!.user_id;
      const { old_password, new_password } = req.body;

      if (!old_password || !new_password) {
        throw new AppError('原密码和新密码不能为空', 400);
      }

      // 验证新密码强度
      const passwordValidation = validatePasswordStrength(new_password);
      if (!passwordValidation.isValid) {
        throw new AppError(passwordValidation.message, 400);
      }

      await this.userService.changePassword(userId, old_password, new_password);

      // 修改密码后，使所有令牌失效
      try {
        await RedisService.del(`token:${userId}`);
      } catch (redisError) {
        console.warn('Redis操作失败:', redisError);
      }

      successResponse(res, null, '密码修改成功，请重新登录');

    } catch (error) {
      next(error);
    }
  };
}

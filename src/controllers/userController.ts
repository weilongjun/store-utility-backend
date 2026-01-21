import { Request, Response, NextFunction } from 'express';
import { UserService } from '../services/userService';
import { PermissionService } from '../services/permissionService';
import { successResponse, paginationResponse } from '../utils/response';
import { AppError } from '../types';
import { generateRandomPassword, validatePasswordStrength } from '../utils/password';

export class UserController {
  private userService: UserService;
  private permissionService: PermissionService;

  constructor() {
    this.userService = new UserService();
    this.permissionService = new PermissionService();
  }

  // 获取用户列表
  getUsers = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { page = 1, limit = 10, role, search, sort = 'created_time', order = 'desc' } = req.query;
      
      const filters = { role, search, sort, order };
      
      const { users, total } = await this.userService.getUsers(
        Number(page),
        Number(limit),
        filters
      );

      // 移除密码字段
      const usersWithoutPassword = users.map(user => {
        const { password_hash, ...userWithoutPassword } = user;
        return userWithoutPassword;
      });

      paginationResponse(res, usersWithoutPassword, total, Number(page), Number(limit));
      return;

    } catch (error) {
      next(error);
    }
  };

  // 获取用户详情
  getUserById = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = parseInt(req.params.id);
      
      const user = await this.userService.findById(userId);
      if (!user) {
        throw new AppError('用户不存在', 404);
      }

      const { password_hash, ...userWithoutPassword } = user;
      successResponse(res, userWithoutPassword);

    } catch (error) {
      next(error);
    }
  };

  // 创建用户
  createUser = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userData = req.body;

      // 验证密码强度
      if (userData.password) {
        const passwordValidation = validatePasswordStrength(userData.password);
        if (!passwordValidation.isValid) {
          throw new AppError(passwordValidation.message, 400);
        }
      }

      // 获取当前用户ID用于权限分配
      const currentUserId = (req as any).user.user_id;

      const newUser = await this.userService.createUser(userData, currentUserId);
      const { password_hash, ...userWithoutPassword } = newUser;

      successResponse(res, userWithoutPassword, '用户创建成功', 201);

    } catch (error) {
      next(error);
    }
  };

  // 更新用户
  updateUser = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = parseInt(req.params.id);
      const updateData = req.body;

      // 不允许通过此接口修改密码
      if (updateData.password || updateData.password_hash) {
        throw new AppError('请使用专门的接口修改密码', 400);
      }

      const updatedUser = await this.userService.updateUser(userId, updateData);
      const { password_hash, ...userWithoutPassword } = updatedUser;

      successResponse(res, userWithoutPassword, '用户更新成功');

    } catch (error) {
      next(error);
    }
  };

  // 删除用户
  deleteUser = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = parseInt(req.params.id);
      
      await this.userService.deleteUser(userId);
      
      successResponse(res, null, '用户删除成功');

    } catch (error) {
      next(error);
    }
  };

  // 重置用户密码
  resetPassword = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = parseInt(req.params.id);
      const { new_password } = req.body;

      let password = new_password;
      
      // 如果没有提供新密码，生成随机密码
      if (!password) {
        password = generateRandomPassword(8);
      }

      // 验证密码强度
      const passwordValidation = validatePasswordStrength(password);
      if (!passwordValidation.isValid) {
        throw new AppError(passwordValidation.message, 400);
      }

      await this.userService.resetPassword(userId, password);

      successResponse(res, { 
        new_password: new_password ? undefined : password 
      }, '密码重置成功');

    } catch (error) {
      next(error);
    }
  };

  // 启用/禁用用户
  toggleUserStatus = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = parseInt(req.params.id);
      
      const updatedUser = await this.userService.toggleUserStatus(userId);
      const { password_hash, ...userWithoutPassword } = updatedUser;

      const message = updatedUser.status === 'active' ? '用户已启用' : '用户已禁用';
      successResponse(res, userWithoutPassword, message);

    } catch (error) {
      next(error);
    }
  };

  // 获取用户的权限列表
  getUserPermissions = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = parseInt(req.params.id);
      
      const permissions = await this.permissionService.getUserPermissions(userId);
      
      successResponse(res, permissions);

    } catch (error) {
      next(error);
    }
  };

  // 为用户分配权限
  assignUserPermissions = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = parseInt(req.params.id);
      const { permission_ids } = req.body;

      if (!Array.isArray(permission_ids)) {
        throw new AppError('permission_ids 必须是数组', 400);
      }

      // 获取当前用户ID
      const currentUserId = (req as any).user.user_id;

      await this.permissionService.assignPermissions(
        { user_id: userId, permission_ids },
        currentUserId
      );

      successResponse(res, null, '权限分配成功');

    } catch (error) {
      next(error);
    }
  };

  // 获取用户及其权限
  getUserWithPermissions = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = parseInt(req.params.id);
      
      const user = await this.userService.getUserWithPermissions(userId);
      if (!user) {
        throw new AppError('用户不存在', 404);
      }

      successResponse(res, user);

    } catch (error) {
      next(error);
    }
  };
}

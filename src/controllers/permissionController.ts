import { Request, Response, NextFunction } from 'express';
import { PermissionService } from '../services/permissionService';
import { successResponse } from '../utils/response';
import { AppError } from '../types';

export class PermissionController {
  private permissionService: PermissionService;

  constructor() {
    this.permissionService = new PermissionService();
  }

  // 获取所有权限
  getAllPermissions = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const permissions = await this.permissionService.getAllPermissions();
      successResponse(res, permissions);
    } catch (error) {
      next(error);
    }
  };

  // 获取分组的权限
  getGroupedPermissions = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const groups = await this.permissionService.getGroupedPermissions();
      successResponse(res, groups);
    } catch (error) {
      next(error);
    }
  };

  // 获取用户的权限
  getUserPermissions = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = parseInt(req.params.userId);
      const permissions = await this.permissionService.getUserPermissions(userId);
      successResponse(res, permissions);
    } catch (error) {
      next(error);
    }
  };

  // 为用户分配权限
  assignPermissions = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = parseInt(req.params.userId);
      const { permission_ids } = req.body;

      if (!Array.isArray(permission_ids)) {
        throw new AppError('permission_ids 必须是数组', 400);
      }

      // 从token中获取当前用户ID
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

  // 添加单个权限
  addPermission = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = parseInt(req.params.userId);
      const { permission_id } = req.body;

      if (!permission_id) {
        throw new AppError('permission_id 是必需的', 400);
      }

      const currentUserId = (req as any).user.user_id;

      await this.permissionService.addPermission(userId, permission_id, currentUserId);

      successResponse(res, null, '权限添加成功');
    } catch (error) {
      next(error);
    }
  };

  // 移除单个权限
  removePermission = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = parseInt(req.params.userId);
      const permissionId = parseInt(req.params.permissionId);

      await this.permissionService.removePermission(userId, permissionId);

      successResponse(res, null, '权限移除成功');
    } catch (error) {
      next(error);
    }
  };

  // 检查用户是否有某个权限
  checkPermission = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = parseInt(req.params.userId);
      const { permission_code } = req.query;

      if (!permission_code || typeof permission_code !== 'string') {
        throw new AppError('permission_code 是必需的', 400);
      }

      const hasPermission = await this.permissionService.hasPermission(userId, permission_code);

      successResponse(res, { has_permission: hasPermission });
    } catch (error) {
      next(error);
    }
  };
}




























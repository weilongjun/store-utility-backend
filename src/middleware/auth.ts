import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { AppError, JwtPayload } from '../types';
import { RedisService } from '../config/redis';
import { PermissionService } from '../services/permissionService';

// 扩展Request接口
declare global {
  namespace Express {
    interface Request {
      user?: JwtPayload;
    }
  }
}

// JWT认证中间件
export const authenticateToken = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.split(' ')[1];

    if (!token) {
      throw new AppError('访问令牌缺失', 401);
    }

    // 检查token是否在黑名单中 (临时禁用Redis检查)
    // const isBlacklisted = await RedisService.exists(`blacklist:${token}`);
    // if (isBlacklisted) {
    //   throw new AppError('访问令牌已失效', 401);
    // }

    // 验证token
    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as JwtPayload;
    req.user = decoded;

    next();
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) {
      next(new AppError('无效的访问令牌', 401));
    } else if (error instanceof jwt.TokenExpiredError) {
      next(new AppError('访问令牌已过期', 401));
    } else {
      next(error);
    }
  }
};

// 角色权限检查中间件
export const requireRole = (roles: string[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return next(new AppError('用户信息缺失', 401));
    }

    if (!roles.includes(req.user.role)) {
      return next(new AppError('权限不足', 403));
    }

    next();
  };
};

// 门店权限检查中间件
export const checkStoreAccess = async (req: Request, res: Response, next: NextFunction) => {
  try {
    if (!req.user) {
      throw new AppError('用户信息缺失', 401);
    }

    const { role, store_id: userStoreId } = req.user;
    const requestedStoreId = parseInt(req.params.storeId || req.body.store_id);

    // 管理员可以访问所有门店
    if (role === 'admin') {
      return next();
    }

    // 门店员工只能访问自己的门店
    if (role === 'staff' && userStoreId !== requestedStoreId) {
      throw new AppError('无权访问该门店数据', 403);
    }

    next();
  } catch (error) {
    next(error);
  }
};

// 可选认证中间件（用于公开接口）
export const optionalAuth = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const authHeader = req.headers.authorization;
    const token = authHeader && authHeader.split(' ')[1];

    if (token) {
      const decoded = jwt.verify(token, process.env.JWT_SECRET!) as JwtPayload;
      req.user = decoded;
    }

    next();
  } catch (error) {
    // 忽略认证错误，继续执行
    next();
  }
};

// 权限检查中间件 - 检查单个权限
export const checkPermission = (permissionCode: string) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.user) {
        throw new AppError('用户信息缺失', 401);
      }

      const { user_id, role, store_id } = req.user;

      // 管理员自动拥有所有权限
      if (role === 'admin') {
        return next();
      }

      // 员工对自己门店的基础查看权限（不需要额外授权）
      const staffBasicPermissions = ['store.view', 'contract.view', 'payment.view', 'utility.view', 'statistics.view'];
      if (role === 'staff' && staffBasicPermissions.includes(permissionCode)) {
        // 员工可以查看，但仍受 checkStoreAccess 限制，只能看自己门店的数据
        return next();
      }

      // 检查用户是否有该权限
      const permissionService = new PermissionService();
      const hasPermission = await permissionService.hasPermission(user_id, permissionCode);

      if (!hasPermission) {
        throw new AppError('权限不足，需要权限: ' + permissionCode, 403);
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};

// 权限检查中间件 - 检查多个权限（需要全部满足）
export const checkAllPermissions = (permissionCodes: string[]) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.user) {
        throw new AppError('用户信息缺失', 401);
      }

      const { user_id, role } = req.user;

      // 管理员自动拥有所有权限
      if (role === 'admin') {
        return next();
      }

      // 检查用户是否拥有所有权限
      const permissionService = new PermissionService();
      for (const code of permissionCodes) {
        const hasPermission = await permissionService.hasPermission(user_id, code);
        if (!hasPermission) {
          throw new AppError('权限不足，需要权限: ' + code, 403);
        }
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};

// 权限检查中间件 - 检查多个权限（满足任意一个即可）
export const checkAnyPermission = (permissionCodes: string[]) => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      if (!req.user) {
        throw new AppError('用户信息缺失', 401);
      }

      const { user_id, role } = req.user;

      // 管理员自动拥有所有权限
      if (role === 'admin') {
        return next();
      }

      // 检查用户是否拥有任意一个权限
      const permissionService = new PermissionService();
      const hasPermission = await permissionService.hasAnyPermission(user_id, permissionCodes);

      if (!hasPermission) {
        throw new AppError('权限不足，需要以下任意权限: ' + permissionCodes.join(', '), 403);
      }

      next();
    } catch (error) {
      next(error);
    }
  };
};

// 导出别名以保持兼容性
export const authenticate = authenticateToken;

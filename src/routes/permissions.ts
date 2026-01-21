import { Router } from 'express';
import { PermissionController } from '../controllers/permissionController';
import { authenticateToken, requireRole } from '../middleware/auth';

const router = Router();
const permissionController = new PermissionController();

// 所有权限路由都需要认证
router.use(authenticateToken);

// 获取所有权限（只有管理员可以查看）
router.get('/', requireRole(['admin']), permissionController.getAllPermissions);

// 获取分组的权限（只有管理员可以查看）
router.get('/grouped', requireRole(['admin']), permissionController.getGroupedPermissions);

// 获取指定用户的权限（只有管理员可以查看）
router.get('/user/:userId', requireRole(['admin']), permissionController.getUserPermissions);

// 为用户分配权限（只有管理员可以操作）
router.post('/user/:userId/assign', requireRole(['admin']), permissionController.assignPermissions);

// 为用户添加单个权限（只有管理员可以操作）
router.post('/user/:userId/add', requireRole(['admin']), permissionController.addPermission);

// 移除用户的单个权限（只有管理员可以操作）
router.delete('/user/:userId/:permissionId', requireRole(['admin']), permissionController.removePermission);

// 检查用户是否有某个权限（只有管理员可以查询）
router.get('/user/:userId/check', requireRole(['admin']), permissionController.checkPermission);

export default router;




























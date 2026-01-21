import { Router } from 'express';
import { UserController } from '../controllers/userController';
import { validate, validateQuery } from '../utils/validation';
import { userValidation, paginationValidation } from '../utils/validation';
import { authenticateToken, requireRole } from '../middleware/auth';

const router = Router();
const userController = new UserController();

// 获取用户列表
router.get('/', authenticateToken, requireRole(['admin', 'manager']), validateQuery(paginationValidation), userController.getUsers);

// 获取用户详情
router.get('/:id', authenticateToken, requireRole(['admin', 'manager']), userController.getUserById);

// 创建用户
router.post('/', authenticateToken, requireRole(['admin']), validate(userValidation.create), userController.createUser);

// 更新用户
router.put('/:id', authenticateToken, requireRole(['admin']), validate(userValidation.update), userController.updateUser);

// 删除用户
router.delete('/:id', authenticateToken, requireRole(['admin']), userController.deleteUser);

// 重置用户密码
router.put('/:id/reset-password', authenticateToken, requireRole(['admin']), userController.resetPassword);

// 启用/禁用用户
router.put('/:id/status', authenticateToken, requireRole(['admin']), userController.toggleUserStatus);

// 获取用户的权限列表
router.get('/:id/permissions', authenticateToken, requireRole(['admin']), userController.getUserPermissions);

// 为用户分配权限
router.post('/:id/permissions', authenticateToken, requireRole(['admin']), userController.assignUserPermissions);

// 获取用户及其权限
router.get('/:id/with-permissions', authenticateToken, requireRole(['admin']), userController.getUserWithPermissions);

export default router;

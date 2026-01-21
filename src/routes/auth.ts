import { Router } from 'express';
import { AuthController } from '../controllers/authController';
import { validate } from '../utils/validation';
import { userValidation } from '../utils/validation';
import { authenticateToken } from '../middleware/auth';

const router = Router();
const authController = new AuthController();

// 用户登录
router.post('/login', validate(userValidation.login), authController.login);

// 用户登出
router.post('/logout', authenticateToken, authController.logout);

// 刷新令牌
router.post('/refresh', authenticateToken, authController.refreshToken);

// 获取当前用户信息
router.get('/profile', authenticateToken, authController.getProfile);

// 更新用户信息
router.put('/profile', authenticateToken, validate(userValidation.update), authController.updateProfile);

// 修改密码
router.put('/password', authenticateToken, authController.changePassword);

export default router;

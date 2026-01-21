import { Router } from 'express';
import { BackupController } from '../controllers/backupController';
import { authenticate } from '../middleware/auth';

const router = Router();
const backupController = new BackupController();

// 所有备份操作都需要认证
router.use(authenticate);

// 创建备份
router.post('/', backupController.createBackup);

// 获取备份列表
router.get('/', backupController.getBackupList);

// 恢复备份
router.post('/restore', backupController.restoreBackup);

// 上传并恢复备份
router.post('/upload', backupController.uploadAndRestore);

// 下载备份
router.get('/download/:filename', backupController.downloadBackup);

// 删除备份
router.delete('/:filename', backupController.deleteBackup);

// 清理旧备份
router.post('/cleanup', backupController.cleanOldBackups);

export default router;

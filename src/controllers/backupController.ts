import { Request, Response, NextFunction } from 'express';
import { BackupService } from '../services/backupService';
import { successResponse } from '../utils/response';
import { AppError } from '../types';
import multer from 'multer';
import path from 'path';

// 配置文件上传
const upload = multer({
  dest: path.join(process.cwd(), 'temp'),
  fileFilter: (req, file, cb) => {
    if (file.originalname.endsWith('.sql')) {
      cb(null, true);
    } else {
      cb(new Error('只允许上传.sql文件'));
    }
  },
  limits: {
    fileSize: 100 * 1024 * 1024 // 100MB
  }
});

export class BackupController {
  private backupService: BackupService;

  constructor() {
    this.backupService = new BackupService();
  }

  // 创建备份
  createBackup = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      // 只有管理员可以创建备份
      if (req.user?.role !== 'admin') {
        throw new AppError('只有管理员可以创建备份', 403);
      }

      const backup = await this.backupService.createBackup();
      
      successResponse(res, backup, '备份创建成功', 201);
    } catch (error) {
      next(error);
    }
  };

  // 获取备份列表
  getBackupList = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      // 只有管理员可以查看备份列表
      if (req.user?.role !== 'admin') {
        throw new AppError('只有管理员可以查看备份列表', 403);
      }

      const backups = await this.backupService.getBackupList();
      
      successResponse(res, backups);
    } catch (error) {
      next(error);
    }
  };

  // 恢复备份
  restoreBackup = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      // 只有管理员可以恢复备份
      if (req.user?.role !== 'admin') {
        throw new AppError('只有管理员可以恢复备份', 403);
      }

      const { filename } = req.body;
      
      if (!filename) {
        throw new AppError('请指定要恢复的备份文件', 400);
      }

      const backupPath = await this.backupService.downloadBackup(filename);
      await this.backupService.restoreBackup(backupPath);
      
      successResponse(res, null, '数据恢复成功');
    } catch (error) {
      next(error);
    }
  };

  // 上传并恢复备份
  uploadAndRestore = [
    upload.single('backup'),
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        // 只有管理员可以上传恢复备份
        if (req.user?.role !== 'admin') {
          throw new AppError('只有管理员可以上传恢复备份', 403);
        }

        if (!req.file) {
          throw new AppError('请上传备份文件', 400);
        }

        await this.backupService.restoreBackup(req.file.path);
        
        // 删除临时文件
        const fs = require('fs');
        fs.unlinkSync(req.file.path);
        
        successResponse(res, null, '备份上传并恢复成功');
      } catch (error) {
        // 清理临时文件
        if (req.file) {
          const fs = require('fs');
          try {
            fs.unlinkSync(req.file.path);
          } catch (e) {
            console.error('清理临时文件失败:', e);
          }
        }
        next(error);
      }
    }
  ];

  // 下载备份
  downloadBackup = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      // 只有管理员可以下载备份
      if (req.user?.role !== 'admin') {
        throw new AppError('只有管理员可以下载备份', 403);
      }

      const { filename } = req.params;
      const backupPath = await this.backupService.downloadBackup(filename);
      
      res.download(backupPath, filename, (err) => {
        if (err) {
          console.error('下载备份文件失败:', err);
          next(new AppError('下载备份文件失败', 500));
        }
      });
    } catch (error) {
      next(error);
    }
  };

  // 删除备份
  deleteBackup = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      // 只有管理员可以删除备份
      if (req.user?.role !== 'admin') {
        throw new AppError('只有管理员可以删除备份', 403);
      }

      const { filename } = req.params;
      await this.backupService.deleteBackup(filename);
      
      successResponse(res, null, '备份删除成功');
    } catch (error) {
      next(error);
    }
  };

  // 清理旧备份
  cleanOldBackups = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      // 只有管理员可以清理备份
      if (req.user?.role !== 'admin') {
        throw new AppError('只有管理员可以清理备份', 403);
      }

      const { daysToKeep = 30 } = req.body;
      const deletedCount = await this.backupService.cleanOldBackups(Number(daysToKeep));
      
      successResponse(res, { deletedCount }, `已清理 ${deletedCount} 个旧备份文件`);
    } catch (error) {
      next(error);
    }
  };
}

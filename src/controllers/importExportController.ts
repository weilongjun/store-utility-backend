import { Request, Response, NextFunction } from 'express';
import { ExportService } from '../services/exportService';
import { ImportService } from '../services/importService';
import { successResponse } from '../utils/response';
import { AppError } from '../types';
import multer from 'multer';
import path from 'path';

// 配置文件上传
const upload = multer({
  dest: path.join(process.cwd(), 'temp'),
  fileFilter: (req, file, cb) => {
    if (file.originalname.endsWith('.xlsx') || file.originalname.endsWith('.xls')) {
      cb(null, true);
    } else {
      cb(new Error('只允许上传Excel文件(.xlsx, .xls)'));
    }
  },
  limits: {
    fileSize: 10 * 1024 * 1024 // 10MB
  }
});

export class ImportExportController {
  private exportService: ExportService;
  private importService: ImportService;

  constructor() {
    this.exportService = new ExportService();
    this.importService = new ImportService();
  }

  // 导出水电费记录
  exportUtilityRecords = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const filters = req.query;
      const user = req.user!;

      // 权限检查：员工只能导出自己门店的数据
      if (user.role === 'staff' && user.store_id) {
        (filters as any).store_id = user.store_id.toString();
      }

      const filePath = await this.exportService.exportUtilityRecords(filters);
      const fileName = path.basename(filePath);

      res.download(filePath, fileName, (err) => {
        if (err) {
          console.error('下载导出文件失败:', err);
          next(new AppError('下载文件失败', 500));
        } else {
          // 异步删除临时文件
          setTimeout(() => {
            const fs = require('fs');
            try {
              fs.unlinkSync(filePath);
            } catch (e) {
              console.error('删除临时文件失败:', e);
            }
          }, 5000);
        }
      });
    } catch (error) {
      next(error);
    }
  };

  // 导出门店信息
  exportStores = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const filters = req.query;
      const filePath = await this.exportService.exportStores(filters);
      const fileName = path.basename(filePath);

      res.download(filePath, fileName, (err) => {
        if (err) {
          console.error('下载导出文件失败:', err);
          next(new AppError('下载文件失败', 500));
        } else {
          setTimeout(() => {
            const fs = require('fs');
            try {
              fs.unlinkSync(filePath);
            } catch (e) {
              console.error('删除临时文件失败:', e);
            }
          }, 5000);
        }
      });
    } catch (error) {
      next(error);
    }
  };

  // 导出租金记录
  exportRentRecords = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const filters = req.query;
      const user = req.user!;

      if (user.role === 'staff' && user.store_id) {
        (filters as any).store_id = user.store_id.toString();
      }

      const filePath = await this.exportService.exportRentRecords(filters);
      const fileName = path.basename(filePath);

      res.download(filePath, fileName, (err) => {
        if (err) {
          console.error('下载导出文件失败:', err);
          next(new AppError('下载文件失败', 500));
        } else {
          setTimeout(() => {
            const fs = require('fs');
            try {
              fs.unlinkSync(filePath);
            } catch (e) {
              console.error('删除临时文件失败:', e);
            }
          }, 5000);
        }
      });
    } catch (error) {
      next(error);
    }
  };

  // 导出统计报表
  exportStatisticsReport = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { type, startDate, endDate, storeId, storeIds, yearMonth, year, quarter, feeTypes, dateRangeType } = req.query;
      
      const validTypes = ['monthly', 'store', 'summary', 'statistics-table', 'yearly', 'cost_analysis', 'trend'];
      if (!type || !validTypes.includes(type as string)) {
        throw new AppError('无效的报表类型', 400);
      }

      const params = {
        type: type as 'monthly' | 'store' | 'summary' | 'statistics-table' | 'yearly' | 'cost_analysis' | 'trend',
        startDate: startDate as string,
        endDate: endDate as string,
        storeId: storeId ? Number(storeId) : undefined,
        storeIds: storeIds as string,
        yearMonth: yearMonth as string,
        year: year as string,
        quarter: quarter as string,
        feeTypes: feeTypes as string,
        dateRangeType: dateRangeType as string
      };

      const filePath = await this.exportService.exportStatisticsReport(params);
      const fileName = path.basename(filePath);

      res.download(filePath, fileName, (err) => {
        if (err) {
          console.error('下载导出文件失败:', err);
          next(new AppError('下载文件失败', 500));
        } else {
          setTimeout(() => {
            const fs = require('fs');
            try {
              fs.unlinkSync(filePath);
            } catch (e) {
              console.error('删除临时文件失败:', e);
            }
          }, 5000);
        }
      });
    } catch (error) {
      next(error);
    }
  };

  // 导入水电费记录
  importUtilityRecords = [
    upload.single('file'),
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.file) {
          throw new AppError('请上传Excel文件', 400);
        }

        const user = req.user!;
        const result = await this.importService.importUtilityRecords(req.file.path, user.user_id);

        // 清理临时文件
        const fs = require('fs');
        try {
          fs.unlinkSync(req.file.path);
        } catch (e) {
          console.error('删除临时文件失败:', e);
        }

        successResponse(res, result, '导入完成');
      } catch (error) {
        // 清理临时文件
        if (req.file) {
          const fs = require('fs');
          try {
            fs.unlinkSync(req.file.path);
          } catch (e) {
            console.error('删除临时文件失败:', e);
          }
        }
        next(error);
      }
    }
  ];

  // 导入门店信息
  importStores = [
    upload.single('file'),
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        // 只有管理员可以导入门店信息
        if (req.user?.role !== 'admin') {
          throw new AppError('只有管理员可以导入门店信息', 403);
        }

        if (!req.file) {
          throw new AppError('请上传Excel文件', 400);
        }

        const result = await this.importService.importStores(req.file.path);

        // 清理临时文件
        const fs = require('fs');
        try {
          fs.unlinkSync(req.file.path);
        } catch (e) {
          console.error('删除临时文件失败:', e);
        }

        successResponse(res, result, '导入完成');
      } catch (error) {
        if (req.file) {
          const fs = require('fs');
          try {
            fs.unlinkSync(req.file.path);
          } catch (e) {
            console.error('删除临时文件失败:', e);
          }
        }
        next(error);
      }
    }
  ];

  // 导入租金记录
  importRentRecords = [
    upload.single('file'),
    async (req: Request, res: Response, next: NextFunction): Promise<void> => {
      try {
        if (!req.file) {
          throw new AppError('请上传Excel文件', 400);
        }

        const user = req.user!;
        const result = await this.importService.importRentRecords(req.file.path, user.user_id);

        // 清理临时文件
        const fs = require('fs');
        try {
          fs.unlinkSync(req.file.path);
        } catch (e) {
          console.error('删除临时文件失败:', e);
        }

        successResponse(res, result, '导入完成');
      } catch (error) {
        if (req.file) {
          const fs = require('fs');
          try {
            fs.unlinkSync(req.file.path);
          } catch (e) {
            console.error('删除临时文件失败:', e);
          }
        }
        next(error);
      }
    }
  ];

  // 下载导入模板
  downloadTemplate = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { type } = req.params;
      
      if (!type || !['utility', 'store', 'rent'].includes(type)) {
        throw new AppError('无效的模板类型', 400);
      }

      const filePath = await this.importService.generateTemplate(type as 'utility' | 'store' | 'rent');
      const fileName = path.basename(filePath);

      res.download(filePath, fileName, (err) => {
        if (err) {
          console.error('下载模板文件失败:', err);
          next(new AppError('下载模板失败', 500));
        }
      });
    } catch (error) {
      next(error);
    }
  };
}

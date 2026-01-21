import { Request, Response, NextFunction } from 'express';
import { RentService } from '../services/rentService';
import { successResponse, paginationResponse } from '../utils/response';
import { AppError } from '../types';

export class RentController {
  private rentService: RentService;

  constructor() {
    this.rentService = new RentService();
  }

  // 获取租金记录列表
  getRentRecords = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { page = 1, limit = 10, store_id, year, month, year_month, payment_status, start_date, end_date } = req.query;
      const user = req.user;

      let filters: any = { store_id, year, month, year_month, payment_status, start_date, end_date };
      
      // 如果是门店员工，只能查看自己门店的记录
      if (user && user.role === 'staff' && user.store_id) {
        filters.store_id = user.store_id;
      }

      const { records, total } = await this.rentService.getRentRecords(
        Number(page),
        Number(limit),
        filters
      );

      paginationResponse(res, records, total, Number(page), Number(limit));

    } catch (error) {
      next(error);
    }
  };

  // 获取租金记录详情
  getRentRecordById = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const recordId = parseInt(req.params.id);
      const user = req.user!;
      
      const record = await this.rentService.getRentRecordById(recordId);
      if (!record) {
        throw new AppError('记录不存在', 404);
      }

      // 权限检查：门店员工只能查看自己门店的记录
      if (user.role === 'staff' && user.store_id !== record.store_id) {
        throw new AppError('无权访问该记录', 403);
      }

      successResponse(res, record);

    } catch (error) {
      next(error);
    }
  };

  // 创建租金记录
  createRentRecord = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const recordData = req.body;
      const user = req.user!;

      // 验证必填字段
      if (!recordData.store_id) {
        throw new AppError('门店ID不能为空', 400);
      }
      if (!recordData.year_month) {
        throw new AppError('年月不能为空', 400);
      }
      if (!recordData.rent_amount) {
        throw new AppError('租金金额不能为空', 400);
      }

      const newRecord = await this.rentService.createRentRecord(recordData, user.user_id);
      
      successResponse(res, newRecord, '租金记录创建成功', 201);

    } catch (error) {
      next(error);
    }
  };

  // 更新租金记录
  updateRentRecord = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const recordId = parseInt(req.params.id);
      const updateData = req.body;
      const user = req.user!;

      const updatedRecord = await this.rentService.updateRentRecord(recordId, updateData, user.user_id);

      successResponse(res, updatedRecord, '租金记录更新成功');

    } catch (error) {
      next(error);
    }
  };

  // 删除租金记录
  deleteRentRecord = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const recordId = parseInt(req.params.id);
      
      await this.rentService.deleteRentRecord(recordId);
      
      successResponse(res, null, '租金记录删除成功');

    } catch (error) {
      next(error);
    }
  };

  // 批量导入租金记录
  batchImportRentRecords = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { records } = req.body;
      const user = req.user!;

      if (!Array.isArray(records) || records.length === 0) {
        throw new AppError('导入数据不能为空', 400);
      }

      const result = await this.rentService.batchImportRentRecords(records, user.user_id);

      successResponse(res, result, '批量导入完成');

    } catch (error) {
      next(error);
    }
  };

  // 导出租金记录
  exportRentRecords = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { store_id, year_month, payment_status, start_date, end_date } = req.query;
      const user = req.user!;

      let filters: any = { store_id, year_month, payment_status, start_date, end_date };
      
      // 如果是门店员工，只能导出自己门店的记录
      if (user.role === 'staff' && user.store_id) {
        filters.store_id = user.store_id;
      }

      // 获取所有符合条件的记录（不分页）
      const { records } = await this.rentService.getRentRecords(1, 10000, filters);

      // 这里应该生成Excel文件，暂时返回数据
      successResponse(res, records, '导出成功');

    } catch (error) {
      next(error);
    }
  };
}
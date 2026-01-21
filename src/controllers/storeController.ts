import { Request, Response, NextFunction } from 'express';
import { StoreService } from '../services/storeService';
import { successResponse, paginationResponse } from '../utils/response';
import { AppError } from '../types';

export class StoreController {
  private storeService: StoreService;

  constructor() {
    this.storeService = new StoreService();
  }

  // 获取门店列表
  getStores = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { page = 1, limit = 10, region, status, search, sort = 'store_id', order = 'desc' } = req.query;
      const user = req.user;

      // 根据用户角色过滤数据
      let filters: any = { region, status, search, sort, order };
      
      // 如果是门店员工，只能查看自己的门店
      if (user && user.role === 'staff' && user.store_id) {
        const store = await this.storeService.getStoreById(user.store_id);
        if (!store) {
          throw new AppError('门店不存在', 404);
        }
        successResponse(res, [store], '获取门店信息成功');
        return;
      }

      const { stores, total } = await this.storeService.getStores(
        Number(page),
        Number(limit),
        filters
      );

      paginationResponse(res, stores, total, Number(page), Number(limit));

    } catch (error) {
      next(error);
    }
  };

  // 获取门店详情
  getStoreById = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const storeId = parseInt(req.params.id);
      
      const store = await this.storeService.getStoreById(storeId);
      if (!store) {
        throw new AppError('门店不存在', 404);
      }

      successResponse(res, store);
      return;

    } catch (error) {
      next(error);
    }
  };

  // 创建门店
  createStore = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const storeData = req.body;

      const newStore = await this.storeService.createStore(storeData);

      successResponse(res, newStore, '门店创建成功', 201);
      return;

    } catch (error) {
      next(error);
    }
  };

  // 更新门店
  updateStore = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const storeId = parseInt(req.params.id);
      const updateData = req.body;

      const updatedStore = await this.storeService.updateStore(storeId, updateData);

      successResponse(res, updatedStore, '门店更新成功');

    } catch (error) {
      next(error);
    }
  };

  // 删除门店
  deleteStore = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const storeId = parseInt(req.params.id);
      
      await this.storeService.deleteStore(storeId);
      
      successResponse(res, null, '门店删除成功');

    } catch (error) {
      next(error);
    }
  };

  // 获取门店统计信息
  getStoreStatistics = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const storeId = parseInt(req.params.id);
      
      const statistics = await this.storeService.getStoreStatistics(storeId);
      if (!statistics) {
        throw new AppError('门店不存在', 404);
      }

      successResponse(res, statistics);

    } catch (error) {
      next(error);
    }
  };

  // 获取门店水电费记录
  getStoreUtilityRecords = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const storeId = parseInt(req.params.id);
      const { page = 1, limit = 10, year_month, payment_status, start_date, end_date } = req.query;

      const filters = { year_month, payment_status, start_date, end_date };
      const { records, total } = await this.storeService.getStoreUtilityRecords(
        storeId,
        Number(page),
        Number(limit),
        filters
      );

      paginationResponse(res, records, total, Number(page), Number(limit));

    } catch (error) {
      next(error);
    }
  };
}

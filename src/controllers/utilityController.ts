import { Request, Response, NextFunction } from 'express';
import { UtilityService } from '../services/utilityService';
import { successResponse, paginationResponse } from '../utils/response';
import { AppError } from '../types';

export class UtilityController {
  private utilityService: UtilityService;

  constructor() {
    this.utilityService = new UtilityService();
  }

  // 获取水电费记录列表
  getUtilityRecords = async (req: Request, res: Response, next: NextFunction) => {
    try {
      console.log('原始请求URL:', req.url);
      console.log('原始查询字符串:', req.query);
      
      const { page = 1, limit = 10, store_id, store_name, year, month, year_month, utility_type, payment_status, start_date, end_date, search } = req.query;
      const user = req.user;

      console.log('解构后的查询参数:', { page, limit, store_id, store_name, year, month, year_month, utility_type, payment_status, start_date, end_date, search });

      // 处理年月筛选参数
      let yearMonthFilter = year_month;
      let monthOnlyFilter = undefined;
      let yearOnlyFilter = undefined;
      
      if (year && month) {
        // 如果前端传递了year和month，组合成year_month格式
        const yearStr = String(year);
        const monthStr = String(month).padStart(2, '0');
        yearMonthFilter = `${yearStr}-${monthStr}`;
        console.log('前端传递年月参数:', { year, month, yearMonthFilter });
      } else if (year && !month) {
        // 如果只有年份，设置年份筛选（该年份所有月份）
        yearOnlyFilter = String(year);
        yearMonthFilter = undefined;
        console.log('只选择年份:', { year, yearOnlyFilter });
      } else if (!year && month) {
        // 如果只有月份，设置月份筛选（所有年份的该月份）
        monthOnlyFilter = String(month).padStart(2, '0');
        yearMonthFilter = undefined;
        console.log('只选择月份:', { month, monthOnlyFilter });
      }

      let filters: any = { store_id, store_name, year_month: yearMonthFilter, year_only: yearOnlyFilter, month_only: monthOnlyFilter, utility_type, payment_status, start_date, end_date, search };
      console.log('控制器筛选参数:', filters);
      console.log('⚠️ 重点检查 - store_name参数:', filters.store_name, '类型:', typeof filters.store_name);
      
      // 如果是门店员工，只能查看自己门店的记录
      if (user && user.role === 'staff' && user.store_id) {
        filters.store_id = user.store_id;
      }

      const { records, total } = await this.utilityService.getUtilityRecords(
        Number(page),
        Number(limit),
        filters
      );

      paginationResponse(res, records, total, Number(page), Number(limit));

    } catch (error) {
      next(error);
    }
  };

  // 获取水电费记录详情
  getUtilityRecordById = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const recordId = parseInt(req.params.id);
      const user = req.user!;
      
      const record = await this.utilityService.getUtilityRecordById(recordId);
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

  // 创建水电费记录
  createUtilityRecord = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const recordData = req.body;
      const user = req.user!;

      console.log('接收到的水电费数据:', recordData);

      // 验证必填字段
      if (!recordData.store_name && !recordData.store_id) {
        throw new AppError('门店名称不能为空', 400);
      }
      if (!recordData.record_date) {
        throw new AppError('记录日期不能为空', 400);
      }

      // 转换前端字段到后端字段
      const recordDate = new Date(recordData.record_date);
      const formattedDate = recordDate.toISOString().split('T')[0]; // YYYY-MM-DD格式
      const yearMonth = formattedDate.substring(0, 7); // YYYY-MM格式
      
      const backendData = {
        store_id: recordData.store_id || null,
        store_name: recordData.store_name || null,
        record_date: formattedDate,
        year_month: yearMonth,
        water_usage: recordData.water_usage || 0,
        water_price: recordData.water_price || recordData.water_unit_price || 0,
        electricity_usage: recordData.electricity_usage || 0,
        electricity_price: recordData.electricity_price || recordData.electricity_unit_price || 0,
        water_cost: recordData.water_cost || 0,
        electricity_cost: recordData.electricity_cost || 0,
        total_cost: recordData.total_cost || 0,
        remark: recordData.notes || recordData.remark || ''
      };

      console.log('转换后的后端数据:', backendData);

      // 调用服务层创建记录
      const newRecord = await this.utilityService.createUtilityRecord(backendData);
      console.log('创建的新记录:', newRecord);
      
      successResponse(res, newRecord, '水电费记录创建成功', 201);

    } catch (error) {
      console.error('创建水电费记录失败:', error);
      next(error);
    }
  };

  // 更新水电费记录
  updateUtilityRecord = async (req: Request, res: Response, next: NextFunction) => {
    try {
      console.log('=== 控制器：开始更新水电费记录 ===');
      const recordId = parseInt(req.params.id);
      const updateData = req.body;
      const user = req.user!;

      console.log('控制器接收到的参数:', { recordId, updateData, userId: user.user_id });

      // 转换前端字段到后端字段
      const backendData: any = {};
      if (updateData.store_name !== undefined) backendData.store_name = updateData.store_name;
      if (updateData.record_date) {
        backendData.record_date = updateData.record_date;
        // 处理日期格式，确保能正确提取年月
        const dateStr = typeof updateData.record_date === 'string' 
          ? updateData.record_date 
          : new Date(updateData.record_date).toISOString();
        backendData.year_month = dateStr.substring(0, 7);
      }
      if (updateData.water_usage !== undefined) backendData.water_usage = updateData.water_usage;
      if (updateData.water_price !== undefined) backendData.water_price = updateData.water_price;
      if (updateData.water_cost !== undefined) backendData.water_cost = updateData.water_cost;
      if (updateData.electricity_usage !== undefined) backendData.electricity_usage = updateData.electricity_usage;
      if (updateData.electricity_price !== undefined) backendData.electricity_price = updateData.electricity_price;
      if (updateData.electricity_cost !== undefined) backendData.electricity_cost = updateData.electricity_cost;
      if (updateData.total_cost !== undefined) backendData.total_cost = updateData.total_cost;
      if (updateData.payment_status) backendData.payment_status = updateData.payment_status;
      if (updateData.notes !== undefined) backendData.remark = updateData.notes;
      if (updateData.remark !== undefined) backendData.remark = updateData.remark;

      console.log('转换后的后端数据:', backendData);

      const updatedRecord = await this.utilityService.updateUtilityRecord(recordId, backendData, user.user_id);

      console.log('服务层返回的更新结果:', updatedRecord);
      successResponse(res, updatedRecord, '水电费记录更新成功');

    } catch (error) {
      console.error('=== 控制器：更新水电费记录失败 ===');
      console.error('错误详情:', error);
      console.error('错误堆栈:', error instanceof Error ? error.stack : 'No stack trace');
      next(error);
    }
  };

  // 删除水电费记录
  deleteUtilityRecord = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const recordId = parseInt(req.params.id);
      
      await this.utilityService.deleteUtilityRecord(recordId);
      
      successResponse(res, null, '水电费记录删除成功');

    } catch (error) {
      next(error);
    }
  };

  // 批量导入水电费记录
  batchImportUtilityRecords = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { records } = req.body;
      const user = req.user!;

      if (!Array.isArray(records) || records.length === 0) {
        throw new AppError('导入数据不能为空', 400);
      }

      const result = await this.utilityService.batchImportUtilityRecords(records, user.user_id);

      successResponse(res, result, '批量导入完成');

    } catch (error) {
      next(error);
    }
  };

  // 导出水电费记录
  exportUtilityRecords = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { store_id, year_month, payment_status, start_date, end_date } = req.query;
      const user = req.user!;

      let filters: any = { store_id, year_month, payment_status, start_date, end_date };
      
      // 如果是门店员工，只能导出自己门店的记录
      if (user.role === 'staff' && user.store_id) {
        filters.store_id = user.store_id;
      }

      // 获取所有符合条件的记录（不分页）
      const { records } = await this.utilityService.getUtilityRecords(1, 10000, filters);

      // 这里应该生成Excel文件，暂时返回数据
      successResponse(res, records, '导出成功');

    } catch (error) {
      next(error);
    }
  };
}

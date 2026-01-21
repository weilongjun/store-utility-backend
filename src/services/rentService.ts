import { query, transaction } from '../config/database';
import { AppError } from '../types';

export interface RentRecord {
  rent_record_id: number;
  store_id: number;
  record_year_month: string;
  rent_amount: number;
  payment_status: 'pending' | 'paid' | 'overdue';
  payment_date?: Date;
  remark?: string;
  created_time: Date;
  updated_time: Date;
  store_name?: string;
  store_code?: string;
}

export interface CreateRentRecordRequest {
  store_id: number;
  year_month: string;
  rent_amount: number;
  payment_status?: 'pending' | 'paid' | 'overdue';
  payment_date?: string;
  remark?: string;
}

export class RentService {
  // 获取租金记录列表
  async getRentRecords(page: number = 1, limit: number = 20, filters: any = {}): Promise<{ records: RentRecord[], total: number }> {
    try {
      // 构建查询条件
      let whereClause = 'WHERE 1=1';
      const params: any[] = [];

      if (filters.store_id) {
        whereClause += ' AND rr.store_id = ?';
        params.push(filters.store_id);
      }

      if (filters.year_month) {
        whereClause += ' AND rr.record_year_month = ?';
        params.push(filters.year_month);
      }

      if (filters.year) {
        whereClause += ' AND LEFT(rr.record_year_month, 4) = ?';
        params.push(filters.year);
      }

      if (filters.month) {
        whereClause += ' AND RIGHT(rr.record_year_month, 2) = ?';
        params.push(String(filters.month).padStart(2, '0'));
      }

      if (filters.payment_status) {
        whereClause += ' AND rr.payment_status = ?';
        params.push(filters.payment_status);
      }

      if (filters.start_date && filters.end_date) {
        whereClause += ' AND rr.record_year_month BETWEEN ? AND ?';
        params.push(filters.start_date.substring(0, 7), filters.end_date.substring(0, 7));
      }

      // 获取总数
      const countSql = `
        SELECT COUNT(*) as total 
        FROM rent_records rr 
        LEFT JOIN stores s ON rr.store_id = s.store_id 
        ${whereClause}
      `;
      const countResult = await query(countSql, params);
      const total = countResult[0].total;

      // 获取记录列表
      const offset = (page - 1) * limit;
      const sql = `
        SELECT 
          rr.rent_record_id,
          rr.store_id,
          rr.record_year_month,
          rr.rent_amount,
          rr.payment_status,
          rr.payment_date,
          rr.remark,
          rr.created_time,
          rr.updated_time,
          s.store_name,
          s.store_code
        FROM rent_records rr
        LEFT JOIN stores s ON rr.store_id = s.store_id
        ${whereClause}
        ORDER BY rr.record_year_month DESC, rr.rent_record_id DESC
        LIMIT ? OFFSET ?
      `;
      
      const records = await query(sql, [...params, limit, offset]);

      return { records, total };
    } catch (error) {
      console.error('获取租金记录失败:', error);
      return { records: [], total: 0 };
    }
  }

  // 根据ID获取租金记录
  async getRentRecordById(recordId: number): Promise<RentRecord | null> {
    try {
      const sql = `
        SELECT 
          rr.*,
          s.store_name,
          s.store_code
        FROM rent_records rr
        LEFT JOIN stores s ON rr.store_id = s.store_id
        WHERE rr.rent_record_id = ?
      `;
      
      const result = await query(sql, [recordId]);
      return result.length > 0 ? result[0] : null;
    } catch (error) {
      console.error('获取租金记录详情失败:', error);
      return null;
    }
  }

  // 创建租金记录
  async createRentRecord(recordData: CreateRentRecordRequest, createdBy?: number): Promise<RentRecord> {
    const {
      store_id, year_month, rent_amount, payment_status = 'pending', payment_date, remark
    } = recordData;

    // 验证门店是否存在
    const storeCheck = await query('SELECT store_id FROM stores WHERE store_id = ?', [store_id]);
    if (storeCheck.length === 0) {
      throw new AppError('门店不存在', 400);
    }

    // 检查该门店该月份是否已有记录
    const existingRecord = await query(
      'SELECT rent_record_id FROM rent_records WHERE store_id = ? AND record_year_month = ?',
      [store_id, year_month]
    );
    
    if (existingRecord.length > 0) {
      throw new AppError('该门店该月份的租金记录已存在', 400);
    }

    const sql = `
      INSERT INTO rent_records (
        store_id, record_year_month, rent_amount, payment_status, payment_date, remark
      ) VALUES (?, ?, ?, ?, ?, ?)
    `;
    
    const result = await query(sql, [
      store_id, year_month, rent_amount, payment_status, payment_date, remark
    ]);

    const newRecord = await this.getRentRecordById(result.insertId);
    
    if (!newRecord) {
      throw new AppError('创建租金记录失败', 500);
    }

    return newRecord;
  }

  // 更新租金记录
  async updateRentRecord(recordId: number, updateData: Partial<CreateRentRecordRequest>, updatedBy?: number): Promise<RentRecord> {
    // 检查记录是否存在
    const existingRecord = await this.getRentRecordById(recordId);
    if (!existingRecord) {
      throw new AppError('租金记录不存在', 404);
    }

    const allowedFields = ['rent_amount', 'payment_status', 'payment_date', 'remark'];
    const updateFields: string[] = [];
    const updateValues: any[] = [];

    Object.keys(updateData).forEach(key => {
      if (allowedFields.includes(key) && updateData[key as keyof CreateRentRecordRequest] !== undefined) {
        updateFields.push(`${key} = ?`);
        updateValues.push(updateData[key as keyof CreateRentRecordRequest]);
      }
    });

    if (updateFields.length === 0) {
      throw new AppError('没有可更新的字段', 400);
    }

    updateValues.push(recordId);
    const sql = `UPDATE rent_records SET ${updateFields.join(', ')} WHERE rent_record_id = ?`;
    
    await query(sql, updateValues);

    const updatedRecord = await this.getRentRecordById(recordId);
    if (!updatedRecord) {
      throw new AppError('更新租金记录失败', 500);
    }

    return updatedRecord;
  }

  // 删除租金记录
  async deleteRentRecord(recordId: number): Promise<void> {
    // 检查记录是否存在
    const record = await this.getRentRecordById(recordId);
    if (!record) {
      throw new AppError('租金记录不存在', 404);
    }

    const sql = 'DELETE FROM rent_records WHERE rent_record_id = ?';
    await query(sql, [recordId]);
  }

  // 批量导入租金记录
  async batchImportRentRecords(records: CreateRentRecordRequest[], createdBy?: number): Promise<{ success: number, failed: number, errors: string[] }> {
    let success = 0;
    let failed = 0;
    const errors: string[] = [];

    for (let i = 0; i < records.length; i++) {
      try {
        await this.createRentRecord(records[i], createdBy);
        success++;
      } catch (error) {
        failed++;
        errors.push(`第${i + 1}行: ${error instanceof Error ? error.message : '未知错误'}`);
      }
    }

    return { success, failed, errors };
  }

  // 获取门店租金统计
  async getStoreRentStatistics(storeId: number, startMonth?: string, endMonth?: string): Promise<any> {
    let whereClause = 'WHERE store_id = ?';
    const params: any[] = [storeId];

    if (startMonth && endMonth) {
      whereClause += ' AND record_year_month BETWEEN ? AND ?';
      params.push(startMonth, endMonth);
    }

    const sql = `
      SELECT 
        COUNT(*) as total_records,
        SUM(rent_amount) as total_rent,
        AVG(rent_amount) as avg_rent,
        COUNT(CASE WHEN payment_status = 'paid' THEN 1 END) as paid_records,
        COUNT(CASE WHEN payment_status = 'pending' THEN 1 END) as pending_records,
        COUNT(CASE WHEN payment_status = 'overdue' THEN 1 END) as overdue_records
      FROM rent_records
      ${whereClause}
    `;
    
    const result = await query(sql, params);
    return result.length > 0 ? result[0] : null;
  }

  // 更新缴费状态
  async updatePaymentStatus(recordId: number, status: 'pending' | 'paid' | 'overdue', paymentDate?: string): Promise<RentRecord> {
    const updateData: any = { payment_status: status };
    
    if (status === 'paid' && paymentDate) {
      updateData.payment_date = paymentDate;
    } else if (status === 'pending' || status === 'overdue') {
      updateData.payment_date = null;
    }

    return await this.updateRentRecord(recordId, updateData);
  }
}
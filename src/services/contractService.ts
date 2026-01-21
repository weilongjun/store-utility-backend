import { query, transaction } from '../config/database';
import { AppError } from '../types';

export interface Contract {
  contract_id: number;
  contract_number: string;
  lessor_name: string;
  lessor_contact: string;
  lessee_name: string;
  lessee_contact: string;
  start_date: string;
  end_date: string;
  area: number;
  self_use_area?: number;
  rental_area?: number;
  initial_unit_price: number;
  rent_amount: number;
  increment_rate: string;
  deposit: number;
  water_fee_description: string;
  electricity_fee_description: string;
  current_unit_price: number;
  payment_method: 'monthly' | 'quarterly' | 'semi_annual' | 'annual';
  breach_terms: string;
  reminder_days: number;
  status: 'active' | 'expired' | 'terminated';
  created_time: Date;
  updated_time: Date;
}

export interface RentPaymentDetail {
  detail_id: number;
  contract_id: number;
  period_start: string;
  period_end: string;
  rent_amount: number;
  is_paid: boolean;
  payment_date?: string;
  remark?: string;
}

export interface CreateContractRequest {
  contract_number: string;
  lessor_name: string;
  lessor_contact: string;
  lessee_name: string;
  lessee_contact: string;
  start_date: string;
  end_date: string;
  area: number;
  self_use_area?: number;
  rental_area?: number;
  initial_unit_price: number;
  increment_rate: string;
  deposit: number;
  water_fee_description: string;
  electricity_fee_description: string;
  payment_method: 'monthly' | 'quarterly' | 'semi_annual' | 'annual';
  breach_terms?: string;
  reminder_days?: number;
}

export class ContractService {
  // 获取合同列表
  async getContracts(page: number = 1, limit: number = 20, filters: any = {}): Promise<{ contracts: Contract[], total: number }> {
    try {
      let whereClause = 'WHERE 1=1';
      const params: any[] = [];

      if (filters.status) {
        whereClause += ' AND status = ?';
        params.push(filters.status);
      }

      if (filters.contract_store_name) {
        whereClause += ' AND contract_store_name LIKE ?';
        params.push(`%${filters.contract_store_name}%`);
      }

      // 获取总数
      const countSql = `SELECT COUNT(*) as total FROM contracts ${whereClause}`;
      const countResult = await query(countSql, params);
      const total = countResult[0].total;

      // 先更新过期合同的状态
      await this.updateExpiredContractsStatus();

      // 获取合同列表
      const offset = (page - 1) * limit;
      const sql = `
        SELECT * FROM contracts 
        ${whereClause}
        ORDER BY contract_store_name ASC, created_time DESC
        LIMIT ? OFFSET ?
      `;
      
      const contracts = await query(sql, [...params, limit, offset]);

      return { contracts, total };
    } catch (error) {
      console.error('获取合同列表失败:', error);
      return { contracts: [], total: 0 };
    }
  }

  // 根据ID获取合同详情
  async getContractById(contractId: number): Promise<Contract | null> {
    try {
      const sql = 'SELECT * FROM contracts WHERE contract_id = ?';
      const result = await query(sql, [contractId]);
      if (result.length === 0) return null;
      
      const contract = result[0];
      
      // 调试：查看从数据库读取的原始日期
      console.log('📖 从数据库读取合同:', {
        contract_id: contract.contract_id,
        start_date: contract.start_date,
        end_date: contract.end_date,
        start_type: typeof contract.start_date,
        end_type: typeof contract.end_date
      });
      
      return contract;
    } catch (error) {
      console.error('获取合同详情失败:', error);
      return null;
    }
  }

  // 创建合同
  async createContract(contractData: CreateContractRequest, createdBy?: number): Promise<Contract> {
    const {
      contract_number, lessor_name, lessor_contact, lessee_name, lessee_contact,
      start_date, end_date, area, self_use_area, rental_area, initial_unit_price, increment_rate, deposit,
      water_fee_description, electricity_fee_description, payment_method, breach_terms, reminder_days
    } = contractData;

    // 检查合同编号是否已存在
    const existingContract = await query(
      'SELECT contract_id FROM contracts WHERE contract_number = ?',
      [contract_number]
    );
    
    if (existingContract.length > 0) {
      throw new AppError('合同编号已存在', 400);
    }

    // 计算初始租金
    const rent_amount = area * initial_unit_price;
    const current_unit_price = initial_unit_price;

    const sql = `
      INSERT INTO contracts (
        contract_number, lessor_name, lessor_contact, lessee_name, lessee_contact,
        start_date, end_date, area, self_use_area, rental_area, initial_unit_price, rent_amount, increment_rate,
        deposit, water_fee_description, electricity_fee_description, current_unit_price, payment_method,
        breach_terms, reminder_days, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    // 处理可选的数值字段，确保0是有效值
    const selfUseAreaValue = (self_use_area !== undefined && self_use_area !== null) ? Number(self_use_area) : null;
    const rentalAreaValue = (rental_area !== undefined && rental_area !== null) ? Number(rental_area) : null;
    
    const result = await query(sql, [
      contract_number, lessor_name, lessor_contact, lessee_name, lessee_contact,
      start_date, end_date, area, selfUseAreaValue, rentalAreaValue, 
      initial_unit_price, rent_amount, increment_rate,
      deposit, water_fee_description, electricity_fee_description, current_unit_price, payment_method,
      breach_terms || '', reminder_days || 30, 'active'
    ]);

    const newContract = await this.getContractById(result.insertId);
    
    if (!newContract) {
      throw new AppError('创建合同失败', 500);
    }

    return newContract;
  }

  // 更新合同
  async updateContract(contractId: number, updateData: Partial<CreateContractRequest>, updatedBy?: number): Promise<Contract> {
    // 处理日期格式 - 避免时区问题
    if (updateData.start_date) {
      // 如果已经是 YYYY-MM-DD 格式，直接使用；否则格式化
      const dateStr = updateData.start_date.toString();
      updateData.start_date = dateStr.includes('T') 
        ? dateStr.split('T')[0] 
        : dateStr.substring(0, 10);
    }
    if (updateData.end_date) {
      // 如果已经是 YYYY-MM-DD 格式，直接使用；否则格式化
      const dateStr = updateData.end_date.toString();
      updateData.end_date = dateStr.includes('T') 
        ? dateStr.split('T')[0] 
        : dateStr.substring(0, 10);
    }
    
    // 处理可选的数值字段 - 将 undefined 转换为适合数据库的值
    if ('self_use_area' in updateData) {
      const value = updateData.self_use_area;
      (updateData as any).self_use_area = (value !== undefined && value !== null) ? Number(value) : null;
    }
    if ('rental_area' in updateData) {
      const value = updateData.rental_area;
      (updateData as any).rental_area = (value !== undefined && value !== null) ? Number(value) : null;
    }
    
    const existingContract = await this.getContractById(contractId);
    if (!existingContract) {
      throw new AppError('合同不存在', 404);
    }

    const allowedFields = [
      'contract_number', 'lessor_name', 'lessor_contact', 'lessee_name', 'lessee_contact',
      'start_date', 'end_date', 'area', 'self_use_area', 'rental_area', 'initial_unit_price', 'current_unit_price', 'rent_amount', 'increment_rate',
      'deposit', 'water_fee_description', 'electricity_fee_description', 'payment_method', 'breach_terms', 'reminder_days',
      'is_tax_included', 'contract_store_name'
    ];
    
    const updateFields: string[] = [];
    const updateValues: any[] = [];

    Object.keys(updateData).forEach(key => {
      if (allowedFields.includes(key) && updateData[key as keyof CreateContractRequest] !== undefined) {
        updateFields.push(`${key} = ?`);
        updateValues.push(updateData[key as keyof CreateContractRequest]);
      }
    });

    if (updateFields.length === 0) {
      throw new AppError('没有可更新的字段', 400);
    }

    updateFields.push('updated_time = NOW()');
    updateValues.push(contractId);
    const sql = `UPDATE contracts SET ${updateFields.join(', ')} WHERE contract_id = ?`;
    
    await query(sql, updateValues);

    const updatedContract = await this.getContractById(contractId);
    if (!updatedContract) {
      throw new AppError('更新合同失败', 500);
    }

    return updatedContract;
  }

  // 删除合同
  async deleteContract(contractId: number): Promise<void> {
    const contract = await this.getContractById(contractId);
    if (!contract) {
      throw new AppError('合同不存在', 404);
    }

    await transaction(async (conn) => {
      await conn.execute('DELETE FROM rent_payment_details WHERE contract_id = ?', [contractId]);
      await conn.execute('DELETE FROM contracts WHERE contract_id = ?', [contractId]);
    });
  }

  // 获取租金交费明细
  async getRentPaymentDetails(contractId: number): Promise<RentPaymentDetail[]> {
    try {
      const sql = `
        SELECT * FROM rent_payment_details 
        WHERE contract_id = ? 
        ORDER BY period_start ASC
      `;
      const details = await query(sql, [contractId]);
      return details;
    } catch (error) {
      console.error('获取租金交费明细失败:', error);
      return [];
    }
  }

  // 创建租金交费明细
  async createRentPaymentDetail(contractId: number, detailData: {
    period_start: string | null;
    period_end: string | null;
    rent_amount: number;
    remark?: string;
  }): Promise<RentPaymentDetail> {
    try {
      console.log('🔄 创建租金交费明细，合同ID:', contractId);
      console.log('📡 创建数据:', detailData);

      let { period_start, period_end, rent_amount, remark } = detailData;

      // 处理日期格式
      if (typeof period_start === 'string') {
        if (period_start === '') {
          period_start = null as any;
        } else if (period_start.includes('T')) {
          period_start = period_start.split('T')[0];
        }
      }
      if (typeof period_end === 'string') {
        if (period_end === '') {
          period_end = null as any;
        } else if (period_end.includes('T')) {
          period_end = period_end.split('T')[0];
        }
      }

      const sql = `
        INSERT INTO rent_payment_details (
          contract_id, period_start, period_end, rent_amount, is_paid, remark
        ) VALUES (?, ?, ?, ?, ?, ?)
      `;
      
      console.log('🔍 执行SQL:', sql);
      console.log('🔍 参数:', [contractId, period_start, period_end, rent_amount, false, remark || '']);
      
      const result = await query(sql, [
        contractId, period_start, period_end, rent_amount, false, remark || ''
      ]);

      const newDetail = await query(
        'SELECT * FROM rent_payment_details WHERE detail_id = ?',
        [result.insertId]
      );

      console.log('✅ 创建成功，返回数据:', newDetail[0]);
      return newDetail[0];
    } catch (error: any) {
      console.error('❌ 创建租金交费明细失败:', error);
      throw error;
    }
  }

  // 批量创建租金交费明细
  async batchCreateRentPaymentDetails(contractId: number, detailsData: Array<{
    period_start: string;
    period_end: string;
    rent_amount: number;
    is_paid?: boolean;
    payment_date?: string;
    remark?: string;
  }>): Promise<RentPaymentDetail[]> {
    return await transaction(async (conn) => {
      const results: RentPaymentDetail[] = [];

      for (const detailData of detailsData) {
        const { period_start, period_end, rent_amount, is_paid = false, payment_date, remark } = detailData;

        // 检查是否存在重复的期间
        const [existingDetail] = await conn.query(
          'SELECT detail_id FROM rent_payment_details WHERE contract_id = ? AND period_start = ? AND period_end = ?',
          [contractId, period_start, period_end]
        );

        if ((existingDetail as any[]).length > 0) {
          throw new AppError(`期间 ${period_start} 至 ${period_end} 的租金明细已存在`, 400);
        }

        const sql = `
          INSERT INTO rent_payment_details (
            contract_id, period_start, period_end, rent_amount, is_paid, payment_date, remark
          ) VALUES (?, ?, ?, ?, ?, ?, ?)
        `;
        
        const [result] = await conn.query(sql, [
          contractId, period_start, period_end, rent_amount, is_paid, payment_date, remark || ''
        ]);

        const [newDetailRows] = await conn.query(
          'SELECT * FROM rent_payment_details WHERE detail_id = ?',
          [(result as any).insertId]
        );

        results.push((newDetailRows as any[])[0]);
      }

      return results;
    });
  }

  // 更新租金交费明细
  async updateRentPaymentDetail(detailId: number, updateData: {
    period_start?: string | null;
    period_end?: string | null;
    rent_amount?: number;
    is_paid?: boolean;
    payment_date?: string | null;
    remark?: string;
  }): Promise<RentPaymentDetail> {
    try {
      console.log('🔄 更新租金交费明细，ID:', detailId);
      console.log('📡 更新数据:', updateData);

      const updateFields: string[] = [];
      const updateValues: any[] = [];

      Object.keys(updateData).forEach(key => {
        if (updateData[key as keyof typeof updateData] !== undefined) {
          updateFields.push(`${key} = ?`);
          let value = updateData[key as keyof typeof updateData];
          
          // 处理日期格式
          if (key === 'period_start' || key === 'period_end' || key === 'payment_date') {
            if (typeof value === 'string') {
              if (value === '') {
                // 空字符串转换为null
                value = null as any;
              } else if (value.includes('T')) {
                // 将ISO日期格式转换为MySQL DATE格式 (YYYY-MM-DD)
                value = value.split('T')[0];
              }
            }
          }
          
          updateValues.push(value);
        }
      });

      if (updateFields.length === 0) {
        throw new AppError('没有可更新的字段', 400);
      }

      updateValues.push(detailId);
      const sql = `UPDATE rent_payment_details SET ${updateFields.join(', ')} WHERE detail_id = ?`;
      
      console.log('🔍 执行SQL:', sql);
      console.log('🔍 参数:', updateValues);
      
      await query(sql, updateValues);

      const updatedDetail = await query(
        'SELECT * FROM rent_payment_details WHERE detail_id = ?',
        [detailId]
      );

      console.log('✅ 更新成功，返回数据:', updatedDetail[0]);
      return updatedDetail[0];
    } catch (error: any) {
      console.error('❌ 更新租金交费明细失败:', error);
      throw error;
    }
  }

  // 删除租金交费明细
  async deleteRentPaymentDetail(detailId: number): Promise<void> {
    await query('DELETE FROM rent_payment_details WHERE detail_id = ?', [detailId]);
  }


  // 更新合同状态
  async updateContractStatus(contractId: number, status: 'active' | 'expired' | 'terminated'): Promise<Contract> {
    const sql = 'UPDATE contracts SET status = ?, updated_time = NOW() WHERE contract_id = ?';
    await query(sql, [status, contractId]);

    const updatedContract = await this.getContractById(contractId);
    if (!updatedContract) {
      throw new AppError('更新合同状态失败', 500);
    }

    return updatedContract;
  }

  // 自动更新过期合同状态
  async updateExpiredContractsStatus(): Promise<void> {
    try {
      const sql = `
        UPDATE contracts 
        SET status = 'expired', updated_time = NOW() 
        WHERE status = 'active' AND end_date < CURDATE()
      `;
      await query(sql);
      console.log('已自动更新过期合同状态');
    } catch (error) {
      console.error('更新过期合同状态失败:', error);
    }
  }

  // 生成租金交费明细
  async generateRentPaymentDetails(contractId: number): Promise<RentPaymentDetail[]> {
    const contract = await this.getContractById(contractId);
    if (!contract) {
      throw new AppError('合同不存在', 404);
    }

    // 清除现有明细
    await query('DELETE FROM rent_payment_details WHERE contract_id = ?', [contractId]);

    const details: RentPaymentDetail[] = [];
    const startDate = new Date(contract.start_date);
    const endDate = new Date(contract.end_date);
    
    let currentDate = new Date(startDate);
    let currentRentAmount = contract.rent_amount;
    
    // 根据付款方式确定期间长度
    const periodMonths = this.getPaymentPeriodMonths(contract.payment_method);
    
    while (currentDate < endDate) {
      const periodStart = new Date(currentDate);
      const periodEnd = new Date(currentDate);
      periodEnd.setMonth(periodEnd.getMonth() + periodMonths);
      
      // 确保不超过合同结束日期
      if (periodEnd > endDate) {
        periodEnd.setTime(endDate.getTime());
      }

      const detail = await this.createRentPaymentDetail(contractId, {
        period_start: periodStart.toISOString().split('T')[0],
        period_end: periodEnd.toISOString().split('T')[0],
        rent_amount: currentRentAmount,
        remark: `${this.getPaymentMethodText(contract.payment_method)}租金`
      });

      details.push(detail);
      
      // 移动到下一个期间
      currentDate.setMonth(currentDate.getMonth() + periodMonths);
    }

    return details;
  }

  // 获取付款周期月数
  private getPaymentPeriodMonths(paymentMethod: string): number {
    const periodMap: Record<string, number> = {
      monthly: 1,
      quarterly: 3,
      semi_annual: 6,
      annual: 12
    };
    return periodMap[paymentMethod] || 1;
  }

  // 获取付款方式文本
  private getPaymentMethodText(paymentMethod: string): string {
    const textMap: Record<string, string> = {
      monthly: '月付',
      quarterly: '季付',
      semi_annual: '半年付',
      annual: '年付'
    };
    return textMap[paymentMethod] || '月付';
  }
}
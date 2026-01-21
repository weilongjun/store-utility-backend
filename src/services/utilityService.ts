import { query, transaction } from '../config/database';
import { UtilityRecord, CreateUtilityRecordRequest } from '../types';
import { AppError } from '../types';

export class UtilityService {
  // 确保utility_records表存在
  private async ensureUtilityRecordsTable(): Promise<void> {
    try {
      // 先检查表是否存在
      const checkTableSql = 'SHOW TABLES LIKE "utility_records"';
      const tableExists = await query(checkTableSql);
      
      if (tableExists.length === 0) {
        console.log('utility_records表不存在，开始创建...');
        
        // 使用旧的表结构（与实际数据库保持一致）
        const createTableSql = `
          CREATE TABLE utility_records (
            record_id int(11) NOT NULL AUTO_INCREMENT,
            store_id int(11) NOT NULL,
            record_date date NOT NULL,
            utility_type varchar(20) NOT NULL DEFAULT 'electricity',
            usage_amount decimal(10,2) NOT NULL DEFAULT 0.00,
            unit_price decimal(10,2) NOT NULL DEFAULT 0.00,
            total_cost decimal(10,2) NOT NULL DEFAULT 0.00,
            meter_reading_start decimal(10,2) NULL,
            meter_reading_end decimal(10,2) NULL,
            status varchar(20) NOT NULL DEFAULT 'pending',
            notes text NULL,
            created_time timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
            updated_time timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            PRIMARY KEY (record_id)
          )
        `;
        
        await query(createTableSql);
        console.log('utility_records表创建成功');
        
        // 添加索引
        try {
          await query('CREATE INDEX idx_store_id ON utility_records (store_id)');
          await query('CREATE INDEX idx_record_date ON utility_records (record_date)');
          await query('CREATE INDEX idx_utility_type ON utility_records (utility_type)');
          console.log('索引创建成功');
        } catch (indexError) {
          console.log('索引创建失败（可能已存在）:', indexError);
        }
        
        // 验证表创建成功
        const verifyTable = await query(checkTableSql);
        if (verifyTable.length === 0) {
          throw new Error('表创建失败，验证时表不存在');
        }
        
        // 检查表结构
        const describeTable = await query('DESCRIBE utility_records');
        console.log('表结构验证:', describeTable.map((col: any) => col.Field));
      } else {
        console.log('utility_records表已存在');
      }
    } catch (error) {
      console.error('创建utility_records表失败:', error);
      throw error;
    }
  }

  // 获取水电费记录列表
  async getUtilityRecords(page: number = 1, limit: number = 20, filters: any = {}): Promise<{ records: any[], total: number }> {
    try {
      console.log('查询水电费记录，参数:', { page, limit, filters });
      
      // 确保表存在 - 每次查询前都检查
      await this.ensureUtilityRecordsTable();
      
      // 再次验证表是否真的存在
      const tableCheck = await query('SHOW TABLES LIKE "utility_records"');
      if (tableCheck.length === 0) {
        console.log('表仍然不存在，返回空结果');
        return { records: [], total: 0 };
      }

      // 构建查询条件
      let whereClause = 'WHERE 1=1';
      const params: any[] = [];

      if (filters.store_id) {
        whereClause += ' AND ur.store_id = ?';
        params.push(filters.store_id);
      }

      // 支持按门店名称筛选（精确匹配）
      if (filters.store_name) {
        console.log('⚠️ 添加门店名称筛选:', filters.store_name);
        whereClause += ' AND ur.store_name = ?';
        params.push(filters.store_name);
        console.log('⚠️ WHERE子句:', whereClause);
        console.log('⚠️ 参数列表:', params);
      }

      // 支持多个门店ID查询
      if (filters.store_ids) {
        const storeIds = filters.store_ids.split(',').map((id: string) => parseInt(id.trim())).filter((id: number) => !isNaN(id));
        if (storeIds.length > 0) {
          const placeholders = storeIds.map(() => '?').join(',');
          whereClause += ` AND ur.store_id IN (${placeholders})`;
          params.push(...storeIds);
        }
      }

      // 处理年月筛选（支持多种参数格式）
      if (filters.year && filters.month) {
        // 前端传递的是分开的year和month
        const yearMonth = `${filters.year}-${String(filters.month).padStart(2, '0')}`;
        whereClause += ' AND ur.record_year_month = ?';
        params.push(yearMonth);
      } else if (filters.year_month) {
        whereClause += ' AND ur.record_year_month = ?';
        params.push(filters.year_month);
      } else if (filters.year_only || filters.year) {
        whereClause += ' AND YEAR(ur.record_date) = ?';
        params.push(filters.year_only || filters.year);
      }

      if (filters.month_only && !filters.year) {
        whereClause += ' AND MONTH(ur.record_date) = ?';
        params.push(filters.month_only);
      }

      // 支持年月范围查询
      if (filters.start_year_month) {
        whereClause += ' AND DATE_FORMAT(ur.record_date, "%Y-%m") >= ?';
        params.push(filters.start_year_month);
      }

      if (filters.end_year_month) {
        whereClause += ' AND DATE_FORMAT(ur.record_date, "%Y-%m") <= ?';
        params.push(filters.end_year_month);
      }

      if (filters.utility_type) {
        whereClause += ' AND ur.utility_type = ?';
        params.push(filters.utility_type);
      }

      if (filters.status) {
        whereClause += ' AND ur.status = ?';
        params.push(filters.status);
      }

      // 获取总数
      const countSql = `
        SELECT COUNT(*) as total 
        FROM utility_records ur 
        ${whereClause}
      `;
      console.log('计数SQL:', countSql, '参数:', params);
      const countResult = await query(countSql, params);
      const total = countResult[0].total;
      console.log('总记录数:', total);

      // 获取记录
      const offset = (page - 1) * limit;
      const recordsSql = `
        SELECT 
          ur.record_id as id,
          ur.store_id,
          ur.store_name,
          ur.record_date,
          ur.record_year_month,
          ur.water_usage,
          ur.water_price,
          ur.water_cost,
          ur.electricity_usage,
          ur.electricity_price,
          ur.electricity_cost,
          ur.total_cost,
          ur.payment_status,
          ur.notes,
          ur.created_time
        FROM utility_records ur
        ${whereClause}
        ORDER BY ur.record_date DESC, ur.record_id DESC
        LIMIT ? OFFSET ?
      `;
      
      const queryParams = [...params, limit, offset];
      console.log('查询SQL:', recordsSql, '参数:', queryParams);
      const records = await query(recordsSql, queryParams);
      
      // 转换字段名以匹配前端
      const convertedRecords = records.map((record: any) => ({
        ...record,
        year_month: record.record_year_month,
        // 确保数值字段是数字类型
        water_usage: parseFloat(record.water_usage) || 0,
        water_price: parseFloat(record.water_price) || 0,
        water_cost: parseFloat(record.water_cost) || 0,
        electricity_usage: parseFloat(record.electricity_usage) || 0,
        electricity_price: parseFloat(record.electricity_price) || 0,
        electricity_cost: parseFloat(record.electricity_cost) || 0,
        total_cost: parseFloat(record.total_cost) || 0
      }));
      
      console.log('查询到的记录数量:', convertedRecords.length);
      console.log('第一条记录:', convertedRecords[0]);
      console.log('第一条记录的store_name:', convertedRecords[0]?.store_name);

      // 直接返回记录（新表结构已包含完整数据，不需要合并）
      return { records: convertedRecords, total: total };
      
      /* 旧的合并逻辑（已废弃，保留以防需要）
      const groupedRecords = new Map();
      
      convertedRecords.forEach((record: any) => {
        // 提取组ID（从notes字段中）
        const groupIdMatch = record.notes?.match(/\[组ID:(\d+)\]/);
        const groupId = groupIdMatch ? groupIdMatch[1] : `${record.store_id}-${record.record_date}`;
        
        if (!groupedRecords.has(groupId)) {
          // 创建新的合并记录
          groupedRecords.set(groupId, {
            id: record.id,
            record_id: record.id,
            store_id: record.store_id,
            store_name: record.store_name,
            record_date: record.record_date,
            year_month: record.record_date ? new Date(record.record_date).toISOString().substring(0, 7) : null,
            water_usage: 0,
            water_price: 0,
            water_cost: 0,
            electricity_usage: 0,
            electricity_price: 0,
            electricity_cost: 0,
            total_cost: 0,
            status: record.status,
            remark: record.notes?.replace(/\s*\[组ID:\d+\]/, '') || '',
            created_time: record.created_time,
            meter_reading_start: parseFloat(record.meter_reading_start) || 0,
            meter_reading_end: parseFloat(record.meter_reading_end) || 0
          });
        }
        
        const groupRecord = groupedRecords.get(groupId);
        
        // 根据utility_type分别处理水费和电费
        if (record.utility_type === 'water') {
          groupRecord.water_usage = parseFloat(record.usage_amount) || 0;
          groupRecord.water_price = parseFloat(record.unit_price) || 0;
          groupRecord.water_cost = parseFloat(record.total_cost) || 0;
        } else if (record.utility_type === 'electricity') {
          groupRecord.electricity_usage = parseFloat(record.usage_amount) || 0;
          groupRecord.electricity_price = parseFloat(record.unit_price) || 0;
          groupRecord.electricity_cost = parseFloat(record.total_cost) || 0;
        }
        
        // 重新计算总费用
        groupRecord.total_cost = groupRecord.water_cost + groupRecord.electricity_cost;
      });

      const processedRecords = Array.from(groupedRecords.values());
      
      // 重新计算总数（因为合并后记录数会减少）
      const actualTotal = processedRecords.length;

      return { records: processedRecords, total: actualTotal };
      */
    } catch (error) {
      console.error('获取水电费记录失败:', error);
      return { records: [], total: 0 };
    }
  }

  // 根据ID获取水电费记录
  async getUtilityRecordById(recordId: number): Promise<UtilityRecord | null> {
    try {
      const sql = `
        SELECT 
          record_id as id,
          store_id,
          store_name,
          record_date,
          record_year_month,
          water_usage,
          water_price,
          water_cost,
          electricity_usage,
          electricity_price,
          electricity_cost,
          total_cost,
          payment_status,
          notes,
          created_time
        FROM utility_records 
        WHERE record_id = ?
      `;
      
      const result = await query(sql, [recordId]);
      if (result.length > 0) {
        const record = {
          ...result[0],
          year_month: result[0].record_year_month
        };
        // 转换为前端期望的格式
        return {
          record_id: record.id,
          store_id: record.store_id,
          record_date: new Date(record.record_date),
          year_month: record.record_date ? new Date(record.record_date).toISOString().substring(0, 7) : null,
          utility_type: record.utility_type,
          usage_amount: parseFloat(record.usage_amount) || 0,
          unit_price: parseFloat(record.unit_price) || 0,
          total_cost: parseFloat(record.total_cost) || 0,
          meter_reading_start: parseFloat(record.meter_reading_start) || 0,
          meter_reading_end: parseFloat(record.meter_reading_end) || 0,
          status: record.status || 'pending',
          notes: record.notes || '',
          created_time: new Date(record.created_time),
          updated_time: new Date(record.created_time)
        } as UtilityRecord;
      }
      return null;
    } catch (error) {
      console.error('获取水电费记录详情失败:', error);
      return null;
    }
  }

  // 创建水电费记录 - 支持新的表结构
  async createUtilityRecord(recordData: any, createdBy?: number): Promise<UtilityRecord> {
    // 确保表存在
    await this.ensureUtilityRecordsTable();
    
    // 检查表是否有新的字段结构
    const checkColumns = await query('DESCRIBE utility_records');
    const hasStoreNameColumn = checkColumns.some((col: any) => col.Field === 'store_name');
    const hasYearMonthColumn = checkColumns.some((col: any) => col.Field === 'record_year_month' || col.Field === 'year_month');
    const hasWaterFeeColumn = checkColumns.some((col: any) => col.Field === 'water_cost' || col.Field === 'water_fee');
    const hasElectricityFeeColumn = checkColumns.some((col: any) => col.Field === 'electricity_cost' || col.Field === 'electricity_fee');
    
    console.log('表结构检查:', { 
      hasStoreNameColumn, 
      hasYearMonthColumn, 
      hasWaterFeeColumn, 
      hasElectricityFeeColumn,
      allColumns: checkColumns.map((col: any) => col.Field)
    });
    
    const {
      store_id, store_name, record_date, water_usage, water_price, water_cost,
      electricity_usage, electricity_price, electricity_cost, total_cost, remark, year_month
    } = recordData;

    console.log('创建水电费记录，参数:', {
      store_id, store_name, record_date, water_usage, water_price, water_cost,
      electricity_usage, electricity_price, electricity_cost, total_cost, remark, createdBy
    });

    // 根据表结构选择创建方式
    if (hasYearMonthColumn && hasStoreNameColumn && hasWaterFeeColumn && hasElectricityFeeColumn) {
      // 使用新表结构创建一条综合记录
      const sql = `
        INSERT INTO utility_records (
          store_id, store_name, record_date, record_year_month, 
          water_usage, water_price, water_cost,
          electricity_usage, electricity_price, electricity_cost,
          total_cost, notes
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `;
      
      const result = await query(sql, [
        store_id || null, store_name || null, record_date, year_month,
        water_usage ?? 0, water_price ?? 0, water_cost ?? 0,
        electricity_usage ?? 0, electricity_price ?? 0, electricity_cost ?? 0,
        total_cost ?? 0, remark || ''
      ]);
      
      const record = await this.getUtilityRecordById(result.insertId);
      if (!record) {
        throw new AppError('创建记录失败', 500);
      }
      return record;
      
    } else {
      // 使用旧表结构创建两条记录，分别为水费和电费
      const records = [];
      const groupId = Date.now(); // 生成组ID用于关联水费和电费记录
      
      // 创建水费记录
      if (water_usage > 0 || water_cost > 0) {
        const waterCost = water_cost || Number((water_usage * (water_price || 0)).toFixed(2));
        const waterSql = `
          INSERT INTO utility_records (
            store_id, store_name, record_date, utility_type, usage_amount, unit_price, total_cost, notes
          ) VALUES (?, ?, ?, 'water', ?, ?, ?, ?)
        `;
        const waterResult = await query(waterSql, [
          store_id || null, store_name || null, record_date, water_usage || 0, water_price || 0, waterCost,
          `${remark || ''} [组ID:${groupId}]`
        ]);
        records.push(waterResult.insertId);
      }
      
      // 创建电费记录
      if (electricity_usage > 0 || electricity_cost > 0) {
        const electricityCost = electricity_cost || Number((electricity_usage * (electricity_price || 0)).toFixed(2));
        const electricitySql = `
          INSERT INTO utility_records (
            store_id, store_name, record_date, utility_type, usage_amount, unit_price, total_cost, notes
          ) VALUES (?, ?, ?, 'electricity', ?, ?, ?, ?)
        `;
        const electricityResult = await query(electricitySql, [
          store_id || null, store_name || null, record_date, electricity_usage || 0, electricity_price || 0, electricityCost,
          `${remark || ''} [组ID:${groupId}]`
        ]);
        records.push(electricityResult.insertId);
      }

      // 返回第一条创建的记录
      if (records.length > 0) {
        const createdRecord = await this.getUtilityRecordById(records[0]);
        if (!createdRecord) {
          throw new AppError('创建记录失败', 500);
        }
        return createdRecord;
      } else {
        throw new AppError('没有有效的水电费数据', 400);
      }
    }
  }

  // 更新水电费记录 - 支持水费和电费的分别更新
  async updateUtilityRecord(recordId: number, updateData: any, updatedBy?: number): Promise<UtilityRecord> {
    try {
      console.log('=== 开始更新水电费记录 ===');
      console.log('记录ID:', recordId, '更新数据:', updateData);
      
      // 确保表存在
      await this.ensureUtilityRecordsTable();
      
      // 检查记录是否存在，并获取同组的所有记录
      const currentRecordSql = `SELECT * FROM utility_records WHERE record_id = ?`;
      const currentRecords = await query(currentRecordSql, [recordId]);
      if (currentRecords.length === 0) {
        throw new AppError('记录不存在', 404);
      }
      
      const currentRecord = currentRecords[0];
      console.log('当前记录:', currentRecord);
      
      // 从备注中提取组ID
      const groupIdMatch = currentRecord.notes?.match(/\[组ID:(\d+)\]/);
      const groupId = groupIdMatch ? groupIdMatch[1] : null;
      
      // 如果有组ID，获取同组的所有记录
      let groupRecords = [currentRecord];
      if (groupId) {
        const groupSql = `SELECT * FROM utility_records WHERE notes LIKE ?`;
        groupRecords = await query(groupSql, [`%[组ID:${groupId}]%`]);
        console.log('同组记录:', groupRecords);
      }
      
      // 确定当前记录的类型
      const currentType = currentRecord.utility_type;
      console.log('当前记录类型:', currentType);
      
      // 分别处理水费和电费的更新
      const updates = [];
      
      // 处理水费更新
      if (updateData.water_usage !== undefined || updateData.water_price !== undefined || updateData.water_cost !== undefined) {
        const waterRecord = groupRecords.find(r => r.utility_type === 'water');
        
        if (waterRecord) {
          // 更新现有水费记录
          const waterUpdateData: any = {
            store_name: updateData.store_name,
            usage_amount: updateData.water_usage,
            unit_price: updateData.water_price,
            total_cost: updateData.water_cost || (updateData.water_usage * updateData.water_price),
            record_date: updateData.record_date,
            status: updateData.status,
            notes: (updateData.notes || updateData.remark || '') + (groupId ? ` [组ID:${groupId}]` : '')
          };
          
          const waterUpdateFields: string[] = [];
          const waterUpdateValues: any[] = [];
          
          Object.keys(waterUpdateData).forEach(key => {
            if (waterUpdateData[key] !== undefined) {
              waterUpdateFields.push(`${key} = ?`);
              waterUpdateValues.push(waterUpdateData[key]);
            }
          });
          
          if (waterUpdateFields.length > 0) {
            waterUpdateFields.push('updated_time = CURRENT_TIMESTAMP');
            waterUpdateValues.push(waterRecord.record_id);
            const waterSql = `UPDATE utility_records SET ${waterUpdateFields.join(', ')} WHERE record_id = ?`;
            updates.push(query(waterSql, waterUpdateValues));
            console.log('更新水费记录:', waterSql, waterUpdateValues);
          }
        } else if (updateData.water_usage > 0 || updateData.water_cost > 0) {
          // 创建新的水费记录
          const waterCost = updateData.water_cost || (updateData.water_usage * updateData.water_price);
          const insertSql = `
            INSERT INTO utility_records (
              store_id, record_date, utility_type, usage_amount, unit_price, total_cost, notes
            ) VALUES (?, ?, 'water', ?, ?, ?, ?)
          `;
          updates.push(query(insertSql, [
            currentRecord.store_id, 
            updateData.record_date || currentRecord.record_date,
            updateData.water_usage || 0,
            updateData.water_price || 0,
            waterCost,
            (updateData.notes || updateData.remark || '') + (groupId ? ` [组ID:${groupId}]` : ` [组ID:${Date.now()}]`)
          ]));
          console.log('创建新水费记录');
        }
      }
      
      // 处理电费更新
      if (updateData.electricity_usage !== undefined || updateData.electricity_price !== undefined || updateData.electricity_cost !== undefined) {
        const electricityRecord = groupRecords.find(r => r.utility_type === 'electricity');
        
        if (electricityRecord) {
          // 更新现有电费记录
          const electricityUpdateData: any = {
            store_name: updateData.store_name,
            usage_amount: updateData.electricity_usage,
            unit_price: updateData.electricity_price,
            total_cost: updateData.electricity_cost || (updateData.electricity_usage * updateData.electricity_price),
            record_date: updateData.record_date,
            status: updateData.status,
            notes: (updateData.notes || updateData.remark || '') + (groupId ? ` [组ID:${groupId}]` : '')
          };
          
          const electricityUpdateFields: string[] = [];
          const electricityUpdateValues: any[] = [];
          
          Object.keys(electricityUpdateData).forEach(key => {
            if (electricityUpdateData[key] !== undefined) {
              electricityUpdateFields.push(`${key} = ?`);
              electricityUpdateValues.push(electricityUpdateData[key]);
            }
          });
          
          if (electricityUpdateFields.length > 0) {
            electricityUpdateFields.push('updated_time = CURRENT_TIMESTAMP');
            electricityUpdateValues.push(electricityRecord.record_id);
            const electricitySql = `UPDATE utility_records SET ${electricityUpdateFields.join(', ')} WHERE record_id = ?`;
            updates.push(query(electricitySql, electricityUpdateValues));
            console.log('更新电费记录:', electricitySql, electricityUpdateValues);
          }
        } else if (updateData.electricity_usage > 0 || updateData.electricity_cost > 0) {
          // 创建新的电费记录
          const electricityCost = updateData.electricity_cost || (updateData.electricity_usage * updateData.electricity_price);
          const insertSql = `
            INSERT INTO utility_records (
              store_id, record_date, utility_type, usage_amount, unit_price, total_cost, notes
            ) VALUES (?, ?, 'electricity', ?, ?, ?, ?)
          `;
          updates.push(query(insertSql, [
            currentRecord.store_id,
            updateData.record_date || currentRecord.record_date,
            updateData.electricity_usage || 0,
            updateData.electricity_price || 0,
            electricityCost,
            (updateData.notes || updateData.remark || '') + (groupId ? ` [组ID:${groupId}]` : ` [组ID:${Date.now()}]`)
          ]));
          console.log('创建新电费记录');
        }
      }
      
      // 执行所有更新操作
      if (updates.length > 0) {
        await Promise.all(updates);
        console.log('所有更新操作完成');
      } else {
        throw new AppError('没有可更新的数据', 400);
      }

      // 返回更新后的记录（返回第一条记录用于显示）
      const updatedRecord = await this.getUtilityRecordById(recordId);
      if (!updatedRecord) {
        throw new AppError('更新记录失败', 500);
      }
      
      console.log('=== 更新完成 ===');
      return updatedRecord;
    } catch (error) {
      console.error('更新水电费记录失败:', error);
      throw error;
    }
  }

  // 删除水电费记录
  async deleteUtilityRecord(recordId: number): Promise<void> {
    try {
      // 检查记录是否存在
      const record = await this.getUtilityRecordById(recordId);
      if (!record) {
        // 记录不存在，认为删除成功（幂等操作）
        console.log(`记录 ${recordId} 不存在，删除操作视为成功`);
        return;
      }

      // 检查是否有关联的票据 - 暂时跳过，因为receipts表不存在
      // TODO: 如果将来需要票据功能，需要先创建receipts表
      // const receiptCountSql = 'SELECT COUNT(*) as count FROM receipts WHERE record_id = ?';
      // const receiptResult = await query(receiptCountSql, [recordId]);
      // 
      // if (receiptResult[0].count > 0) {
      //   throw new AppError('该记录存在关联票据，请先删除票据', 400);
      // }

      const sql = 'DELETE FROM utility_records WHERE record_id = ?';
      await query(sql, [recordId]);
      console.log(`成功删除记录 ${recordId}`);
    } catch (error) {
      console.error(`删除记录 ${recordId} 失败:`, error);
      throw error;
    }
  }

  // 批量导入水电费记录
  async batchImportUtilityRecords(records: CreateUtilityRecordRequest[], createdBy?: number): Promise<{ success: number, failed: number, errors: string[] }> {
    let success = 0;
    let failed = 0;
    const errors: string[] = [];

    for (let i = 0; i < records.length; i++) {
      try {
        await this.createUtilityRecord(records[i], createdBy);
        success++;
      } catch (error) {
        failed++;
        errors.push(`第${i + 1}行: ${error instanceof Error ? error.message : '未知错误'}`);
      }
    }

    return { success, failed, errors };
  }

  // 获取月度统计
  async getMonthlyStatistics(year?: number, month?: number): Promise<any[]> {
    let whereClause = '';
    const params: any[] = [];

    if (year && month) {
      whereClause = 'WHERE record_year_month = ?';
      params.push(`${year}-${month.toString().padStart(2, '0')}`);
    } else if (year) {
      whereClause = 'WHERE record_year_month LIKE ?';
      params.push(`${year}-%`);
    }

    const sql = `
      SELECT 
        record_year_month as year_month,
        COUNT(*) as record_count,
        SUM(water_cost) as total_water_fee,
        SUM(electricity_cost) as total_electricity_fee,
        SUM(total_cost) as total_fee,
        AVG(water_usage) as avg_water_usage,
        AVG(electricity_usage) as avg_electricity_usage,
        COUNT(CASE WHEN payment_status = 'paid' THEN 1 END) as paid_count,
        COUNT(CASE WHEN payment_status = 'pending' THEN 1 END) as pending_count,
        COUNT(CASE WHEN payment_status = 'overdue' THEN 1 END) as overdue_count
      FROM utility_records
      ${whereClause}
      GROUP BY record_year_month
      ORDER BY record_year_month DESC
    `;
    
    return await query(sql, params);
  }

  // 获取门店对比统计
  async getStoreComparisonStatistics(startDate?: string, endDate?: string): Promise<any[]> {
    let whereClause = '';
    const params: any[] = [];

    if (startDate && endDate) {
      whereClause = 'WHERE ur.record_date BETWEEN ? AND ?';
      params.push(startDate, endDate);
    }

    const sql = `
      SELECT 
        s.store_id,
        s.store_name,
        s.store_code,
        s.region,
        COUNT(ur.record_id) as record_count,
        COALESCE(SUM(ur.water_fee), 0) as total_water_fee,
        COALESCE(SUM(ur.electricity_fee), 0) as total_electricity_fee,
        COALESCE(SUM(ur.total_fee), 0) as total_fee,
        COALESCE(AVG(ur.total_fee), 0) as avg_monthly_fee,
        COALESCE(SUM(ur.water_usage), 0) as total_water_usage,
        COALESCE(SUM(ur.electricity_usage), 0) as total_electricity_usage
      FROM stores s
      LEFT JOIN utility_records ur ON s.store_id = ur.store_id ${whereClause ? 'AND ' + whereClause.replace('WHERE ', '') : ''}
      WHERE s.status = 'active'
      GROUP BY s.store_id
      ORDER BY total_fee DESC
    `;
    
    return await query(sql, params);
  }

  // 获取待缴费记录
  async getPendingPayments(): Promise<UtilityRecord[]> {
    const sql = `
      SELECT ur.*, s.store_name, s.store_code, s.contact_person, s.contact_phone
      FROM utility_records ur
      LEFT JOIN stores s ON ur.store_id = s.store_id
      WHERE ur.payment_status IN ('pending', 'overdue')
      ORDER BY ur.record_date ASC
    `;
    
    return await query(sql);
  }

  // 更新缴费状态
  async updatePaymentStatus(recordId: number, status: 'pending' | 'paid' | 'overdue'): Promise<UtilityRecord> {
    const sql = 'UPDATE utility_records SET payment_status = ? WHERE record_id = ?';
    await query(sql, [status, recordId]);

    const updatedRecord = await this.getUtilityRecordById(recordId);
    if (!updatedRecord) {
      throw new AppError('更新缴费状态失败', 500);
    }

    return updatedRecord;
  }
}

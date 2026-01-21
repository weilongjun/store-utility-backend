import { query, transaction } from '../config/database';
import { Store, CreateStoreRequest } from '../types';
import { AppError } from '../types';

export class StoreService {
  // 获取门店列表
  async getStores(page: number, limit: number, filters?: any): Promise<{ stores: Store[], total: number }> {
    try {
      console.log('查询门店列表，参数:', { page, limit, filters });
      
      // 联合查询门店表和合同表，获取现单价和现月租金
      const sql = `
        SELECT s.*,
               c.current_unit_price,
               c.rent_amount as current_monthly_rent
        FROM stores s
        LEFT JOIN contracts c ON s.store_name = c.contract_store_name 
                              AND c.status = 'active'
        ORDER BY s.created_time DESC
      `;
      
      const results = await query(sql);
      
      console.log('查询结果:', results);
      
      // 映射数据库字段到前端期望的字段
      const stores = results.map((store: any) => ({
        id: store.store_id,
        name: store.store_name,
        store_code: store.store_code,
        address: store.address,
        contact_person: store.contact_person,
        contact_phone: store.contact_phone,
        region: store.region,
        area: store.area || 0,
        rent_per_sqm: store.rent_per_sqm || 0,
        rent_price: store.rent_price || 0,
        current_unit_price: store.current_unit_price || 0,
        current_monthly_rent: store.current_monthly_rent || 0,
        status: store.status || 'active',
        start_date: store.start_date,
        end_date: store.end_date,
        remark: store.remark || '',
        created_at: store.created_time,
        updated_at: store.updated_time
      }));
      
      console.log('映射后的门店列表:', stores);
      const total = stores.length;

      return { stores, total };
    } catch (error) {
      console.error('获取门店列表失败:', error);
      console.error('错误详情:', error);
      return { stores: [], total: 0 };
    }
  }

  // 根据ID获取门店
  async getStoreById(storeId: number): Promise<Store | null> {
    const sql = `
      SELECT s.*, u.real_name as manager_name,
             c.current_unit_price,
             c.rent_amount as current_monthly_rent
      FROM stores s
      LEFT JOIN users u ON s.manager_id = u.user_id
      LEFT JOIN contracts c ON s.store_name = c.contract_store_name 
                            AND c.status = 'active'
      WHERE s.store_id = ?
    `;
    const results = await query(sql, [storeId]);
    if (results.length === 0) return null;
    
    const store = results[0];
    // 映射数据库字段到前端期望的字段
    return {
      ...store,
      id: store.store_id,
      name: store.store_name,
      area: store.area || 0,
      rent_per_sqm: store.rent_per_sqm || 0,
      current_unit_price: store.current_unit_price || 0,
      current_monthly_rent: store.current_monthly_rent || 0,
      status: store.status,
      remark: store.remark || '',
      created_at: store.created_time,
      updated_at: store.updated_time
    };
  }

  // 根据门店编号获取门店
  async getStoreByCode(storeCode: string): Promise<Store | null> {
    const sql = 'SELECT * FROM stores WHERE store_code = ?';
    const results = await query(sql, [storeCode]);
    return results.length > 0 ? results[0] : null;
  }

  // 创建门店
  async createStore(storeData: any): Promise<Store> {
    const {
      name, address, contact_person, contact_phone,
      area, rent_per_sqm, remark
    } = storeData;

    // 验证必填字段
    if (!name || !address || !contact_person || !contact_phone) {
      throw new AppError('门店名称、地址、联系人和联系电话为必填项', 400);
    }

    // 生成门店编号
    const store_code = `STORE_${Date.now()}`;
    const region = '默认区域';
    const rent_price = (area && rent_per_sqm) ? area * rent_per_sqm : 0;
    const rent_increase_rate = 0;
    const start_date = new Date().toISOString().split('T')[0];
    const end_date = new Date(Date.now() + 365 * 24 * 60 * 60 * 1000).toISOString().split('T')[0];

    const sql = `
      INSERT INTO stores (
        store_name, store_code, address, contact_person, contact_phone,
        region, area, rent_per_sqm, rent_price, rent_increase_rate, start_date, end_date, status, remark
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    const result = await query(sql, [
      name, store_code, address, contact_person, contact_phone,
      region, area || 0, rent_per_sqm || 0, rent_price, rent_increase_rate, start_date, end_date, 'active', remark || ''
    ]);

    const storeId = result.insertId;
    const newStore = await this.getStoreById(storeId);
    
    if (!newStore) {
      throw new AppError('创建门店失败', 500);
    }

    return newStore;
  }

  // 更新门店
  async updateStore(storeId: number, updateData: Partial<Store>): Promise<Store> {
    const allowedFields = [
      'store_name', 'store_code', 'address', 'contact_person', 'contact_phone',
      'region', 'status', 'rent_price', 'rent_increase_rate', 'start_date', 'end_date', 'manager_id', 'remark'
    ];
    
    const updateFields: string[] = [];
    const updateValues: any[] = [];

    Object.keys(updateData).forEach(key => {
      if (allowedFields.includes(key) && updateData[key as keyof Store] !== undefined) {
        updateFields.push(`${key} = ?`);
        updateValues.push(updateData[key as keyof Store]);
      }
    });

    if (updateFields.length === 0) {
      throw new AppError('没有可更新的字段', 400);
    }

    // 如果更新门店编号，检查是否重复
    if (updateData.store_code) {
      const existingStore = await this.getStoreByCode(updateData.store_code);
      if (existingStore && existingStore.store_id !== storeId) {
        throw new AppError('门店编号已存在', 400);
      }
    }

    updateValues.push(storeId);
    const sql = `UPDATE stores SET ${updateFields.join(', ')} WHERE store_id = ?`;
    
    await query(sql, updateValues);

    const updatedStore = await this.getStoreById(storeId);
    if (!updatedStore) {
      throw new AppError('更新门店失败', 500);
    }

    return updatedStore;
  }

  // 删除门店
  async deleteStore(storeId: number): Promise<void> {
    // 检查门店是否存在
    const store = await this.getStoreById(storeId);
    if (!store) {
      throw new AppError('门店不存在', 404);
    }

    // 检查是否有关联的水电费记录
    const recordCountSql = 'SELECT COUNT(*) as count FROM utility_records WHERE store_id = ?';
    const recordResult = await query(recordCountSql, [storeId]);
    
    if (recordResult[0].count > 0) {
      throw new AppError('该门店存在水电费记录，无法删除', 400);
    }

    // 检查是否有关联的用户
    const userCountSql = 'SELECT COUNT(*) as count FROM users WHERE store_id = ?';
    const userResult = await query(userCountSql, [storeId]);
    
    if (userResult[0].count > 0) {
      throw new AppError('该门店存在关联用户，无法删除', 400);
    }

    const sql = 'DELETE FROM stores WHERE store_id = ?';
    await query(sql, [storeId]);
  }

  // 获取门店统计信息
  async getStoreStatistics(storeId: number): Promise<any> {
    const sql = `
      SELECT 
        s.store_name,
        s.store_code,
        COUNT(ur.record_id) as total_records,
        COALESCE(SUM(ur.water_fee), 0) as total_water_fee,
        COALESCE(SUM(ur.electricity_fee), 0) as total_electricity_fee,
        COALESCE(SUM(ur.total_fee), 0) as total_fee,
        COALESCE(AVG(ur.total_fee), 0) as avg_monthly_fee,
        COUNT(CASE WHEN ur.payment_status = 'pending' THEN 1 END) as pending_records,
        COUNT(CASE WHEN ur.payment_status = 'paid' THEN 1 END) as paid_records,
        COUNT(CASE WHEN ur.payment_status = 'overdue' THEN 1 END) as overdue_records
      FROM stores s
      LEFT JOIN utility_records ur ON s.store_id = ur.store_id
      WHERE s.store_id = ?
      GROUP BY s.store_id
    `;
    
    const result = await query(sql, [storeId]);
    return result.length > 0 ? result[0] : null;
  }

  // 获取门店的水电费记录
  async getStoreUtilityRecords(storeId: number, page: number = 1, limit: number = 10, filters?: any): Promise<any> {
    let whereClause = 'WHERE ur.store_id = ?';
    const params: any[] = [storeId];

    // 添加筛选条件
    if (filters?.year_month) {
      whereClause += ' AND ur.year_month = ?';
      params.push(filters.year_month);
    }

    if (filters?.payment_status) {
      whereClause += ' AND ur.payment_status = ?';
      params.push(filters.payment_status);
    }

    if (filters?.start_date && filters?.end_date) {
      whereClause += ' AND ur.record_date BETWEEN ? AND ?';
      params.push(filters.start_date, filters.end_date);
    }

    // 获取总数
    const countSql = `
      SELECT COUNT(*) as total 
      FROM utility_records ur 
      ${whereClause}
    `;
    const countResult = await query(countSql, params);
    const total = countResult[0].total;

    // 获取记录列表
    const offset = (page - 1) * limit;
    const sql = `
      SELECT ur.*, s.store_name, s.store_code,
             u1.real_name as created_by_name,
             u2.real_name as updated_by_name
      FROM utility_records ur
      LEFT JOIN stores s ON ur.store_id = s.store_id
      LEFT JOIN users u1 ON ur.created_by = u1.user_id
      LEFT JOIN users u2 ON ur.updated_by = u2.user_id
      ${whereClause}
      ORDER BY ur.record_date DESC
      LIMIT ? OFFSET ?
    `;
    
    const records = await query(sql, [...params, limit, offset]);

    return { records, total };
  }

  // 获取所有门店的基本信息（用于下拉选择）
  async getAllStoresBasic(): Promise<Array<{ store_id: number, store_name: string, store_code: string }>> {
    const sql = `
      SELECT store_id, store_name, store_code 
      FROM stores 
      WHERE status = 'active'
      ORDER BY store_name
    `;
    
    return await query(sql);
  }

  // 获取门店区域列表
  async getStoreRegions(): Promise<string[]> {
    const sql = 'SELECT DISTINCT region FROM stores WHERE status = "active" ORDER BY region';
    const results = await query(sql);
    return results.map((row: any) => row.region);
  }

  // 检查门店是否即将到期
  async getExpiringStores(days: number = 60): Promise<Store[]> {
    const sql = `
      SELECT s.*, u.real_name as manager_name
      FROM stores s
      LEFT JOIN users u ON s.manager_id = u.user_id
      WHERE s.status = 'active' 
        AND s.end_date <= DATE_ADD(CURDATE(), INTERVAL ? DAY)
        AND s.end_date >= CURDATE()
      ORDER BY s.end_date ASC
    `;
    
    return await query(sql, [days]);
  }
}

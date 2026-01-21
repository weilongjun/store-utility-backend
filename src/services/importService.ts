import * as XLSX from 'xlsx';
import * as path from 'path';
import { UtilityService } from './utilityService';
import { StoreService } from './storeService';
import { RentService } from './rentService';
import { AppError } from '../types';

export interface ImportResult {
  success: number;
  failed: number;
  errors: Array<{
    row: number;
    error: string;
    data?: any;
  }>;
}

export class ImportService {
  private utilityService: UtilityService;
  private storeService: StoreService;
  private rentService: RentService;

  constructor() {
    this.utilityService = new UtilityService();
    this.storeService = new StoreService();
    this.rentService = new RentService();
  }

  // 导入水电费记录
  async importUtilityRecords(filePath: string, userId: number): Promise<ImportResult> {
    try {
      const workbook = XLSX.readFile(filePath);
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const jsonData = XLSX.utils.sheet_to_json(worksheet);

      const result: ImportResult = {
        success: 0,
        failed: 0,
        errors: []
      };

      for (let i = 0; i < jsonData.length; i++) {
        const row = jsonData[i] as any;
        const rowNumber = i + 2; // Excel行号从2开始（第1行是标题）

        try {
          // 数据验证和转换
          const recordData = await this.validateUtilityRecord(row);
          
          // 创建记录
          await this.utilityService.createUtilityRecord(recordData, userId);
          result.success++;

        } catch (error: any) {
          result.failed++;
          result.errors.push({
            row: rowNumber,
            error: error.message,
            data: row
          });
        }
      }

      return result;
    } catch (error: any) {
      throw new AppError(`导入水电费记录失败: ${error.message}`, 500);
    }
  }

  // 导入门店信息
  async importStores(filePath: string): Promise<ImportResult> {
    try {
      const workbook = XLSX.readFile(filePath);
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const jsonData = XLSX.utils.sheet_to_json(worksheet);

      const result: ImportResult = {
        success: 0,
        failed: 0,
        errors: []
      };

      for (let i = 0; i < jsonData.length; i++) {
        const row = jsonData[i] as any;
        const rowNumber = i + 2;

        try {
          const storeData = await this.validateStoreData(row);
          await this.storeService.createStore(storeData);
          result.success++;

        } catch (error: any) {
          result.failed++;
          result.errors.push({
            row: rowNumber,
            error: error.message,
            data: row
          });
        }
      }

      return result;
    } catch (error: any) {
      throw new AppError(`导入门店信息失败: ${error.message}`, 500);
    }
  }

  // 导入租金记录
  async importRentRecords(filePath: string, userId: number): Promise<ImportResult> {
    try {
      const workbook = XLSX.readFile(filePath);
      const sheetName = workbook.SheetNames[0];
      const worksheet = workbook.Sheets[sheetName];
      const jsonData = XLSX.utils.sheet_to_json(worksheet);

      const result: ImportResult = {
        success: 0,
        failed: 0,
        errors: []
      };

      for (let i = 0; i < jsonData.length; i++) {
        const row = jsonData[i] as any;
        const rowNumber = i + 2;

        try {
          const rentData = await this.validateRentRecord(row);
          await this.rentService.createRentRecord(rentData, userId);
          result.success++;

        } catch (error: any) {
          result.failed++;
          result.errors.push({
            row: rowNumber,
            error: error.message,
            data: row
          });
        }
      }

      return result;
    } catch (error: any) {
      throw new AppError(`导入租金记录失败: ${error.message}`, 500);
    }
  }

  // 验证水电费记录数据
  private async validateUtilityRecord(row: any): Promise<any> {
    const errors: string[] = [];

    // 获取门店ID
    let storeId: number;
    if (row['门店ID']) {
      storeId = Number(row['门店ID']);
    } else if (row['门店名称']) {
      const store = await this.findStoreByName(row['门店名称']);
      if (!store) {
        errors.push(`门店不存在: ${row['门店名称']}`);
      } else {
        storeId = store.store_id;
      }
    } else {
      errors.push('门店ID或门店名称不能为空');
    }

    // 验证必填字段
    if (!row['年月'] && !row['记录日期']) {
      errors.push('年月或记录日期不能为空');
    }

    const recordDate = row['记录日期'] ? new Date(row['记录日期']) : new Date();
    const yearMonth = row['年月'] || this.formatYearMonth(recordDate);

    // 验证数值字段
    const waterUsage = this.parseNumber(row['用水量(吨)'], '用水量');
    const waterPrice = this.parseNumber(row['水费单价(元/吨)'], '水费单价');
    const electricityUsage = this.parseNumber(row['用电量(度)'], '用电量');
    const electricityPrice = this.parseNumber(row['电费单价(元/度)'], '电费单价');

    if (errors.length > 0) {
      throw new Error(errors.join('; '));
    }

    return {
      store_id: storeId!,
      record_date: recordDate,
      year_month: yearMonth,
      water_usage: waterUsage,
      water_price: waterPrice,
      water_cost: waterUsage * waterPrice,
      electricity_usage: electricityUsage,
      electricity_price: electricityPrice,
      electricity_cost: electricityUsage * electricityPrice,
      total_cost: (waterUsage * waterPrice) + (electricityUsage * electricityPrice),
      remark: row['备注'] || ''
    };
  }

  // 验证门店数据
  private async validateStoreData(row: any): Promise<any> {
    const errors: string[] = [];

    if (!row['门店名称']) {
      errors.push('门店名称不能为空');
    }

    if (!row['门店编码']) {
      errors.push('门店编码不能为空');
    }

    if (!row['门店地址']) {
      errors.push('门店地址不能为空');
    }

    if (!row['联系人']) {
      errors.push('联系人不能为空');
    }

    if (!row['联系电话']) {
      errors.push('联系电话不能为空');
    }

    if (!row['所属区域']) {
      errors.push('所属区域不能为空');
    }

    if (errors.length > 0) {
      throw new Error(errors.join('; '));
    }

    return {
      store_name: row['门店名称'],
      store_code: row['门店编码'],
      address: row['门店地址'],
      contact_person: row['联系人'],
      contact_phone: row['联系电话'],
      region: row['所属区域'],
      status: row['状态'] === '禁用' ? 'inactive' : 'active',
      rent_price: this.parseNumber(row['租金价格(元/月)'], '租金价格') || 0,
      rent_increase_rate: this.parseNumber(row['租金涨幅(%)'], '租金涨幅') || 0,
      start_date: row['合同开始日期'] ? new Date(row['合同开始日期']) : new Date(),
      end_date: row['合同结束日期'] ? new Date(row['合同结束日期']) : new Date(),
      manager_id: row['负责人ID'] ? Number(row['负责人ID']) : null
    };
  }

  // 验证租金记录数据
  private async validateRentRecord(row: any): Promise<any> {
    const errors: string[] = [];

    // 获取门店ID
    let storeId: number;
    if (row['门店ID']) {
      storeId = Number(row['门店ID']);
    } else if (row['门店名称']) {
      const store = await this.findStoreByName(row['门店名称']);
      if (!store) {
        errors.push(`门店不存在: ${row['门店名称']}`);
      } else {
        storeId = store.store_id;
      }
    } else {
      errors.push('门店ID或门店名称不能为空');
    }

    if (!row['年月']) {
      errors.push('年月不能为空');
    }

    const rentAmount = this.parseNumber(row['租金金额(元)'], '租金金额');
    if (rentAmount <= 0) {
      errors.push('租金金额必须大于0');
    }

    if (errors.length > 0) {
      throw new Error(errors.join('; '));
    }

    return {
      store_id: storeId!,
      year_month: row['年月'],
      rent_amount: rentAmount,
      paid_amount: this.parseNumber(row['实付金额(元)'], '实付金额') || 0,
      payment_status: this.parsePaymentStatus(row['缴费状态']),
      payment_date: row['缴费日期'] ? new Date(row['缴费日期']) : null,
      remark: row['备注'] || ''
    };
  }

  // 根据门店名称查找门店
  private async findStoreByName(storeName: string): Promise<any> {
    try {
      const { stores } = await this.storeService.getStores(1, 1000, { search: storeName });
      return stores.find(store => store.store_name === storeName);
    } catch (error) {
      return null;
    }
  }

  // 解析数字
  private parseNumber(value: any, fieldName: string): number {
    if (value === undefined || value === null || value === '') {
      return 0;
    }

    const num = Number(value);
    if (isNaN(num)) {
      throw new Error(`${fieldName}格式错误: ${value}`);
    }

    return num;
  }

  // 格式化年月
  private formatYearMonth(date: Date): string {
    const year = date.getFullYear();
    const month = (date.getMonth() + 1).toString().padStart(2, '0');
    return `${year}-${month}`;
  }

  // 解析缴费状态
  private parsePaymentStatus(status: string): string {
    const statusMap: { [key: string]: string } = {
      '待缴费': 'pending',
      '已缴费': 'paid',
      '已逾期': 'overdue',
      '部分缴费': 'partial'
    };
    return statusMap[status] || 'pending';
  }

  // 生成导入模板
  async generateTemplate(type: 'utility' | 'store' | 'rent'): Promise<string> {
    try {
      let templateData: any[] = [];
      let fileName = '';

      switch (type) {
        case 'utility':
          templateData = [{
            '门店名称': '示例门店',
            '年月': '2024-01',
            '记录日期': '2024-01-01',
            '用水量(吨)': 10,
            '水费单价(元/吨)': 3.5,
            '用电量(度)': 100,
            '电费单价(元/度)': 0.8,
            '备注': ''
          }];
          fileName = '水电费记录导入模板.xlsx';
          break;

        case 'store':
          templateData = [{
            '门店名称': '示例门店',
            '门店编码': 'STORE001',
            '门店地址': '示例地址',
            '联系人': '张三',
            '联系电话': '13800138000',
            '所属区域': '北京',
            '状态': '启用',
            '租金价格(元/月)': 5000,
            '租金涨幅(%)': 5,
            '合同开始日期': '2024-01-01',
            '合同结束日期': '2025-12-31',
            '负责人ID': ''
          }];
          fileName = '门店信息导入模板.xlsx';
          break;

        case 'rent':
          templateData = [{
            '门店名称': '示例门店',
            '年月': '2024-01',
            '租金金额(元)': 5000,
            '实付金额(元)': 5000,
            '缴费状态': '已缴费',
            '缴费日期': '2024-01-05',
            '备注': ''
          }];
          fileName = '租金记录导入模板.xlsx';
          break;
      }

      // 创建Excel文件
      const wb = (XLSX.utils as any).book_new();
      const ws = (XLSX.utils as any).json_to_sheet(templateData);
      (XLSX.utils as any).book_append_sheet(wb, ws, '模板');

      const filePath = path.join(process.cwd(), 'templates', fileName);
      
      // 确保模板目录存在
      const templatesDir = path.join(process.cwd(), 'templates');
      const fs = require('fs').promises;
      try {
        await fs.access(templatesDir);
      } catch {
        await fs.mkdir(templatesDir, { recursive: true });
      }

      XLSX.writeFile(wb, filePath);
      return filePath;

    } catch (error: any) {
      throw new AppError(`生成模板失败: ${error.message}`, 500);
    }
  }
}

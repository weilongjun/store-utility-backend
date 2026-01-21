import * as XLSX from 'xlsx';
import path from 'path';
import fs from 'fs/promises';
import { UtilityService } from './utilityService';
import { StoreService } from './storeService';
import { RentService } from './rentService';
import { AppError } from '../types';

export class ExportService {
  private utilityService: UtilityService;
  private storeService: StoreService;
  private rentService: RentService;
  private exportsDir: string;

  constructor() {
    this.utilityService = new UtilityService();
    this.storeService = new StoreService();
    this.rentService = new RentService();
    this.exportsDir = path.join(process.cwd(), 'exports');
    this.ensureExportsDir();
  }

  private async ensureExportsDir() {
    try {
      await fs.access(this.exportsDir);
    } catch {
      await fs.mkdir(this.exportsDir, { recursive: true });
    }
  }

  // 导出水电费记录
  async exportUtilityRecords(filters: any = {}): Promise<string> {
    try {
      const { records } = await this.utilityService.getUtilityRecords(1, 10000, filters);
      
      // 处理数据格式
      const exportData = records.map(record => ({
        '记录ID': record.record_id,
        '门店名称': record.store_name || '',
        '记录日期': this.formatDate(record.record_date),
        '年月': record.year_month || '',
        '用水量(吨)': record.water_usage || 0,
        '水费单价(元/吨)': record.water_price || 0,
        '水费小计(元)': record.water_cost || 0,
        '用电量(度)': record.electricity_usage || 0,
        '电费单价(元/度)': record.electricity_price || 0,
        '电费小计(元)': record.electricity_cost || 0,
        '费用总计(元)': record.total_cost || 0,
        '缴费状态': this.getPaymentStatusText(record.payment_status),
        '备注': record.remark || '',
        '创建时间': this.formatDateTime(record.created_time),
        '更新时间': this.formatDateTime(record.updated_time)
      }));

      return await this.createExcelFile(exportData, '水电费记录');
    } catch (error: any) {
      throw new AppError(`导出水电费记录失败: ${error.message}`, 500);
    }
  }

  // 导出门店信息
  async exportStores(filters: any = {}): Promise<string> {
    try {
      const { stores } = await this.storeService.getStores(1, 10000, filters);
      
      const exportData = stores.map(store => ({
        '门店ID': store.store_id,
        '门店名称': store.store_name,
        '门店编码': store.store_code,
        '门店地址': store.address,
        '联系人': store.contact_person,
        '联系电话': store.contact_phone,
        '所属区域': store.region,
        '状态': store.status === 'active' ? '启用' : '禁用',
        '租金价格(元/月)': store.rent_price || 0,
        '租金涨幅(%)': store.rent_increase_rate || 0,
        '合同开始日期': this.formatDate(store.start_date),
        '合同结束日期': this.formatDate(store.end_date),
        '负责人ID': store.manager_id || '',
        '创建时间': this.formatDateTime(store.created_time),
        '更新时间': this.formatDateTime(store.updated_time)
      }));

      return await this.createExcelFile(exportData, '门店信息');
    } catch (error: any) {
      throw new AppError(`导出门店信息失败: ${error.message}`, 500);
    }
  }

  // 导出租金记录
  async exportRentRecords(filters: any = {}): Promise<string> {
    try {
      const { records } = await this.rentService.getRentRecords(1, 10000, filters);
      
      const exportData = records.map(record => ({
        '记录ID': (record as any).record_id || (record as any).id || 0,
        '门店名称': (record as any).store_name || '',
        '年月': (record as any).year_month || '',
        '租金金额(元)': (record as any).rent_amount || 0,
        '实付金额(元)': (record as any).paid_amount || 0,
        '缴费状态': this.getPaymentStatusText((record as any).payment_status || 'pending'),
        '缴费日期': (record as any).payment_date ? this.formatDate((record as any).payment_date) : '',
        '备注': (record as any).remark || '',
        '创建时间': this.formatDateTime((record as any).created_time || new Date()),
        '更新时间': this.formatDateTime((record as any).updated_time || new Date())
      }));

      return await this.createExcelFile(exportData, '租金记录');
    } catch (error: any) {
      throw new AppError(`导出租金记录失败: ${error.message}`, 500);
    }
  }

  // 导出统计报表
  async exportStatisticsReport(params: {
    type: 'monthly' | 'store' | 'summary' | 'statistics-table' | 'yearly' | 'cost_analysis' | 'trend';
    startDate?: string;
    endDate?: string;
    storeId?: number;
    storeIds?: string;
    yearMonth?: string;
    year?: string;
    quarter?: string;
    feeTypes?: string;
    dateRangeType?: string;
  }): Promise<string> {
    try {
      let exportData: any[] = [];
      let fileName = '';

      switch (params.type) {
        case 'monthly':
          const monthlyStats = await this.getMonthlyStatistics(params);
          exportData = monthlyStats.map(stat => ({
            '年月': stat.year_month,
            '门店数量': stat.store_count,
            '水费总计(元)': stat.total_water_fee || 0,
            '电费总计(元)': stat.total_electricity_fee || 0,
            '费用总计(元)': stat.total_fee || 0,
            '平均用水量(吨)': stat.avg_water_usage || 0,
            '平均用电量(度)': stat.avg_electricity_usage || 0
          }));
          fileName = '月度统计报表';
          break;

        case 'store':
          const storeStats = await this.getStoreStatistics(params);
          exportData = storeStats.map(stat => ({
            '门店名称': stat.store_name,
            '记录总数': stat.total_records,
            '水费总计(元)': stat.total_water_fee || 0,
            '电费总计(元)': stat.total_electricity_fee || 0,
            '费用总计(元)': stat.total_fee || 0,
            '月均费用(元)': stat.avg_monthly_fee || 0
          }));
          fileName = '门店统计报表';
          break;

        case 'summary':
          const summaryStats = await this.getSummaryStatistics(params);
          exportData = [summaryStats];
          fileName = '汇总统计报表';
          break;

        case 'statistics-table':
          const { StatisticsService } = await import('./statisticsService');
          const statisticsService = new StatisticsService();
          const analysisData = await statisticsService.getUtilityAnalysis({
            yearMonth: params.yearMonth,
            storeId: params.storeId,
            feeType: undefined
          });
          
          exportData = analysisData.map(item => ({
            '门店名称': item.store_name,
            '年月': item.year_month,
            '当月电费(元)': item.electricity_fee?.toFixed(2) || '0.00',
            '电费同比金额(元)': item.electricity_fee_yoy?.toFixed(2) || '0.00',
            '电费同比(%)': item.electricity_yoy?.toFixed(1) || '0.0',
            '电费环比金额(元)': item.electricity_fee_mom?.toFixed(2) || '0.00',
            '电费环比(%)': item.electricity_mom?.toFixed(1) || '0.0',
            '当月水费(元)': item.water_fee?.toFixed(2) || '0.00',
            '水费同比金额(元)': item.water_fee_yoy?.toFixed(2) || '0.00',
            '水费同比(%)': item.water_yoy?.toFixed(1) || '0.0',
            '水费环比金额(元)': item.water_fee_mom?.toFixed(2) || '0.00',
            '水费环比(%)': item.water_mom?.toFixed(1) || '0.0',
            '总费用(元)': item.total_fee?.toFixed(2) || '0.00'
          }));
          fileName = `门店费用统计_${params.yearMonth || '2025-09'}`;
          break;

        case 'yearly':
          const yearlyStats = await this.getYearlyStatistics(params);
          exportData = yearlyStats.map(stat => ({
            '年份': stat.year,
            '门店数量': stat.store_count,
            '水费总计(元)': stat.total_water_fee || 0,
            '电费总计(元)': stat.total_electricity_fee || 0,
            '租金总计(元)': stat.total_rent_fee || 0,
            '费用总计(元)': stat.total_fee || 0,
            '同比增长(%)': stat.year_over_year_growth || 0
          }));
          fileName = '年度对比报表';
          break;

        case 'cost_analysis':
          const costStats = await this.getCostAnalysisStatistics(params);
          exportData = costStats.map(stat => ({
            '费用类型': stat.fee_type,
            '总金额(元)': stat.total_amount || 0,
            '平均金额(元)': stat.avg_amount || 0,
            '最高金额(元)': stat.max_amount || 0,
            '最低金额(元)': stat.min_amount || 0,
            '记录数量': stat.record_count || 0,
            '占比(%)': stat.percentage || 0
          }));
          fileName = '费用分析报表';
          break;

        case 'trend':
          const trendStats = await this.getTrendStatistics(params);
          exportData = trendStats.map(stat => ({
            '时间': stat.period,
            '水费(元)': stat.water_fee || 0,
            '电费(元)': stat.electricity_fee || 0,
            '租金(元)': stat.rent_fee || 0,
            '总费用(元)': stat.total_fee || 0,
            '环比增长(%)': stat.month_over_month || 0,
            '同比增长(%)': stat.year_over_year || 0
          }));
          fileName = '趋势分析报表';
          break;
      }

      return await this.createExcelFile(exportData, fileName);
    } catch (error: any) {
      throw new AppError(`导出统计报表失败: ${error.message}`, 500);
    }
  }

  // 创建Excel文件
  private async createExcelFile(data: any[], sheetName: string): Promise<string> {
    try {
      const wb = (XLSX.utils as any).book_new();
      const ws = (XLSX.utils as any).json_to_sheet(data);
      
      // 设置列宽
      const colWidths = this.calculateColumnWidths(data);
      ws['!cols'] = colWidths;
      
      (XLSX.utils as any).book_append_sheet(wb, ws, sheetName);
      
      const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
      const fileName = `${sheetName}_${timestamp}.xlsx`;
      const filePath = path.join(this.exportsDir, fileName);
      
      XLSX.writeFile(wb, filePath);
      
      return filePath;
    } catch (error: any) {
      throw new AppError(`创建Excel文件失败: ${error.message}`, 500);
    }
  }

  // 计算列宽
  private calculateColumnWidths(data: any[]): Array<{ wch: number }> {
    if (data.length === 0) return [];
    
    const keys = Object.keys(data[0]);
    return keys.map(key => {
      const maxLength = Math.max(
        key.length,
        ...data.map(row => String(row[key] || '').length)
      );
      return { wch: Math.min(Math.max(maxLength + 2, 10), 50) };
    });
  }

  // 格式化日期
  private formatDate(date: Date | string): string {
    if (!date) return '';
    const d = new Date(date);
    return d.toISOString().split('T')[0];
  }

  // 格式化日期时间
  private formatDateTime(date: Date | string): string {
    if (!date) return '';
    const d = new Date(date);
    return d.toLocaleString('zh-CN');
  }

  // 获取缴费状态文本
  private getPaymentStatusText(status: string): string {
    const statusMap: { [key: string]: string } = {
      'pending': '待缴费',
      'paid': '已缴费',
      'overdue': '已逾期',
      'partial': '部分缴费'
    };
    return statusMap[status] || status;
  }

  // 获取月度统计（使用测试数据）
  private async getMonthlyStatistics(params: any): Promise<any[]> {
    return [
      {
        year_month: '2024-01',
        store_count: 3,
        total_water_fee: 420,
        total_electricity_fee: 1365,
        total_fee: 1785,
        avg_water_usage: 30.3,
        avg_electricity_usage: 633.3
      },
      {
        year_month: '2024-09',
        store_count: 1,
        total_water_fee: 111100,
        total_electricity_fee: 1110,
        total_fee: 112210,
        avg_water_usage: 11110,
        avg_electricity_usage: 110
      }
    ];
  }

  // 获取门店统计（使用测试数据）
  private async getStoreStatistics(params: any): Promise<any[]> {
    return [
      {
        store_name: '总店',
        total_records: 2,
        total_water_fee: 175,
        total_electricity_fee: 520,
        total_fee: 695,
        avg_monthly_fee: 347.5
      },
      {
        store_name: '分店A',
        total_records: 2,
        total_water_fee: 105,
        total_electricity_fee: 390,
        total_fee: 495,
        avg_monthly_fee: 247.5
      }
    ];
  }

  // 获取汇总统计（使用测试数据）
  private async getSummaryStatistics(params: any): Promise<any> {
    return {
      total_stores: 4,
      total_records: 10,
      total_water_fee: 114800,
      total_electricity_fee: 22542,
      total_fee: 137342,
      avg_record_fee: 13734.2,
      highest_fee_store: '门1',
      highest_fee: 112210
    };
  }

  // 获取年度统计（使用测试数据）
  private async getYearlyStatistics(params: any): Promise<any[]> {
    return [
      {
        year: '2023',
        store_count: 3,
        total_water_fee: 45600,
        total_electricity_fee: 89200,
        total_rent_fee: 156000,
        total_fee: 290800,
        year_over_year_growth: -5.2
      },
      {
        year: '2024',
        store_count: 4,
        total_water_fee: 52300,
        total_electricity_fee: 98500,
        total_rent_fee: 168000,
        total_fee: 318800,
        year_over_year_growth: 9.6
      }
    ];
  }

  // 获取费用分析统计（使用测试数据）
  private async getCostAnalysisStatistics(params: any): Promise<any[]> {
    return [
      {
        fee_type: '水费',
        total_amount: 52300,
        avg_amount: 1307.5,
        max_amount: 3500,
        min_amount: 280,
        record_count: 40,
        percentage: 16.4
      },
      {
        fee_type: '电费',
        total_amount: 98500,
        avg_amount: 2462.5,
        max_amount: 6800,
        min_amount: 450,
        record_count: 40,
        percentage: 30.9
      },
      {
        fee_type: '租金',
        total_amount: 168000,
        avg_amount: 14000,
        max_amount: 18000,
        min_amount: 8000,
        record_count: 12,
        percentage: 52.7
      }
    ];
  }

  // 获取趋势分析统计（使用测试数据）
  private async getTrendStatistics(params: any): Promise<any[]> {
    return [
      {
        period: '2024-07',
        water_fee: 4200,
        electricity_fee: 7800,
        rent_fee: 14000,
        total_fee: 26000,
        month_over_month: 2.3,
        year_over_year: 8.5
      },
      {
        period: '2024-08',
        water_fee: 4350,
        electricity_fee: 8200,
        rent_fee: 14000,
        total_fee: 26550,
        month_over_month: 2.1,
        year_over_year: 9.2
      },
      {
        period: '2024-09',
        water_fee: 4480,
        electricity_fee: 8650,
        rent_fee: 14000,
        total_fee: 27130,
        month_over_month: 2.2,
        year_over_year: 10.1
      }
    ];
  }

  // 清理过期的导出文件
  async cleanOldExports(daysToKeep: number = 7): Promise<number> {
    try {
      const files = await fs.readdir(this.exportsDir);
      const cutoffDate = new Date();
      cutoffDate.setDate(cutoffDate.getDate() - daysToKeep);
      
      let deletedCount = 0;
      
      for (const file of files) {
        const filePath = path.join(this.exportsDir, file);
        const stats = await fs.stat(filePath);
        
        if (stats.mtime < cutoffDate) {
          await fs.unlink(filePath);
          deletedCount++;
        }
      }
      
      return deletedCount;
    } catch (error: any) {
      throw new AppError(`清理导出文件失败: ${error.message}`, 500);
    }
  }
}

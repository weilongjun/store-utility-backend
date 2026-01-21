import { Request, Response, NextFunction } from 'express';
import { StatisticsService, StatisticsFilters } from '../services/statisticsService';
import { successResponse } from '../utils/response';
import { AppError } from '../types';

export class StatisticsController {
  private statisticsService: StatisticsService;

  constructor() {
    this.statisticsService = new StatisticsService();
  }

  // 获取概览数据
  getOverview = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const overview = await this.statisticsService.getOverview();
      successResponse(res, overview);
    } catch (error) {
      next(error);
    }
  };

  // 获取趋势数据
  getTrends = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const trends = await this.statisticsService.getTrends();
      successResponse(res, trends);
    } catch (error) {
      next(error);
    }
  };

  // 获取门店排行
  getStoreRanking = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ranking = await this.statisticsService.getStoreRanking();
      successResponse(res, ranking);
    } catch (error) {
      next(error);
    }
  };

  // 获取月度统计
  getMonthlyStatistics = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const filters = this.buildFilters(req.query);
      const statistics = await this.statisticsService.getMonthlyStatistics(filters);
      successResponse(res, statistics);
    } catch (error) {
      next(error);
    }
  };

  // 获取门店统计
  getStoreStatistics = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const filters = this.buildFilters(req.query);
      const user = req.user!;

      // 员工只能查看自己门店的统计
      if (user.role === 'staff' && user.store_id) {
        filters.storeId = user.store_id;
      }

      const statistics = await this.statisticsService.getStoreStatistics(filters);
      successResponse(res, statistics);
    } catch (error) {
      next(error);
    }
  };

  // 获取费用类型统计
  getUtilityTypeStatistics = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const filters = this.buildFilters(req.query);
      const user = req.user!;

      if (user.role === 'staff' && user.store_id) {
        filters.storeId = user.store_id;
      }

      const statistics = await this.statisticsService.getUtilityTypeStatistics(filters);
      successResponse(res, statistics);
    } catch (error) {
      next(error);
    }
  };

  // 获取区域统计
  getRegionStatistics = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const filters = this.buildFilters(req.query);
      const statistics = await this.statisticsService.getRegionStatistics(filters);
      successResponse(res, statistics);
    } catch (error) {
      next(error);
    }
  };

  // 获取费用趋势图表数据
  getFeeTrendChart = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const filters = this.buildFilters(req.query);
      const user = req.user!;

      if (user.role === 'staff' && user.store_id) {
        filters.storeId = user.store_id;
      }

      const chartData = await this.statisticsService.getFeeTrendChart(filters);
      successResponse(res, chartData);
    } catch (error) {
      next(error);
    }
  };

  // 获取门店对比图表数据
  getStoreComparisonChart = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const filters = this.buildFilters(req.query);
      const chartData = await this.statisticsService.getStoreComparisonChart(filters);
      successResponse(res, chartData);
    } catch (error) {
      next(error);
    }
  };

  // 获取汇总统计
  getSummaryStatistics = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const filters = this.buildFilters(req.query);
      const statistics = await this.statisticsService.getSummaryStatistics(filters);
      successResponse(res, statistics);
    } catch (error) {
      next(error);
    }
  };

  // 获取对比分析数据
  getComparisonData = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { storeId, year } = req.query;
      const user = req.user!;

      // 员工只能查看自己门店的数据
      const targetStoreId = user.role === 'staff' && user.store_id ? user.store_id : Number(storeId);

      const comparisonData = await this.statisticsService.getComparisonData({
        storeId: targetStoreId,
        year: Number(year)
      });

      successResponse(res, comparisonData);
    } catch (error) {
      next(error);
    }
  };

  // 获取趋势图表数据
  getTrendChartData = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { storeId, year } = req.query;
      const user = req.user!;

      const targetStoreId = user.role === 'staff' && user.store_id ? user.store_id : Number(storeId);

      const chartData = await this.statisticsService.getTrendChartData({
        storeId: targetStoreId,
        year: Number(year)
      });

      successResponse(res, chartData);
    } catch (error) {
      next(error);
    }
  };

  // 获取费用排行数据
  getRankingData = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { year } = req.query;
      const rankingData = await this.statisticsService.getRankingData({ year: Number(year) });
      successResponse(res, rankingData);
    } catch (error) {
      next(error);
    }
  };

  // 获取饼图数据
  getPieChartData = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { storeId, year } = req.query;
      const user = req.user!;

      const targetStoreId = user.role === 'staff' && user.store_id ? user.store_id : Number(storeId);

      const pieData = await this.statisticsService.getPieChartData({
        storeId: targetStoreId,
        year: Number(year)
      });

      successResponse(res, pieData);
    } catch (error) {
      next(error);
    }
  };

  // 获取预警数据
  getAlertsData = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { storeId, year } = req.query;
      const user = req.user!;

      const targetStoreId = user.role === 'staff' && user.store_id ? user.store_id : Number(storeId);

      const alerts = await this.statisticsService.getAlertsData({
        storeId: targetStoreId,
        year: Number(year)
      });

      successResponse(res, alerts);
    } catch (error) {
      next(error);
    }
  };

  // 获取水电费统计分析数据（前端统计分析页面使用）
  getUtilityAnalysis = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { year_month, store_id, store_name, fee_type } = req.query;
      const user = req.user!;

      // 员工只能查看自己门店的数据
      const targetStoreId = user.role === 'staff' && user.store_id ? user.store_id : (store_id ? Number(store_id) : undefined);
      const targetStoreName = store_name as string;

      const analysisData = await this.statisticsService.getUtilityAnalysis({
        yearMonth: year_month as string,
        storeId: targetStoreId,
        storeName: targetStoreName,
        feeType: fee_type as string
      });

      successResponse(res, analysisData);
    } catch (error) {
      next(error);
    }
  };

  // 获取水电费趋势数据（前端趋势图使用）
  getUtilityTrend = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { year, store_id, store_name } = req.query;
      const user = req.user!;

      // 员工只能查看自己门店的数据
      const targetStoreId = user.role === 'staff' && user.store_id ? user.store_id : (store_id ? Number(store_id) : undefined);
      const targetStoreName = store_name as string;

      const trendData = await this.statisticsService.getUtilityTrend({
        year: Number(year),
        storeId: targetStoreId,
        storeName: targetStoreName
      });

      successResponse(res, trendData);
    } catch (error) {
      next(error);
    }
  };

  // 构建查询过滤器
  private buildFilters(query: any): StatisticsFilters {
    const filters: StatisticsFilters = {};

    if (query.startDate) {
      filters.startDate = query.startDate as string;
    }

    if (query.endDate) {
      filters.endDate = query.endDate as string;
    }

    if (query.storeId) {
      filters.storeId = Number(query.storeId);
    }

    if (query.region) {
      filters.region = query.region as string;
    }

    if (query.year) {
      filters.year = Number(query.year);
    }

    if (query.month) {
      filters.month = Number(query.month);
    }

    return filters;
  }
}

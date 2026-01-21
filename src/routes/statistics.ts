import { Router } from 'express';
import { StatisticsController } from '../controllers/statisticsController';
import { authenticate, optionalAuth } from '../middleware/auth';

const router = Router();
const statisticsController = new StatisticsController();

// 公开接口（可选认证）
router.get('/overview', optionalAuth, statisticsController.getOverview);
router.get('/trends', optionalAuth, statisticsController.getTrends);
router.get('/store-ranking', optionalAuth, statisticsController.getStoreRanking);

// 需要认证的接口
router.get('/monthly', authenticate, statisticsController.getMonthlyStatistics);
router.get('/store', authenticate, statisticsController.getStoreStatistics);
router.get('/utility-types', authenticate, statisticsController.getUtilityTypeStatistics);
router.get('/regions', authenticate, statisticsController.getRegionStatistics);
router.get('/summary', authenticate, statisticsController.getSummaryStatistics);

// 图表数据接口
router.get('/charts/fee-trend', authenticate, statisticsController.getFeeTrendChart);
router.get('/charts/store-comparison', authenticate, statisticsController.getStoreComparisonChart);

// 新的专业统计接口
router.get('/comparison', authenticate, statisticsController.getComparisonData);
router.get('/trend-chart', authenticate, statisticsController.getTrendChartData);
router.get('/ranking', authenticate, statisticsController.getRankingData);
router.get('/pie-chart', authenticate, statisticsController.getPieChartData);
router.get('/alerts', authenticate, statisticsController.getAlertsData);

// 前端统计分析页面专用接口
router.get('/utility-analysis', authenticate, statisticsController.getUtilityAnalysis);
router.get('/utility-trend', authenticate, statisticsController.getUtilityTrend);

export default router;

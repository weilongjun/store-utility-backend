import { Router } from 'express';
import { ImportExportController } from '../controllers/importExportController';
import { authenticate } from '../middleware/auth';

const router = Router();
const importExportController = new ImportExportController();

// 所有导入导出操作都需要认证
router.use(authenticate);

// 导出功能
router.get('/export/utilities', importExportController.exportUtilityRecords);
router.get('/export/stores', importExportController.exportStores);
router.get('/export/rents', importExportController.exportRentRecords);
router.get('/export/statistics', importExportController.exportStatisticsReport);

// 导入功能
router.post('/import/utilities', importExportController.importUtilityRecords);
router.post('/import/stores', importExportController.importStores);
router.post('/import/rents', importExportController.importRentRecords);

// 下载模板
router.get('/template/:type', importExportController.downloadTemplate);

export default router;

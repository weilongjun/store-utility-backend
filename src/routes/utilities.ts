import { Router } from 'express';
import { UtilityController } from '../controllers/utilityController';
import { validate, validateQuery } from '../utils/validation';
import { utilityValidation, paginationValidation } from '../utils/validation';
import { authenticateToken, requireRole, checkStoreAccess, optionalAuth, checkPermission } from '../middleware/auth';

const router = Router();
const utilityController = new UtilityController();

// 获取水电费记录列表
router.get('/', optionalAuth, validateQuery(paginationValidation), utilityController.getUtilityRecords);

// 获取水电费记录详情
router.get('/:id', authenticateToken, checkPermission('utility.view'), utilityController.getUtilityRecordById);

// 创建水电费记录
router.post('/', authenticateToken, checkPermission('utility.create'), validate(utilityValidation.create), utilityController.createUtilityRecord);

// 更新水电费记录
router.put('/:id', authenticateToken, checkPermission('utility.update'), validate(utilityValidation.update), utilityController.updateUtilityRecord);

// 删除水电费记录
router.delete('/:id', authenticateToken, checkPermission('utility.delete'), utilityController.deleteUtilityRecord);

// 批量导入水电费记录
router.post('/batch', authenticateToken, checkPermission('utility.import'), utilityController.batchImportUtilityRecords);

// 导出水电费记录
router.get('/export/excel', authenticateToken, checkPermission('utility.export'), utilityController.exportUtilityRecords);

export default router;

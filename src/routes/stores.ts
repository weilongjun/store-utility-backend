import { Router } from 'express';
import { StoreController } from '../controllers/storeController';
import { validate, validateQuery } from '../utils/validation';
import { storeValidation, paginationValidation } from '../utils/validation';
import { authenticateToken, requireRole, checkStoreAccess, optionalAuth, checkPermission, checkAnyPermission } from '../middleware/auth';

const router = Router();
const storeController = new StoreController();

// 获取门店列表
router.get('/', optionalAuth, validateQuery(paginationValidation), storeController.getStores);

// 获取门店详情
router.get('/:id', authenticateToken, checkStoreAccess, checkPermission('store.view'), storeController.getStoreById);

// 创建门店
router.post('/', authenticateToken, checkPermission('store.create'), validate(storeValidation.create), storeController.createStore);

// 更新门店
router.put('/:id', authenticateToken, checkPermission('store.update'), validate(storeValidation.update), storeController.updateStore);

// 删除门店
router.delete('/:id', authenticateToken, checkPermission('store.delete'), storeController.deleteStore);

// 获取门店统计信息
router.get('/:id/statistics', authenticateToken, checkStoreAccess, checkPermission('store.statistics'), storeController.getStoreStatistics);

// 获取门店水电费记录
router.get('/:id/utility-records', authenticateToken, checkStoreAccess, checkPermission('store.view'), validateQuery(paginationValidation), storeController.getStoreUtilityRecords);

export default router;

import { Router } from 'express';
import { RentController } from '../controllers/rentController';
import { ContractController } from '../controllers/contractController';
import { RentIncrementController } from '../controllers/rentIncrementController';
import { authenticateToken, requireRole, checkPermission } from '../middleware/auth';
import multer from 'multer';

const router = Router();
const rentController = new RentController();
const contractController = new ContractController();
const rentIncrementController = new RentIncrementController();

// 配置multer用于文件上传
const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024, // 10MB
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' || 
        file.mimetype === 'application/vnd.ms-excel') {
      cb(null, true);
    } else {
      cb(new Error('只支持Excel文件格式'));
    }
  }
});

// 所有租金相关路由都需要认证
router.use(authenticateToken);

// === 合同管理路由（优先匹配） ===

// 导出合同数据（特殊路径）
router.get('/export/data', checkPermission('contract.export'), contractController.exportContracts);

// 获取合同列表（替代原来的租金记录列表）
router.get('/', checkPermission('contract.view'), contractController.getContracts);

// 注释掉旧的租金路由，现在使用合同管理
// router.get('/:id', rentController.getRentRecordById);
// router.post('/', requireRole(['admin', 'manager']), rentController.createRentRecord);
// router.put('/:id', requireRole(['admin', 'manager']), rentController.updateRentRecord);
// router.delete('/:id', requireRole(['admin']), rentController.deleteRentRecord);
// router.post('/import', requireRole(['admin', 'manager']), rentController.batchImportRentRecords);
// router.get('/export', rentController.exportRentRecords);

// === 其他合同管理路由 ===
// 合同详情（替代租金记录详情）
router.get('/:id', checkPermission('contract.view'), contractController.getContractById);

// 创建合同（替代创建租金记录）
router.post('/', checkPermission('contract.create'), contractController.createContract);

// 更新合同（替代更新租金记录）
router.put('/:id', checkPermission('contract.update'), contractController.updateContract);

// 删除合同（替代删除租金记录）
router.delete('/:id', checkPermission('contract.delete'), contractController.deleteContract);

// 获取租金交费明细
router.get('/:id/payment-details', checkPermission('payment.view'), contractController.getRentPaymentDetails);

// 创建租金交费明细
router.post('/:id/payment-details', checkPermission('payment.create'), contractController.createRentPaymentDetail);

// 更新租金交费明细
router.put('/:id/payment-details/:detailId', checkPermission('payment.update'), contractController.updateRentPaymentDetail);

// 删除租金交费明细
router.delete('/:id/payment-details/:detailId', checkPermission('payment.delete'), contractController.deleteRentPaymentDetail);

// 生成租金交费明细
router.post('/:id/generate-payment-details', checkPermission('payment.generate'), contractController.generateRentPaymentDetails);

// 导入租金交费明细
router.post('/:id/import-payment-details', checkPermission('payment.import'), upload.single('file'), contractController.importRentPaymentDetails);

// 更新合同状态
router.put('/:id/status', checkPermission('contract.update_status'), contractController.updateContractStatus);

// === 租金递增规则管理路由 ===
// 获取合同的递增规则
router.get('/:contractId/increment-rules', checkPermission('increment.view'), rentIncrementController.getContractRules);

// 创建递增规则
router.post('/:contractId/increment-rules', checkPermission('increment.create'), rentIncrementController.createIncrementRule);

// 更新递增规则
router.put('/:contractId/increment-rules/:ruleId', checkPermission('increment.update'), rentIncrementController.updateIncrementRule);

// 删除递增规则
router.delete('/:contractId/increment-rules/:ruleId', checkPermission('increment.delete'), rentIncrementController.deleteIncrementRule);

// 获取租金变更历史
router.get('/:contractId/rent-change-history', checkPermission('increment.view'), rentIncrementController.getRentChangeHistory);

// 手动应用递增
router.post('/:contractId/apply-increment', checkPermission('increment.apply'), rentIncrementController.applyIncrement);

// 执行所有合同的递增检查（系统管理员功能）
router.post('/process-all-increments', checkPermission('increment.process_all'), rentIncrementController.processAllIncrements);

// 创建租金变更历史记录
router.post('/rent-change-history', checkPermission('increment.create'), rentIncrementController.createRentChangeHistory);

export default router;
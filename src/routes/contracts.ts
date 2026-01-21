import { Router } from 'express';
import { ContractController } from '../controllers/contractController';
import { authenticateToken, requireRole, checkPermission } from '../middleware/auth';
import multer from 'multer';

const router = Router();
const contractController = new ContractController();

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

// 所有合同相关路由都需要认证
router.use(authenticateToken);

// 获取合同列表
router.get('/', checkPermission('contract.view'), contractController.getContracts);

// 获取合同详情
router.get('/:id', checkPermission('contract.view'), contractController.getContractById);

// 创建合同（需要管理员权限）
router.post('/', checkPermission('contract.create'), contractController.createContract);

// 更新合同（需要管理员权限）
router.put('/:id', checkPermission('contract.update'), contractController.updateContract);

// 删除合同（需要管理员权限）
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


// 更新合同状态
router.put('/:id/status', checkPermission('contract.update_status'), contractController.updateContractStatus);

// 导出合同数据
router.get('/export/data', checkPermission('contract.export'), contractController.exportContracts);

// 导入租金交费明细
router.post('/:id/import-payment-details', checkPermission('payment.import'), upload.single('file'), contractController.importRentPaymentDetails);

export default router;



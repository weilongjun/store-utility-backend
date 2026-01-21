import { Request, Response, NextFunction } from 'express';
import { ContractService } from '../services/contractService';
import { successResponse, paginationResponse } from '../utils/response';
import { AppError } from '../types';
import * as XLSX from 'xlsx';
import multer from 'multer';

export class ContractController {
  private contractService: ContractService;

  constructor() {
    this.contractService = new ContractService();
  }

  // 获取合同列表
  getContracts = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { page = 1, limit = 10, status, contract_store_name, lessor_name, lessee_name, start_date, end_date } = req.query;

      const filters: any = { status, contract_store_name, lessor_name, lessee_name, start_date, end_date };

      const { contracts, total } = await this.contractService.getContracts(
        Number(page),
        Number(limit),
        filters
      );

      paginationResponse(res, contracts, total, Number(page), Number(limit));

    } catch (error) {
      next(error);
    }
  };

  // 获取合同详情
  getContractById = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const contractId = parseInt(req.params.id);
      
      const contract = await this.contractService.getContractById(contractId);
      if (!contract) {
        throw new AppError('合同不存在', 404);
      }

      // 获取租金交费明细
      const paymentDetails = await this.contractService.getRentPaymentDetails(contractId);

      successResponse(res, {
        ...contract,
        payment_details: paymentDetails
      });

    } catch (error) {
      next(error);
    }
  };

  // 创建合同
  createContract = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const contractData = req.body;
      const user = req.user!;

      // 验证必填字段
      const requiredFields = [
        'contract_number', 'lessor_name', 'lessor_contact', 'lessee_name', 'lessee_contact',
        'start_date', 'end_date', 'area', 'initial_unit_price', 'payment_method'
      ];

      for (const field of requiredFields) {
        if (!contractData[field]) {
          throw new AppError(`${field} 不能为空`, 400);
        }
      }

      const newContract = await this.contractService.createContract(contractData, user.user_id);
      
      // 自动生成租金交费明细
      await this.contractService.generateRentPaymentDetails(newContract.contract_id);
      
      successResponse(res, newContract, '合同创建成功', 201);

    } catch (error) {
      next(error);
    }
  };

  // 更新合同
  updateContract = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const contractId = parseInt(req.params.id);
      const updateData = req.body;
      const user = req.user!;

      const updatedContract = await this.contractService.updateContract(contractId, updateData, user.user_id);

      successResponse(res, updatedContract, '合同更新成功');

    } catch (error) {
      next(error);
    }
  };

  // 删除合同
  deleteContract = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const contractId = parseInt(req.params.id);
      
      await this.contractService.deleteContract(contractId);
      
      successResponse(res, null, '合同删除成功');

    } catch (error) {
      next(error);
    }
  };

  // 获取租金交费明细
  getRentPaymentDetails = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const contractId = parseInt(req.params.id);
      
      const details = await this.contractService.getRentPaymentDetails(contractId);
      
      successResponse(res, details);

    } catch (error) {
      next(error);
    }
  };

  // 创建租金交费明细
  createRentPaymentDetail = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const contractId = parseInt(req.params.id);
      const detailData = req.body;

      // 验证必填字段
      if (!detailData.period_start || !detailData.period_end || !detailData.rent_amount) {
        throw new AppError('期间开始日期、结束日期和租金金额不能为空', 400);
      }

      const newDetail = await this.contractService.createRentPaymentDetail(contractId, detailData);
      
      successResponse(res, newDetail, '租金交费明细创建成功', 201);

    } catch (error) {
      next(error);
    }
  };

  // 更新租金交费明细
  updateRentPaymentDetail = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const detailId = parseInt(req.params.detailId);
      const updateData = req.body;

      const updatedDetail = await this.contractService.updateRentPaymentDetail(detailId, updateData);

      successResponse(res, updatedDetail, '租金交费明细更新成功');

    } catch (error) {
      next(error);
    }
  };

  // 删除租金交费明细
  deleteRentPaymentDetail = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const detailId = parseInt(req.params.detailId);
      
      await this.contractService.deleteRentPaymentDetail(detailId);
      
      successResponse(res, null, '租金交费明细删除成功');

    } catch (error) {
      next(error);
    }
  };

  // 生成租金交费明细
  generateRentPaymentDetails = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const contractId = parseInt(req.params.id);
      
      const details = await this.contractService.generateRentPaymentDetails(contractId);
      
      successResponse(res, details, '租金交费明细生成成功');

    } catch (error) {
      next(error);
    }
  };


  // 更新合同状态
  updateContractStatus = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const contractId = parseInt(req.params.id);
      const { status } = req.body;

      if (!status || !['active', 'expired', 'terminated'].includes(status)) {
        throw new AppError('无效的合同状态', 400);
      }

      const updatedContract = await this.contractService.updateContractStatus(contractId, status);

      successResponse(res, updatedContract, '合同状态更新成功');

    } catch (error) {
      next(error);
    }
  };

  // 导出合同数据
  exportContracts = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const { status, lessor_name, lessee_name, start_date, end_date } = req.query;

      const filters: any = { status, lessor_name, lessee_name, start_date, end_date };

      // 获取所有符合条件的合同（不分页）
      const { contracts } = await this.contractService.getContracts(1, 10000, filters);

      // 这里应该生成Excel文件，暂时返回数据
      successResponse(res, contracts, '导出成功');

    } catch (error) {
      next(error);
    }
  };

  // 导入租金交费明细
  importRentPaymentDetails = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const contractId = parseInt(req.params.id);
      
      if (!req.file) {
        throw new AppError('请上传Excel文件', 400);
      }

      // 验证合同是否存在
      const contract = await this.contractService.getContractById(contractId);
      if (!contract) {
        throw new AppError('合同不存在', 404);
      }

      // 解析Excel文件
      const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
      const sheetName = workbook.SheetNames.find(name => name.includes('租金明细') || name.includes('明细')) || workbook.SheetNames[0];
      
      if (!sheetName) {
        throw new AppError('Excel文件格式错误，未找到有效的工作表', 400);
      }

      const worksheet = workbook.Sheets[sheetName];
      const jsonData = XLSX.utils.sheet_to_json(worksheet);

      if (!jsonData || jsonData.length === 0) {
        throw new AppError('Excel文件中没有数据', 400);
      }

      // 调试信息：打印Excel文件结构
      console.log('=== Excel文件解析调试信息 ===');
      console.log('工作表名称:', sheetName);
      console.log('数据行数:', jsonData.length);
      if (jsonData.length > 0) {
        console.log('字段名列表:', Object.keys(jsonData[0] as any));
        console.log('第一行完整数据:', JSON.stringify(jsonData[0], null, 2));
        console.log('前3行数据预览:');
        jsonData.slice(0, 3).forEach((row, index) => {
          console.log(`第${index + 1}行:`, JSON.stringify(row, null, 2));
        });
      }
      console.log('=== 调试信息结束 ===');

      // 验证和转换数据
      const paymentDetails: any[] = [];
      const errors: string[] = [];

      for (let i = 0; i < jsonData.length; i++) {
        const row: any = jsonData[i];
        const rowNum = i + 2; // Excel行号从2开始（第1行是标题）

        try {
          // 智能字段匹配函数
          const findFieldValue = (row: any, fieldNames: string[]) => {
            for (const fieldName of fieldNames) {
              if (row[fieldName] !== undefined && row[fieldName] !== null && row[fieldName] !== '') {
                return row[fieldName];
              }
            }
            return null;
          };

          // 获取字段值（支持多种字段名变体）
          const periodStart = findFieldValue(row, [
            '期间开始*', '期间开始', 'period_start', 'Period Start', '开始日期', '起始日期', '开始时间'
          ]);
          const periodEnd = findFieldValue(row, [
            '期间结束*', '期间结束', 'period_end', 'Period End', '结束日期', '终止日期', '结束时间'
          ]);
          const rentAmount = findFieldValue(row, [
            '租金金额*', '租金金额', 'rent_amount', 'Rent Amount', '金额', '租金', '费用'
          ]);
          const isPaidStr = findFieldValue(row, [
            '是否已缴费', 'is_paid', 'Is Paid', '缴费状态', '付费状态', '支付状态'
          ]);
          const paymentDate = findFieldValue(row, [
            '缴费日期', 'payment_date', 'Payment Date', '付费日期', '支付日期'
          ]);
          const remark = findFieldValue(row, [
            '备注', 'remark', 'Remark', '说明', '备注信息', '描述'
          ]) || '';

          // 调试单行数据
          console.log(`第${rowNum}行字段解析:`, {
            periodStart, periodEnd, rentAmount, isPaidStr, paymentDate, remark
          });

          // 验证必填字段
          if (!periodStart) {
            errors.push(`第${rowNum}行：期间开始不能为空`);
            continue;
          }
          if (!periodEnd) {
            errors.push(`第${rowNum}行：期间结束不能为空`);
            continue;
          }
          if (!rentAmount && rentAmount !== 0) {
            errors.push(`第${rowNum}行：租金金额不能为空`);
            continue;
          }

          // Excel日期转换函数
          const convertExcelDate = (value: any): Date | null => {
            if (!value) return null;
            
            // 如果是数字，可能是Excel日期序列号
            if (typeof value === 'number') {
              // Excel日期序列号转换：1900年1月1日为1，需要减去1并转换为毫秒
              const excelEpoch = new Date(1900, 0, 1); // 1900年1月1日
              const date = new Date(excelEpoch.getTime() + (value - 2) * 24 * 60 * 60 * 1000); // 减2是因为Excel的bug
              return date;
            }
            
            // 如果是字符串，尝试直接解析
            if (typeof value === 'string') {
              const date = new Date(value);
              return isNaN(date.getTime()) ? null : date;
            }
            
            // 如果已经是Date对象
            if (value instanceof Date) {
              return isNaN(value.getTime()) ? null : value;
            }
            
            return null;
          };

          // 验证和转换日期格式
          const startDate = convertExcelDate(periodStart);
          const endDate = convertExcelDate(periodEnd);
          
          if (!startDate) {
            errors.push(`第${rowNum}行：期间开始日期格式错误或为空`);
            continue;
          }
          if (!endDate) {
            errors.push(`第${rowNum}行：期间结束日期格式错误或为空`);
            continue;
          }
          if (startDate >= endDate) {
            errors.push(`第${rowNum}行：期间开始日期必须早于结束日期`);
            continue;
          }

          // 调试转换后的日期
          console.log(`第${rowNum}行日期转换:`, {
            原始开始: periodStart,
            原始结束: periodEnd,
            转换后开始: startDate.toISOString().split('T')[0],
            转换后结束: endDate.toISOString().split('T')[0]
          });

          // 验证租金金额
          const amount = parseFloat(rentAmount);
          if (isNaN(amount) || amount < 0) {
            errors.push(`第${rowNum}行：租金金额必须为非负数`);
            continue;
          }

          // 处理缴费状态
          let isPaid = false;
          if (isPaidStr) {
            const paidStr = String(isPaidStr).toLowerCase().trim();
            isPaid = paidStr === '是' || paidStr === 'true' || paidStr === '1' || paidStr === 'yes';
          }

          // 处理缴费日期
          let paymentDateStr = '';
          if (paymentDate && isPaid) {
            const pDate = new Date(paymentDate);
            if (!isNaN(pDate.getTime())) {
              paymentDateStr = pDate.toISOString().split('T')[0];
            }
          }

          paymentDetails.push({
            period_start: startDate.toISOString().split('T')[0],
            period_end: endDate.toISOString().split('T')[0],
            rent_amount: amount,
            is_paid: isPaid,
            payment_date: paymentDateStr || null,
            remark: remark || ''
          });

        } catch (error) {
          errors.push(`第${rowNum}行：数据处理错误 - ${error}`);
        }
      }

      // 如果有错误，返回错误信息
      if (errors.length > 0) {
        throw new AppError(`数据验证失败：\n${errors.join('\n')}`, 400);
      }

      if (paymentDetails.length === 0) {
        throw new AppError('没有有效的数据可以导入', 400);
      }

      // 批量创建租金交费明细
      const results = await this.contractService.batchCreateRentPaymentDetails(contractId, paymentDetails);
      
      successResponse(res, {
        imported_count: results.length,
        details: results
      }, `成功导入${results.length}条租金明细记录`);

    } catch (error) {
      next(error);
    }
  };
}



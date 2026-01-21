import { Request, Response, NextFunction } from 'express';
import { RentIncrementService } from '../services/rentIncrementService';
import { successResponse } from '../utils/response';
import { AppError } from '../types';
import { query } from '../config/database';

export class RentIncrementController {
  private rentIncrementService: RentIncrementService;

  constructor() {
    this.rentIncrementService = new RentIncrementService();
  }

  // 获取合同的递增规则
  getContractRules = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const contractId = parseInt(req.params.contractId);
      
      const rules = await this.rentIncrementService.getContractRules(contractId);
      
      successResponse(res, rules);

    } catch (error) {
      next(error);
    }
  };

  // 创建递增规则
  createIncrementRule = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const contractId = parseInt(req.params.contractId);
      const ruleData = req.body;
      
      console.log('创建递增规则 - 合同ID:', contractId);
      console.log('规则数据:', JSON.stringify(ruleData, null, 2));

      // 验证必填字段
      if (!ruleData.rule_type || ruleData.increment_value === undefined || ruleData.increment_value === null || !ruleData.increment_type) {
        throw new AppError('规则类型、递增值和递增类型不能为空', 400);
      }

      // 确保递增值是数字
      ruleData.increment_value = Number(ruleData.increment_value);
      if (isNaN(ruleData.increment_value)) {
        throw new AppError('递增值必须是有效数字', 400);
      }

      const newRule = await this.rentIncrementService.createIncrementRule({
        contract_id: contractId,
        ...ruleData
      });
      
      successResponse(res, newRule, '递增规则创建成功', 201);

    } catch (error) {
      next(error);
    }
  };

  // 更新递增规则
  updateIncrementRule = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ruleId = parseInt(req.params.ruleId);
      const updateData = req.body;

      const updatedRule = await this.rentIncrementService.updateIncrementRule(ruleId, updateData);

      successResponse(res, updatedRule, '递增规则更新成功');

    } catch (error) {
      next(error);
    }
  };

  // 删除递增规则
  deleteIncrementRule = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const ruleId = parseInt(req.params.ruleId);
      
      await this.rentIncrementService.deleteIncrementRule(ruleId);
      
      successResponse(res, null, '递增规则删除成功');

    } catch (error) {
      next(error);
    }
  };

  // 获取租金变更历史
  getRentChangeHistory = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const contractId = parseInt(req.params.contractId);
      
      const history = await this.rentIncrementService.getRentChangeHistory(contractId);
      
      successResponse(res, history);

    } catch (error) {
      next(error);
    }
  };

  // 手动检查并应用递增
  applyIncrement = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const contractId = parseInt(req.params.contractId);
      const { reason = '手动检查递增' } = req.body;
      
      const result = await this.rentIncrementService.manualApplyIncrement(contractId, reason);
      
      successResponse(res, result, result.message);

    } catch (error) {
      next(error);
    }
  };

  // 执行所有合同的递增检查
  processAllIncrements = async (req: Request, res: Response, next: NextFunction) => {
    try {
      await this.rentIncrementService.processRentIncrements();
      
      successResponse(res, null, '租金递增处理完成');

    } catch (error) {
      next(error);
    }
  };

  // 创建租金变更历史记录
  createRentChangeHistory = async (req: Request, res: Response, next: NextFunction) => {
    try {
      const historyData = req.body;
      
      console.log('创建租金变更历史记录:', historyData);
      
      // 验证必填字段
      if (!historyData.contract_id || !historyData.old_rent_amount || !historyData.new_rent_amount) {
        throw new AppError('合同ID、旧租金和新租金不能为空', 400);
      }

      const sql = `
        INSERT INTO rent_change_history (
          contract_id, old_rent_amount, new_rent_amount, old_unit_price, new_unit_price,
          change_reason, rule_id, effective_date
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `;
      
      const result = await query(sql, [
        historyData.contract_id,
        historyData.old_rent_amount,
        historyData.new_rent_amount,
        historyData.old_unit_price,
        historyData.new_unit_price,
        historyData.change_reason || '手动变更',
        historyData.rule_id || null,
        historyData.effective_date || new Date().toISOString().split('T')[0]
      ]);
      
      successResponse(res, { change_id: result.insertId }, '变更历史记录创建成功', 201);

    } catch (error) {
      next(error);
    }
  };
}

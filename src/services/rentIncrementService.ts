import { query, transaction } from '../config/database';
import { AppError } from '../types';

export interface RentIncrementRule {
  rule_id: number;
  contract_id: number;
  rule_type: 'yearly' | 'period' | 'custom';
  increment_value: number;
  increment_type: 'percentage' | 'fixed';
  start_date: string;
  end_date?: string | null;
  trigger_condition: any;
  description?: string;
  is_active: boolean;
}

export interface RentChangeHistory {
  change_id: number;
  contract_id: number;
  old_rent_amount: number;
  new_rent_amount: number;
  old_unit_price: number;
  new_unit_price: number;
  change_reason: string;
  rule_id?: number;
  effective_date: string;
}

export class RentIncrementService {
  
  // 创建递增规则
  async createIncrementRule(ruleData: Omit<RentIncrementRule, 'rule_id'>): Promise<RentIncrementRule> {
    // 简单的日期格式处理：如果包含T，就截取日期部分
    if (ruleData.start_date && ruleData.start_date.includes('T')) {
      ruleData.start_date = ruleData.start_date.split('T')[0];
    }
    if (ruleData.end_date && ruleData.end_date.includes('T')) {
      ruleData.end_date = ruleData.end_date.split('T')[0];
    }
    
    console.log('创建规则 - 处理后数据:', ruleData);
    const sql = `
      INSERT INTO rent_increment_rules (
        contract_id, rule_type, increment_value, increment_type, 
        start_date, end_date, trigger_condition, description, is_active
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;
    
    const result = await query(sql, [
      ruleData.contract_id,
      ruleData.rule_type,
      ruleData.increment_value,
      ruleData.increment_type,
      ruleData.start_date,
      ruleData.end_date || null,
      JSON.stringify(ruleData.trigger_condition || {}),
      ruleData.description || '',
      ruleData.is_active !== undefined ? ruleData.is_active : true
    ]);

    const newRule = await query(
      'SELECT * FROM rent_increment_rules WHERE rule_id = ?',
      [result.insertId]
    );

    return newRule[0];
  }

  // 获取合同的递增规则
  async getContractRules(contractId: number): Promise<RentIncrementRule[]> {
    const sql = `
      SELECT * FROM rent_increment_rules 
      WHERE contract_id = ? AND is_active = TRUE
      ORDER BY start_date ASC
    `;
    
    const rules = await query(sql, [contractId]);
    return rules.map((rule: any) => {
      let triggerCondition = {};
      try {
        // 如果trigger_condition已经是对象，直接使用
        if (typeof rule.trigger_condition === 'object') {
          triggerCondition = rule.trigger_condition || {};
        } else if (typeof rule.trigger_condition === 'string') {
          // 如果是字符串，尝试解析JSON
          triggerCondition = JSON.parse(rule.trigger_condition || '{}');
        }
      } catch (error) {
        console.error('解析trigger_condition失败:', error, 'raw data:', rule.trigger_condition);
        triggerCondition = {};
      }
      
      return {
        ...rule,
        trigger_condition: triggerCondition
      };
    });
  }

  // 检查并应用租金递增
  async processRentIncrements(): Promise<void> {
    console.log('开始处理租金递增...');
    
    // 获取所有活跃合同
    const contracts = await query(`
      SELECT * FROM contracts 
      WHERE status = 'active' AND end_date > CURDATE()
    `);

    for (const contract of contracts) {
      await this.processContractIncrement(contract);
    }
    
    console.log('租金递增处理完成');
  }

  // 处理单个合同的递增
  private async processContractIncrement(contract: any): Promise<void> {
    const rules = await this.getContractRules(contract.contract_id);
    const today = new Date();
    
    for (const rule of rules) {
      if (await this.shouldApplyRule(contract, rule, today)) {
        await this.applyIncrementRule(contract, rule);
      }
    }
  }

  // 判断是否应该应用规则
  private async shouldApplyRule(contract: any, rule: RentIncrementRule, currentDate: Date): Promise<boolean> {
    try {
      const ruleStartDate = new Date(rule.start_date);
      
      // 基本日期检查：规则必须已经生效
      if (currentDate < ruleStartDate) {
        console.log(`规则未生效: 当前日期 ${currentDate.toISOString().split('T')[0]} < 生效日期 ${rule.start_date}`);
        return false;
      }
      
      if (rule.end_date && currentDate > new Date(rule.end_date)) {
        console.log(`规则已过期: 当前日期 ${currentDate.toISOString().split('T')[0]} > 结束日期 ${rule.end_date}`);
        return false;
      }

      // 检查是否已经应用过
      const lastChange = await query(`
        SELECT * FROM rent_change_history 
        WHERE contract_id = ? AND rule_id = ? 
        ORDER BY created_time DESC LIMIT 1
      `, [contract.contract_id, rule.rule_id]);

      if (lastChange.length > 0) {
        console.log(`规则已应用过: 最后应用时间 ${lastChange[0].effective_date}`);
        return false;
      }

      // 根据规则类型进行具体判断
      switch (rule.rule_type) {
        case 'yearly':
          return this.shouldApplyYearlyRuleNow(contract, rule, currentDate);
        case 'custom':
          return this.shouldApplyCustomRuleNow(contract, rule, currentDate);
        default:
          return false;
      }
      
    } catch (error) {
      console.error('shouldApplyRule 检查失败:', error);
      return false;
    }
  }

  // 年度递增规则的具体判断
  private shouldApplyYearlyRuleNow(contract: any, rule: RentIncrementRule, currentDate: Date): boolean {
    const contractStartDate = new Date(contract.start_date);
    const condition = rule.trigger_condition || {};
    
    // 计算合同已经运行了多少年
    const yearsSinceStart = Math.floor((currentDate.getTime() - contractStartDate.getTime()) / (365.25 * 24 * 60 * 60 * 1000));
    const startYear = condition.startYear || 1;
    
    console.log(`年度递增检查: 合同开始 ${contract.start_date}, 已运行 ${yearsSinceStart} 年, 需要第 ${startYear} 年开始`);
    
    if (yearsSinceStart < startYear) {
      console.log(`未到递增年份: 需要第${startYear}年，当前第${yearsSinceStart}年`);
      return false;
    }
    
    // 检查是否到了递增的月份和日期
    const targetMonth = condition.month !== undefined ? condition.month : contractStartDate.getMonth();
    const targetDay = condition.day || contractStartDate.getDate();
    
    const shouldApply = currentDate.getMonth() === targetMonth && currentDate.getDate() >= targetDay;
    console.log(`月日检查: 目标${targetMonth + 1}月${targetDay}日, 当前${currentDate.getMonth() + 1}月${currentDate.getDate()}日, 应该应用: ${shouldApply}`);
    
    return shouldApply;
  }

  // 自定义规则的具体判断
  private shouldApplyCustomRuleNow(contract: any, rule: RentIncrementRule, currentDate: Date): boolean {
    const condition = rule.trigger_condition || {};
    
    if (condition.specificDates && condition.specificDates.length > 0) {
      // 检查是否有到期的特定日期
      const hasMatching = condition.specificDates.some((dateStr: string) => {
        const targetDate = new Date(dateStr);
        const matches = currentDate >= targetDate;
        console.log(`特定日期检查: 目标日期 ${dateStr}, 当前日期 ${currentDate.toISOString().split('T')[0]}, 匹配: ${matches}`);
        return matches;
      });
      return hasMatching;
    }
    
    return false;
  }

  // 年度递增规则判断
  private async shouldApplyYearlyRule(contract: any, rule: RentIncrementRule, currentDate: Date, lastChange?: any): Promise<boolean> {
    const contractStartDate = new Date(contract.start_date);
    const yearsSinceStart = Math.floor((currentDate.getTime() - contractStartDate.getTime()) / (365.25 * 24 * 60 * 60 * 1000));
    
    // 检查触发条件
    const condition = rule.trigger_condition;
    const startYear = condition.startYear || 1; // 第几年开始递增
    
    if (yearsSinceStart < startYear) {
      return false;
    }

    // 检查是否已经在当年应用过
    if (lastChange) {
      const lastChangeDate = new Date(lastChange.effective_date);
      const currentYear = currentDate.getFullYear();
      const lastChangeYear = lastChangeDate.getFullYear();
      
      if (currentYear === lastChangeYear) {
        return false; // 当年已经递增过
      }
    }

    // 检查是否到了递增的月份和日期
    const incrementMonth = condition.month || contractStartDate.getMonth(); // 递增月份
    const incrementDay = condition.day || contractStartDate.getDate(); // 递增日期
    
    return currentDate.getMonth() === incrementMonth && currentDate.getDate() >= incrementDay;
  }

  // 周期递增规则判断
  private async shouldApplyPeriodRule(contract: any, rule: RentIncrementRule, currentDate: Date, lastChange?: any): Promise<boolean> {
    const condition = rule.trigger_condition;
    const periodMonths = condition.periodMonths || 12; // 递增周期（月）
    
    const baseDate = lastChange ? new Date(lastChange.effective_date) : new Date(contract.start_date);
    const monthsSinceBase = Math.floor((currentDate.getTime() - baseDate.getTime()) / (30.44 * 24 * 60 * 60 * 1000));
    
    return monthsSinceBase >= periodMonths;
  }

  // 自定义规则判断
  private async shouldApplyCustomRule(contract: any, rule: RentIncrementRule, currentDate: Date, lastChange?: any): Promise<boolean> {
    const condition = rule.trigger_condition;
    
    // 支持多种自定义条件
    if (condition.specificDates) {
      // 特定日期递增
      return condition.specificDates.some((date: string) => {
        const targetDate = new Date(date);
        return currentDate >= targetDate && (!lastChange || new Date(lastChange.effective_date) < targetDate);
      });
    }
    
    if (condition.contractAnniversary) {
      // 合同周年日递增
      const contractStart = new Date(contract.start_date);
      const anniversaryThisYear = new Date(currentDate.getFullYear(), contractStart.getMonth(), contractStart.getDate());
      
      return currentDate >= anniversaryThisYear && 
             (!lastChange || new Date(lastChange.effective_date) < anniversaryThisYear);
    }
    
    return false;
  }

  // 应用递增规则
  private async applyIncrementRule(contract: any, rule: RentIncrementRule): Promise<void> {
    return await transaction(async (conn) => {
      const oldRentAmount = contract.rent_amount;
      const oldUnitPrice = contract.current_unit_price;
      
      let newUnitPrice: number;
      let newRentAmount: number;
      
      if (rule.increment_type === 'percentage') {
        // 百分比递增（不四舍五入，截断到4位小数）
        const calculated = oldUnitPrice * (1 + rule.increment_value / 100);
        newUnitPrice = Math.floor(calculated * 10000) / 10000;
      } else {
        // 固定金额递增（不四舍五入，截断到4位小数）
        const calculated = oldUnitPrice + rule.increment_value;
        newUnitPrice = Math.floor(calculated * 10000) / 10000;
      }
      
      // 计算新租金（不四舍五入，截断到4位小数）
      const calculatedRent = contract.area * newUnitPrice;
      newRentAmount = Math.floor(calculatedRent * 10000) / 10000;
      
      // 更新合同
      await conn.query(`
        UPDATE contracts 
        SET current_unit_price = ?, rent_amount = ?, updated_time = CURRENT_TIMESTAMP
        WHERE contract_id = ?
      `, [newUnitPrice, newRentAmount, contract.contract_id]);
      
      // 记录变更历史
      await conn.query(`
        INSERT INTO rent_change_history (
          contract_id, old_rent_amount, new_rent_amount, old_unit_price, new_unit_price,
          change_reason, rule_id, effective_date
        ) VALUES (?, ?, ?, ?, ?, ?, ?, CURDATE())
      `, [
        contract.contract_id, oldRentAmount, newRentAmount, oldUnitPrice, newUnitPrice,
        `自动递增 - ${rule.rule_type}规则`, rule.rule_id
      ]);
      
      console.log(`合同 ${contract.contract_number} 租金递增: ${oldRentAmount} -> ${newRentAmount}`);
      console.log(`单价变化: ${oldUnitPrice} -> ${newUnitPrice}`);
    });
  }

  // 更新递增规则
  async updateIncrementRule(ruleId: number, updateData: Partial<RentIncrementRule>): Promise<RentIncrementRule> {
    // 简单的日期格式处理
    if (updateData.start_date && updateData.start_date.includes('T')) {
      updateData.start_date = updateData.start_date.split('T')[0];
    }
    if (updateData.end_date !== undefined) {
      if (!updateData.end_date) {
        updateData.end_date = null; // 空值设为null
      } else if (updateData.end_date.includes('T')) {
        updateData.end_date = updateData.end_date.split('T')[0];
      }
    }
    
    console.log('更新规则 - 处理后数据:', updateData);
    const updateFields: string[] = [];
    const updateValues: any[] = [];

    // 构建更新字段
    Object.keys(updateData).forEach(key => {
      if (updateData[key as keyof RentIncrementRule] !== undefined && key !== 'rule_id') {
        if (key === 'trigger_condition') {
          updateFields.push(`${key} = ?`);
          updateValues.push(JSON.stringify(updateData[key as keyof RentIncrementRule]));
        } else {
          updateFields.push(`${key} = ?`);
          updateValues.push(updateData[key as keyof RentIncrementRule]);
        }
      }
    });

    if (updateFields.length === 0) {
      throw new AppError('没有要更新的字段', 400);
    }

    updateFields.push('updated_time = CURRENT_TIMESTAMP');
    updateValues.push(ruleId);

    const sql = `UPDATE rent_increment_rules SET ${updateFields.join(', ')} WHERE rule_id = ?`;
    await query(sql, updateValues);

    const updatedRule = await query('SELECT * FROM rent_increment_rules WHERE rule_id = ?', [ruleId]);
    if (updatedRule.length === 0) {
      throw new AppError('递增规则不存在', 404);
    }

    let triggerCondition = {};
    try {
      if (typeof updatedRule[0].trigger_condition === 'object') {
        triggerCondition = updatedRule[0].trigger_condition || {};
      } else if (typeof updatedRule[0].trigger_condition === 'string') {
        triggerCondition = JSON.parse(updatedRule[0].trigger_condition || '{}');
      }
    } catch (error) {
      console.error('解析更新后的trigger_condition失败:', error);
      triggerCondition = {};
    }

    return {
      ...updatedRule[0],
      trigger_condition: triggerCondition
    };
  }

  // 删除递增规则
  async deleteIncrementRule(ruleId: number): Promise<void> {
    const existingRule = await query('SELECT rule_id FROM rent_increment_rules WHERE rule_id = ?', [ruleId]);
    if (existingRule.length === 0) {
      throw new AppError('递增规则不存在', 404);
    }

    await query('DELETE FROM rent_increment_rules WHERE rule_id = ?', [ruleId]);
  }

  // 获取租金变更历史
  async getRentChangeHistory(contractId: number): Promise<RentChangeHistory[]> {
    const sql = `
      SELECT * FROM rent_change_history 
      WHERE contract_id = ? 
      ORDER BY effective_date DESC
    `;
    
    return await query(sql, [contractId]);
  }

  // 手动检查并应用递增（只应用满足时间条件的规则）
  async manualApplyIncrement(contractId: number, reason: string): Promise<{ applied: boolean, message: string }> {
    const contract = await query('SELECT * FROM contracts WHERE contract_id = ?', [contractId]);
    if (contract.length === 0) {
      throw new AppError('合同不存在', 404);
    }
    
    // 获取所有活跃的递增规则
    const rules = await this.getContractRules(contractId);
    
    if (rules.length === 0) {
      return { applied: false, message: '没有可检查的递增规则' };
    }
    
    console.log(`检查递增规则 - 合同ID: ${contractId}, 规则数量: ${rules.length}`);
    
    const today = new Date();
    let appliedCount = 0;
    const appliedRules: string[] = [];
    
    // 只应用满足时间条件的规则
    for (const rule of rules) {
      try {
        console.log(`检查规则: ${rule.rule_type}, 规则ID: ${rule.rule_id}`);
        console.log(`规则详情: 生效日期=${rule.start_date}, 触发条件=`, rule.trigger_condition);
        
        // 使用完整的规则判断逻辑
        if (await this.shouldApplyRule(contract[0], rule, today)) {
          console.log(`应用规则: ${rule.rule_type}, 递增值: ${rule.increment_value}${rule.increment_type === 'percentage' ? '%' : '元'}`);
          await this.applyIncrementRule(contract[0], rule);
          appliedCount++;
          appliedRules.push(`${this.getRuleTypeText(rule.rule_type)}: ${rule.increment_value}${rule.increment_type === 'percentage' ? '%' : '元'}`);
        } else {
          console.log(`规则不满足应用条件: ${rule.rule_type}`);
        }
      } catch (error) {
        console.error(`处理规则失败: ${rule.rule_type}`, error);
      }
    }
    
    if (appliedCount > 0) {
      console.log(`递增检查完成，应用了 ${appliedCount} 条规则`);
      return { 
        applied: true, 
        message: `检查完成，应用了 ${appliedCount} 条递增规则：${appliedRules.join(', ')}` 
      };
    } else {
      console.log('递增检查完成，没有满足条件的规则需要应用');
      return { 
        applied: false, 
        message: '检查完成，当前没有满足时间条件的递增规则需要应用' 
      };
    }
  }

  // 获取规则类型文本
  private getRuleTypeText(ruleType: string): string {
    const textMap: Record<string, string> = {
      yearly: '年度递增',
      period: '周期递增',
      custom: '自定义递增'
    };
    return textMap[ruleType] || '未知规则';
  }
}

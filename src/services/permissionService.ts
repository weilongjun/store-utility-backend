import { query } from '../config/database';
import { Permission, UserPermission, PermissionGroup, AssignPermissionsRequest } from '../types';
import { AppError } from '../types';

export class PermissionService {
  // 获取所有权限
  async getAllPermissions(): Promise<Permission[]> {
    const sql = 'SELECT * FROM permissions ORDER BY permission_group, permission_id';
    return await query(sql);
  }

  // 获取分组的权限
  async getGroupedPermissions(): Promise<PermissionGroup[]> {
    const permissions = await this.getAllPermissions();
    
    // 按分组整理权限
    const groupMap = new Map<string, Permission[]>();
    
    permissions.forEach(permission => {
      if (!groupMap.has(permission.permission_group)) {
        groupMap.set(permission.permission_group, []);
      }
      groupMap.get(permission.permission_group)!.push(permission);
    });

    // 转换为数组格式
    const groups: PermissionGroup[] = [];
    groupMap.forEach((permissions, group_name) => {
      groups.push({ group_name, permissions });
    });

    return groups;
  }

  // 根据ID获取权限
  async getPermissionById(permissionId: number): Promise<Permission | null> {
    const sql = 'SELECT * FROM permissions WHERE permission_id = ?';
    const results = await query(sql, [permissionId]);
    return results.length > 0 ? results[0] : null;
  }

  // 根据权限代码获取权限
  async getPermissionByCode(code: string): Promise<Permission | null> {
    const sql = 'SELECT * FROM permissions WHERE permission_code = ?';
    const results = await query(sql, [code]);
    return results.length > 0 ? results[0] : null;
  }

  // 获取用户的所有权限
  async getUserPermissions(userId: number): Promise<Permission[]> {
    const sql = `
      SELECT p.*
      FROM permissions p
      INNER JOIN user_permissions up ON p.permission_id = up.permission_id
      WHERE up.user_id = ?
      ORDER BY p.permission_group, p.permission_id
    `;
    return await query(sql, [userId]);
  }

  // 获取用户的权限代码列表
  async getUserPermissionCodes(userId: number): Promise<string[]> {
    const permissions = await this.getUserPermissions(userId);
    return permissions.map(p => p.permission_code);
  }

  // 检查用户是否有某个权限
  async hasPermission(userId: number, permissionCode: string): Promise<boolean> {
    const sql = `
      SELECT COUNT(*) as count
      FROM user_permissions up
      INNER JOIN permissions p ON up.permission_id = p.permission_id
      WHERE up.user_id = ? AND p.permission_code = ?
    `;
    const results = await query(sql, [userId, permissionCode]);
    return results[0].count > 0;
  }

  // 检查用户是否有多个权限中的任意一个
  async hasAnyPermission(userId: number, permissionCodes: string[]): Promise<boolean> {
    if (permissionCodes.length === 0) return false;
    
    const placeholders = permissionCodes.map(() => '?').join(',');
    const sql = `
      SELECT COUNT(*) as count
      FROM user_permissions up
      INNER JOIN permissions p ON up.permission_id = p.permission_id
      WHERE up.user_id = ? AND p.permission_code IN (${placeholders})
    `;
    const results = await query(sql, [userId, ...permissionCodes]);
    return results[0].count > 0;
  }

  // 为用户分配权限
  async assignPermissions(data: AssignPermissionsRequest, grantedBy: number): Promise<void> {
    const { user_id, permission_ids } = data;

    // 检查用户是否存在
    const userCheckSql = 'SELECT user_id FROM users WHERE user_id = ?';
    const userResults = await query(userCheckSql, [user_id]);
    if (userResults.length === 0) {
      throw new AppError('用户不存在', 404);
    }

    // 删除用户现有的所有权限
    const deleteSql = 'DELETE FROM user_permissions WHERE user_id = ?';
    await query(deleteSql, [user_id]);

    // 添加新的权限
    if (permission_ids.length > 0) {
      // 验证所有权限ID是否存在
      const permCheckSql = `
        SELECT permission_id 
        FROM permissions 
        WHERE permission_id IN (${permission_ids.map(() => '?').join(',')})
      `;
      const validPermissions = await query(permCheckSql, permission_ids);
      
      if (validPermissions.length !== permission_ids.length) {
        throw new AppError('部分权限ID不存在', 400);
      }

      // 批量插入权限 - 逐条插入更可靠
      const insertSql = `
        INSERT INTO user_permissions (user_id, permission_id, granted_by)
        VALUES (?, ?, ?)
      `;
      
      for (const permissionId of permission_ids) {
        try {
          await query(insertSql, [user_id, permissionId, grantedBy]);
        } catch (error: any) {
          // 如果是重复键错误，忽略
          if (error.code !== 'ER_DUP_ENTRY') {
            throw error;
          }
        }
      }
    }
  }

  // 为用户添加单个权限
  async addPermission(userId: number, permissionId: number, grantedBy: number): Promise<void> {
    // 检查权限是否已存在
    const checkSql = 'SELECT * FROM user_permissions WHERE user_id = ? AND permission_id = ?';
    const existing = await query(checkSql, [userId, permissionId]);
    
    if (existing.length > 0) {
      return; // 权限已存在，不需要添加
    }

    const sql = `
      INSERT INTO user_permissions (user_id, permission_id, granted_by)
      VALUES (?, ?, ?)
    `;
    await query(sql, [userId, permissionId, grantedBy]);
  }

  // 移除用户的单个权限
  async removePermission(userId: number, permissionId: number): Promise<void> {
    const sql = 'DELETE FROM user_permissions WHERE user_id = ? AND permission_id = ?';
    await query(sql, [userId, permissionId]);
  }

  // 移除用户的所有权限
  async removeAllPermissions(userId: number): Promise<void> {
    const sql = 'DELETE FROM user_permissions WHERE user_id = ?';
    await query(sql, [userId]);
  }

  // 根据角色自动分配权限
  async assignPermissionsByRole(userId: number, role: string, grantedBy: number): Promise<void> {
    // 管理员自动获得所有权限
    if (role === 'admin') {
      const allPermissionsSql = 'SELECT permission_id FROM permissions';
      const allPermissions = await query(allPermissionsSql);
      const permissionIds = allPermissions.map((p: any) => p.permission_id);
      
      await this.assignPermissions({ user_id: userId, permission_ids: permissionIds }, grantedBy);
      return;
    }

    // 经理角色默认权限
    if (role === 'manager') {
      const managerPermissions = [
        'store.view', 'store.create', 'store.update', 'store.statistics',
        'contract.view', 'contract.create', 'contract.update', 'contract.update_status', 'contract.export',
        'payment.view', 'payment.create', 'payment.update', 'payment.delete', 'payment.generate', 'payment.import',
        'increment.view', 'increment.create', 'increment.update', 'increment.delete', 'increment.apply',
        'utility.view', 'utility.create', 'utility.update', 'utility.delete', 'utility.import', 'utility.export',
        'statistics.view'
      ];
      
      const permissionIds = await this.getPermissionIdsByCodes(managerPermissions);
      await this.assignPermissions({ user_id: userId, permission_ids: permissionIds }, grantedBy);
      return;
    }

    // 员工角色默认权限
    if (role === 'staff') {
      const staffPermissions = [
        'store.view',
        'contract.view',
        'payment.view',
        'increment.view',
        'utility.view',
        'statistics.view'
      ];
      
      const permissionIds = await this.getPermissionIdsByCodes(staffPermissions);
      await this.assignPermissions({ user_id: userId, permission_ids: permissionIds }, grantedBy);
      return;
    }
  }

  // 根据权限代码获取权限ID列表
  private async getPermissionIdsByCodes(codes: string[]): Promise<number[]> {
    if (codes.length === 0) return [];
    
    const placeholders = codes.map(() => '?').join(',');
    const sql = `SELECT permission_id FROM permissions WHERE permission_code IN (${placeholders})`;
    const results = await query(sql, codes);
    return results.map((r: any) => r.permission_id);
  }
}


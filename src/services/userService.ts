import { query, transaction } from '../config/database';
import { User, CreateUserRequest, JwtPayload, UserWithPermissions } from '../types';
import { hashPassword, comparePassword } from '../utils/password';
import { AppError } from '../types';
import { PermissionService } from './permissionService';

export class UserService {
  private permissionService: PermissionService;

  constructor() {
    this.permissionService = new PermissionService();
  }

  // 根据用户名查找用户
  async findByUsername(username: string): Promise<User | null> {
    const sql = 'SELECT * FROM users WHERE username = ? AND status = "active"';
    const results = await query(sql, [username]);
    return results.length > 0 ? results[0] : null;
  }

  // 根据ID查找用户
  async findById(userId: number): Promise<User | null> {
    const sql = 'SELECT * FROM users WHERE user_id = ?';
    const results = await query(sql, [userId]);
    return results.length > 0 ? results[0] : null;
  }

  // 创建用户
  async createUser(userData: CreateUserRequest, createdBy?: number): Promise<User> {
    const { username, password, real_name, phone, email, role, store_id } = userData;

    // 检查用户名是否已存在
    const existingUser = await this.findByUsername(username);
    if (existingUser) {
      throw new AppError('用户名已存在', 400);
    }

    // 加密密码
    const passwordHash = await hashPassword(password);

    const sql = `
      INSERT INTO users (username, password_hash, real_name, phone, email, role, store_id)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `;
    
    const result = await query(sql, [
      username, 
      passwordHash, 
      real_name, 
      phone || null, 
      email || null, 
      role, 
      store_id || null
    ]);
    const userId = result.insertId;

    // 为新用户根据角色分配默认权限
    if (createdBy) {
      try {
        await this.permissionService.assignPermissionsByRole(userId, role, createdBy);
      } catch (permError) {
        console.warn('⚠️ 权限分配失败:', permError instanceof Error ? permError.message : permError);
        // 权限分配失败不影响用户创建，继续执行
      }
    }

    const newUser = await this.findById(userId);
    if (!newUser) {
      throw new AppError('创建用户失败', 500);
    }

    return newUser;
  }

  // 验证用户登录
  async validateUser(username: string, password: string): Promise<User | null> {
    const user = await this.findByUsername(username);
    if (!user) {
      return null;
    }

    const isPasswordValid = await comparePassword(password, user.password_hash);
    if (!isPasswordValid) {
      return null;
    }

    // 更新最后登录时间
    await this.updateLastLoginTime(user.user_id);

    return user;
  }

  // 更新最后登录时间
  async updateLastLoginTime(userId: number): Promise<void> {
    const sql = 'UPDATE users SET last_login_time = NOW() WHERE user_id = ?';
    await query(sql, [userId]);
  }

  // 获取用户列表
  async getUsers(page: number = 1, limit: number = 10, filters?: any): Promise<{ users: User[], total: number }> {
    let whereClause = 'WHERE 1=1';
    const params: any[] = [];

    if (filters?.role) {
      whereClause += ' AND role = ?';
      params.push(filters.role);
    }

    if (filters?.search) {
      whereClause += ' AND (username LIKE ? OR real_name LIKE ? OR phone LIKE ?)';
      const searchTerm = `%${filters.search}%`;
      params.push(searchTerm, searchTerm, searchTerm);
    }

    // 获取总数
    const countSql = `SELECT COUNT(*) as total FROM users ${whereClause}`;
    const countResult = await query(countSql, params);
    const total = countResult[0].total;

    // 获取用户列表
    const offset = (page - 1) * limit;
    
    // 处理排序字段
    let orderBy = 'u.created_time DESC';
    if (filters?.sort && filters?.order) {
      const validSortFields = ['user_id', 'username', 'real_name', 'created_time', 'updated_time', 'status'];
      const sortField = filters.sort === 'created_at' ? 'created_time' : filters.sort;
      if (validSortFields.includes(sortField)) {
        const order = filters.order.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';
        orderBy = `u.${sortField} ${order}`;
      }
    }
    
    const sql = `
      SELECT u.*, s.store_name
      FROM users u
      LEFT JOIN stores s ON u.store_id = s.store_id
      ${whereClause}
      ORDER BY ${orderBy}
      LIMIT ? OFFSET ?
    `;
    
    const users = await query(sql, [...params, limit, offset]);

    return { users, total };
  }

  // 更新用户信息
  async updateUser(userId: number, updateData: Partial<User>): Promise<User> {
    const allowedFields = ['real_name', 'phone', 'email', 'role', 'store_id', 'status'];
    const updateFields: string[] = [];
    const updateValues: any[] = [];

    Object.keys(updateData).forEach(key => {
      if (allowedFields.includes(key) && updateData[key as keyof User] !== undefined) {
        updateFields.push(`${key} = ?`);
        updateValues.push(updateData[key as keyof User]);
      }
    });

    if (updateFields.length === 0) {
      throw new AppError('没有可更新的字段', 400);
    }

    updateValues.push(userId);
    const sql = `UPDATE users SET ${updateFields.join(', ')} WHERE user_id = ?`;
    
    await query(sql, updateValues);

    const updatedUser = await this.findById(userId);
    if (!updatedUser) {
      throw new AppError('更新用户失败', 500);
    }

    return updatedUser;
  }

  // 删除用户
  async deleteUser(userId: number): Promise<void> {
    // 检查用户是否存在
    const user = await this.findById(userId);
    if (!user) {
      throw new AppError('用户不存在', 404);
    }

    // 不能删除管理员用户
    if (user.role === 'admin') {
      throw new AppError('不能删除管理员用户', 400);
    }

    const sql = 'DELETE FROM users WHERE user_id = ?';
    await query(sql, [userId]);
  }

  // 修改密码
  async changePassword(userId: number, oldPassword: string, newPassword: string): Promise<void> {
    const user = await this.findById(userId);
    if (!user) {
      throw new AppError('用户不存在', 404);
    }

    // 验证旧密码
    const isOldPasswordValid = await comparePassword(oldPassword, user.password_hash);
    if (!isOldPasswordValid) {
      throw new AppError('原密码错误', 400);
    }

    // 加密新密码
    const newPasswordHash = await hashPassword(newPassword);

    const sql = 'UPDATE users SET password_hash = ? WHERE user_id = ?';
    await query(sql, [newPasswordHash, userId]);
  }

  // 重置密码
  async resetPassword(userId: number, newPassword: string): Promise<void> {
    const user = await this.findById(userId);
    if (!user) {
      throw new AppError('用户不存在', 404);
    }

    const newPasswordHash = await hashPassword(newPassword);
    const sql = 'UPDATE users SET password_hash = ? WHERE user_id = ?';
    await query(sql, [newPasswordHash, userId]);
  }

  // 切换用户状态
  async toggleUserStatus(userId: number): Promise<User> {
    const user = await this.findById(userId);
    if (!user) {
      throw new AppError('用户不存在', 404);
    }

    // 不能禁用管理员用户
    if (user.role === 'admin' && user.status === 'active') {
      throw new AppError('不能禁用管理员用户', 400);
    }

    const newStatus = user.status === 'active' ? 'inactive' : 'active';
    const sql = 'UPDATE users SET status = ? WHERE user_id = ?';
    await query(sql, [newStatus, userId]);

    const updatedUser = await this.findById(userId);
    if (!updatedUser) {
      throw new AppError('更新用户状态失败', 500);
    }

    return updatedUser;
  }

  // 根据门店ID获取用户
  async getUsersByStoreId(storeId: number): Promise<User[]> {
    const sql = `
      SELECT user_id, username, real_name, phone, email, role, store_id, status,
             last_login_time, created_time, updated_time
      FROM users 
      WHERE store_id = ? AND status = 'active'
      ORDER BY role, real_name
    `;
    
    return await query(sql, [storeId]);
  }

  // 获取用户统计信息
  async getUserStatistics(): Promise<any> {
    const sql = `
      SELECT 
        COUNT(*) as total_users,
        SUM(CASE WHEN status = 'active' THEN 1 ELSE 0 END) as active_users,
        SUM(CASE WHEN status = 'inactive' THEN 1 ELSE 0 END) as inactive_users,
        SUM(CASE WHEN role = 'admin' THEN 1 ELSE 0 END) as admin_count,
        SUM(CASE WHEN role = 'manager' THEN 1 ELSE 0 END) as manager_count,
        SUM(CASE WHEN role = 'staff' THEN 1 ELSE 0 END) as staff_count
      FROM users
    `;
    
    const result = await query(sql);
    return result[0];
  }

  // 获取用户及其权限
  async getUserWithPermissions(userId: number): Promise<UserWithPermissions | null> {
    const user = await this.findById(userId);
    if (!user) {
      return null;
    }

    const permissions = await this.permissionService.getUserPermissions(userId);
    
    const { password_hash, ...userWithoutPassword } = user;
    return {
      ...userWithoutPassword,
      permissions
    };
  }

  // 获取用户列表及其权限
  async getUsersWithPermissions(page: number = 1, limit: number = 10, filters?: any): Promise<{ users: UserWithPermissions[], total: number }> {
    const { users, total } = await this.getUsers(page, limit, filters);
    
    const usersWithPermissions = await Promise.all(
      users.map(async (user) => {
        const permissions = await this.permissionService.getUserPermissions(user.user_id);
        const { password_hash, ...userWithoutPassword } = user;
        return {
          ...userWithoutPassword,
          permissions
        };
      })
    );

    return { users: usersWithPermissions, total };
  }
}

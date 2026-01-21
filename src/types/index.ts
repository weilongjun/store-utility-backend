// 用户相关类型
export interface User {
  user_id: number;
  username: string;
  password_hash: string;
  real_name: string;
  phone?: string;
  email?: string;
  role: 'admin' | 'manager' | 'staff';
  store_id?: number;
  status: 'active' | 'inactive';
  last_login_time?: Date;
  created_time: Date;
  updated_time: Date;
}

export interface CreateUserRequest {
  username: string;
  password: string;
  real_name: string;
  phone?: string;
  email?: string;
  role: 'admin' | 'manager' | 'staff';
  store_id?: number;
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  user: Omit<User, 'password_hash'>;
}

// 门店相关类型
export interface Store {
  store_id: number;
  store_name: string;
  store_code: string;
  address: string;
  contact_person: string;
  contact_phone: string;
  region: string;
  status: 'active' | 'inactive';
  area?: number;
  rent_per_sqm?: number;
  rent_price: number;
  rent_increase_rate: number;
  current_unit_price?: number;
  current_monthly_rent?: number;
  start_date: Date;
  end_date: Date;
  manager_id?: number;
  wechat_openid?: string;
  remark?: string;
  created_time: Date;
  updated_time: Date;
}

export interface CreateStoreRequest {
  store_name: string;
  store_code: string;
  address: string;
  contact_person: string;
  contact_phone: string;
  region: string;
  rent_price: number;
  rent_increase_rate: number;
  start_date: string;
  end_date: string;
  manager_id?: number;
}

// 水电费记录相关类型（使用旧表结构）
export interface UtilityRecord {
  record_id: number;
  store_id: number;
  record_date: Date;
  year_month?: string;
  utility_type: 'water' | 'electricity';
  usage_amount: number;
  unit_price: number;
  total_cost: number;
  meter_reading_start?: number;
  meter_reading_end?: number;
  status: 'pending' | 'paid' | 'overdue';
  notes?: string;
  created_time: Date;
  updated_time: Date;
}

export interface CreateUtilityRecordRequest {
  store_id: number;
  record_date: string;
  water_usage?: number;
  water_price?: number;
  water_cost?: number;
  electricity_usage?: number;
  electricity_price?: number;
  electricity_cost?: number;
  total_cost?: number;
  remark?: string;
}

// 票据相关类型
export interface Receipt {
  receipt_id: number;
  record_id: number;
  file_name: string;
  file_path: string;
  file_url?: string;
  thumbnail_url?: string;
  file_type: string;
  file_size: number;
  upload_time: Date;
  remark?: string;
}

// API响应类型
export interface ApiResponse<T = any> {
  success: boolean;
  message: string;
  data?: T;
  error?: string;
}

export interface PaginationQuery {
  page?: number;
  limit?: number;
  sort?: string;
  order?: 'asc' | 'desc';
}

export interface PaginationResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

// 统计分析相关类型
export interface StatisticsQuery {
  store_id?: number;
  start_date?: string;
  end_date?: string;
  year?: number;
  month?: number;
}

export interface MonthlyStatistics {
  year_month: string;
  store_count: number;
  total_water_fee: number;
  total_electricity_fee: number;
  total_fee: number;
  avg_water_usage: number;
  avg_electricity_usage: number;
}

export interface StoreStatistics {
  store_id: number;
  store_name: string;
  total_records: number;
  total_water_fee: number;
  total_electricity_fee: number;
  total_fee: number;
  avg_monthly_fee: number;
}

// JWT载荷类型
export interface JwtPayload {
  user_id: number;
  username: string;
  role: string;
  store_id?: number;
  iat?: number;
  exp?: number;
}

// 错误类型
export class AppError extends Error {
  public statusCode: number;
  public isOperational: boolean;

  constructor(message: string, statusCode: number) {
    super(message);
    this.statusCode = statusCode;
    this.isOperational = true;

    Error.captureStackTrace(this, this.constructor);
  }
}

// 系统配置类型
export interface SystemConfig {
  config_id: number;
  config_key: string;
  config_value: string;
  config_type: 'string' | 'number' | 'boolean' | 'json';
  description?: string;
  created_time: Date;
  updated_time: Date;
}

// 动态表单类型
export interface FormConfig {
  form_id: number;
  form_name: string;
  form_title: string;
  form_schema: any;
  table_name?: string;
  status: 'active' | 'inactive';
  created_by: number;
  created_time: Date;
  updated_time: Date;
}

// 权限相关类型
export interface Permission {
  permission_id: number;
  permission_code: string;
  permission_name: string;
  permission_group: string;
  description?: string;
  created_time: Date;
  updated_time: Date;
}

export interface UserPermission {
  user_permission_id: number;
  user_id: number;
  permission_id: number;
  granted_by?: number;
  granted_time: Date;
}

export interface UserWithPermissions extends Omit<User, 'password_hash'> {
  permissions?: Permission[];
}

export interface PermissionGroup {
  group_name: string;
  permissions: Permission[];
}

export interface AssignPermissionsRequest {
  user_id: number;
  permission_ids: number[];
}

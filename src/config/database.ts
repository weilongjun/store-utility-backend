import mysql from 'mysql2/promise';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

// 尝试加载本地配置文件
let localConfig: any = {};
try {
  localConfig = require(path.join(__dirname, '../../config.local.js'));
  console.log('✅ 已加载本地配置文件');
} catch (error) {
  console.log('ℹ️ 未找到本地配置文件，使用环境变量配置');
}

// 解析Railway提供的MYSQL_URL或DATABASE_URL
function parseDbUrl(url: string): { host: string; port: number; user: string; password: string; database: string } {
  const regex = /mysql:\/\/([^:]+):([^@]+)@([^:]+):(\d+)\/(.+)/;
  const match = url.match(regex);
  if (match) {
    return {
      user: match[1],
      password: match[2],
      host: match[3],
      port: parseInt(match[4]),
      database: match[5].split('?')[0]
    };
  }
  throw new Error('Invalid database URL format');
}

// 检查是否有Railway提供的数据库URL
const dbUrl = process.env.MYSQL_URL || process.env.DATABASE_URL || process.env.MYSQL_PUBLIC_URL;
let dbConfig: any;

if (dbUrl && dbUrl.startsWith('mysql://')) {
  // Railway环境 - 使用URL解析
  const parsed = parseDbUrl(dbUrl);
  dbConfig = {
    host: parsed.host,
    port: parsed.port,
    user: parsed.user,
    password: parsed.password,
    database: parsed.database,
    charset: 'utf8mb4',
    timezone: '+08:00',
    connectionLimit: 10,
    dateStrings: true,
    ssl: { rejectUnauthorized: false }
  };
  console.log('🚂 Railway环境检测到，使用数据库URL连接');
} else {
  // 本地或传统环境
  dbConfig = {
    host: localConfig.database?.host || process.env.DB_HOST || 'localhost',
    port: localConfig.database?.port || parseInt(process.env.DB_PORT || '3306'),
    user: localConfig.database?.user || process.env.DB_USER || 'qwwq',
    password: localConfig.database?.password || process.env.DB_PASSWORD || '123456',
    database: localConfig.database?.database || process.env.DB_NAME || 'sdf',
    charset: 'utf8mb4',
    timezone: '+08:00',
    connectionLimit: 10,
    dateStrings: true
  };
}

console.log('📊 数据库配置:', {
  host: dbConfig.host,
  port: dbConfig.port,
  user: dbConfig.user,
  database: dbConfig.database,
  password: '***' // 隐藏密码
});

// 创建连接池
export const pool = mysql.createPool(dbConfig);

// 连接数据库
export async function connectDatabase(): Promise<void> {
  try {
    const connection = await pool.getConnection();
    console.log('数据库连接池创建成功');
    connection.release();
    
    // 检查并添加备注字段
    await ensureRemarkColumn();
    
    // 检查并创建票据表
    await ensureReceiptsTable();
  } catch (error) {
    console.error('数据库连接失败:', error);
    throw error;
  }
}

// 确保门店表有备注字段
async function ensureRemarkColumn(): Promise<void> {
  try {
    const columns = await query(`
      SELECT COLUMN_NAME 
      FROM INFORMATION_SCHEMA.COLUMNS 
      WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'stores' AND COLUMN_NAME = 'remark'
    `, [dbConfig.database]);

    if (columns.length === 0) {
      await query(`ALTER TABLE stores ADD COLUMN remark TEXT COMMENT '备注信息'`);
      console.log('✅ 成功添加 remark 字段到 stores 表');
    }
  } catch (error) {
    console.log('⚠️ 备注字段检查/添加失败:', error instanceof Error ? error.message : String(error));
  }
}

// 确保票据表存在
async function ensureReceiptsTable(): Promise<void> {
  try {
    const tables = await query(`
      SELECT TABLE_NAME 
      FROM INFORMATION_SCHEMA.TABLES 
      WHERE TABLE_SCHEMA = ? AND TABLE_NAME = 'receipts'
    `, [dbConfig.database]);

    if (tables.length === 0) {
      await query(`
        CREATE TABLE receipts (
          receipt_id INT AUTO_INCREMENT PRIMARY KEY,
          store_id INT NOT NULL,
          receipt_type ENUM('water', 'electricity', 'rent', 'other') NOT NULL DEFAULT 'other',
          receipt_date DATE NOT NULL,
          amount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
          description TEXT,
          utility_record_id INT NULL,
          file_path VARCHAR(500),
          original_name VARCHAR(255),
          created_by INT DEFAULT 1,
          updated_by INT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          
          INDEX idx_store_id (store_id),
          INDEX idx_receipt_date (receipt_date),
          INDEX idx_receipt_type (receipt_type)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci COMMENT='票据管理表'
      `);
      console.log('✅ 成功创建 receipts 表');
    }
  } catch (error) {
    console.log('⚠️ 票据表检查/创建失败:', error instanceof Error ? error.message : String(error));
  }
}

// 执行查询
export async function query(sql: string, params?: any[]): Promise<any> {
  try {
    const [results] = await pool.execute(sql, params || []);
    return results;
  } catch (error) {
    console.error('数据库查询错误:', error);
    throw error;
  }
}

// 执行事务
export async function transaction(callback: (connection: mysql.PoolConnection) => Promise<any>): Promise<any> {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await callback(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

// 关闭连接池
export async function closeDatabase(): Promise<void> {
  try {
    await pool.end();
    console.log('数据库连接池已关闭');
  } catch (error) {
    console.error('关闭数据库连接池失败:', error);
  }
}

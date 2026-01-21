/**
 * 权限系统初始化脚本
 * 用于快速初始化权限表和为现有用户分配权限
 */

const mysql = require('mysql2/promise');
const path = require('path');
const fs = require('fs');

// 数据库配置
const dbConfig = {
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '123456',
  database: process.env.DB_NAME || 'sdf',
  charset: 'utf8mb4'
};

async function initPermissions() {
  let connection;
  
  try {
    console.log('🔌 连接数据库...');
    connection = await mysql.createConnection(dbConfig);
    console.log('✅ 数据库连接成功');

    // 读取SQL脚本
    const sqlFile = path.join(__dirname, '../database/add-permission-system.sql');
    console.log(`📖 读取SQL脚本: ${sqlFile}`);
    
    if (!fs.existsSync(sqlFile)) {
      throw new Error(`找不到SQL文件: ${sqlFile}`);
    }
    
    const sqlScript = fs.readFileSync(sqlFile, 'utf8');
    
    console.log('📝 开始执行SQL脚本...\n');

    // 使用更简单但更可靠的方法：一次性执行整个脚本
    try {
      // 移除 USE 语句，我们已经在配置中指定了数据库
      const cleanedScript = sqlScript
        .split('\n')
        .filter(line => !line.trim().toUpperCase().startsWith('USE '))
        .join('\n');

      // 按分号分割语句，但保留完整的INSERT语句
      const statements = [];
      let currentStatement = '';
      let inInsert = false;
      
      const lines = cleanedScript.split('\n');
      for (const line of lines) {
        const trimmedLine = line.trim();
        
        // 跳过注释行
        if (trimmedLine.startsWith('--') || trimmedLine.length === 0) {
          continue;
        }
        
        currentStatement += line + '\n';
        
        // 检测 INSERT 语句的开始
        if (trimmedLine.toUpperCase().includes('INSERT INTO')) {
          inInsert = true;
        }
        
        // 如果找到分号，判断是否是语句结束
        if (trimmedLine.includes(';')) {
          // 对于 INSERT 语句，检查是否到了 ON DUPLICATE KEY 之后
          if (inInsert) {
            if (trimmedLine.toUpperCase().includes('ON DUPLICATE KEY') || 
                (!trimmedLine.toUpperCase().includes('VALUES') && trimmedLine.includes(';'))) {
              statements.push(currentStatement.trim());
              currentStatement = '';
              inInsert = false;
            }
          } else {
            // 非 INSERT 语句，直接添加
            statements.push(currentStatement.trim());
            currentStatement = '';
          }
        }
      }
      
      // 添加最后一条语句（如果有）
      if (currentStatement.trim().length > 0) {
        statements.push(currentStatement.trim());
      }

      console.log(`准备执行 ${statements.length} 条SQL语句\n`);

      // 逐条执行
      for (let i = 0; i < statements.length; i++) {
        const statement = statements[i];
        
        try {
          await connection.query(statement);
          
          // 显示进度
          if (statement.toUpperCase().includes('CREATE TABLE')) {
            const match = statement.match(/CREATE TABLE\s+(?:IF NOT EXISTS\s+)?`?(\w+)`?/i);
            if (match) {
              console.log(`✓ 创建表: ${match[1]}`);
            }
          } else if (statement.toUpperCase().includes('INSERT INTO')) {
            const match = statement.match(/INSERT INTO\s+`?(\w+)`?/i);
            if (match) {
              console.log(`✓ 插入数据到: ${match[1]}`);
            }
          }
        } catch (error) {
          // 表已存在的错误可以忽略
          if (error.code === 'ER_TABLE_EXISTS_ERROR') {
            console.log(`⚠ 表已存在，跳过创建`);
          } else if (error.code === 'ER_DUP_ENTRY') {
            console.log(`⚠ 数据已存在，跳过插入`);
          } else {
            console.error(`执行SQL出错: ${error.message}`);
            console.error(`问题语句: ${statement.substring(0, 100)}...`);
            throw error;
          }
        }
      }
    } catch (error) {
      throw error;
    }

    console.log('\n✅ 权限系统初始化完成！');
    
    // 显示统计信息
    const [permissions] = await connection.execute('SELECT COUNT(*) as count FROM permissions');
    const [userPermissions] = await connection.execute('SELECT COUNT(*) as count FROM user_permissions');
    
    console.log('\n📊 统计信息：');
    console.log(`   - 权限总数: ${permissions[0].count}`);
    console.log(`   - 已分配权限数: ${userPermissions[0].count}`);
    
    // 显示管理员用户信息
    const [admins] = await connection.execute(`
      SELECT u.user_id, u.username, u.real_name, COUNT(up.permission_id) as permission_count
      FROM users u
      LEFT JOIN user_permissions up ON u.user_id = up.user_id
      WHERE u.role = 'admin'
      GROUP BY u.user_id, u.username, u.real_name
    `);
    
    if (admins.length > 0) {
      console.log('\n👤 管理员用户：');
      admins.forEach(admin => {
        console.log(`   - ${admin.real_name} (${admin.username}): ${admin.permission_count} 个权限`);
      });
    }
    
    console.log('\n🎉 您现在可以登录管理后台，在用户管理页面为用户分配权限了！');
    
  } catch (error) {
    console.error('\n❌ 初始化失败:', error.message);
    console.error(error);
    process.exit(1);
  } finally {
    if (connection) {
      await connection.end();
      console.log('\n🔌 数据库连接已关闭');
    }
  }
}

// 检查是否提供了数据库配置
console.log('==========================================');
console.log('    权限管理系统初始化脚本');
console.log('==========================================\n');
console.log('📋 数据库配置：');
console.log(`   Host: ${dbConfig.host}`);
console.log(`   User: ${dbConfig.user}`);
console.log(`   Database: ${dbConfig.database}\n`);

// 运行初始化
initPermissions();


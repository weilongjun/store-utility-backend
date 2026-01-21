import { createClient } from 'redis';
import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

// 尝试加载本地配置文件
let localConfig: any = {};
try {
  localConfig = require(path.join(__dirname, '../../config.local.js'));
  console.log('✅ Redis使用本地配置文件');
} catch (error) {
  console.log('ℹ️ Redis使用环境变量配置');
}

// Redis配置 - 优先使用本地配置，然后是环境变量，最后是默认值
const redisConfig = {
  host: localConfig.redis?.host || process.env.REDIS_HOST || 'localhost',
  port: localConfig.redis?.port || parseInt(process.env.REDIS_PORT || '6379'),
  password: localConfig.redis?.password || process.env.REDIS_PASSWORD || undefined,
  db: localConfig.redis?.db || 0
};

// 创建Redis客户端
export const redisClient = createClient({
  socket: {
    host: redisConfig.host,
    port: redisConfig.port
  },
  password: redisConfig.password,
  database: redisConfig.db
});

// 连接Redis
export const connectRedis = async (): Promise<void> => {
  try {
    await redisClient.connect();
    console.log('✅ Redis连接成功');
  } catch (error) {
    console.error('⚠️ Redis连接失败，跳过Redis功能:', error instanceof Error ? error.message : error);
    // 不抛出错误，允许应用继续运行
  }
};

// Redis操作封装
export class RedisService {
  // 设置键值对
  static async set(key: string, value: string, expireTime?: number): Promise<void> {
    try {
      if (redisClient.isReady) {
        if (expireTime) {
          await redisClient.setEx(key, expireTime, value);
        } else {
          await redisClient.set(key, value);
        }
      }
    } catch (error) {
      console.error('Redis set error:', error);
      // 不抛出错误，允许应用继续运行
    }
  }

  // 获取值
  static async get(key: string): Promise<string | null> {
    try {
      if (redisClient.isReady) {
        return await redisClient.get(key);
      }
      return null;
    } catch (error) {
      console.error('Redis获取失败:', error);
      return null;
    }
  }

  // 删除键
  static async del(key: string): Promise<void> {
    try {
      if (redisClient.isReady) {
        await redisClient.del(key);
      }
    } catch (error) {
      console.error('Redis删除失败:', error);
      // 不抛出错误，允许应用继续运行
    }
  }

  // 设置哈希
  static async hSet(key: string, field: string, value: string): Promise<void> {
    try {
      if (redisClient.isReady) {
        await redisClient.hSet(key, field, value);
      }
    } catch (error) {
      console.error('Redis哈希设置失败:', error);
      // 不抛出错误，允许应用继续运行
    }
  }

  // 获取哈希值
  static async hGet(key: string, field: string): Promise<string | undefined> {
    try {
      if (redisClient.isReady) {
        return await redisClient.hGet(key, field);
      }
      return undefined;
    } catch (error) {
      console.error('Redis哈希获取失败:', error);
      return undefined;
    }
  }

  // 获取所有哈希值
  static async hGetAll(key: string): Promise<Record<string, string>> {
    try {
      if (redisClient.isReady) {
        return await redisClient.hGetAll(key);
      }
      return {};
    } catch (error) {
      console.error('Redis哈希获取全部失败:', error);
      return {};
    }
  }

  // 检查键是否存在
  static async exists(key: string): Promise<boolean> {
    try {
      if (redisClient.isReady) {
        const result = await redisClient.exists(key);
        return result === 1;
      }
      return false;
    } catch (error) {
      console.error('Redis检查存在失败:', error);
      return false;
    }
  }

  // 设置过期时间
  static async expire(key: string, seconds: number): Promise<void> {
    try {
      if (redisClient.isReady) {
        await redisClient.expire(key, seconds);
      }
    } catch (error) {
      console.error('Redis设置过期时间失败:', error);
      // 不抛出错误，允许应用继续运行
    }
  }
}

// 关闭Redis连接
export async function closeRedis(): Promise<void> {
  try {
    await redisClient.quit();
    console.log('Redis连接已关闭');
  } catch (error) {
    console.error('关闭Redis连接失败:', error);
  }
}

/**
 * Supabase 客户端配置
 * 默认使用 Supabase，未配置时降级到本地 SQLite
 */
const { createClient } = require('@supabase/supabase-js');
const logger = require('../utils/logger');

const supabaseUrl = process.env.SUPABASE_URL;
const supabaseKey = process.env.SUPABASE_SERVICE_KEY;

// 检查是否配置了有效的 Supabase（排除占位符配置）
// 默认优先使用 Supabase，只有明确未配置时才使用 SQLite
const useSupabase = supabaseUrl && 
  supabaseKey && 
  supabaseUrl.includes('supabase.co') && 
  !supabaseUrl.includes('your-project') &&
  !supabaseKey.includes('your-');

let supabase = null;

if (useSupabase) {
  supabase = createClient(supabaseUrl, supabaseKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    },
    db: {
      schema: 'public'
    }
  });
  logger.info('数据库: Supabase (PostgreSQL)', { url: supabaseUrl });
} else {
  logger.warn('数据库: SQLite (本地开发模式)');
  logger.warn('提示: 配置 SUPABASE_URL 和 SUPABASE_SERVICE_KEY 以使用 Supabase');
}

// 数据库操作封装
const db = {
  // 查询单条记录
  async findOne(table, conditions) {
    const start = Date.now();
    try {
      if (useSupabase) {
        let query = supabase.from(table).select('*');
        for (const [key, value] of Object.entries(conditions)) {
          query = query.eq(key, value);
        }
        const { data, error } = await query.single();
        if (error && error.code !== 'PGRST116') throw error;
        logger.db('findOne', table, Date.now() - start);
        return data;
      } else {
        const { db: sqlite } = require('../db');
        const where = Object.keys(conditions).map(k => `${k} = ?`).join(' AND ');
        const values = Object.values(conditions);
        const result = sqlite.prepare(`SELECT * FROM ${table} WHERE ${where}`).get(...values);
        logger.db('findOne', table, Date.now() - start);
        return result;
      }
    } catch (err) {
      logger.db('findOne', table, Date.now() - start, err);
      throw err;
    }
  },

  // 查询多条记录
  async findMany(table, conditions = {}, options = {}) {
    const start = Date.now();
    try {
      if (useSupabase) {
        let query = supabase.from(table).select(options.select || '*');
        for (const [key, value] of Object.entries(conditions)) {
          query = query.eq(key, value);
        }
        if (options.order) {
          query = query.order(options.order.column, { ascending: options.order.ascending ?? false });
        }
        if (options.limit) {
          query = query.limit(options.limit);
        }
        if (options.offset) {
          query = query.range(options.offset, options.offset + (options.limit || 10) - 1);
        }
        const { data, error } = await query;
        if (error) throw error;
        logger.db('findMany', table, Date.now() - start);
        return data || [];
      } else {
        const { db: sqlite } = require('../db');
        let sql = `SELECT * FROM ${table}`;
        const values = [];
        if (Object.keys(conditions).length > 0) {
          const where = Object.keys(conditions).map(k => `${k} = ?`).join(' AND ');
          sql += ` WHERE ${where}`;
          values.push(...Object.values(conditions));
        }
        if (options.order) {
          sql += ` ORDER BY ${options.order.column} ${options.order.ascending ? 'ASC' : 'DESC'}`;
        }
        if (options.limit) {
          sql += ` LIMIT ${options.limit}`;
        }
        if (options.offset) {
          sql += ` OFFSET ${options.offset}`;
        }
        const result = sqlite.prepare(sql).all(...values);
        logger.db('findMany', table, Date.now() - start);
        return result;
      }
    } catch (err) {
      logger.db('findMany', table, Date.now() - start, err);
      throw err;
    }
  },

  // 插入记录
  async insert(table, data) {
    const start = Date.now();
    try {
      if (useSupabase) {
        const { data: result, error } = await supabase.from(table).insert(data).select().single();
        if (error) throw error;
        logger.db('insert', table, Date.now() - start);
        return result;
      } else {
        const { db: sqlite } = require('../db');
        const columns = Object.keys(data).join(', ');
        const placeholders = Object.keys(data).map(() => '?').join(', ');
        const values = Object.values(data);
        const stmt = sqlite.prepare(`INSERT INTO ${table} (${columns}) VALUES (${placeholders})`);
        const result = stmt.run(...values);
        logger.db('insert', table, Date.now() - start);
        return { id: result.lastInsertRowid, ...data };
      }
    } catch (err) {
      logger.db('insert', table, Date.now() - start, err);
      throw err;
    }
  },

  // 更新记录
  async update(table, conditions, data) {
    const start = Date.now();
    try {
      if (useSupabase) {
        let query = supabase.from(table).update(data);
        for (const [key, value] of Object.entries(conditions)) {
          query = query.eq(key, value);
        }
        const { data: result, error } = await query.select();
        if (error) throw error;
        logger.db('update', table, Date.now() - start);
        return result;
      } else {
        const { db: sqlite } = require('../db');
        const setClause = Object.keys(data).map(k => `${k} = ?`).join(', ');
        const whereClause = Object.keys(conditions).map(k => `${k} = ?`).join(' AND ');
        const values = [...Object.values(data), ...Object.values(conditions)];
        const stmt = sqlite.prepare(`UPDATE ${table} SET ${setClause} WHERE ${whereClause}`);
        stmt.run(...values);
        logger.db('update', table, Date.now() - start);
        return data;
      }
    } catch (err) {
      logger.db('update', table, Date.now() - start, err);
      throw err;
    }
  },

  // 删除记录
  async delete(table, conditions) {
    const start = Date.now();
    try {
      if (useSupabase) {
        let query = supabase.from(table).delete();
        for (const [key, value] of Object.entries(conditions)) {
          query = query.eq(key, value);
        }
        const { error } = await query;
        if (error) throw error;
        logger.db('delete', table, Date.now() - start);
        return true;
      } else {
        const { db: sqlite } = require('../db');
        const whereClause = Object.keys(conditions).map(k => `${k} = ?`).join(' AND ');
        const values = Object.values(conditions);
        sqlite.prepare(`DELETE FROM ${table} WHERE ${whereClause}`).run(...values);
        logger.db('delete', table, Date.now() - start);
        return true;
      }
    } catch (err) {
      logger.db('delete', table, Date.now() - start, err);
      throw err;
    }
  },

  // 原始查询（仅 Supabase）
  async raw(query) {
    if (useSupabase) {
      return supabase.rpc(query);
    }
    throw new Error('Raw queries only supported with Supabase');
  },

  // 获取原始客户端
  get client() {
    return supabase;
  },

  get isSupabase() {
    return useSupabase;
  }
};

module.exports = { supabase, db, useSupabase };

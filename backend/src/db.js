import mysql from 'mysql2/promise';
import { config } from './config.js';

// Connections unused for a minute are closed, because online databases silently drop idle ones
export const pool = mysql.createPool({ ...config.db, charset: 'utf8mb4', decimalNumbers: true, connectionLimit: 10, maxIdle: 5, idleTimeout: 60000 });

// Every value goes through a ? placeholder, never into the SQL text
export async function query(sql, params = [], conn = pool) {
  const [rows] = await conn.query(sql, params);
  return rows;
}

export async function transaction(work) {
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await work(conn);
    await conn.commit();
    return result;
  } catch (err) {
    await conn.rollback();
    throw err;
  } finally {
    conn.release();
  }
}

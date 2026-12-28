// Creates the database and its tables. Safe to run again: it never deletes data.
import fs from 'node:fs/promises';
import path from 'node:path';
import mysql from 'mysql2/promise';
import { config, ROOT } from '../src/config.js';

const { database, ...server } = config.db;
try {
  const conn = await mysql.createConnection({ ...server, multipleStatements: true });
  await conn.query('CREATE DATABASE IF NOT EXISTS ?? CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci', [database]);
  await conn.query('USE ??', [database]);
  await conn.query(await fs.readFile(path.join(ROOT, '..', 'database', 'schema.sql'), 'utf8'));
  // Bring a database from the first backend version up to date
  const [cols] = await conn.query("SHOW COLUMNS FROM candidates LIKE 'skills'");
  if (!cols.length) {
    await conn.query('ALTER TABLE candidates ADD COLUMN skills JSON AFTER summary');
    await conn.query("UPDATE candidates SET status = 'processing' WHERE status = 'ready'");
  }
  const [tables] = await conn.query('SHOW TABLES');
  await conn.end();
  console.log(`Database "${database}" is ready with ${tables.length} tables.`);
} catch (err) {
  const help = { ECONNREFUSED: 'MySQL is not running.', ER_ACCESS_DENIED_ERROR: 'Check DB_USER and DB_PASSWORD in the .env file.' };
  console.error(`Setup failed. ${help[err.code] || err.message}`);
  process.exit(1);
}

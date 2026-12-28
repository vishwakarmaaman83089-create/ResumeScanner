import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
dotenv.config({ path: path.join(ROOT, '.env'), quiet: true });
const env = process.env;

const dbHost = env.DB_HOST || 'localhost';
const localDb = ['localhost', '127.0.0.1', '::1'].includes(dbHost);

export const config = {
  port: Number(env.PORT || 3000),
  nlpUrl: (env.NLP_URL || 'http://127.0.0.1:8000').replace(/\/$/, ''),
  uploadDir: path.resolve(ROOT, env.UPLOAD_DIR || 'uploads'),
  cookieSecure: env.COOKIE_SECURE === 'true',
  sessionDays: 7,
  maxFiles: 50,
  maxBytes: 5 * 1024 * 1024,
  db: {
    host: dbHost,
    port: Number(env.DB_PORT || 3306),
    user: env.DB_USER || 'root',
    password: env.DB_PASSWORD || '',
    database: env.DB_NAME || 'resume_screener',
    // MySQL 8 sends a key when signing in. That is safe on this computer; a remote database must use an encrypted connection.
    ...(localDb ? { allowPublicKeyRetrieval: true } : { ssl: { ca: env.DB_SSL_CA ? fs.readFileSync(env.DB_SSL_CA) : undefined } }),
  },
};

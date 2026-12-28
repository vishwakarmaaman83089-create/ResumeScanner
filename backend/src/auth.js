import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { config } from './config.js';
import { query } from './db.js';
import { HttpError } from './errors.js';

const scrypt = promisify(crypto.scrypt);
const COOKIE = 'srs_session';
const OPTIONS = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export async function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const key = await scrypt(password, salt, 64, OPTIONS);
  return `${salt.toString('hex')}:${key.toString('hex')}`;
}

export async function checkPassword(password, stored) {
  const [salt, key] = stored.split(':').map((x) => Buffer.from(x, 'hex'));
  return crypto.timingSafeEqual(await scrypt(password, salt, 64, OPTIONS), key);
}

const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');
const cookieOptions = { httpOnly: true, sameSite: 'lax', secure: config.cookieSecure, path: '/' };

export async function startSession(res, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  await query('DELETE FROM sessions WHERE expires_at < UTC_TIMESTAMP()');
  await query('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? DAY))',
    [hashToken(token), userId, config.sessionDays]);
  res.cookie(COOKIE, token, { ...cookieOptions, maxAge: config.sessionDays * 86400000 });
}

function readToken(req) {
  const part = (req.headers.cookie || '').split(';').map((c) => c.trim()).find((c) => c.startsWith(`${COOKIE}=`));
  return part ? part.slice(COOKIE.length + 1) : null;
}

export async function endSession(req, res) {
  const token = readToken(req);
  if (token) await query('DELETE FROM sessions WHERE token_hash = ?', [hashToken(token)]);
  res.clearCookie(COOKIE, cookieOptions);
}

export async function requireUser(req, res, next) {
  const token = readToken(req);
  const [user] = token ? await query(
    `SELECT u.id, u.name, u.email FROM sessions s JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ? AND s.expires_at > UTC_TIMESTAMP()`, [hashToken(token)]) : [];
  if (!user) throw new HttpError(401, 'Please sign in.');
  req.user = user;
  next();
}

// Refuse changes sent from another website
export function sameOrigin(req, res, next) {
  const origin = req.headers.origin;
  if (req.method !== 'GET' && req.method !== 'HEAD' && origin) {
    let host = null;
    try { host = new URL(origin).host; } catch { /* "null" origin */ }
    if (host !== req.headers.host) throw new HttpError(403, 'This request came from another site.');
  }
  next();
}

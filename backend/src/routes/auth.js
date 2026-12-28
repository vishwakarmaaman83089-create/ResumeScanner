import { Router } from 'express';
import { checkPassword, endSession, hashPassword, requireUser, startSession } from '../auth.js';
import { query } from '../db.js';
import { HttpError } from '../errors.js';

const router = Router();
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const text = (v) => (typeof v === 'string' ? v : '');

// At most 10 wrong passwords for one email from one address in 15 minutes
const failures = new Map();
const WINDOW = 15 * 60 * 1000;
function recentFailures(key) {
  const f = failures.get(key);
  if (f && Date.now() - f.since > WINDOW) failures.delete(key);
  return failures.get(key)?.count || 0;
}
function addFailure(key) {
  if (failures.size > 10000) failures.clear();
  const f = failures.get(key) || { count: 0, since: Date.now() };
  f.count++;
  failures.set(key, f);
}
const dummyHash = hashPassword('no such account');

router.post('/signup', async (req, res) => {
  const name = text(req.body?.name).trim();
  const email = text(req.body?.email).trim().toLowerCase();
  const password = text(req.body?.password);
  if (!name || name.length > 100) throw new HttpError(400, 'Enter your name.');
  if (!EMAIL.test(email) || email.length > 254) throw new HttpError(400, 'Enter a valid email address.');
  if (password.length < 8 || password.length > 200) throw new HttpError(400, 'Use a password with 8 or more characters.');
  let row;
  try {
    row = await query('INSERT INTO users (name, email, password_hash) VALUES (?)', [[name, email, await hashPassword(password)]]);
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'An account with this email already exists. Sign in instead.');
    throw err;
  }
  await startSession(res, row.insertId);
  res.status(201).json({ user: { id: row.insertId, name, email } });
});

router.post('/login', async (req, res) => {
  const email = text(req.body?.email).trim().toLowerCase();
  const password = text(req.body?.password).slice(0, 200);
  const key = `${req.ip}|${email.slice(0, 254)}`;
  if (recentFailures(key) >= 10) throw new HttpError(429, 'Too many attempts. Wait 15 minutes, then try again.');
  const [user] = await query('SELECT id, name, email, password_hash FROM users WHERE email = ?', [email]);
  // Check a hash even when there is no such user, so the reply takes the same time
  const ok = await checkPassword(password, user ? user.password_hash : await dummyHash);
  if (!user || !ok) {
    addFailure(key);
    throw new HttpError(401, 'The email or password is not correct.');
  }
  failures.delete(key);
  await startSession(res, user.id);
  res.json({ user: { id: user.id, name: user.name, email: user.email } });
});

router.post('/logout', async (req, res) => {
  await endSession(req, res);
  res.json({ ok: true });
});

router.get('/me', requireUser, (req, res) => res.json({ user: req.user }));

export default router;

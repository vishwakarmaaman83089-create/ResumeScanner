import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { Router } from 'express';
import multer from 'multer';
import { config } from '../config.js';
import { query, transaction } from '../db.js';
import { HttpError, notFound, parseId } from '../errors.js';
import { parseJob } from '../nlp.js';
import { enqueue } from '../processor.js';
import { isBlind, loadCandidates } from '../results.js';

const router = Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: config.maxBytes, files: config.maxFiles } });
const WEIGHTS = { must: 3, nice: 1 };
export const EXPERIENCE_WEIGHT = 2;      // the same value as in the Python service

function readJob(body) {
  const title = typeof body?.title === 'string' ? body.title.trim() : '';
  const description = typeof body?.description === 'string' ? body.description.trim() : '';
  const minYears = Number(body?.min_years ?? 0);
  if (!title || title.length > 150) throw new HttpError(400, 'Enter a job title of up to 150 characters.');
  if (description.length > 20000) throw new HttpError(400, 'The job description is too long.');
  if (!Number.isInteger(minYears) || minYears < 0 || minYears > 50) throw new HttpError(400, 'Years of experience must be a whole number from 0 to 50.');
  if (!Array.isArray(body.skills) || !body.skills.length || body.skills.length > 40) throw new HttpError(400, 'Add between 1 and 40 skills.');
  const seen = new Set();
  const skills = [];
  for (const s of body.skills) {
    const skill = typeof s?.skill === 'string' ? s.skill.trim() : '';
    if (!skill || skill.length > 80 || !Object.hasOwn(WEIGHTS, s.type)) throw new HttpError(400, 'Each skill needs a name and must be "must" or "nice".');
    if (seen.has(skill.toLowerCase())) continue;
    seen.add(skill.toLowerCase());
    skills.push({ skill, type: s.type, weight: WEIGHTS[s.type] });
  }
  return { title, description, minYears, skills };
}

async function findJob(req) {
  const [job] = await query('SELECT id, title, description, min_years, created_at FROM jobs WHERE id = ? AND user_id = ?',
    [parseId(req.params.id, 'Job'), req.user.id]);
  if (!job) throw notFound('Job');
  job.skills = await query('SELECT skill, type, weight FROM job_skills WHERE job_id = ? ORDER BY position', [job.id]);
  return job;
}

const saveSkills = (conn, jobId, skills) => query('INSERT INTO job_skills (job_id, skill, type, weight, position) VALUES ?',
  [skills.map((s, i) => [jobId, s.skill, s.type, s.weight, i])], conn);

export const removeFiles = (rows) => Promise.all(rows.map((r) => fs.rm(path.join(config.uploadDir, r.stored_name), { force: true })));

router.get('/', async (req, res) => {
  const jobs = await query(
    `SELECT j.id, j.title, j.min_years, j.created_at, COUNT(c.id) AS resumes,
       COALESCE(SUM(c.status = 'ready'), 0) AS ready, COALESCE(SUM(c.status = 'processing'), 0) AS processing,
       COALESCE(SUM(c.status = 'failed'), 0) AS failed, COUNT(s.candidate_id) AS shortlisted, COUNT(t.candidate_id) AS hidden_talent
     FROM jobs j LEFT JOIN candidates c ON c.job_id = j.id LEFT JOIN shortlists s ON s.candidate_id = c.id
       LEFT JOIN talent_matches t ON t.candidate_id = c.id
     WHERE j.user_id = ? GROUP BY j.id ORDER BY j.id DESC`, [req.user.id]);
  const skills = jobs.length ? await query('SELECT job_id, skill, type FROM job_skills WHERE job_id IN (?) ORDER BY position', [jobs.map((j) => j.id)]) : [];
  res.json({ jobs: jobs.map((j) => ({ ...j, skills: skills.filter((s) => s.job_id === j.id).map(({ skill, type }) => ({ skill, type })) })) });
});

// Find the skills in a pasted description. Nothing is saved.
router.post('/parse', async (req, res) => {
  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
  if (!text || text.length > 20000) throw new HttpError(400, 'Paste a job description of up to 20,000 characters.');
  const out = await parseJob(text);
  res.json({ skills: out.requirements.map(({ skill, type }) => ({ skill, type })), min_years: out.min_years });
});

router.post('/', async (req, res) => {
  const job = readJob(req.body);
  const id = await transaction(async (conn) => {
    const row = await query('INSERT INTO jobs (user_id, title, description, min_years) VALUES (?)', [[req.user.id, job.title, job.description, job.minYears]], conn);
    await saveSkills(conn, row.insertId, job.skills);
    return row.insertId;
  });
  req.params.id = id;
  res.status(201).json({ job: await findJob(req) });
});

router.get('/:id', async (req, res) => res.json({ job: await findJob(req) }));

// Changing a job scores its resumes again
router.put('/:id', async (req, res) => {
  const old = await findJob(req);
  const job = readJob(req.body);
  const same = old.min_years === job.minYears && JSON.stringify(old.skills.map((s) => [s.skill, s.type])) === JSON.stringify(job.skills.map((s) => [s.skill, s.type]));
  const again = await transaction(async (conn) => {
    await query('UPDATE jobs SET title = ?, description = ?, min_years = ?, revision = revision + ? WHERE id = ?',
      [job.title, job.description, job.minYears, same ? 0 : 1, old.id], conn);
    if (same) return [];
    await query('DELETE FROM job_skills WHERE job_id = ?', [old.id], conn);
    await saveSkills(conn, old.id, job.skills);
    await query("UPDATE candidates SET status = 'processing', error = NULL WHERE job_id = ?", [old.id], conn);
    return query('SELECT id FROM candidates WHERE job_id = ? ORDER BY number', [old.id], conn);
  });
  enqueue(again.map((r) => r.id));
  res.json({ job: await findJob(req) });
});

router.delete('/:id', async (req, res) => {
  const job = await findJob(req);
  const files = await transaction(async (conn) => {
    await query('SELECT id FROM jobs WHERE id = ? FOR UPDATE', [job.id], conn);
    const rows = await query('SELECT stored_name FROM candidates WHERE job_id = ?', [job.id], conn);
    await query('DELETE FROM jobs WHERE id = ?', [job.id], conn);
    return rows;
  });
  await removeFiles(files);
  res.json({ ok: true });
});

// The first bytes must match the file type, whatever the name says
const looksRight = (ext, data) => (ext === '.pdf' ? data.subarray(0, 1024).includes('%PDF-') : data.subarray(0, 4).equals(Buffer.from('PK\x03\x04', 'latin1')));

router.post('/:id/resumes', async (req, res, next) => { req.job = await findJob(req); next(); }, upload.array('files', config.maxFiles), async (req, res) => {
  if (!req.files?.length) throw new HttpError(400, 'Choose at least one resume.');
  await fs.mkdir(config.uploadDir, { recursive: true });
  const added = [], skipped = [], written = [];
  try {
    await transaction(async (conn) => {
      const [job] = await query('SELECT id FROM jobs WHERE id = ? FOR UPDATE', [req.job.id], conn);   // one upload at a time keeps the numbers in order
      if (!job) throw notFound('Job');
      let [{ last }] = await query('SELECT COALESCE(MAX(number), 0) AS last FROM candidates WHERE job_id = ?', [job.id], conn);
      for (const f of req.files) {
        const name = Buffer.from(f.originalname, 'latin1').toString('utf8').slice(0, 255);
        const ext = path.extname(name).toLowerCase();
        if (ext !== '.pdf' && ext !== '.docx') { skipped.push({ file_name: name, reason: 'Use a PDF or Word (.docx) file.' }); continue; }
        if (!looksRight(ext, f.buffer)) { skipped.push({ file_name: name, reason: `This is not a real ${ext.slice(1).toUpperCase()} file.` }); continue; }
        const hash = crypto.createHash('sha256').update(f.buffer).digest('hex');
        const [copy] = await query('SELECT number FROM candidates WHERE job_id = ? AND file_hash = ?', [job.id, hash], conn);
        if (copy) { skipped.push({ file_name: name, reason: `Already uploaded as Candidate ${copy.number}.` }); continue; }
        const stored = crypto.randomUUID() + ext;
        await fs.writeFile(path.join(config.uploadDir, stored), f.buffer);
        written.push({ stored_name: stored });
        const row = await query('INSERT INTO candidates (job_id, number, file_name, stored_name, file_hash) VALUES (?)', [[job.id, ++last, name, stored, hash]], conn);
        await query('INSERT INTO resume_files (candidate_id, data) VALUES (?, ?)', [row.insertId, f.buffer], conn);
        added.push({ id: row.insertId, number: last, file_name: name, status: 'processing' });
      }
    });
  } catch (err) {
    await removeFiles(written);
    throw err;
  }
  enqueue(added.map((a) => a.id));
  res.status(202).json({ added, skipped });
});

// Poll this while resumes are being read
router.get('/:id/resumes', async (req, res) => {
  const job = await findJob(req);
  const resumes = await query('SELECT id, number, file_name, status, error FROM candidates WHERE job_id = ? ORDER BY number', [job.id]);
  res.json({ resumes, done: resumes.every((r) => r.status !== 'processing') });
});

router.get('/:id/ranking', async (req, res) => {
  const job = await findJob(req);
  const rows = await query("SELECT * FROM candidates WHERE job_id = ? AND status = 'ready'", [job.id]);
  const [counts] = await query("SELECT COALESCE(SUM(status = 'processing'), 0) AS processing, COALESCE(SUM(status = 'failed'), 0) AS failed FROM candidates WHERE job_id = ?", [job.id]);
  const blind = isBlind(req);
  const candidates = await loadCandidates(rows, blind);
  const missing = (c) => c.requirements.filter((r) => r.type === 'must' && r.points === 0).length;
  candidates.sort((a, b) => b.score - a.score || missing(a) - missing(b) || a.number - b.number);
  candidates.forEach((c, i) => { c.rank = i + 1; });
  res.json({ job, blind, experience_weight: job.min_years ? EXPERIENCE_WEIGHT : 0, ...counts, candidates });
});

router.get('/:id/hidden-talent', async (req, res) => {
  const job = await findJob(req);
  const rows = await query("SELECT c.* FROM candidates c JOIN talent_matches t ON t.candidate_id = c.id WHERE c.job_id = ? AND c.status = 'ready' ORDER BY c.score DESC, c.number", [job.id]);
  res.json({ job, candidates: await loadCandidates(rows, isBlind(req)) });
});

export default router;

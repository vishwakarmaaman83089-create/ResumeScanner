import { Router } from 'express';
import { query } from '../db.js';
import { HttpError, notFound, parseId } from '../errors.js';
import { readResume } from '../files.js';
import { enqueue } from '../processor.js';
import { isBlind, loadCandidates } from '../results.js';
import { nextStep, sendReport } from '../report.js';
import { removeFiles } from './jobs.js';

const router = Router();

async function findCandidate(req) {
  const [c] = await query('SELECT c.*, j.title AS job_title, j.min_years FROM candidates c JOIN jobs j ON j.id = c.job_id WHERE c.id = ? AND j.user_id = ?',
    [parseId(req.params.id, 'Candidate'), req.user.id]);
  if (!c) throw notFound('Candidate');
  return c;
}

router.get('/:id', async (req, res) => {
  const c = await findCandidate(req);
  if (c.status !== 'ready') throw new HttpError(409, c.status === 'failed' ? c.error : 'This resume is still being read.');
  const [candidate] = await loadCandidates([c], isBlind(req), { detail: true });
  res.json({ blind: isBlind(req), job: { id: c.job_id, title: c.job_title, min_years: c.min_years }, candidate, next_step: nextStep(candidate) });
});

router.get('/:id/report.pdf', async (req, res) => {
  const c = await findCandidate(req);
  if (c.status !== 'ready') throw new HttpError(409, 'This resume has not been read yet.');
  const [candidate] = await loadCandidates([c], isBlind(req));
  sendReport(res, { jobTitle: c.job_title, minYears: c.min_years, candidate });
});

// The original file shows who the person is, so it is not available in blind mode
router.get('/:id/file', async (req, res) => {
  const c = await findCandidate(req);
  if (isBlind(req)) throw new HttpError(403, 'Turn off blind screening to open the original resume.');
  const data = await readResume(c);
  res.attachment(c.file_name).send(data);
});

router.put('/:id/shortlist', async (req, res) => {
  const c = await findCandidate(req);
  if (typeof req.body?.shortlisted !== 'boolean') throw new HttpError(400, 'Send shortlisted as true or false.');
  if (req.body.shortlisted) await query('INSERT IGNORE INTO shortlists (candidate_id) VALUES (?)', [c.id]);
  else await query('DELETE FROM shortlists WHERE candidate_id = ?', [c.id]);
  res.json({ id: c.id, shortlisted: req.body.shortlisted });
});

router.post('/:id/retry', async (req, res) => {
  const c = await findCandidate(req);
  if (c.status !== 'failed') throw new HttpError(409, 'Only a resume that failed can be tried again.');
  await query("UPDATE candidates SET status = 'processing', error = NULL WHERE id = ?", [c.id]);
  enqueue([c.id]);
  res.status(202).json({ id: c.id, status: 'processing' });
});

router.delete('/:id', async (req, res) => {
  const c = await findCandidate(req);
  await query('DELETE FROM candidates WHERE id = ?', [c.id]);
  await removeFiles([c]);
  res.json({ ok: true });
});

export default router;

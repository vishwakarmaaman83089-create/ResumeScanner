// Analyses uploaded resumes in the background, a few at a time
import { query, transaction } from './db.js';
import { readResume } from './files.js';
import { analyzeResume, NlpError } from './nlp.js';

const queue = [];
const waiting = new Set();
let running = 0;
const LIMIT = 3;

export function enqueue(ids) {
  for (const id of ids) {
    if (!waiting.has(id)) {
      waiting.add(id);
      queue.push(id);
    }
  }
  while (running < LIMIT && queue.length) {
    running++;
    const id = queue.shift();
    waiting.delete(id);          // a change made from now on queues it again
    processCandidate(id)
      .catch(async (err) => {
        console.error(`Candidate ${id}:`, err);
        await query("UPDATE candidates SET status = 'failed', error = 'The result could not be saved. Try again.' WHERE id = ? AND status = 'processing'", [id]).catch(() => {});
      })
      .finally(() => { running--; enqueue([]); });
  }
}

// Pick up anything left unfinished when the server last stopped
export async function resumeUnfinished() {
  enqueue((await query("SELECT id FROM candidates WHERE status = 'processing' ORDER BY id")).map((r) => r.id));
}

async function processCandidate(id) {
  const [c] = await query(
    'SELECT c.*, j.min_years, j.revision FROM candidates c JOIN jobs j ON j.id = c.job_id WHERE c.id = ?', [id]);
  if (!c) return;
  const skills = await query('SELECT skill, type, weight FROM job_skills WHERE job_id = ? ORDER BY position', [c.job_id]);
  let result = null, error = null;
  try {
    const data = await readResume(c);
    const out = await analyzeResume(c.stored_name, data, { requirements: skills, min_years: c.min_years });
    if (out.errors.length) error = out.errors[0].error;
    else [result] = out.candidates;
  } catch (err) {
    if (!(err instanceof NlpError)) console.error(`Candidate ${id}:`, err);
    error = err instanceof NlpError ? err.message : 'Something went wrong while reading this resume.';
  }
  await transaction(async (conn) => {
    // Ignore this result if the job changed, or the resume was deleted, while we were working
    const [job] = await query('SELECT revision FROM jobs WHERE id = ? FOR UPDATE', [c.job_id], conn);
    const [still] = await query('SELECT id FROM candidates WHERE id = ? FOR UPDATE', [id], conn);
    if (!job || !still || job.revision !== c.revision) return;
    await saveResult(conn, id, result, error);
  });
}

const cut = (text, max) => (text == null ? null : String(text).slice(0, max));

async function saveResult(conn, id, r, error) {
  for (const table of ['scores', 'claims', 'talent_matches']) await query(`DELETE FROM ${table} WHERE candidate_id = ?`, [id], conn);
  if (!r) {
    await query("UPDATE candidates SET status = 'failed', error = ?, score = NULL WHERE id = ?", [cut(error, 255), id], conn);
    return;
  }
  const b = r.blind_view;
  await query(
    `UPDATE candidates SET status = 'ready', error = NULL, full_name = ?, email = ?, phone = ?, score = ?, years = ?,
       relevant_years = ?, years_points = ?, summary = ?, skills = ?, resume = ?, resume_blind = ? WHERE id = ?`,
    [cut(r.identity.name, 150), cut(r.identity.email, 254), cut(r.identity.phone, 50), r.score, r.years, r.relevant_years,
      r.experience ? r.experience.points : null, cut(r.summary, 500), JSON.stringify(r.skills), JSON.stringify(r.resume), JSON.stringify(b.resume), id], conn);

  const evidence = [];
  const collect = (key, rowId, item, blindItem) => item.evidence.forEach((e, i) => evidence.push([
    key === 'score' ? rowId : null, key === 'claim' ? rowId : null, e.section, e.line, blindItem.evidence[i].line, e.via]));
  for (const [i, s] of r.requirements.entries()) {
    const row = await query('INSERT INTO scores (candidate_id, skill, type, weight, points, status, position) VALUES (?)',
      [[id, cut(s.skill, 80), s.type, s.weight, s.points, s.status, i]], conn);
    collect('score', row.insertId, s, b.requirements[i]);
  }
  for (const [i, c] of r.claims.entries()) {
    const row = await query('INSERT INTO claims (candidate_id, skill, claim, status, message, position) VALUES (?)',
      [[id, cut(c.skill, 80), cut(c.claim, 120), c.status, cut(c.message, 500), i]], conn);
    collect('claim', row.insertId, c, b.claims[i]);
  }
  if (evidence.length) await query('INSERT INTO evidence (score_id, claim_id, section, line, line_blind, via) VALUES ?', [evidence], conn);
  if (r.hidden_talent) {
    await query('INSERT INTO talent_matches (candidate_id, recommendation, details, details_blind) VALUES (?)',
      [[id, cut(r.hidden_talent.recommendation, 1000), JSON.stringify(r.hidden_talent), JSON.stringify(b.hidden_talent)]], conn);
  }
}

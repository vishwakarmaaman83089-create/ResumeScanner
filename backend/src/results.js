// Reads saved results. In blind mode no name, email, phone, file name or unhidden line is sent.
import { query } from './db.js';

export const isBlind = (req) => req.query.blind !== '0' && req.query.blind !== 'false';
const parse = (v) => (typeof v === 'string' ? JSON.parse(v) : v);

export async function loadCandidates(rows, blind, { detail = false } = {}) {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const line = blind ? 'e.line_blind' : 'e.line';
  const load = (table, key, columns) => Promise.all([
    query(`SELECT candidate_id, id, ${columns} FROM ${table} WHERE candidate_id IN (?) ORDER BY position`, [ids]),
    query(`SELECT e.${key} AS owner, e.section, ${line} AS line, e.via FROM evidence e JOIN ${table} t ON t.id = e.${key}
           WHERE t.candidate_id IN (?) ORDER BY e.id`, [ids]),
  ]).then(([items, proof]) => {
    const byOwner = Map.groupBy(proof, (e) => e.owner);
    return Map.groupBy(items.map(({ id, ...x }) => ({
      ...x, evidence: (byOwner.get(id) || []).map(({ owner, ...e }) => e) })), (x) => x.candidate_id);
  });
  const [scores, claims, talent, short] = await Promise.all([
    load('scores', 'score_id', 'skill, type, weight, points, status'),
    load('claims', 'claim_id', 'skill, claim, status, message'),
    query(`SELECT candidate_id, ${blind ? 'details_blind' : 'details'} AS details FROM talent_matches WHERE candidate_id IN (?)`, [ids]),
    query('SELECT candidate_id FROM shortlists WHERE candidate_id IN (?)', [ids]),
  ]);
  const clean = (list) => (list || []).map(({ candidate_id, ...x }) => x);
  const talentOf = new Map(talent.map((t) => [t.candidate_id, parse(t.details)]));
  const shortlisted = new Set(short.map((s) => s.candidate_id));
  return rows.map((c) => ({
    id: c.id,
    number: c.number,
    label: blind || !c.full_name ? `Candidate ${c.number}` : c.full_name,
    score: c.score,
    years: c.years,
    relevant_years: c.relevant_years,
    years_points: c.years_points,
    summary: c.summary,
    skills: parse(c.skills) || {},
    shortlisted: shortlisted.has(c.id),
    requirements: clean(scores.get(c.id)),
    claims: clean(claims.get(c.id)),
    hidden_talent: talentOf.get(c.id) || null,
    ...(detail && { resume: parse(blind ? c.resume_blind : c.resume) }),
    ...(!blind && { full_name: c.full_name, email: c.email, phone: c.phone, file_name: c.file_name }),
  }));
}

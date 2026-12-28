// Walks through the whole backend with the sample resumes. Start the server and the Python service first.
import fs from 'node:fs/promises';
import path from 'node:path';
import { config, ROOT } from '../src/config.js';

const base = `http://localhost:${config.port}/api`;
const samples = path.join(ROOT, '..', 'nlp-service', 'samples');
let cookie = '';
async function api(method, url, body) {
  const form = body instanceof FormData;
  const res = await fetch(base + url, {
    method, headers: { cookie, ...(body && !form && { 'Content-Type': 'application/json' }) }, body: form ? body : body && JSON.stringify(body),
  });
  const set = res.headers.get('set-cookie');
  if (set) cookie = set.split(';')[0];
  const data = await res.json();
  if (!res.ok) throw new Error(data.error);
  return data;
}

try {
  const email = `demo-${Date.now()}@example.com`;
  await api('POST', '/auth/signup', { name: 'Demo Recruiter', email, password: crypto.randomUUID() });
  console.log(`1. Signed up as ${email}`);
  const text = await fs.readFile(path.join(samples, 'job.txt'), 'utf8');
  const found = await api('POST', '/jobs/parse', { text });
  const { job } = await api('POST', '/jobs', { title: 'Backend Developer', description: text, ...found });
  console.log(`2. Created a job needing ${job.skills.map((s) => s.skill).join(', ')}`);
  const form = new FormData();
  for (const f of (await fs.readdir(samples)).filter((n) => /\.(pdf|docx)$/.test(n)).sort()) form.append('files', new Blob([await fs.readFile(path.join(samples, f))]), f);
  const up = await api('POST', `/jobs/${job.id}/resumes`, form);
  console.log(`3. Uploaded ${up.added.length} resumes`);
  for (let i = 0; i < 120 && !(await api('GET', `/jobs/${job.id}/resumes`)).done; i++) await new Promise((r) => setTimeout(r, 500));
  const { candidates, failed } = await api('GET', `/jobs/${job.id}/ranking`);
  console.log(`4. Ranking, with names hidden${failed ? ` (${failed} resumes failed)` : ''}\n`);
  for (const c of candidates) console.log(`   #${c.rank}  ${String(c.score).padStart(3)}  ${c.label}${c.hidden_talent ? '  [Hidden talent]' : ''}\n            ${c.summary}`);
} catch (err) {
  console.error(err.cause?.code === 'ECONNREFUSED' ? 'The server is not running. Start it with: npm start' : `Demo stopped. ${err.message}`);
  process.exit(1);
}

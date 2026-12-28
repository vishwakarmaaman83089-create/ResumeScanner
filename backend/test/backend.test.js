// Runs against a real MySQL server and the real Python service, in a separate test database.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';

const uploads = await fs.mkdtemp(path.join(os.tmpdir(), 'srs-'));
process.env.UPLOAD_DIR = uploads;
const { config, ROOT } = await import('../src/config.js');
process.env.DB_NAME = config.db.database = `${config.db.database}_test`;
execFileSync('node', ['scripts/setup-db.js'], { cwd: ROOT, env: process.env });
const { pool, query } = await import('../src/db.js');
const { app } = await import('../src/app.js');
const { analyzeResume } = await import('../src/nlp.js');
const { resumeUnfinished } = await import('../src/processor.js');

const samples = path.join(ROOT, '..', 'nlp-service', 'samples');
const names = (await fs.readdir(samples)).filter((n) => /\.(pdf|docx)$/.test(n)).sort();
let server, base;

class Client {
  cookie = '';
  async call(method, url, body, headers = {}) {
    const form = body instanceof FormData;
    const res = await fetch(base + url, { method, headers: { cookie: this.cookie, ...(body && !form && { 'Content-Type': 'application/json' }), ...headers }, body: form ? body : body && JSON.stringify(body) });
    const set = res.headers.get('set-cookie');
    if (set) this.cookie = set.split(';')[0];
    return { status: res.status, body: await res.json(), headers: res.headers };
  }
  upload(jobId, files) {
    const form = new FormData();
    for (const [name, data] of files) form.append('files', new Blob([data]), name);
    return this.call('POST', `/jobs/${jobId}/resumes`, form);
  }
  async finished(jobId) {
    for (let i = 0; i < 200; i++) {
      const { body } = await this.call('GET', `/jobs/${jobId}/resumes`);
      if (body.done) return body.resumes;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw new Error('Resumes were not finished in time');
  }
}
const asha = new Client(), other = new Client();
let job, ranking;

before(async () => {
  await query('DELETE FROM users');
  await new Promise((r) => { server = app.listen(0, '127.0.0.1', r); });
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(async () => {
  await query(`DROP DATABASE ${config.db.database}`);
  server.close();
  await pool.end();
  await fs.rm(uploads, { recursive: true });
});

test('sign up, sign in and sign out', async () => {
  const user = { name: 'Asha', email: 'Recruiter@Example.com', password: 'correct horse' };
  assert.equal((await asha.call('GET', '/jobs')).status, 401);
  assert.equal((await asha.call('POST', '/auth/signup', { ...user, password: 'short' })).status, 400);
  const up = await asha.call('POST', '/auth/signup', user);
  assert.equal(up.status, 201);
  assert.match(up.headers.get('set-cookie'), /HttpOnly.*SameSite=Lax/i);
  assert.equal((await other.call('POST', '/auth/signup', user)).status, 409);
  assert.equal((await other.call('POST', '/auth/login', { email: user.email, password: 'wrong' })).status, 401);
  assert.equal((await other.call('POST', '/auth/login', { email: { $gt: '' }, password: ['x'] })).status, 401);
  assert.equal((await other.call('POST', '/auth/login', user)).body.user.email, 'recruiter@example.com');
  const old = other.cookie;
  await other.call('POST', '/auth/logout');
  other.cookie = old;
  assert.equal((await other.call('GET', '/auth/me')).status, 401);
  other.cookie = '';
  await other.call('POST', '/auth/signup', { name: 'Other', email: 'other@example.com', password: 'another password' });
  const [row] = await query('SELECT password_hash FROM users LIMIT 1');
  assert.ok(!row.password_hash.includes('correct'));
});

test('create a job from a description', async () => {
  const text = await fs.readFile(path.join(samples, 'job.txt'), 'utf8');
  const found = (await asha.call('POST', '/jobs/parse', { text })).body;
  assert.equal(found.skills.length, 6);
  const res = await asha.call('POST', '/jobs', { title: 'Backend Developer', description: text, ...found });
  assert.equal(res.status, 201);
  job = res.body.job;
  assert.equal(job.min_years, 2);
  for (const bad of [{ title: '' }, { skills: [] }, { skills: [{ skill: 'X', type: 'constructor' }] }, { min_years: -1 }, { min_years: 'x' }]) {
    assert.equal((await asha.call('POST', '/jobs', { title: 'T', ...found, ...bad })).status, 400, JSON.stringify(bad));
  }
});

test('upload resumes and get the same scores as the preview', async () => {
  const files = await Promise.all(names.map(async (n) => [n, await fs.readFile(path.join(samples, n))]));
  const up = await asha.upload(job.id, [...files, ['notes.txt', 'hello'], ['fake.pdf', 'not a pdf'], ['copy.pdf', files[0][1]], ['broken.pdf', '%PDF-1.4 broken']]);
  assert.equal(up.status, 202);
  assert.equal(up.body.added.length, 6);
  assert.deepEqual(up.body.skipped.map((s) => s.file_name), ['notes.txt', 'fake.pdf', 'copy.pdf']);
  const resumes = await asha.finished(job.id);
  assert.deepEqual(resumes.map((r) => r.status), ['ready', 'ready', 'ready', 'ready', 'ready', 'failed']);
  ranking = (await asha.call('GET', `/jobs/${job.id}/ranking`)).body;
  assert.deepEqual(ranking.candidates.map((c) => [c.number, c.score]), [[1, 94], [2, 42], [5, 35], [4, 12], [3, 0]]);
  assert.equal(ranking.failed, 1);
  // The browser must be able to rebuild each score from the parts it receives
  for (const c of ranking.candidates) {
    const parts = [...c.requirements.map((r) => [r.points, r.weight]), [c.years_points, ranking.experience_weight]];
    const raw = parts.reduce((a, [p, w]) => a + p * w, 0) / parts.reduce((a, [, w]) => a + w, 0);
    assert.ok(Math.abs(raw - c.score) <= 0.5);
  }
});

test('blind mode hides who people are, and can be switched off', async () => {
  const top = ranking.candidates[0].id;
  const blind = JSON.stringify([ranking, (await asha.call('GET', `/jobs/${job.id}/hidden-talent`)).body, (await asha.call('GET', `/candidates/${top}`)).body]).toLowerCase();
  for (const secret of ['asha', 'verma', 'kabir', 'neha', 'rohan', 'meera', 'example.com', '90000', 'riverdale', '.pdf']) assert.ok(!blind.includes(secret), secret);
  const open = (await asha.call('GET', `/candidates/${top}?blind=0`)).body.candidate;
  assert.equal(open.full_name, 'Asha Verma');
  assert.equal(open.email, 'asha.verma@example.com');
  assert.ok(open.claims[0].evidence);
  assert.ok(open.resume.experience.length > 1);
});

test('report, original file and search data', async () => {
  const [top] = ranking.candidates;
  const get = async (url) => { const r = await fetch(base + url, { headers: { cookie: asha.cookie } }); return { status: r.status, name: r.headers.get('content-disposition'), data: Buffer.from(await r.arrayBuffer()) }; };
  const blind = await get(`/candidates/${top.id}/report.pdf`);
  assert.equal(blind.data.subarray(0, 5).toString(), '%PDF-');
  // Read the PDF back, to be sure its words are really there
  const words = JSON.stringify(await analyzeResume('report.pdf', blind.data, { requirements: [{ skill: 'Python', type: 'must' }], min_years: 0 }));
  for (const w of ['Proof for each skill', 'What to do next', 'Designed PostgreSQL tables']) assert.ok(words.includes(w), w);
  assert.match(blind.name, /Candidate 1 report\.pdf/);
  assert.match((await get(`/candidates/${top.id}/report.pdf?blind=0`)).name, /Asha Verma/);
  assert.equal((await get(`/candidates/${top.id}/file`)).status, 403);
  assert.deepEqual((await get(`/candidates/${top.id}/file?blind=0`)).data, await fs.readFile(path.join(samples, 'asha_verma.pdf')));
  for (const url of ['report.pdf', 'file?blind=0']) assert.equal((await other.call('GET', `/candidates/${top.id}/${url}`)).status, 404);
  assert.equal(ranking.candidates.find((c) => c.number === 4).skills.Java, 100);
  const page = await fetch(base.replace('/api', '/'));
  assert.equal(page.status, 200);
  assert.match(page.headers.get('content-security-policy'), /default-src 'self'/);
  assert.equal((await fetch(base.replace('/api', '/../backend/.env'))).status, 404);
});

test('hidden talent and claims are saved', async () => {
  const { candidates } = (await asha.call('GET', `/jobs/${job.id}/hidden-talent`)).body;
  assert.deepEqual(candidates.map((c) => c.number), [2, 4]);
  assert.match(candidates[1].hidden_talent.recommendation, /through Java and Data Structures\. Needs Python/);
  const rohan = ranking.candidates.find((c) => c.number === 5);
  assert.equal(rohan.claims.find((c) => c.skill === 'Python').status, 'Evidence not found');
});

test('shortlist', async () => {
  const id = ranking.candidates[0].id;
  for (const on of [true, true, false, true]) assert.equal((await asha.call('PUT', `/candidates/${id}/shortlist`, { shortlisted: on })).body.shortlisted, on);
  const [row] = (await asha.call('GET', '/jobs')).body.jobs;
  assert.deepEqual([row.resumes, row.ready, row.failed, row.shortlisted, row.hidden_talent], [6, 5, 1, 1, 2]);
});

test('one recruiter cannot see or change another recruiter\'s work', async () => {
  const id = ranking.candidates[0].id;
  const tries = [['GET', `/jobs/${job.id}`], ['PUT', `/jobs/${job.id}`, {}], ['DELETE', `/jobs/${job.id}`], ['GET', `/jobs/${job.id}/ranking`], ['GET', `/jobs/${job.id}/resumes`],
    ['GET', `/jobs/${job.id}/hidden-talent`], ['GET', `/candidates/${id}`], ['PUT', `/candidates/${id}/shortlist`, { shortlisted: false }], ['DELETE', `/candidates/${id}`], ['POST', `/candidates/${id}/retry`]];
  for (const [method, url, body] of tries) assert.equal((await other.call(method, url, body)).status, 404, `${method} ${url}`);
  assert.equal((await other.upload(job.id, [['a.pdf', '%PDF-1.4']])).status, 404);
  assert.deepEqual((await other.call('GET', '/jobs')).body.jobs, []);
});

test('unusual requests are refused safely', async () => {
  assert.equal((await asha.call('GET', '/jobs/1%20OR%201=1')).status, 404);
  assert.equal((await asha.call('POST', '/jobs', { title: 'x' }, { origin: 'https://evil.example' })).status, 403);
  const raw = await fetch(`${base}/jobs`, { method: 'POST', headers: { cookie: asha.cookie, 'Content-Type': 'application/json' }, body: '{bad' });
  assert.equal(raw.status, 400);
  assert.equal((await asha.upload(job.id, [['big.pdf', Buffer.alloc(5 * 1024 * 1024 + 1)]])).status, 413);
  assert.equal((await asha.upload(job.id, Array.from({ length: 51 }, (_, i) => [`${i}.pdf`, `%PDF-${i}`]))).status, 413);
});

test('changing the job scores everyone again', async () => {
  const skills = [{ skill: 'Java', type: 'must' }];
  assert.equal((await asha.call('PUT', `/jobs/${job.id}`, { title: 'Java Developer', description: '', min_years: 0, skills })).status, 200);
  await asha.finished(job.id);
  const now = (await asha.call('GET', `/jobs/${job.id}/ranking`)).body;
  assert.deepEqual([now.candidates[0].number, now.candidates[0].score, now.experience_weight], [4, 100, 0]);
  assert.equal(now.candidates.find((c) => c.number === 1).shortlisted, true);
});

test('a resume can be retried after the Python service was down', async () => {
  const url = config.nlpUrl;
  config.nlpUrl = 'http://127.0.0.1:9';
  const [r] = (await asha.finished(job.id)).filter((x) => x.number === 1);
  await query("UPDATE candidates SET status = 'processing' WHERE id = ?", [r.id]);
  await resumeUnfinished();
  assert.match((await asha.finished(job.id))[0].error, /analysis service is not running/);
  assert.equal((await asha.call('POST', '/jobs/parse', { text: 'Python' })).status, 503);
  config.nlpUrl = url;
  assert.equal((await asha.call('POST', `/candidates/${r.id}/retry`)).status, 202);
  assert.equal((await asha.finished(job.id))[0].status, 'ready');
});

test('repeated wrong passwords are blocked', async () => {
  const c = new Client();
  const codes = [];
  for (let i = 0; i < 11; i++) codes.push((await c.call('POST', '/auth/login', { email: 'other@example.com', password: `guess ${i}` })).status);
  assert.equal(codes.at(-1), 429);
});

test('a wiped uploads folder is put back from the database', async () => {
  for (const f of await fs.readdir(uploads)) await fs.rm(path.join(uploads, f));
  const c = ranking.candidates[0];
  const res = await fetch(`${base}/candidates/${c.id}/file?blind=0`, { headers: { cookie: asha.cookie } });
  const d = Buffer.from(await res.arrayBuffer());
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-disposition'), /attachment; filename=/);
  assert.ok(names.length && (await Promise.all(names.map((n) => fs.readFile(path.join(samples, n))))).some((b) => b.equals(d)), 'same bytes');
  const { body } = await asha.call('GET', `/jobs/${job.id}`);
  await asha.call('PUT', `/jobs/${job.id}`, { ...body.job, min_years: body.job.min_years + 1 });
  assert.ok((await asha.finished(job.id)).every((r) => r.status === (r.file_name === 'broken.pdf' ? 'failed' : 'ready')));
});

test('deleting removes the files too', async () => {
  assert.equal((await fs.readdir(uploads)).length, 6);
  await asha.call('DELETE', `/candidates/${ranking.candidates[0].id}`);
  assert.equal((await fs.readdir(uploads)).length, 5);
  assert.equal((await asha.call('DELETE', `/jobs/${job.id}`)).status, 200);
  assert.equal((await fs.readdir(uploads)).length, 0);
  assert.equal((await query('SELECT COUNT(*) AS n FROM evidence'))[0].n, 0);
});

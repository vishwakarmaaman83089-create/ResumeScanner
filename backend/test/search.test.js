// Smart search and ranking, which run in the browser
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describeSearch, matches, presets, rank, readSearch, reasons, round } from '../../frontend/js/scoring.js';

const job = { min_years: 2, skills: [{ skill: 'Python', type: 'must' }, { skill: 'AWS', type: 'nice' }] };
const person = (number, points, years, skills = {}) => ({ id: number, number, label: `Candidate ${number}`, relevant_years: years, years_points: Math.min(100, years * 50), skills, hidden_talent: null,
  requirements: points.map((p, i) => ({ skill: job.skills[i].skill, points: p, status: p >= 75 ? 'Evidence found' : 'Evidence not found', evidence: p >= 75 ? [{ section: p === 100 ? 'experience' : 'projects', line: 'x' }] : [] })) });
const people = [person(1, [100, 0], 3), person(2, [75, 40], 0, { JavaScript: 75 }), person(3, [40, 0], 0, { Java: 40 })];
const find = (q) => people.filter((c) => { const f = readSearch(q, ['Python', 'AWS']); return f.understood && matches(c, f); }).map((c) => c.number);

test('search', () => {
  assert.deepEqual(find('Python with project experience'), [1, 2]);
  assert.deepEqual(find('python in a job.'), [1]);
  assert.deepEqual(find('Java'), [3]);
  assert.deepEqual(find('java or javascript'), [2, 3]);
  assert.deepEqual(find('Python and AWS'), [2]);
  assert.deepEqual(find('AWS without proof'), [2]);
  assert.deepEqual(find('2+ years'), [1]);
  assert.deepEqual(find('someone nice'), []);
  assert.deepEqual(readSearch('Python guru').unknown, ['guru']);
  assert.equal(describeSearch(readSearch('postgres')), 'PostgreSQL');
});
test('ranking and reasons', () => {
  const [balanced] = presets(job), list = rank(people, job, balanced.weights);
  assert.deepEqual(list.map((c) => [c.number, c.now]), [[1, 83], [2, 44], [3, 20]]);
  assert.match(reasons(list, list[0], job, balanced.weights).title, /39 points above Candidate 2/);
  assert.match(reasons(list, list[2], job, balanced.weights).title, /24 points below Candidate 2/);
  assert.equal(rank(people, job, [0, 0, 0])[0].now, 0);
  assert.deepEqual([12.5, 13.5, 12.6].map(round), [12, 14, 13]);
});

// Ranking, reasons and smart search. No page code here, so it can be tested on its own.
import { SKILL_NAMES } from './skill-names.js';

export const EXPERIENCE = 'Relevant experience';
const LEVEL = { yes: 'proven', some: 'shown only in a course or education', listed: 'only listed', no: 'not mentioned' };

/* What the resume shows for one skill */
export function proof(r) {
  if (r.status === 'Evidence found') return { kind: 'yes', text: r.evidence[0]?.section === 'experience' ? 'Proven in a job' : 'Proven in a project' };
  if (r.status === 'Limited evidence') return { kind: 'some', text: 'Course or education' };
  return r.points ? { kind: 'listed', text: 'Listed only' } : { kind: 'no', text: 'Not mentioned' };
}

/* Rounds halves to the even number, as the Python service does */
export function round(x) {
  const low = Math.floor(x), part = x - low;
  return Math.abs(part - 0.5) < 1e-9 ? low + (low % 2) : Math.round(x);
}

/* The things that can be weighted: each skill, then experience if the job asks for it */
export const items = (job) => [...job.skills.map((s) => ({ name: s.skill, type: s.type })), ...(job.min_years ? [{ name: EXPERIENCE, type: 'years' }] : [])];

export function presets(job) {
  const make = (must, nice, years) => items(job).map((i) => ({ must, nice, years })[i.type]);
  const list = [{ name: 'Balanced', about: 'Skills and experience together', weights: make(3, 1, 2) }];
  if (job.min_years) list.push({ name: 'Skills first', about: 'Good for junior roles', weights: make(5, 2, 1) }, { name: 'Experience first', about: 'Good for senior roles', weights: make(2, 1, 5) });
  return list;
}

/* Scores everyone again with the chosen weights and sorts them */
export function rank(candidates, job, weights) {
  const total = weights.reduce((a, b) => a + b, 0);
  return candidates.map((c) => {
    const points = [...c.requirements.map((r) => r.points), ...(job.min_years ? [c.years_points || 0] : [])];
    const exact = total ? points.reduce((a, p, i) => a + p * weights[i], 0) / total : 0;
    return { ...c, points, exact, now: round(exact) };
  }).sort((a, b) => b.exact - a.exact || a.number - b.number).map((c, i) => ({ ...c, place: i + 1 }));
}

/* Why one person is above or below the next one */
export function reasons(list, person, job, weights) {
  if (list.length < 2) return null;
  const last = person.place === list.length, other = list[last ? person.place - 2 : person.place];
  const total = weights.reduce((a, b) => a + b, 0) || 1;
  const all = items(job).map(({ name }, i) => {
    const change = (person.points[i] - other.points[i]) * weights[i] / total;
    const years = (c) => (c.relevant_years ? `${c.relevant_years} relevant years` : 'no relevant years');
    const say = (c) => { const p = proof(c.requirements[i]); return p.kind === 'yes' ? p.text.toLowerCase() : LEVEL[p.kind]; };
    return { name, change, text: name === EXPERIENCE && job.min_years && i === items(job).length - 1 ? `${years(person)}, compared with ${years(other)}.` : `${say(person)}, compared with ${say(other)}.` };
  }).filter((r) => Math.abs(r.change) >= 0.5).sort((a, b) => Math.abs(b.change) - Math.abs(a.change));
  const best = [...all.filter((r) => r.change > 0).slice(0, 3), ...all.filter((r) => r.change < 0).slice(0, 3)];
  const gap = Math.abs(person.now - other.now);
  return {
    title: `Number ${person.place} of ${list.length}: ${gap ? `${gap} ${gap === 1 ? 'point' : 'points'} ${last ? 'below' : 'above'}` : 'level with'} ${other.label}`,
    lines: best.sort((a, b) => (last ? a.change - b.change : b.change - a.change)).map((r) => ({ ...r, points: Math.max(1, Math.round(Math.abs(r.change))) })),
  };
}

/* Smart search: understands skills, years, "and"/"or", and the kind of proof */
const FILLER = new Set(`and or with without a an in the of for to who has have used use uses using people person someone anyone candidate candidates find show me real good strong proven not proof evidence no
  only listed unproven job jobs work works worked project projects experience experienced relevant year years yr yrs hidden talent talents transferable transfer transfers skill skills at least more than on that is are`.split(/\s+/));

export function readSearch(text, extraSkills = []) {
  const names = { ...SKILL_NAMES, ...Object.fromEntries(extraSkills.map((s) => [s.toLowerCase(), s])) };
  let t = ` ${text.toLowerCase().replace(/[^\p{L}\p{N}+#./ ]/gu, ' ').replace(/[.](?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim()} `;
  const any = / or /.test(t);
  const skills = [];
  for (const name of Object.keys(names).sort((a, b) => b.length - a.length)) {
    if (t.includes(` ${name} `)) {
      t = t.replaceAll(` ${name} `, '  ').replace(/\s+/g, ' ');
      if (!skills.includes(names[name])) skills.push(names[name]);
    }
  }
  const y = t.match(/ (\d{1,2})\s?\+? (?:or more )?(?:relevant )?(?:years?|yrs?) /);
  const level = /(without (any )?(proof|evidence)|no (proof|evidence)|not proven|unproven|only listed|listed only)/.test(t) ? 'listed'
    : / (jobs?|work|worked) /.test(t) ? 'job' : !y && / (projects?|proven|proof|evidence|experienced?|real) /.test(t) ? 'proven' : '';
  const hidden = / (hidden|transferable) /.test(t);
  const unknown = t.split(' ').filter((w) => w && !FILLER.has(w) && !/^\d+\+?$/.test(w));
  return { skills, any, level, years: y ? Number(y[1]) : 0, hidden, unknown, understood: !!(skills.length || y || level || hidden) };
}

export function matches(c, f) {
  const good = (points) => ({ '': points > 0, job: points === 100, proven: points === 75 || points === 100, listed: points === 40 })[f.level];
  const points = (skill) => {
    const r = c.requirements.find((x) => x.skill.toLowerCase() === skill.toLowerCase());
    return r ? r.points : c.skills[skill] || 0;
  };
  if (f.hidden && !c.hidden_talent) return false;
  if (f.years && c.relevant_years < f.years) return false;
  if (f.skills.length) return f.any ? f.skills.some((s) => good(points(s))) : f.skills.every((s) => good(points(s)));
  return !f.level || c.requirements.some((r) => good(r.points));
}

export function describeSearch(f) {
  return [f.skills.join(f.any ? ' or ' : ' and '), { listed: 'listed without proof', job: 'proven in a job', proven: 'proven in a job or project' }[f.level],
    f.years ? `${f.years} or more relevant years` : '', f.hidden ? 'hidden talent' : ''].filter(Boolean).join(', ');
}
export const listWords = (x) => (x.length < 2 ? x.join('') : `${x.slice(0, -1).join(', ')} and ${x.at(-1)}`);

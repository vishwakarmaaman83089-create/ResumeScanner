import { api, art, blindQuery, frame, h, isBlind, param, ring, slimBand, start } from './common.js';
import { proof } from './scoring.js';

start(async () => {
  const id = param('id');
  const { candidate: c, job, next_step: next } = await api('GET', `/candidates/${id}?${blindQuery()}`);
  const row = (name, chip, text, line) => h('tr', {}, h('th', { scope: 'row' }, name), h('td', {}, h(`span.chip.${chip}`, {}, text)), h('td', {}, line));
  frame({ step: 3, job: job.id, band: slimBand(h('a.btn.line.slim', { href: `candidate.html?id=${id}&job=${job.id}` }, 'Back to the proof'), h('a.btn.gold', { href: `files/report-${id}-${isBlind() ? 1 : 0}.pdf`, download: 'candidate-report.pdf' }, 'Download PDF')),
    main: h('main', {}, h('section.report', {},
      h('header', {}, h('div', { style: { flex: '1 1 300px' } }, h('span.brand', {}, art('logo'), 'Candidate report'), h('h1', {}, c.label), h('p', { style: { fontSize: '18px', color: '#4b5478' } }, `For ${job.title}`)), ring(c.score, 'big')),
      h('div', {}, h('h2', {}, 'Summary'), h('p', {}, c.summary)),
      h('div.scroll', {}, h('h2', {}, 'Proof for each skill'), h('table', { style: { minWidth: '520px', fontSize: '16px' } }, h('thead', {}, h('tr', {}, ['Skill', 'Result', 'Line from the resume'].map((t, i) => h('th', { scope: 'col', style: { width: ['22%', '27%', '51%'][i] } }, t)))),
        h('tbody', {}, c.requirements.map((r) => { const p = proof(r); return row(r.skill, p.kind, p.kind === 'listed' ? 'Evidence not found' : p.text, r.evidence[0]?.line || (r.points ? 'Listed under skills only' : 'Nothing in the resume')); }),
          row('Experience', job.min_years && c.relevant_years >= job.min_years ? 'yes' : 'no', c.relevant_years ? `${c.relevant_years} relevant years` : 'No relevant years', job.min_years ? `The job asks for ${job.min_years} or more years` : 'The job sets no minimum')))),
      h('div.next', {}, h('h2', {}, 'What to do next'), h('p', {}, next)),
      h('p.small', { style: { color: '#4b5478' } }, 'The score uses balanced weights and shows what this resume can prove. "Evidence not found" describes the resume, not the person. A recruiter makes the final decision.'))) });
});

import { act, api, blindQuery, frame, h, isBlind, param, ring, slimBand, start, store } from './common.js';

const HEADINGS = { header: 'Contact', summary: 'Summary', skills: 'Skills', experience: 'Work experience', projects: 'Projects', learning: 'Education and certifications', other: 'Other' };
const CHIP = { 'Evidence found': 'yes', 'Limited evidence': 'some', 'Evidence not found': 'listed' };

async function draw() {
  const id = param('id');
  const { candidate: c, job } = await api('GET', `/candidates/${id}?${blindQuery()}`);
  const { candidates: all } = await api('GET', `/jobs/${job.id}/ranking?${blindQuery()}`);
  const at = all.findIndex((x) => x.id === c.id), go = (x, text) => x && h('a.btn.line.slim', { href: `candidate.html?id=${x.id}&job=${job.id}` }, text);
  const count = (s) => c.claims.filter((x) => x.status === s).length;
  const bits = [[count('Evidence found'), 'supported'], [count('Limited evidence'), 'with limited evidence'], [count('Evidence not found'), 'to ask about']].filter(([n]) => n).map(([n, t]) => `${n} ${t}`);
  let chosen = c.claims.findIndex((x) => x.evidence.length);

  const claims = h('div'), page = h('div');
  function show() {
    claims.replaceChildren(...c.claims.map((k, i) => h('button.claim', { type: 'button', 'data-i': i, 'aria-pressed': String(i === chosen), onclick: () => { chosen = i; show(); claims.children[i].focus(); page.querySelector('.marked')?.scrollIntoView({ block: 'nearest' }); } },
      h('span.row.between', { style: { gap: '4px 12px' } }, h('b', {}, k.claim), h(`span.chip.${CHIP[k.status]}`, {}, k.status)), h('span.mute', { style: { fontSize: '16px' } }, k.message))));
    const lines = new Set((c.claims[chosen]?.evidence || []).map((e) => e.line));
    page.replaceChildren(...Object.entries(HEADINGS).filter(([s]) => c.resume[s]?.length).map(([s, name]) => h('div', {}, h('h3', {}, name), c.resume[s].map((l) => h('p', {}, lines.has(l) && ['experience', 'projects', 'learning'].includes(s) ? h('span.marked', {}, l) : l)))));
  }
  show();
  const short = h('button.btn.line', { type: 'button', 'aria-pressed': String(c.shortlisted), onclick: act(async () => {
    c.shortlisted = (await api('PUT', `/candidates/${id}/shortlist`, { shortlisted: !c.shortlisted })).shortlisted;
    short.textContent = c.shortlisted ? 'Shortlisted' : 'Shortlist';
    short.setAttribute('aria-pressed', c.shortlisted);
  }) }, c.shortlisted ? 'Shortlisted' : 'Shortlist');

  frame({ step: 3, job: job.id,
    band: slimBand(h('div.row', {}, h('a.btn.line.slim', { href: `ranking.html?job=${job.id}` }, 'Back to ranking'), go(all[at - 1], 'Previous person'), go(all[at + 1], 'Next person')),
      h('label.check', {}, h('input', { type: 'checkbox', checked: isBlind(), onchange: (e) => { store.set('blind', e.target.checked); start(draw); } }), 'Blind screening')),
    main: h('main', {},
      h('section.card.row', { style: { gap: '14px 22px' } }, h('div', { style: { flex: '1 1 340px' } }, h('h1', { style: { fontSize: '34px' } }, c.label), h('p', { style: { fontSize: '18px' } }, c.summary),
        h('p.mute', {}, [bits.length ? `Claims checked: ${bits.join(', ')}.` : '', c.email, c.phone].filter(Boolean).join(' '))), ring(c.score, 'mid'),
      h('a.btn', { href: `report.html?id=${id}&job=${job.id}` }, 'Create report'), short),
      h('div.columns', {},
        h('section.card', { style: { padding: '26px 18px 18px' } }, h('div', { style: { padding: '0 12px 8px' } }, h('h2', {}, 'Is each claim supported?'), h('p.mute', {}, c.claims.length ? 'Click a claim to see its proof in the resume.' : 'This resume does not list any skills we know.')), claims),
        h('section.resume', {}, h('h2', {}, 'Resume'), h('p.mute.small', {}, isBlind() ? 'Name, contact details and college are hidden.' : h('a', { href: `/api/candidates/${id}/file?blind=0`, style: { color: '#2a3bc4' } }, 'Download the original file')), page)),
      h('p.mute.small', {}, '"Evidence not found" describes the resume, not the person. Ask about it in the interview.')) });
}
start(draw);

import { act, api, band, blindQuery, frame, h, param, start, svg, toast } from './common.js';

/* Works out what connects to what */
export function skillMap(c) {
  const left = new Map(), links = [];
  const add = (from, evidence, to, kind) => { if (!left.has(from)) left.set(from, evidence.line); links.push({ from, to, kind }); };
  for (const r of c.requirements) if (r.status === 'Evidence found') add(r.evidence[0].via || r.skill, r.evidence[0], r.skill, 'direct');
  for (const t of c.hidden_talent.transferable) for (const f of t.from) add(f.skill, f.evidence, t.needs, f.strength >= 0.6 ? 'moves' : 'helps');
  const right = c.requirements.map((r) => {
    const kinds = links.filter((l) => l.to === r.skill).map((l) => l.kind);
    const [css, word] = kinds.includes('direct') ? ['yes', 'Proven'] : kinds.includes('moves') ? ['start', 'Head start'] : r.type === 'nice' ? ['', 'Nice to have'] : r.points ? ['gap', 'Ask about it'] : ['gap', 'Needs training'];
    return { name: r.skill, css, word };
  });
  return { left: [...left].map(([name, line]) => ({ name, line })), right, links };
}

function card(c, jobId) {
  const { left, right, links } = skillMap(c), height = Math.max(left.length, right.length) * (innerWidth <= 720 ? 66 : 56);
  const curve = (kind) => links.filter((l) => l.kind === kind).map((l) => {
    const y1 = (left.findIndex((n) => n.name === l.from) + 0.5) * height / left.length, y2 = (right.findIndex((n) => n.name === l.to) + 0.5) * height / right.length;
    return `M 2 ${y1} C 50 ${y1} 50 ${y2} 98 ${y2}`;
  }).join(' ');
  const say = { direct: 'directly matches', moves: 'transfers well to', helps: 'helps a little with' };
  const line = h('p', { 'aria-live': 'polite', style: { marginTop: '14px', fontSize: '16px' } }), nodes = [];
  const pick = (i) => { line.replaceChildren(h('b', {}, `${left[i].name}: `), h('span.marked', { style: { marginLeft: 0 } }, left[i].line)); nodes.forEach((n, j) => n.setAttribute('aria-pressed', i === j)); };
  nodes.push(...left.map((n, i) => h('button.node.yes', { type: 'button', onclick: () => pick(i) }, n.name)));
  pick(0);
  const short = h('button.btn.line', { type: 'button', 'aria-pressed': String(c.shortlisted), onclick: act(async () => {
    c.shortlisted = (await api('PUT', `/candidates/${c.id}/shortlist`, { shortlisted: !c.shortlisted })).shortlisted;
    short.textContent = c.shortlisted ? 'Shortlisted' : 'Shortlist';
    short.setAttribute('aria-pressed', c.shortlisted);
    toast(`${c.label} ${c.shortlisted ? 'added to' : 'removed from'} your shortlist`);
  }) }, c.shortlisted ? 'Shortlisted' : 'Shortlist');
  return h('article.card.stack', {},
    h('div.row', {}, h('div', { style: { flex: '1 1 280px' } }, h('h2', {}, c.label), h('p.mute', {}, `Direct match ${c.score} of 100`)), h('a.btn', { href: `candidate.html?id=${c.id}&job=${jobId}` }, 'See proof'), short),
    h('p', { style: { fontSize: '18px', maxWidth: '900px' } }, c.hidden_talent.recommendation),
    h('div.map', {}, h('div.row.between', { style: { marginBottom: '12px', flexWrap: 'nowrap' } }, h('b', {}, 'Skills this person has proven'), h('b', { style: { textAlign: 'right' } }, 'Skills the job needs')),
      h('div.sides', { style: { height: `${height}px` } }, h('div.side', {}, nodes),
        svg('svg', { viewBox: `0 0 100 ${height}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': links.map((l) => `${l.from} ${say[l.kind]} ${l.to}`).join(', ') }, ...['helps', 'moves', 'direct'].filter(curve).map((k) => svg('path', { class: k, d: curve(k) }))),
        h('div.side', {}, right.map((n) => h(`div.node${n.css && `.${n.css}`}`, {}, n.name, h('small', {}, n.word))))), line));
}

start(async () => {
  const id = param('job');
  const { job, candidates } = await api('GET', `/jobs/${id}/hidden-talent?${blindQuery()}`);
  const mark = (kind, text) => h('span', {}, svg('svg', { viewBox: '0 0 38 8', 'aria-hidden': 'true' }, svg('path', { class: kind, d: 'M3 4h32' })), text);
  frame({ step: 4, job: id, band: band('People you might have missed', `They scored below 60 for ${job.title}, but their jobs or projects prove skills that transfer.`, 'hidden'), main: h('main', {},
    candidates.length ? [h('div.card.keys', {}, h('b', {}, 'How to read the skill map'), mark('direct', 'Direct match'), mark('moves', 'Transfers well'), mark('helps', 'Helps a little'), h('span', {}, 'No line means a gap')), candidates.map((c) => card(c, id)),
      h('p.mute.small', {}, 'A skill counts here only when a job or project proves it. Click a proven skill to see its line from the resume.')]
      : h('div.card.empty.stack', {}, h('p', {}, 'Nobody is hidden here right now. People appear when they score below 60 but have proven skills close to the ones you need.'), h('div', {}, h('a.btn', { href: `ranking.html?job=${id}` }, 'Back to ranking')))) });
});

import { act, api, band, blindQuery, frame, h, isBlind, loading, param, ring, start, store, toast } from './common.js';
import { describeSearch, items, matches, presets, proof, rank, readSearch, reasons } from './scoring.js';

start(async () => {
  const id = param('job');
  let { job, candidates, processing, failed } = await api('GET', `/jobs/${id}/ranking?${blindQuery()}`);
  const things = items(job), sets = presets(job), key = `weights-${id}`;
  // Saved weights are used only while the job still has the same skills
  const saved = store.get(key, null);
  let weights = saved?.for === things.map((t) => t.name).join('|') && saved.weights.length === things.length ? saved.weights : [...sets[0].weights];
  let only = false, search = '', why = 0, ticks = [], comparing = false, tuning = false, bestOpen = false, last = null;

  const facts = h('section.card.facts', { 'aria-label': 'Quick facts' }), tools = h('div.stack', { style: { gap: '14px' } }), results = h('div.stack', { style: { gap: '24px' } }), barSpot = h('div', { 'aria-live': 'polite', style: { display: 'contents' } }), found = h('p', { 'aria-live': 'polite', hidden: true, style: { fontWeight: 700 } });
  const link = (page, c) => `${page}.html?id=${c.id}&job=${id}`;
  const setWeights = (w) => { weights = w; store.set(key, { for: things.map((t) => t.name).join('|'), weights }); why = 0; drawResults(); };

  async function shortlist(c, on) {
    await api('PUT', `/candidates/${c.id}/shortlist`, { shortlisted: on });
    candidates.find((x) => x.id === c.id).shortlisted = on;
    last = { c, on };
    drawTools(); drawResults(); drawBar();
  }
  const shortButton = (c) => h('button.btn.line', { type: 'button', 'data-key': `s${c.id}`, 'aria-pressed': String(c.shortlisted), onclick: act(() => shortlist(c, !c.shortlisted)) }, c.shortlisted ? 'Shortlisted' : 'Shortlist');
  const whyButton = (c) => h('button.text-btn', { type: 'button', 'data-key': `w${c.id}`, 'aria-expanded': String(why === c.id), onclick: () => { why = why === c.id ? 0 : c.id; drawResults(); } }, why === c.id ? 'Hide the reason' : 'Why this rank?');
  function whyBox(all, c) {
    const r = why === c.id && reasons(all, c, job, weights);
    if (!r) return null;
    return h('div.why', {}, h('b', { style: { fontSize: '18px' } }, r.title), h('ul', {}, r.lines.map((l) => h('li', {}, h(`i${l.change < 0 ? '.minus' : ''}`, {}, `${l.change < 0 ? '−' : '+'}${l.points}`), h('span', {}, h('b', {}, `${l.name}: `), l.text)))),
      !r.lines.length && h('span', {}, 'Their resumes show the same proof for this job.'));
  }

  function drawFacts() {
    const musts = candidates[0].requirements.map((r, i) => ({ r, i })).filter((x) => x.r.type === 'must');
    const strong = candidates.filter((c) => musts.length && musts.every(({ i }) => c.requirements[i].status === 'Evidence found')).length;
    const unproven = candidates.filter((c) => c.requirements.some((r) => r.points > 0) && !c.requirements.some((r) => r.status === 'Evidence found')).length;
    const rare = job.skills.map((s, i) => ({ name: s.skill, n: candidates.filter((c) => c.requirements[i].status === 'Evidence found').length })).sort((a, b) => a.n - b.n)[0];
    const fact = (n, colour, name, text) => h('div', {}, h('i', { style: { background: colour } }, n), h('span', {}, h('b', {}, name), h('small', {}, text)));
    facts.replaceChildren(fact(strong, '#ffe066', strong === 1 ? 'strong match' : 'strong matches', 'Every must-have proven'), fact(candidates.filter((c) => c.hidden_talent).length, '#ffcdb8', 'hidden talent', 'Proven skills that transfer'),
      fact(unproven, '#c9d2ff', 'to ask about', 'Skills listed without proof'), fact(rare.n, '#dfe4f7', `${rare.n === 1 ? 'proves' : 'prove'} ${rare.name}`, 'Your hardest skill to find'));
  }

  const box = h('input.input', { id: 'find', type: 'search', placeholder: 'Describe who you need, such as Python with project experience', style: { flex: '1 1 300px', width: 'auto' }, oninput: () => { search = box.value; why = 0; drawResults(); } });
  const tries = () => {
    const names = job.skills.map((s) => s.skill), t = [`${names[0]} with project experience`];
    if (names[1]) t.push(`${names[0]} or ${names[1]}`);
    if (job.min_years) t.push(`${job.min_years}+ relevant years`);
    return [...t, `${names.at(-1)} without proof`];
  };
  function drawTools() {
    const same = (w) => w.every((x, i) => x === weights[i]);
    const press = (on, text, run, title) => h('button', { type: 'button', 'aria-pressed': String(on), title, onclick: run }, text);
    tools.replaceChildren(
      h('div.row.between', {},
        h('div.row', {}, h('b', {}, 'What matters most?'), h('span.segments', { role: 'group', 'aria-label': 'What matters most' }, sets.map((s) => press(same(s.weights), s.name, () => { setWeights([...s.weights]); drawTools(); }, s.about))),
          h('button.text-btn', { type: 'button', 'aria-expanded': String(tuning), onclick: () => { tuning = !tuning; drawTools(); } }, tuning ? 'Hide fine-tuning' : 'Fine-tune')),
        h('div.row', {}, h('label.check', { title: 'Hides names, contact details, gender and college' }, h('input', { type: 'checkbox', checked: isBlind(), onchange: async (e) => {
          store.set('blind', e.target.checked);
          try {
            ({ job, candidates, processing, failed } = await api('GET', `/jobs/${id}/ranking?${blindQuery()}`));
            last = null; drawResults(); drawBar();
          } catch (err) { store.set('blind', !e.target.checked); e.target.checked = !e.target.checked; toast(err.message); }
        } }), 'Blind screening'),
        h('span.segments', { role: 'group', 'aria-label': 'Show' }, press(!only, `Everyone (${candidates.length})`, () => { only = false; drawTools(); drawResults(); }), press(only, `Shortlisted (${candidates.filter((c) => c.shortlisted).length})`, () => { only = true; drawTools(); drawResults(); })))),
      ...(tuning ? [h('div.sliders', {}, things.map((t, i) => {
        const word = h('b', {}, words(weights[i]));
        return h('label', {}, h('span', {}, h('span', {}, t.name), word), h('input', { type: 'range', min: 0, max: 5, step: 1, value: weights[i],
          oninput: (e) => { const w = [...weights]; w[i] = Number(e.target.value); word.textContent = words(w[i]); setWeights(w); }, onchange: () => {} }));
      }))] : []));
  }
  const words = (n) => ['Ignore', 'Low', 'Some', 'Medium', 'High', 'Highest'][n];

  function strip(c) {
    const kinds = c.requirements.map((r) => ({ name: r.skill, ...proof(r) })), n = (...k) => kinds.filter((x) => k.includes(x.kind)).length;
    const text = `${n('yes')} proven, ${n('listed', 'some')} listed, ${n('no')} missing`;
    return h('div.strip', { role: 'img', 'aria-label': `${text}. ${kinds.map((k) => `${k.name}: ${k.text}`).join(', ')}` }, h('div', {}, kinds.map((k) => h(`i.${k.kind}`, { title: `${k.name}: ${k.text}` }))), text);
  }
  function best(all, c) {
    const lines = [...new Set(c.requirements.filter((r) => r.status === 'Evidence found').map((r) => r.evidence[0].line))];
    return h('section.best', { 'data-row': c.id },
      h('div.who', {}, h('div.row', {}, ring(c.now, 'big', c.id, c.exact), h('div', { style: { flex: '1 1 200px' } }, h('span.tag.gold', {}, 'Best match'), h('h2', {}, c.label), h('p', {}, c.summary))),
        h('div.row', {}, h('a.btn', { href: link('candidate', c) }, 'See proof'), shortButton(c), all.length > 1 && whyButton(c))),
      h('div.sheet', {}, h('b', {}, 'Proof from the resume'), lines.slice(0, bestOpen ? 12 : 3).map((l) => h('p', {}, h('span.marked', {}, l))),
        lines.length > 3 ? h('button.text-btn', { type: 'button', 'data-key': 'more', style: { color: '#2a3bc4' }, onclick: () => { bestOpen = !bestOpen; drawResults(); } }, bestOpen ? 'Show less' : 'Show more proof') : null),
      whyBox(all, c));
  }
  function person(all, c) {
    const on = ticks.includes(c.id);
    return h(`article.person${on ? '.ticked' : ''}`, { 'data-row': c.id },
      h('label.tick', {}, h('input', { type: 'checkbox', checked: on, 'data-key': `t${c.id}`, 'aria-label': `Compare ${c.label}`, onchange: () => { ticks = on ? ticks.filter((x) => x !== c.id) : [...ticks, c.id].slice(-2); comparing = false; last = null; drawResults(); drawBar(); } })),
      ring(c.now, '', c.id, c.exact),
      h('div.about', {}, h('div.row', { style: { gap: '4px 10px' } }, h('b', {}, c.label), c.hidden_talent && h('span.tag', {}, 'Hidden talent')), h('div.mute', { style: { fontSize: '16px' } }, c.summary), all.length > 1 && whyButton(c)),
      strip(c),
      h('div.do', {}, h('a.btn', { href: link('candidate', c) }, 'See proof'), shortButton(c)),
      whyBox(all, c));
  }
  function compare(all) {
    const [a, b] = ticks.map((t) => all.find((c) => c.id === t));
    const cell = (r) => { const p = proof(r); return h('td', {}, h(`span.chip.${p.kind}`, {}, p.text)); };
    return h('section.card', { id: 'compare' }, h('h2', { style: { marginBottom: '14px' } }, 'Side by side'), h('div.scroll', {}, h('table', { style: { minWidth: '460px' } },
      h('thead', {}, h('tr', {}, ['Skill', a.label, b.label].map((t) => h('th', { scope: 'col' }, t)))),
      h('tbody', {}, h('tr', {}, h('th', { scope: 'row' }, 'Score'), h('td', {}, h('b', {}, a.now)), h('td', {}, h('b', {}, b.now))),
        job.skills.map((s, i) => h('tr', {}, h('th', { scope: 'row' }, s.skill), cell(a.requirements[i]), cell(b.requirements[i]))),
        h('tr', {}, h('th', { scope: 'row' }, 'Relevant years'), h('td', {}, a.relevant_years), h('td', {}, b.relevant_years))))));
  }

  function drawResults() {
    const before = new Map([...results.querySelectorAll('[data-row]')].map((el) => [el.dataset.row, el.getBoundingClientRect().top]));
    const focus = document.activeElement?.dataset?.key;
    const all = rank(candidates, job, weights);
    const asked = search.trim().length > 1, f = asked && readSearch(search, job.skills.map((s) => s.skill));
    const hits = all.filter((c) => !asked || (f.understood && !f.skills.some((s) => s === null) && matches(c, f)));
    const rows = hits.filter((c) => !only || c.shortlisted);
    found.hidden = !asked;
    if (asked) found.textContent = !f.understood ? 'Add a skill, a number of years, or the kind of proof you need.' : `${hits.length} ${hits.length === 1 ? 'person matches' : 'people match'}: ${describeSearch(f)}${f.unknown.length ? `. Not understood: ${f.unknown.join(', ')}` : ''}`;
    const top = !asked && !only && all[0].now >= 60 && all[0].requirements.some((r) => r.status === 'Evidence found') ? all[0] : null;
    const rest = rows.filter((c) => c !== top);
    results.replaceChildren(...[
      top && best(all, top),
      rest.length ? h('div.row', { style: { margin: '6px 0 -8px', alignItems: 'baseline' } }, h('h2', {}, top ? 'Everyone else' : asked ? 'Matching people' : only ? 'Your shortlist' : 'Everyone'), candidates.length > 2 && h('span.mute', {}, 'Tick two people to compare them.')) : null,
      rest.length ? h('section.card.list', {}, rest.map((c) => person(all, c))) : null,
      !rows.length ? h('div.card.empty', {}, asked ? (f.understood ? 'Nobody matches this search. Try fewer words, or clear the search.' : 'We could not find a skill in that search. Try one of the examples above.') : 'Nobody is shortlisted yet. Choose "Shortlist" next to a person to keep them here.') : null,
      comparing && ticks.length === 2 ? compare(all) : null].filter(Boolean));
    if (focus) results.querySelector(`[data-key="${focus}"]`)?.focus({ preventScroll: true });
    // Cards slide to their new places
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches) for (const el of results.querySelectorAll('[data-row]')) {
      const move = before.get(el.dataset.row) - el.getBoundingClientRect().top;
      if (move && Math.abs(move) < 1500) el.animate([{ transform: `translateY(${move}px)` }, { transform: 'none' }], { duration: 350, easing: 'ease-out' });
    }
  }
  function drawBar() {
    const names = ticks.map((t) => candidates.find((c) => c.id === t).label);
    if (!ticks.length && !last) return barSpot.replaceChildren();
    barSpot.replaceChildren(h('div.bar', {}, h('span', {}, last ? `${last.c.label} ${last.on ? 'added to' : 'removed from'} your shortlist` : names.length === 2 ? `${names[0]} and ${names[1]} selected` : 'Tick one more person to compare'),
      h('span.row', {}, last && h('button.btn.line', { type: 'button', onclick: act(async () => { await shortlist(last.c, !last.on); last = null; drawBar(); }) }, 'Undo'),
        names.length === 2 && h('button.btn.gold', { type: 'button', onclick: () => {
          comparing = !comparing; last = null; drawResults(); drawBar();
          if (comparing) document.getElementById('compare').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
        } }, comparing ? 'Close comparison' : 'Compare them'),
        last && h('button.x', { type: 'button', 'aria-label': 'Close this message', style: { color: '#fff' }, onclick: () => { last = null; drawBar(); } }, '×'))));
  }

  const top = band(`Who fits ${job.title} best?`, 'The score shows how much of the job each resume can prove. You decide.', 'ranking');
  const more = [];
  if (processing) more.push(h('p.notice', {}, `${processing} ${processing === 1 ? 'resume is' : 'resumes are'} still being read. Reload this page in a moment.`));
  if (failed) more.push(h('p.notice', {}, `${failed} ${failed === 1 ? 'resume' : 'resumes'} could not be read. `, h('a', { href: `upload.html?job=${id}`, style: { color: 'inherit' } }, 'See why')));
  if (!candidates.length) {
    frame({ step: 3, job: id, band: top, main: h('main', {}, processing ? loading('Reading the resumes') : h('div.card.empty.stack', {}, h('p', {}, 'No resumes are ready for this job yet.'), h('div', {}, h('a.btn', { href: `upload.html?job=${id}` }, 'Add resumes')))) });
    if (processing) setTimeout(() => location.reload(), 2500);
    return;
  }
  drawFacts(); drawTools(); drawResults();
  frame({ step: 3, job: id, band: top, main: h('main', {}, facts, ...more,
    h('section.card.tools', {}, h('div.row', {}, h('label', { for: 'find' }, 'Smart search'), box),
      h('div.row', { style: { gap: '8px' } }, h('span.mute', {}, 'Try'), tries().map((t) => h('button.pill', { type: 'button', onclick: () => { box.value = search = t; why = 0; drawResults(); } }, t))), found, tools),
    results, barSpot) });
});

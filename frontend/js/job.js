import { act, api, art, band, frame, h, param, start, toast } from './common.js';

start(async () => {
  const id = param('job');
  const job = id ? (await api('GET', `/jobs/${id}`)).job : { title: '', description: '', min_years: 0, skills: [] };
  let skills = job.skills.map(({ skill, type }) => ({ skill, type }));
  let years = job.min_years, readText = job.description;

  const title = h('input.input', { value: job.title, maxlength: 150, required: true, placeholder: 'For example, Backend Developer' });
  const text = h('textarea.input', { rows: 13, maxlength: 20000, value: job.description, placeholder: 'Requirements\nPython, Django and SQL\n2+ years of experience\n\nNice to have\nDocker' });
  const extra = h('input.input', { maxlength: 80, placeholder: 'For example, Redis', onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); add(); } } });
  const panel = h('div.stack');

  function add() {
    const skill = extra.value.trim();
    if (!skill) return;
    if (skills.some((s) => s.skill.toLowerCase() === skill.toLowerCase())) return toast(`${skill} is already in the list.`);
    skills.push({ skill, type: 'must' });
    extra.value = '';
    draw();
    extra.focus();
  }
  const find = act(async () => {
    if (!text.value.trim()) throw new Error('Paste the job description first.');
    const found = await api('POST', '/jobs/parse', { text: text.value });
    readText = text.value.trim();
    skills = found.skills;
    years = found.min_years;
    draw();
    if (!skills.length) toast('No known skills were found. Add them yourself on the right.');
  });
  function draw() {
    const toggle = (s, type, name) => h('button', { type: 'button', 'aria-pressed': String(s.type === type), onclick: () => { s.type = type; draw(); } }, name);
    const step = (by, label) => h('button.btn.line', { type: 'button', 'aria-label': label, onclick: () => { years = Math.min(50, Math.max(0, years + by)); draw(); } }, by < 0 ? '−' : '+');
    panel.replaceChildren(
      h('div', {}, h('h2', {}, skills.length ? `${skills.length} ${skills.length === 1 ? 'skill' : 'skills'} to look for` : 'Skills to look for'),
        h('p.mute', {}, skills.length ? 'Must-haves count three times as much as nice-to-haves.' : 'Press "Find skills" to fill this list from the description, or add skills yourself.')),
      h('div', {}, skills.map((s) => h('div.skill-row', {}, h('span', {}, s.skill), h('span.row', { style: { gap: '4px' } },
        h('span.segments', { role: 'group', 'aria-label': s.skill }, toggle(s, 'must', 'Must have'), toggle(s, 'nice', 'Nice to have')),
        h('button.x', { type: 'button', 'aria-label': `Remove ${s.skill}`, onclick: () => { skills = skills.filter((x) => x !== s); draw(); } }, '×'))))),
      h('div.row', { style: { alignItems: 'flex-end' } }, h('label.field', { style: { flex: '1 1 220px' } }, 'Missing a skill?', extra), h('button.btn.line', { type: 'button', onclick: add }, 'Add skill')),
      h('div.row.between', {}, h('h3', {}, 'Relevant experience'), h('span.stepper', {}, step(-1, 'One year less'), h('output', {}, years ? `${years}+ years` : 'Any'), step(1, 'One year more'))),
      h('button.btn.end', {}, id ? 'Save changes' : 'Next: add resumes', art('arrow')));
  }
  draw();
  const form = h('form.columns', { onsubmit: (e) => {
    e.preventDefault();
    act(async () => {
      if (!title.value.trim()) throw new Error('Enter a job title.');
      if (text.value.trim() && !skills.length) await find();
      if (!skills.length) throw new Error('Add at least one skill.');
      const saved = await api(id ? 'PUT' : 'POST', id ? `/jobs/${id}` : '/jobs', { title: title.value, description: text.value, min_years: years, skills });
      location.href = `upload.html?job=${saved.job.id}`;
    })({ currentTarget: e.submitter });
  } },
  h('section.card.stack', {}, h('label.field', {}, 'Job title', title), h('label.field', {}, 'Job description', text), h('button.btn.line', { type: 'button', style: { alignSelf: 'flex-start' }, onclick: find }, 'Find skills')),
  h('section.card', {}, panel));
  // Find the skills by itself after a paste, but never replace a list that has been edited
  text.addEventListener('blur', () => { if (!skills.length && text.value.trim() && text.value.trim() !== readText) find(); });

  frame({ step: 1, job: id, band: band(id ? `Edit ${job.title}` : 'What job are you hiring for?', id ? 'If you change the skills or experience, every resume is scored again.' : 'Paste the job description. We pick out the skills, and you decide which ones matter.', 'job'), main: h('main', {}, form) });
  if (!id) title.focus();
});

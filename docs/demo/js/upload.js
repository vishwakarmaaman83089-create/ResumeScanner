import { act, api, art, ask, band, frame, h, param, start, toast } from './common.js';

start(async () => {
  const id = param('job');
  const { job } = await api('GET', `/jobs/${id}`);
  let resumes = [], skipped = [], sending = 0, timer;

  const input = h('input', { type: 'file', multiple: true, accept: '.pdf,.docx', hidden: true, onchange: () => { send([...input.files]); input.value = ''; } });
  const drop = h('section.drop', {
    ondragover: (e) => { e.preventDefault(); drop.classList.add('over'); },
    ondragleave: (e) => { if (!drop.contains(e.relatedTarget)) drop.classList.remove('over'); },
    ondrop: (e) => { e.preventDefault(); drop.classList.remove('over'); send([...e.dataTransfer.files]); },
  }, art('stack'), h('h2', { style: { fontSize: '28px' } }, 'Drop resumes here'), h('p', {}, 'PDF or Word (.docx), up to 50 files, 5 MB each'), h('button.btn', { type: 'button', onclick: () => input.click() }, 'Choose files'), input);
  const list = h('section.card.stack');

  async function send(files) {
    if (!files.length) return;
    const big = files.filter((f) => f.size > 5 * 1024 * 1024);
    files = files.filter((f) => !big.includes(f));
    skipped = big.map((f) => ({ file_name: f.name, reason: 'This file is larger than 5 MB.' }));
    try {
      if (files.length > 50) throw new Error('Choose at most 50 files at a time.');
      if (files.length) {
        sending = files.length;
        draw();
        const form = new FormData();
        files.forEach((f) => form.append('files', f));
        skipped.push(...(await api('POST', `/jobs/${id}/resumes`, form)).skipped);
      }
    } catch (err) { toast(err.message); }
    sending = 0;
    await refresh();
  }
  async function refresh() {
    clearTimeout(timer);
    try {
      const now = await api('GET', `/jobs/${id}/resumes`);
      resumes = now.resumes;
      draw();
      if (!now.done) timer = setTimeout(refresh, 700);
    } catch (err) { toast(err.message); timer = setTimeout(refresh, 4000); }
  }
  function draw() {
    const waiting = resumes.filter((r) => r.status === 'processing').length, ready = resumes.filter((r) => r.status === 'ready').length, failed = resumes.length - waiting - ready;
    const head = sending ? `Sending ${sending} ${sending === 1 ? 'file' : 'files'}` : !resumes.length ? 'No resumes yet' : waiting ? `Reading resumes: ${resumes.length - waiting} of ${resumes.length} done`
      : failed ? `${ready} ready, ${failed} ${failed === 1 ? 'needs' : 'need'} your help` : ready === 1 ? '1 resume is ready' : `All ${ready} resumes are ready`;
    list.replaceChildren(...[
      h('h2', { 'aria-live': 'polite' }, head),
      resumes.length ? h('div.progress', {}, h('i', { style: { width: `${(resumes.length - waiting) / resumes.length * 100}%` } })) : h('p.mute', {}, 'Your files appear here with a clear message if one has a problem.'),
      skipped.length ? h('div.notice', {}, h('b', {}, skipped.length === 1 ? '1 file was not added' : `${skipped.length} files were not added`), skipped.map((s) => h('div.small', {}, `${s.file_name}: ${s.reason}`))) : null,
      h('ul.files', {}, resumes.map((r) => h('li', {}, h('span', {}, r.file_name),
        h('span.row', { style: { gap: '4px 12px' } }, r.status === 'ready' ? h('span.ok', {}, art('check'), 'Ready') : r.status === 'processing' ? h('span.mute', {}, 'Reading') : [h('span.bad', {}, r.error),
          h('button.btn.line.slim', { type: 'button', onclick: act(async () => { await api('POST', `/candidates/${r.id}/retry`); await refresh(); }) }, 'Try again')],
        h('button.x', { type: 'button', 'aria-label': `Remove ${r.file_name}`, onclick: act(async () => {
          if (r.status !== 'failed' && !await ask('Remove this resume?', `${r.file_name} and its results will be deleted. This cannot be undone.`, 'Remove resume')) return;
          await api('DELETE', `/candidates/${r.id}`);
          await refresh();
        }) }, '×'))))),
      ready && !waiting ? h('a.btn.end', { href: `ranking.html?job=${id}` }, 'Next: see ranking', art('arrow')) : null].filter(Boolean));
  }
  draw();
  frame({ step: 2, job: id, band: band(`Add resumes for ${job.title}`, 'Add them all at once. We read each file and tell you if one has a problem.', 'upload'), main: h('main', {}, h('div.columns', { style: { alignItems: 'stretch' } }, drop, list)) });
  await refresh();
});

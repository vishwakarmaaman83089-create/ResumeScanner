import { act, api, art, ask, frame, h, start, toast } from './common.js';

const count = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function jobCard(job) {
  const must = job.skills.filter((s) => s.type === 'must').map((s) => s.skill);
  const read = job.resumes ? Math.round((job.ready + job.failed) / job.resumes * 100) : 0;
  const link = (page, text, line) => h(`a.btn${line ? '.line' : ''}`, { href: `${page}.html?job=${job.id}` }, text, !line && art('arrow'));
  return h('article.card.lift.job', {},
    h('div', {}, h('h3', { style: { fontSize: '24px' } }, job.title), h('p.mute', {}, [must.slice(0, 5).join(', ') + (must.length > 5 ? ` and ${must.length - 5} more` : ''), job.min_years ? `${job.min_years}+ years` : ''].filter(Boolean).join(', '))),
    job.resumes ? [
      h('div.stats', {}, h('div', {}, h('b', {}, job.ready), 'resumes read'), h('div.y', {}, h('b', {}, job.shortlisted), 'shortlisted'), h('div.p', {}, h('b', {}, job.hidden_talent), 'hidden talent')),
      job.processing ? h('div', {}, h('div.progress', {}, h('i', { style: { width: `${read}%` } })), h('p.small.mute', {}, `Reading ${count(job.processing, 'resume')}`)) : null,
      job.failed ? h('p.small', {}, `${count(job.failed, 'resume')} could not be read. `, h('a', { href: `upload.html?job=${job.id}` }, 'Check now')) : null,
    ] : h('p', {}, 'No resumes yet. Add some to see who fits.'),
    h('div.row', { style: { marginTop: 'auto' } },
      job.ready ? link('ranking', 'See ranking') : link('upload', 'Add resumes'),
      job.ready ? link('upload', 'Add resumes', true) : null,
      h('a.text-btn.row', { href: `job.html?job=${job.id}` }, 'Edit'),
      h('button.text-btn', { type: 'button', onclick: act(async () => {
        if (!await ask(`Delete ${job.title}?`, `This also deletes ${count(job.resumes, 'resume')} and all results. It cannot be undone.`, 'Delete job')) return;
        await api('DELETE', `/jobs/${job.id}`);
        await draw();
        toast(`${job.title} was deleted.`);
      }) }, 'Delete')));
}

async function draw() {
  const { jobs } = await api('GET', '/jobs');
  const hero = h('section.band.open', {}, h('div', { style: { paddingBottom: '30px' } },
    h('div.words', { style: { gap: '18px' } }, h('h1', { style: { fontSize: 'clamp(36px, 5vw, 52px)' } }, 'Find the right people, with proof'),
      h('p', {}, 'Upload resumes and see who fits, which claims are supported, and who you might have missed.'), h('a.btn.gold', { href: 'job.html' }, 'Create a job', art('arrow'))),
    h('div.art.big', {}, art('hero'))));
  frame({ band: hero, main: h('main', {},
    h('h2', { style: { fontSize: '28px' } }, jobs.length ? 'Your open jobs' : 'Start with your first job'),
    jobs.length ? h('div.jobs', {}, jobs.map(jobCard)) : null,
    h('section.three', {}, [['Describe the job', 'Paste the description and pick the must-haves.'], ['Add the resumes', 'Drop in PDF or Word files, all at once.'], ['Choose with proof', 'See the line behind every score, then shortlist.']]
      .map(([t, d], i) => h('div', {}, h('b', {}, i + 1), h('span', {}, h('h3', {}, t), h('span.mute.small', {}, d)))))) });
}
start(async () => {
  await draw();
});

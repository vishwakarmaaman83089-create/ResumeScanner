// Shared by every page
import { ART } from './art.js';
import { DATA } from './demo-data.js';

/* Builds page elements. Text always goes in as text, so nothing written in a resume can run as code. */
export function h(tag, props = {}, ...children) {
  const [name, ...classes] = tag.split('.');
  const el = document.createElement(name || 'div');
  if (classes.length) el.className = classes.join(' ');
  for (const [key, value] of Object.entries(props || {})) {
    if (value == null || value === false) continue;
    if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key === 'style') Object.assign(el.style, value);
    else if (key === 'value' || key === 'checked' || key === 'disabled') el[key] = value;
    else if (key === 'class') el.className += ` ${value}`;
    else el.setAttribute(key, value === true ? '' : value);
  }
  el.append(...children.flat(Infinity).filter((c) => c != null && c !== false && c !== ''));
  return el;
}
export const $ = (selector) => document.querySelector(selector);
export function art(name) {
  const t = document.createElement('template');
  t.innerHTML = ART[name];
  return t.content.firstElementChild;
}
export function svg(tag, props = {}, ...children) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(props)) el.setAttribute(k, v);
  el.append(...children);
  return el;
}

/* Small settings kept in this browser */
export const store = {
  get(key, fallback) { try { return JSON.parse(localStorage.getItem(`srs-${key}`)) ?? fallback; } catch { return fallback; } },
  set(key, value) { try { localStorage.setItem(`srs-${key}`, JSON.stringify(value)); } catch { /* storage is off */ } },
};
export const isBlind = () => store.get('blind', true) !== false;
export const blindQuery = () => `blind=${isBlind() ? 1 : 0}`;

/* Demo: answers come from saved results, not from a server */
export async function api(method, url) {
  const [route, query] = url.split('?');
  const blind = new URLSearchParams(query).get('blind') === '0' ? 0 : 1;
  const saved = store.get('demo-shortlist', []);
  const mark = (c) => ({ ...c, shortlisted: saved.includes(c.id) });
  const copy = (x) => structuredClone(x);
  const id = DATA.job.id;
  const missing = () => Object.assign(new Error('This is not part of the demo.'), { status: 404 });
  if (method === 'GET') {
    if (route === '/jobs') return { jobs: DATA.jobs.map((j) => ({ ...copy(j), shortlisted: saved.length })) };
    if (route === `/jobs/${id}`) return { job: copy(DATA.job) };
    if (route === `/jobs/${id}/resumes`) return copy(DATA.resumes);
    const list = { [`/jobs/${id}/ranking`]: DATA.ranking, [`/jobs/${id}/hidden-talent`]: DATA.talent }[route];
    if (list) { const out = copy(list[blind]); out.candidates = out.candidates.map(mark); return out; }
    const one = route.match(/^\/candidates\/(\d+)$/);
    if (one && DATA.candidates[blind][one[1]]) { const out = copy(DATA.candidates[blind][one[1]]); out.candidate = mark(out.candidate); return out; }
    throw missing();
  }
  const short = route.match(/^\/candidates\/(\d+)\/shortlist$/);
  if (method === 'PUT' && short) {
    const n = Number(short[1]), on = !saved.includes(n);
    store.set('demo-shortlist', on ? [...saved, n] : saved.filter((x) => x !== n));
    return { id: n, shortlisted: on };
  }
  throw new Error('This is a demo. Uploading, editing and deleting work only in the full app.');
}
export const param = (name) => new URLSearchParams(location.search).get(name);

let toastTimer;
export function toast(message) {
  $('.toast')?.remove();
  clearTimeout(toastTimer);
  document.body.append(h('div.toast', { role: 'status' }, message));
  toastTimer = setTimeout(() => $('.toast')?.remove(), 5000);
}
/* Runs a click action, showing any problem instead of failing silently */
export const act = (work) => async (event) => {
  const button = event?.currentTarget;
  try { if (button) button.disabled = true; await work(event); } catch (err) { toast(err.message); } finally { if (button) button.disabled = false; }
};
export function ask(title, text, action) {
  return new Promise((resolve) => {
    const box = h('dialog', { 'aria-labelledby': 'ask-title', onclose: () => { box.remove(); resolve(box.returnValue === 'yes'); } },
      h('form.stack', { method: 'dialog' }, h('h2', { id: 'ask-title' }, title), h('p', {}, text),
        h('div.row', {}, h('button.btn.line', { value: 'no' }, 'Keep it'), h('button.btn.danger', { value: 'yes' }, action))));
    document.body.append(box);
    box.showModal();
  });
}

/* Page frame */
function themeButton() {
  const dark = () => document.documentElement.dataset.theme === 'dark';
  const button = h('button.btn.line.slim', { type: 'button', onclick: () => {
    const next = dark() ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('srs-theme', next); } catch { /* storage is off */ }
    button.textContent = dark() ? 'Light mode' : 'Dark mode';
  } }, dark() ? 'Light mode' : 'Dark mode');
  return button;
}
const footer = () => h('footer', {}, h('div', {}, h('b', {}, 'Smart Resume Screener'), h('span', {}, 'Every score has proof. You make the decision.')));

export function frame({ step = 0, job, band, main, signedIn = true }) {
  const steps = [['Job', 'job'], ['Resumes', 'upload'], ['Ranking', 'ranking'], ['Hidden talent', 'talent']];
  document.body.replaceChildren(
    h('header.top', {}, h('div', {}, h('a.brand', { href: './' }, art('logo'), h('span', {}, 'Smart Resume Screener')),
      job ? h('nav.steps', { 'aria-label': 'Steps for this job' }, steps.map(([name, page], i) => h('a', { href: `${page}.html?job=${job}`, 'aria-current': step === i + 1 && 'step' }, `${i + 1}`, h('span', {}, name)))) : null,
      h('div.row', {}, step ? h('a.text-btn.row', { href: './' }, 'All jobs') : null, themeButton(),
        null))),
    ...[h('p.notice', { style: { margin: 0, borderRadius: 0, textAlign: 'center' } }, 'Demo with made-up resumes. Search, compare and shortlist work. Uploading and editing need the full app. ', h('a', { href: 'https://github.com/vishwakarmaaman83089-create/ResumeScanner', style: { color: 'inherit' } }, 'View the code')), band, main, footer()].filter(Boolean));
  // On a phone the steps scroll sideways: bring the current one into view
  const now = $('.steps [aria-current]');
  if (now) now.parentElement.scrollLeft = now.offsetLeft - 60;
}
export const band = (title, text, picture, extra) => h('section.band', {}, h('div', {}, h('div.words', {}, h('h1', {}, title), text && h('p', {}, text), extra), picture && h('div.art', {}, art(picture))));
export const slimBand = (...items) => h('section.band.slim', {}, h('div', {}, items));
export const loading = (text = 'Loading') => h('div.card.empty', { role: 'status' }, h('div.spinner'), text);

/* Starts a page and shows a clear message when it cannot load */
export async function start(run) {
  try { await run(); } catch (err) {
    console.error(err);
    const gone = err.status === 404;
    frame({ band: band(gone ? 'We could not find that page' : 'This page could not load'), main: h('main', {}, h('div.card.empty.stack', {}, h('p', {}, err.message),
      h('div.row', { style: { justifyContent: 'center' } }, h('a.btn', { href: './' }, 'Go to all jobs'), !gone && h('button.btn.line', { onclick: () => location.reload() }, 'Try again')))) });
  }
}

/* Score ring. It starts from the last score shown for this person, so changes move smoothly. */
const shown = new Map();
export function ring(score, size = '', key, exact = score) {
  const dash = (v) => `${(v / 100 * 226.2).toFixed(1)} 226.2`;
  const arc = svg('circle', { class: `arc${score ? '' : ' zero'}`, cx: 42, cy: 42, r: 36, 'stroke-dasharray': dash(shown.get(key) ?? 0) });
  requestAnimationFrame(() => requestAnimationFrame(() => arc.setAttribute('stroke-dasharray', dash(exact))));
  if (key) shown.set(key, exact);
  return h(`div.ring${size && `.${size}`}`, { role: 'img', 'aria-label': `Score ${score} of 100` },
    svg('svg', { viewBox: '0 0 84 84', 'aria-hidden': 'true' }, svg('circle', { cx: 42, cy: 42, r: 36 }), arc), h('b', { 'aria-hidden': 'true' }, score));
}

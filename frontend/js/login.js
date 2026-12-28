import { $, api, art, frame, h } from './common.js';

let creating = param() === 'new';
function param() { return new URLSearchParams(location.search).get('mode'); }
// Only go back to a page of this website
function nextPage() {
  try {
    const url = new URL(new URLSearchParams(location.search).get('next') || './', location.href);
    if (url.origin === location.origin && !url.pathname.endsWith('/login.html')) return url.href;
  } catch { /* not an address */ }
  return './';
}

function draw() {
  const problem = h('p.notice', { role: 'alert', hidden: true });
  const field = (label, name, props) => h('label.field', {}, label, h('input.input', { name, required: true, ...props }));
  const form = h('form', { onsubmit: async (e) => {
    e.preventDefault();
    const button = form.querySelector('.btn');
    button.disabled = true;
    problem.hidden = true;
    try {
      await api('POST', creating ? '/auth/signup' : '/auth/login', Object.fromEntries(new FormData(form)));
      location.replace(nextPage());
    } catch (err) {
      problem.textContent = err.message;
      problem.hidden = false;
      button.disabled = false;
    }
  } },
  h('h2', { style: { fontSize: '32px' } }, creating ? 'Create your account' : 'Sign in'),
  problem,
  creating && field('Your name', 'name', { autocomplete: 'name', maxlength: 100 }),
  field('Email', 'email', { type: 'email', autocomplete: 'email', maxlength: 254 }),
  field('Password', 'password', { type: 'password', autocomplete: creating ? 'new-password' : 'current-password', minlength: creating ? 8 : 1, maxlength: 200 }),
  creating && h('p.mute.small', {}, 'Use 8 or more characters.'),
  h('button.btn', {}, creating ? 'Create account' : 'Sign in'),
  h('button.text-btn', { type: 'button', onclick: () => { creating = !creating; draw(); } }, creating ? 'I already have an account' : 'New here? Create an account'));

  frame({ signedIn: false, main: h('div.login', {},
    h('section.band', {}, h('div', {}, h('div.words', {}, h('h1', {}, 'Find the right people, with proof'), h('p', {}, 'See who fits, which claims are supported, and who you might have missed.')), h('div.art', {}, art('hero')))),
    h('main.side', { style: { margin: 0, maxWidth: 'none' } }, form)) });
  $('form input').focus();
}
draw();

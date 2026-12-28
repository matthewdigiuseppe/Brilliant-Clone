import { h, rich, plainText, show } from './dom.js';
import { art, logo } from './art.js';
import { mountWidget } from './widgets.js';
import { isCorrect, isGraded, parseNumber } from './models.js';
import { courses, byId, lessons, tracks, findStep } from '../content/index.js';
import { skills } from '../content/practice.js';

const root = document.getElementById('app');
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch { /* private mode */ } },
};
let role = null, me = null; // me = { profile, done:Set, points, days, due }

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const go = (hash) => { if (location.hash === hash) route(); else location.hash = hash; };

async function api(method, path, body) {
  let r;
  try {
    r = await fetch(`/api${path}`, { method, headers: body ? { 'content-type': 'application/json' } : {}, body: body && JSON.stringify(body) });
  } catch { throw new Error('No connection. Check the internet and try again.'); }
  const data = await r.json().catch(() => ({}));
  if (r.status === 401 && path !== '/login') { role = null; me = null; render(signIn()); throw Object.assign(new Error('signed out'), { handled: true }); }
  if (!r.ok) throw Object.assign(new Error(data.error ?? 'Something went wrong.'), { status: r.status });
  return data;
}

// Answers wait here until the server has them, so a dropped connection loses nothing.
const queue = {
  key: 'hunch:queue', busy: null,
  items() { try { return JSON.parse(store.get(this.key) ?? '[]'); } catch { return []; } },
  push(path, body) { store.set(this.key, JSON.stringify([...this.items(), { path, body }])); return this.flush(); },
  async flush() {
    if (this.busy) return this.busy;
    this.busy = (async () => {
      for (let list = this.items(); list.length; list = this.items()) {
        const { path, body } = list[0];
        let r;
        try { r = await fetch(`/api${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); } catch { break; }
        if (r.status === 401 || r.status >= 500) break; // try again later
        store.set(this.key, JSON.stringify(this.items().slice(1))); // saved, or refused for good
      }
      document.body.classList.toggle('unsaved', this.items().length > 0);
    })().finally(() => { this.busy = null; }); // in finally, so an empty queue cannot leave it set
    return this.busy;
  },
};
window.addEventListener('online', () => queue.flush());
setInterval(() => queue.items().length && queue.flush(), 15_000);

function render(...nodes) {
  root.replaceChildren(...nodes);
  window.scrollTo(0, 0);
  const title = root.querySelector('h1');
  document.title = title ? `${title.textContent} · Hunch` : 'Hunch';
  title?.setAttribute('tabindex', '-1');
  title?.focus({ preventScroll: true });
}
const btn = (label, onclick, cls = 'btn') => h('button', { type: 'button', class: cls, onclick }, label);
const link = (href, cls, ...kids) => h('a', { href, class: cls }, ...kids);

async function refresh() {
  const id = store.get('hunch:profile');
  if (!id) { me = null; return; }
  await queue.flush();
  try {
    const s = await api('GET', `/profiles/${id}/state?day=${today()}`);
    me = { ...s, done: new Set(s.done) };
  } catch (e) {
    if (e.message !== 'No such profile.') throw e;
    store.set('hunch:profile', null); me = null;
  }
}

function topbar() {
  return h('header', { class: 'top' },
    link('#/', 'brand', logo(), 'Hunch'),
    h('nav', {}, link('#/practice', '', 'Practice'), me?.due.length ? link('#/review', '', `Review (${me.due.length})`) : null, link('#/who', 'who', me ? me.profile.name : 'Who are you?')),
    h('p', { class: 'offline', role: 'status' }, 'Not saved yet. Your answers will be sent when the connection is back.'));
}

// ---------- sign-in and profiles ----------
function signIn() {
  const err = h('p', { class: 'error', role: 'alert' });
  const input = h('input', { id: 'code', type: 'password', autocomplete: 'current-password', required: true });
  const form = h('form', { class: 'panel', onsubmit: async (e) => {
    e.preventDefault(); err.textContent = '';
    try { role = (await api('POST', '/login', { code: input.value })).role; route(); } catch (x) { err.textContent = x.message; input.select(); }
  } }, h('label', { for: 'code' }, 'Family code'), input, h('button', { class: 'btn' }, 'Come in'), err);
  return h('main', { class: 'gate tone sun' }, h('div', {}, h('p', { class: 'brand big' }, logo(), 'Hunch'), h('h1', {}, 'Guess first. Then find out.'), form), art('scale'));
}

async function whoPage() {
  const list = await api('GET', '/profiles');
  const choose = (p) => { store.set('hunch:profile', String(p.id)); go('#/'); };
  const err = h('p', { class: 'error', role: 'alert' });
  let track = 'mh1', colour = ['sun', 'sky', 'coral', 'leaf'][list.length % 4];
  const name = h('input', { id: 'name', maxlength: '20', autocomplete: 'off', required: true });
  const pick = (opts, get, set, label) => {
    const bs = opts.map(([v, t, cls]) => h('button', { type: 'button', class: `chip ${cls ?? ''}`, onclick: () => { set(v); sync(); } }, t));
    const sync = () => bs.forEach((b, i) => b.setAttribute('aria-pressed', String(opts[i][0] === get())));
    sync();
    return h('div', { class: 'picker', role: 'group', 'aria-label': label }, h('span', {}, label), bs);
  };
  const form = h('form', { class: 'panel', onsubmit: async (e) => {
    e.preventDefault(); err.textContent = '';
    try { choose(await api('POST', '/profiles', { name: name.value, track, colour })); } catch (x) { if (!x.handled) err.textContent = x.message; }
  } }, h('h2', {}, 'New here?'), h('label', { for: 'name' }, 'First name or nickname'), name,
  pick(Object.entries(tracks).map(([k, t]) => [k, t.name]), () => track, (v) => { track = v; }, 'Level'),
  pick([['sun', 'Yellow', 'tone sun'], ['sky', 'Blue', 'tone sky'], ['coral', 'Coral', 'tone coral'], ['leaf', 'Green', 'tone leaf']], () => colour, (v) => { colour = v; }, 'Colour'),
  h('button', { class: 'btn' }, 'Start'), err);
  render(topbar(), h('main', { class: 'wrap' }, h('h1', {}, 'Who is learning?'),
    h('div', { class: 'people' }, list.map((p) => h('button', { type: 'button', class: `person tone ${p.colour}`, onclick: () => choose(p) }, h('strong', {}, p.name), h('span', {}, tracks[p.track]?.name)))),
    form,
    h('p', { class: 'foot' }, link('#/parent', '', 'Parent overview'), btn('Sign out', async () => { await api('POST', '/logout', {}); role = null; me = null; store.set('hunch:profile', null); location.hash = ''; route(); }, 'linkish'))));
}

// ---------- home ----------
const lessonKeys = (c) => c.lessons.map((l) => `${c.id}/${l.id}`);
const track = () => tracks[me.profile.track];
const nextLesson = () => [...track().now, ...track().ahead].flatMap((id) => lessonKeys(byId.get(id))).find((k) => !me.done.has(k));

function courseCard(c) {
  const keys = lessonKeys(c), n = keys.filter((k) => me.done.has(k)).length;
  return link(`#/course/${c.id}`, `card tone ${c.tone}`, art(c.art), h('div', {}, h('h3', {}, c.title), h('p', {}, c.blurb), h('p', { class: 'meta' }, n === keys.length ? 'Finished' : n ? `${n} of ${keys.length} lessons done` : `${keys.length} lessons`)));
}

function homePage() {
  const t = track(), next = nextLesson(), l = next && lessons.get(next), used = new Set([...t.now, ...t.ahead]);
  const week = Array.from({ length: 7 }, (_, i) => { const d = new Date(); d.setDate(d.getDate() - 6 + i); return d; });
  const iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const grid = (ids) => h('div', { class: 'cards' }, ids.map((id) => courseCard(byId.get(id))));
  render(topbar(), h('main', {},
    h('section', { class: `hero tone ${l ? l.course.tone : 'sun'}` },
      h('div', { class: 'hero-text' }, h('h1', {}, l ? l.title : 'You finished every lesson'), h('p', {}, l ? `${l.course.title}. ${l.course.blurb}` : 'Practice never runs out, though.'),
        link(l ? `#/lesson/${next}` : '#/practice', 'btn', l ? (store.get(`hunch:pos:${me.profile.id}:${next}`) ? 'Continue lesson' : 'Start lesson') : 'Practise')),
      art(l ? l.course.art : 'dice')),
    h('div', { class: 'wrap' },
      h('section', { class: 'status' },
        h('div', {}, h('strong', { class: 'num' }, show(me.points)), h('span', {}, 'points')),
        h('div', { class: 'week', role: 'img', 'aria-label': `Practised on ${me.days.length} of the last 7 days` }, week.map((d) => h('span', { class: me.days.includes(iso(d)) ? 'on' : '' }, 'SMTWTFS'[d.getDay()]))),
        me.due.length ? link('#/review', 'btn', `Review ${me.due.length} missed question${me.due.length > 1 ? 's' : ''}`) : h('p', {}, 'Nothing to review today. Questions you miss come back here after a day.')),
      h('h2', {}, `This year: ${t.name}`), grid(t.now),
      h('h2', {}, `Coming up: ${t.aheadName}`), grid(t.ahead),
      h('h2', {}, 'From the other level'), grid(courses.map((c) => c.id).filter((id) => !used.has(id))))));
}

function coursePage(id) {
  const c = byId.get(id);
  if (!c) return missing();
  render(topbar(), h('main', {},
    h('section', { class: `hero slim tone ${c.tone}` }, h('div', { class: 'hero-text' }, h('h1', {}, c.title), h('p', {}, c.blurb)), art(c.art)),
    h('div', { class: 'wrap two' },
      h('section', {}, h('h2', {}, 'Lessons'), h('ol', { class: 'lessons' }, c.lessons.map((l) => { const k = `${c.id}/${l.id}`; return h('li', {}, link(`#/lesson/${k}`, me.done.has(k) ? 'done' : '', h('strong', {}, l.title), h('span', {}, me.done.has(k) ? 'Done. Do it again?' : `${l.steps.length} steps`))); })),
        h('h2', {}, 'Practice'), h('div', { class: 'moves' }, c.skills.map((s) => link(`#/practice/${s}`, 'chip', skills[s].title)))),
      h('section', {}, h('h2', {}, 'In Dutch at school'), h('table', {}, h('tbody', {}, c.words.map(([en, nl]) => h('tr', {}, h('td', {}, en), h('td', { lang: 'nl' }, nl)))))))));
}

// ---------- asking one question ----------
// Shows a graded step. onDone runs when the learner moves on.
function ask(step, { lesson, stepId, hunch, onDone, nextLabel = 'Continue' }) {
  let tries = 0, solved = false;
  const fb = h('div', { class: 'feedback', role: 'status' });
  const save = (correct, answer) => queue.push(`/profiles/${me.profile.id}/attempts`, {
    lesson, step: stepId, correct, tryNo: tries, answer, day: today(), ...(lesson === 'practice' && { question: plainText(step.text) }) });
  const foot = h('div', { class: 'actions' });
  const finish = (good) => {
    solved = true;
    fb.className = `feedback ${good ? 'good' : 'shown'}`;
    fb.replaceChildren(...[h('strong', {}, good ? (tries === 1 ? 'Right.' : 'Got it.') : 'Here is how it works.'),
      !good && step.t === 'choice' ? h('p', {}, 'Answer: ', rich(step.options[step.answer])) : null,
      !good && step.t === 'number' ? h('p', {}, `Answer: ${show(step.answer)}${step.unit ? ` ${step.unit}` : ''}`) : null,
      h('p', {}, rich(step.why)), hunch ? h('p', { class: 'your-hunch' }, 'Your hunch was: ', h('em', {}, rich(hunch))) : null].filter(Boolean));
    const nextBtn = btn(nextLabel, onDone);
    foot.replaceChildren(nextBtn);
    nextBtn.focus({ preventScroll: true });
    fb.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  const reveal = btn('Show me', () => { lock(); finish(false); }, 'btn quiet');
  const wrong = (msg) => {
    fb.className = 'feedback bad';
    fb.replaceChildren(h('strong', {}, 'Not yet.'), h('p', {}, rich(msg)));
    if (tries >= 2 && !reveal.isConnected) foot.append(reveal);
  };
  const check = (value, answerText, msg) => {
    if (solved) return;
    tries++;
    const good = isCorrect(step, value);
    save(good, answerText);
    if (good) { lock(); finish(true); } else wrong(msg);
    return good;
  };
  let body, lock = () => {};

  if (step.t === 'choice') {
    const bs = step.options.map((o, i) => h('button', { type: 'button', class: 'option', onclick: () => {
      if (solved) return;
      if (check(i, plainText(o), step.wrong[i])) bs[i].classList.add('right'); else { bs[i].classList.add('wrong'); bs[i].disabled = true; }
    } }, h('span', {}, rich(o))));
    lock = () => bs.forEach((b, i) => { b.disabled = true; if (i === step.answer) b.classList.add('right'); });
    body = h('div', { class: 'options' }, bs);
  } else if (step.t === 'number') {
    const input = h('input', { id: 'answer', inputmode: 'decimal', autocomplete: 'off', 'aria-label': 'Your answer' });
    // Phone number pads have no minus key.
    const sign = h('button', { type: 'button', class: 'chip', 'aria-label': 'Change between plus and minus', onclick: () => { input.value = /^[-−]/.test(input.value) ? input.value.slice(1) : `−${input.value}`; input.focus(); } }, '±');
    const go2 = h('button', { class: 'btn' }, 'Check');
    let last;
    body = h('form', { class: 'number', onsubmit: (e) => {
      e.preventDefault();
      const v = parseNumber(input.value);
      if (Number.isNaN(v)) { fb.className = 'feedback'; fb.replaceChildren(h('p', {}, 'Type a number, such as 12 or 2,5.')); return; }
      if (v === last) return; // the same wrong answer is not a new try
      last = v;
      check(v, show(v), step.hint ?? 'Have another look at the question, and check your calculation.');
      if (!solved) input.select();
    } }, step.label ? h('label', { for: 'answer' }, rich(step.label.replace(/^(\w)/, '*$1*'))) : null, input, step.unit ? h('span', { class: 'unit' }, step.unit) : null, sign, go2);
    lock = () => body.querySelectorAll('input,button').forEach((b) => { b.disabled = true; });
    queueMicrotask(() => { if (matchMedia('(pointer:fine)').matches) input.focus({ preventScroll: true }); });
  } else {
    let changed = false;
    const w = mountWidget(step.w, () => { changed = true; if (!solved && isCorrect(step, w.state())) { tries++; save(true, JSON.stringify(w.state())); lock(); finish(true); } });
    lock = () => w.lock();
    body = w;
    const hint = btn('Give me a hint', () => {
      // Asking for help counts as a miss, so the question comes back in review.
      if (!tries) { tries = 1; save(false, changed ? 'asked for a hint after trying' : 'asked for a hint'); }
      tries = Math.max(tries, 2);
      wrong(step.hint); fb.firstChild.textContent = 'Hint'; fb.className = 'feedback';
      hint.remove();
    }, 'btn quiet');
    foot.append(hint);
  }
  return h('div', { class: 'ask' }, step.stretch ? h('p', { class: 'stretch' }, 'Stretch problem') : null, h('p', { class: 'question' }, rich(step.text)), body, fb, foot);
}

function player(title, back, n, total, content) {
  render(h('main', { class: 'player' },
    h('header', {}, link(back, 'close', '✕', h('span', { class: 'sr' }, 'Leave')), h('div', { class: 'progress', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': String(total), 'aria-valuenow': String(n), 'aria-label': 'Progress' }, Array.from({ length: total }, (_, i) => h('i', { class: i < n ? 'on' : i === n ? 'now' : '' })))),
    h('h1', { class: 'kicker' }, title), h('p', { class: 'offline', role: 'status' }, 'Not saved yet. Your answers will be sent when the connection is back.'), content));
}

function lessonPage(key) {
  const l = lessons.get(key);
  if (!l) return missing();
  const posKey = `hunch:pos:${me.profile.id}:${key}`;
  let [i, hunch] = (() => { try { const p = JSON.parse(store.get(posKey)); return p && l.steps[p[0]] ? p : [0, null]; } catch { return [0, null]; } })();
  const back = `#/course/${l.course.id}`;
  const draw = () => {
    const step = l.steps[i];
    const next = () => {
      i++;
      if (i >= l.steps.length) { store.set(posKey, null); return finished(); }
      store.set(posKey, JSON.stringify([i, hunch]));
      draw();
    };
    const content = isGraded(step)
      ? ask(step, { lesson: key, stepId: step.id, hunch: i === 1 ? hunch : null, onDone: next, nextLabel: i === l.steps.length - 1 ? 'Finish' : 'Continue' })
      : h('div', { class: 'ask' }, h('p', { class: 'stretch hunch' }, 'What is your hunch? No points, no wrong answers.'), h('p', { class: 'question' }, rich(step.text)),
        h('div', { class: 'options' }, step.options.map((o) => h('button', { type: 'button', class: 'option', onclick: () => { hunch = o; next(); } }, h('span', {}, rich(o))))));
    player(`${l.course.title}: ${l.title}`, back, i, l.steps.length, content);
  };
  const finished = async () => {
    await queue.push(`/profiles/${me.profile.id}/complete`, { lesson: key, day: today() });
    me.done.add(key);
    const nx = nextLesson();
    render(h('main', { class: `finish tone ${l.course.tone}` }, art(l.course.art), h('h1', {}, 'Lesson finished'), h('p', {}, `${l.title} is done. Anything you missed comes back tomorrow.`),
      h('div', { class: 'actions' }, nx ? link(`#/lesson/${nx}`, 'btn', `Next: ${lessons.get(nx).title}`) : null, link(`#/practice/${l.course.skills[0]}`, 'btn quiet', 'Practise this'), link('#/', 'btn quiet', 'Home'))));
  };
  draw();
}

// ---------- practice and review ----------
function practiceHome() {
  const t = track(), groups = [['This year', t.now], ['Coming up', t.ahead], ['From the other level', courses.map((c) => c.id).filter((id) => ![...t.now, ...t.ahead].includes(id))]];
  render(topbar(), h('main', { class: 'wrap' }, h('h1', {}, 'Practice'), h('p', {}, 'Fresh questions every time, five in a row.'),
    groups.map(([name, ids]) => [h('h2', {}, name), h('div', { class: 'skillsets' }, ids.map((id) => { const c = byId.get(id); return h('section', { class: `tone ${c.tone}` }, h('h3', {}, c.title), c.skills.map((s) => link(`#/practice/${s}`, 'chip', skills[s].title))); }))])));
}
function practicePage(id) {
  const sk = Object.hasOwn(skills, id) && skills[id];
  if (!sk) return missing();
  let i = 0;
  const asked = new Set();
  const draw = () => {
    if (i === 5) {
      return render(h('main', { class: 'finish tone sky' }, art('dice'), h('h1', {}, 'Five done'), h('p', {}, sk.title), h('div', { class: 'actions' }, btn('Five more', () => { i = 0; draw(); }), link('#/practice', 'btn quiet', 'Something else'), link('#/', 'btn quiet', 'Home'))));
    }
    let step;
    for (let k = 0; k < 20; k++) { step = sk.make(Math.random); if (!asked.has(step.text)) break; }
    asked.add(step.text);
    player(`Practice: ${sk.title}`, '#/practice', i, 5, ask(step, { lesson: 'practice', stepId: id, onDone: () => { i++; draw(); }, nextLabel: i === 4 ? 'Finish' : 'Next' }));
  };
  draw();
}
function reviewPage() {
  const list = me.due.slice(0, 10);
  let i = 0;
  const draw = () => {
    if (i >= list.length) return render(h('main', { class: 'finish tone leaf' }, art('atoms'), h('h1', {}, list.length ? 'Review done' : 'Nothing to review'), h('p', {}, 'What you got right comes back later and later, then disappears.'), h('div', { class: 'actions' }, link('#/', 'btn', 'Home'))));
    const { lesson, step } = list[i];
    player(`Review: ${lessons.get(lesson).course.title}`, '#/', i, list.length, ask(findStep(lesson, step), { lesson, stepId: step, onDone: () => { i++; draw(); }, nextLabel: i === list.length - 1 ? 'Finish' : 'Next' }));
  };
  draw();
}

// ---------- parent ----------
async function parentPage() {
  if (role !== 'parent') {
    const err = h('p', { class: 'error', role: 'alert' }), input = h('input', { id: 'pcode', type: 'password', autocomplete: 'off' });
    return render(topbar(), h('main', { class: 'wrap' }, h('h1', {}, 'Parent overview'), h('form', { class: 'panel', onsubmit: async (e) => {
      e.preventDefault();
      try { const r = await api('POST', '/login', { code: input.value }); role = r.role; if (role === 'parent') parentPage(); else err.textContent = 'That is the family code. This page needs the parent code.'; } catch (x) { err.textContent = x.message; }
    } }, h('label', { for: 'pcode' }, 'Parent code'), input, h('button', { class: 'btn' }, 'Open'), err)));
  }
  let data;
  try { data = await api('GET', '/parent'); } catch (e) {
    if (e.status !== 403) throw e;
    role = 'family'; // parent access lasts half an hour
    return parentPage();
  }
  const name = (t) => (t.startsWith('practice/') ? `Practice: ${skills[t.slice(9)]?.title ?? t}` : byId.get(t)?.title ?? t);
  render(topbar(), h('main', { class: 'wrap' }, h('h1', {}, 'Parent overview'), data.length ? null : h('p', {}, 'No profiles yet.'),
    data.map((p) => {
      const lv = h('select', { id: `lv${p.id}`, onchange: () => api('POST', `/profiles/${p.id}/track`, { track: lv.value }) }, Object.entries(tracks).map(([k, t]) => h('option', { value: k, selected: k === p.track }, t.name)));
      return h('section', { class: 'child' }, h('h2', { class: `tone ${p.colour}` }, p.name),
        h('p', {}, `${p.done.length} of ${lessons.size} lessons finished. Active on ${p.days.length} of the last 28 days.`),
        h('div', { class: 'two' },
          h('div', {}, h('h3', {}, 'Right on the first try'), p.first.length ? h('table', {}, h('thead', {}, h('tr', {}, h('th', {}, 'Topic'), h('th', { class: 'r' }, 'Right'), h('th', { class: 'r' }, 'Asked'))), h('tbody', {}, p.first.sort((a, b) => b.n - a.n).map((f) => h('tr', {}, h('td', {}, name(f.topic)), h('td', { class: 'r' }, f.right), h('td', { class: 'r' }, f.n))))) : h('p', {}, 'Nothing answered yet.'), h('p', { class: 'fine' }, 'Counts, not percentages: with a handful of questions a percentage would mislead. Asking for a hint counts as a miss.')),
          h('div', {}, h('h3', {}, 'Where it gets stuck'), p.missed.length ? h('ul', { class: 'missed' }, p.missed.map((m) => { const s = findStep(m.lesson, m.step); return h('li', {}, h('p', {}, rich(s.text)), h('p', { class: 'fine' }, `${lessons.get(m.lesson).course.title}. Missed ${m.misses}×. Latest answers: ${m.answers.join('; ')}`)); })) : h('p', {}, 'No missed questions yet.'))),
        h('p', { class: 'foot' }, h('label', { for: `lv${p.id}` }, 'Level'), lv, btn('Delete profile', async () => { if (confirm(`Delete ${p.name} and all progress? This cannot be undone.`)) { await api('DELETE', `/profiles/${p.id}`); if (store.get('hunch:profile') === String(p.id)) store.set('hunch:profile', null); parentPage(); } }, 'linkish')));
    })));
}

const missing = () => render(topbar(), h('main', { class: 'wrap' }, h('h1', {}, 'This page does not exist'), link('#/', 'btn', 'Home')));

async function route() {
  try {
    role ??= (await api('GET', '/session')).role;
    if (!role) return render(signIn());
    const [page, ...rest] = location.hash.replace(/^#\/?/, '').split('/');
    const at = location.hash;
    if (page === 'parent') return await parentPage();
    if (page === 'who') return await whoPage();
    await refresh();
    if (location.hash !== at) return;
    if (!me) return role && await whoPage();
    if (!page) return homePage();
    if (page === 'course') return coursePage(rest[0]);
    if (page === 'lesson') return lessonPage(rest.join('/'));
    if (page === 'practice') return rest[0] ? practicePage(rest[0]) : practiceHome();
    if (page === 'review') return reviewPage();
    missing();
  } catch (e) {
    if (e.handled) return;
    console.error(e);
    render(h('main', { class: 'wrap' }, h('h1', {}, 'That did not work'), h('p', {}, e.message), btn('Try again', route)));
  }
}
window.addEventListener('hashchange', route);
route();

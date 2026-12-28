import test from 'node:test';
import assert from 'node:assert/strict';
import { courses, tracks, byId, lessons } from '../public/content/index.js';
import { skills } from '../public/content/practice.js';
import { models, isCorrect, isGraded, parseNumber } from '../public/js/models.js';

const range = (lo, hi, st = 1) => Array.from({ length: Math.round((hi - lo) / st) + 1 }, (_, i) => +(lo + i * st).toFixed(4));
const grid = (o) => Object.entries(o).reduce((acc, [k, vs]) => acc.flatMap((s) => vs.map((v) => ({ ...s, [k]: v }))), [{}]);
function bfs(start, moves, met) {
  let level = [start];
  for (let d = 0; d < 9; d++) { if (level.some(met)) return true; level = level.flatMap(moves); }
  return false;
}
// Every state a learner can reach with the on-screen controls.
const reach = {
  scale: (c, m) => bfs(m.init(c), (s) => c.ops.filter((o) => m.can(s, o)).map((o) => m.apply(s, o)), (s) => m.met(c, s)),
  jumps: (c, m) => bfs(m.init(c), (s) => c.moves.filter((o) => m.can(c, s, o)).map((o) => m.apply(s, o)), (s) => m.met(c, s)),
  line: () => grid({ a: range(-3, 4), b: range(-3, 8) }),
  chance: (c) => [{ n: c.need, counts: {} }],
  triangle: () => grid({ a: range(1, 12), b: range(1, 12) }),
  journey: () => grid({ x: range(-3, 3), y: range(-3, 3), z: range(-3, 3) }).map((s) => ({ v: [s.x, s.y, s.z] })),
  push: () => grid({ force: range(0, 100, 10), friction: range(0, 40, 10), mass: range(5, 30, 5) }),
  circuit: (c) => grid({ volts: [3, 6, 9, 12], bulbs: [1, 2, 3], mode: [c.mode] }),
  float: (c) => grid(c.fixed ? { mass: [c.start.mass], vol: [c.start.vol], liquid: ['oil', 'water', 'brine', 'honey'] } : { mass: range(10, 300, 10), vol: range(50, 300, 10), liquid: ['water'] }),
  atoms: (c) => grid(Object.fromEntries([...c.left, ...c.right].map((_, i) => [i, range(1, 6)]))).map((s) => ({ k: Object.values(s) })),
  percent: (c) => grid({ pct: range(0, c.max, 5) }),
  corners: () => grid({ A: range(10, 120, 5), B: range(10, 120, 5) }).filter((s) => s.A + s.B <= 170),
  shear: () => grid({ top: range(-4, 12), h: range(1, 6) }),
  states: () => grid({ temp: range(-220, 140) }),
  tiles: () => grid({ a: range(1, 7), b: range(1, 7) }),
  parabola: (c) => grid(c.mode === 'roots' ? { r: range(-4, 6), s: range(-4, 6) } : { a: [-2, -1, -0.5, 0.5, 1, 2], p: range(-4, 6), q: range(-4, 8) }),
  ramp: () => grid({ angle: range(5, 85, 1) }),
  wave: () => grid({ f: range(1, 8), amp: range(1, 5) }),
};

test('courses, tracks and skills line up', () => {
  for (const t of Object.values(tracks)) for (const id of [...t.now, ...t.ahead]) assert.ok(byId.has(id), id);
  const used = new Set(Object.values(tracks).flatMap((t) => [...t.now, ...t.ahead]));
  for (const c of courses) {
    assert.ok(used.has(c.id), `${c.id} is on no track`);
    assert.ok(c.words?.length, `${c.id} has no Dutch terms`);
    for (const s of c.skills) assert.ok(skills[s], `${c.id}: ${s}`);
  }
  const wanted = new Set(courses.flatMap((c) => c.skills));
  for (const s of Object.keys(skills)) assert.ok(wanted.has(s), `skill ${s} unused`);
});

for (const [key, l] of lessons) test(`lesson ${key}`, () => {
  const ids = l.steps.map((s) => s.id);
  assert.equal(new Set(ids).size, ids.length, 'unique step ids');
  assert.equal(l.steps[0].t, 'hunch');
  assert.ok(l.steps.at(-1).stretch, 'ends with a stretch problem');
  for (const s of l.steps) {
    const at = `${key}#${s.id}`;
    if (isGraded(s)) assert.ok(s.why, `${at} explains`);
    if (s.t === 'choice') {
      assert.ok(s.options[s.answer], at);
      s.options.forEach((_, i) => { if (i !== s.answer) assert.ok(s.wrong[i], `${at} option ${i} feedback`); });
    }
    if (s.t === 'number') { assert.ok(isCorrect(s, s.answer)); assert.ok(s.hint, `${at} hint`); }
    if (s.t === 'task') {
      const m = models[s.w.type];
      assert.ok(!m.met(s.w, m.init(s.w)), `${at} not solved at the start`);
      const r = reach[s.w.type](s.w, m);
      assert.ok(r === true || (Array.isArray(r) && r.some((st) => m.met(s.w, st))), `${at} is solvable`);
    }
  }
});

test('practice generators give clean, correct-looking questions', () => {
  for (const [id, sk] of Object.entries(skills)) for (let i = 0; i < 3000; i++) {
    const s = sk.make(Math.random), all = `${s.text} ${s.why}`;
    assert.ok(Number.isFinite(s.answer), id);
    assert.ok(!/undefined|NaN|Infinity|\d\.\d{5}|--|\+ −|\+ -/.test(all), `${id}: ${all}`);
    assert.ok(String(s.answer).length < 9, `${id}: long answer ${s.answer} | ${all}`);
    assert.ok(isCorrect(s, parseNumber(String(s.answer).replace('.', ','))), id);
  }
});

// Recompute answers from the question text alone, independently of the generator.
test('algebra practice answers satisfy their equations', () => {
  const ev = (src, x) => Function('x', `return ${src}`)(x);
const js = (t) => t.replace(/−/g, '-').replace(/\*x\*\^2\^/g, 'Q').replace(/\*x\*/g, 'X').replace(/(\d)(?=[QX])/g, '$1*').replace(/Q/g, '(x*x)').replace(/X/g, 'x').replace(/\)\(/g, ')*(');
  for (const id of ['one-unknown', 'both-sides', 'factor', 'quadratic']) for (let i = 0; i < 500; i++) {
    const s = skills[id].make(Math.random);
    const m = s.text.match(/^Solve (.+?)\.(?: |$)/);
    if (!m) continue;
    const [l, r] = js(m[1]).split('=');
    assert.ok(Math.abs(ev(l, s.answer) - ev(r, s.answer)) < 1e-9, s.text);
  }
});

test('numbers can be typed the Dutch way', () => {
  assert.equal(parseNumber(' 2,5 '), 2.5);
  assert.equal(parseNumber('−3'), -3);
  for (const bad of ['', 'abc', '1,2,3', '3 4']) assert.ok(Number.isNaN(parseNumber(bad)), bad);
});

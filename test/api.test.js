import test, { before, after } from 'node:test';
import assert from 'node:assert/strict';
import { makeApp } from '../server/app.js';
import { makePool, migrate } from '../server/db.js';

const url = process.env.TEST_DATABASE_URL;
const opts = { skip: url ? false : 'set TEST_DATABASE_URL to an empty database' };
let pool, server, base, kid;
const jar = {};
const iso = (shift = 0) => new Date(Date.now() + shift * 86_400_000).toISOString().slice(0, 10);

async function call(who, method, path, body) {
  const r = await fetch(base + path, { method, headers: { cookie: jar[who] ?? '', ...(body && { 'content-type': 'application/json' }) }, body: body && JSON.stringify(body) });
  const set = r.headers.get('set-cookie');
  if (set) jar[who] = set.split(';')[0];
  return { status: r.status, body: await r.json() };
}
const attempt = (o) => call('kid', 'POST', `/profiles/${kid}/attempts`, { lesson: 'equations/keep-it-level', step: 'solve-1', correct: true, tryNo: 1, day: iso(), ...o });
const state = async (day = iso()) => (await call('kid', 'GET', `/profiles/${kid}/state?day=${day}`)).body;

before(async () => {
  if (!url) return;
  pool = makePool(url);
  await pool.query('DROP TABLE IF EXISTS reviews, completions, attempts, profiles');
  await migrate(pool);
  await migrate(pool); // running it again is harmless
  server = makeApp({ pool, familyCode: 'fam', parentCode: 'par', secret: 's', secure: false }).listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://localhost:${server.address().port}/api`;
});
after(async () => { server?.close(); await pool?.end(); });

test('nothing is readable without the code', opts, async () => {
  for (const p of ['/profiles', '/parent', '/profiles/1/state']) assert.equal((await call('nobody', 'GET', p)).status, 401);
  assert.equal((await call('nobody', 'POST', '/login', { code: 'wrong' })).status, 401);
  jar.forger = `hunch=${Date.now() + 1e9}.${Date.now() + 1e9}.abc`;
  assert.equal((await call('forger', 'GET', '/parent')).status, 401);
});

test('profiles', opts, async () => {
  assert.equal((await call('kid', 'POST', '/login', { code: 'fam' })).body.role, 'family');
  const p = { name: 'Test', track: 'v2', colour: 'sky' };
  const made = await call('kid', 'POST', '/profiles', p);
  assert.equal(made.status, 201);
  kid = made.body.id;
  assert.equal((await call('kid', 'POST', '/profiles', { ...p, name: 'test' })).status, 409);
  assert.equal((await call('kid', 'POST', '/profiles', { ...p, name: 'B', track: 'toString' })).status, 400);
  assert.equal((await call('kid', 'POST', `/profiles/${kid}/track`, { track: 'mh1' })).status, 200);
});

test('attempts, points and completion', opts, async () => {
  assert.equal((await attempt({ correct: false, answer: '4' })).status, 201);
  assert.equal((await attempt({ tryNo: 2 })).status, 201);
  assert.equal((await state()).points, 10);
  await attempt({ lesson: 'practice', step: 'ohm', question: 'q' });
  assert.equal((await state()).points, 12);
  await call('kid', 'POST', `/profiles/${kid}/complete`, { lesson: 'equations/keep-it-level', day: iso() });
  await call('kid', 'POST', `/profiles/${kid}/complete`, { lesson: 'equations/keep-it-level', day: iso() });
  assert.deepEqual((await state()).done, ['equations/keep-it-level']);
  for (const bad of [{ step: 'h' }, { lesson: 'nope' }, { day: '1999-01-01' }, { tryNo: 0 }, { lesson: 'practice', step: 'constructor' }]) assert.equal((await attempt(bad)).status, 400);
});

test('a missed question returns the next day, then at growing gaps', opts, async () => {
  assert.equal((await state()).due.length, 0);
  assert.equal((await state(iso(1))).due.length, 1);
  await attempt({}); // correct, but not due yet: no effect
  assert.equal((await state(iso(1))).due.length, 1);
  const due = async () => (await pool.query('SELECT box, due::text AS due FROM reviews')).rows[0];
  const makeDue = () => pool.query('UPDATE reviews SET due = $1', [iso()]);
  for (const [box, gap] of [[1, 3], [2, 7], [3, 21]]) {
    await makeDue(); await attempt({});
    assert.deepEqual(await due(), { box, due: iso(gap) });
  }
  await makeDue(); await attempt({});
  assert.equal(await due(), undefined);
});

test('parent pages and deletion need the parent code', opts, async () => {
  assert.equal((await call('kid', 'GET', '/parent')).status, 403);
  assert.equal((await call('kid', 'DELETE', `/profiles/${kid}`)).status, 403);
  await call('mum', 'POST', '/login', { code: 'par' });
  const [p] = (await call('mum', 'GET', '/parent')).body;
  assert.deepEqual(p.missed[0].answers, ['4']);
  assert.ok(p.first.find((f) => f.topic === 'practice/ohm'));
  assert.equal((await call('mum', 'DELETE', `/profiles/${kid}`)).status, 200);
  assert.equal((await pool.query('SELECT count(*)::int AS n FROM attempts')).rows[0].n, 0);
});

test('guessing codes gets blocked', opts, async () => {
  let last;
  for (let i = 0; i < 12; i++) last = await call('nobody', 'POST', '/login', { code: `x${i}` });
  assert.equal(last.status, 429);
});

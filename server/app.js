import express from 'express';
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { lessons, findStep, tracks } from '../public/content/index.js';
import { skills } from '../public/content/practice.js';

const here = (p) => fileURLToPath(new URL(p, import.meta.url));
const COLOURS = ['sun', 'sky', 'coral', 'leaf'];
const SESSION_DAYS = 90;
const PARENT_MINUTES = 30; // so a child's tablet does not stay unlocked
// A missed question comes back after 1, 3, 7 and 21 days, then retires.
const GAPS = [1, 3, 7, 21];

const same = (a, b) => {
  const h = (v) => createHash('sha256').update(String(v)).digest();
  return timingSafeEqual(h(a), h(b));
};

export function makeApp({ pool, familyCode, parentCode, secret, secure }) {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use((req, res, next) => {
    res.set({
      'Content-Security-Policy': "default-src 'self'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'X-Robots-Tag': 'noindex, nofollow',
    });
    next();
  });

  app.get('/healthz', (req, res) => res.send('ok'));
  app.use('/font', express.static(here('../node_modules/@fontsource-variable/familjen-grotesk/files'), { maxAge: '30d' }));
  app.use(express.static(here('../public'), { maxAge: 0 }));

  // ---- sign-in: one code for the family, another for the parent pages ----
  const sign = (body) => createHmac('sha256', secret).update(body).digest('base64url');
  const cookie = { httpOnly: true, sameSite: 'lax', secure, path: '/' };
  const roleOf = (req) => {
    const raw = /(?:^|;\s*)hunch=([^;]+)/.exec(req.headers.cookie ?? '')?.[1];
    if (!raw) return null;
    const [exp, parentUntil, sig] = raw.split('.');
    if (!sig || !same(sig, sign(`${exp}.${parentUntil}`)) || Number(exp) < Date.now()) return null;
    return Number(parentUntil) > Date.now() ? 'parent' : 'family';
  };

  const fails = new Map();
  const WINDOW = 15 * 60_000;
  const api = express.Router();
  api.use(express.json({ limit: '10kb' }));
  api.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    // Only JSON bodies may change anything, so another site cannot post a form here.
    if (req.method === 'POST' && !req.is('application/json')) return res.status(415).json({ error: 'Send JSON.' });
    next();
  });

  api.post('/login', (req, res) => {
    const now = Date.now();
    if (fails.size > 5000) fails.clear();
    const f = fails.get(req.ip);
    if (f && now - f.since < WINDOW && f.n >= 10) return res.status(429).json({ error: 'Too many tries. Wait 15 minutes.' });
    const code = String(req.body?.code ?? '').trim();
    const role = same(code, parentCode) ? 'parent' : same(code, familyCode) ? 'family' : null;
    if (!role) {
      fails.set(req.ip, f && now - f.since < WINDOW ? { since: f.since, n: f.n + 1 } : { since: now, n: 1 });
      return res.status(401).json({ error: 'That code is not right.' });
    }
    const exp = now + SESSION_DAYS * 86_400_000;
    const body = `${exp}.${role === 'parent' ? now + PARENT_MINUTES * 60_000 : 0}`;
    res.cookie('hunch', `${body}.${sign(body)}`, { ...cookie, maxAge: exp - now });
    res.json({ role });
  });
  api.post('/logout', (req, res) => { res.clearCookie('hunch', cookie); res.json({}); });
  api.get('/session', (req, res) => res.json({ role: roleOf(req) }));

  api.use((req, res, next) => {
    req.role = roleOf(req);
    if (!req.role) return res.status(401).json({ error: 'Sign in first.' });
    next();
  });
  const parentOnly = (req, res, next) => (req.role === 'parent' ? next() : res.status(403).json({ error: 'This needs the parent code.' }));

  // ---- profiles ----
  api.get('/profiles', async (req, res) => {
    res.json((await pool.query('SELECT id, name, track, colour FROM profiles ORDER BY id')).rows);
  });
  const profileInput = (b) => {
    const name = String(b?.name ?? '').trim();
    if (!name || name.length > 20 || !Object.hasOwn(tracks, b.track) || !COLOURS.includes(b.colour)) return null;
    return [name, b.track, b.colour];
  };
  api.post('/profiles', async (req, res) => {
    const input = profileInput(req.body);
    if (!input) return res.status(400).json({ error: 'Choose a name (up to 20 letters), a level and a colour.' });
    const { rows: [{ n }] } = await pool.query('SELECT count(*)::int AS n FROM profiles');
    if (n >= 12) return res.status(400).json({ error: 'There is room for 12 profiles.' });
    try {
      res.status(201).json((await pool.query('INSERT INTO profiles (name, track, colour) VALUES ($1,$2,$3) RETURNING id, name, track, colour', input)).rows[0]);
    } catch (e) {
      if (e.code === '23505') return res.status(409).json({ error: 'That name is taken.' });
      throw e;
    }
  });

  api.param('id', async (req, res, next, id) => {
    if (!/^\d{1,9}$/.test(id)) return res.status(404).json({ error: 'No such profile.' });
    const { rows } = await pool.query('SELECT id, name, track, colour FROM profiles WHERE id = $1', [id]);
    if (!rows[0]) return res.status(404).json({ error: 'No such profile.' });
    req.profile = rows[0];
    next();
  });
  api.post('/profiles/:id/track', async (req, res) => {
    if (!Object.hasOwn(tracks, req.body?.track ?? '')) return res.status(400).json({ error: 'Unknown level.' });
    await pool.query('UPDATE profiles SET track = $2 WHERE id = $1', [req.profile.id, req.body.track]);
    res.json({});
  });
  api.delete('/profiles/:id', parentOnly, async (req, res) => {
    await pool.query('DELETE FROM profiles WHERE id = $1', [req.profile.id]);
    res.json({});
  });

  // ---- learning ----
  // The client sends its own calendar day. Any time zone is within a day of UTC.
  const goodDay = (d) => /^\d{4}-\d\d-\d\d$/.test(d ?? '') && Math.abs(Date.parse(d) - Date.now()) < 2 * 86_400_000;

  api.get('/profiles/:id/state', async (req, res) => {
    if (!goodDay(req.query.day)) return res.status(400).json({ error: 'Bad date.' });
    const id = req.profile.id;
    const [done, points, days, due] = await Promise.all([
      pool.query('SELECT lesson FROM completions WHERE profile_id = $1', [id]),
      // 10 per lesson question solved, 5 more if ever solved on the first try, 2 per practice question.
      pool.query(`SELECT coalesce(sum(p), 0)::int AS points FROM (
          SELECT 10 + 5 * max((try_no = 1)::int) AS p FROM attempts
          WHERE profile_id = $1 AND correct AND lesson <> 'practice' GROUP BY lesson, step
          UNION ALL
          SELECT 2 FROM attempts WHERE profile_id = $1 AND correct AND lesson = 'practice') t`, [id]),
      pool.query(`SELECT DISTINCT day::text AS day FROM attempts WHERE profile_id = $1 AND day > $2::date - 7 ORDER BY 1`, [id, req.query.day]),
      pool.query('SELECT lesson, step FROM reviews WHERE profile_id = $1 AND due <= $2 ORDER BY due, lesson, step', [id, req.query.day]),
    ]);
    res.json({
      profile: req.profile,
      done: done.rows.map((r) => r.lesson),
      points: points.rows[0].points,
      days: days.rows.map((r) => r.day),
      // A question may have been removed from the lessons since it was missed.
      due: due.rows.filter((r) => findStep(r.lesson, r.step)),
    });
  });

  api.post('/profiles/:id/attempts', async (req, res) => {
    const { lesson, step, correct, tryNo, answer, question, day } = req.body ?? {};
    const practice = lesson === 'practice';
    const known = practice ? Object.hasOwn(skills, step ?? '') : !!findStep(lesson, step);
    if (!known || typeof correct !== 'boolean' || !Number.isInteger(tryNo) || tryNo < 1 || tryNo > 99 || !goodDay(day)) {
      return res.status(400).json({ error: 'Bad attempt.' });
    }
    const id = req.profile.id;
    const text = (v) => (v === undefined || v === null ? null : String(v).slice(0, 300));
    await pool.query(
      'INSERT INTO attempts (profile_id, lesson, step, try_no, correct, answer, question, day) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
      [id, lesson, step, tryNo, correct, text(answer), practice ? text(question) : null, day],
    );
    if (!practice && tryNo === 1) {
      if (!correct) {
        await pool.query(`INSERT INTO reviews VALUES ($1,$2,$3,0,$4::date + 1)
          ON CONFLICT (profile_id, lesson, step) DO UPDATE SET box = 0, due = excluded.due`, [id, lesson, step, day]);
      } else {
        await pool.query(`UPDATE reviews SET box = box + 1, due = $4::date + ($5::int[])[box + 2]
          WHERE profile_id = $1 AND lesson = $2 AND step = $3 AND due <= $4 AND box < $6`, [id, lesson, step, day, GAPS, GAPS.length - 1])
          .then((r) => r.rowCount || pool.query('DELETE FROM reviews WHERE profile_id = $1 AND lesson = $2 AND step = $3 AND due <= $4', [id, lesson, step, day]));
      }
    }
    res.status(201).json({});
  });

  api.post('/profiles/:id/complete', async (req, res) => {
    const { lesson, day } = req.body ?? {};
    if (!lessons.has(lesson) || !goodDay(day)) return res.status(400).json({ error: 'Unknown lesson.' });
    await pool.query('INSERT INTO completions VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [req.profile.id, lesson, day]);
    res.status(201).json({});
  });

  // ---- parent overview ----
  api.get('/parent', parentOnly, async (req, res) => {
    const [profiles, done, first, missed, days] = await Promise.all([
      pool.query('SELECT id, name, track, colour FROM profiles ORDER BY id'),
      pool.query('SELECT profile_id, lesson, day::text AS day FROM completions ORDER BY day'),
      pool.query(`SELECT profile_id, CASE WHEN lesson = 'practice' THEN 'practice/' || step ELSE split_part(lesson, '/', 1) END AS topic,
          count(*)::int AS n, count(*) FILTER (WHERE correct)::int AS right
        FROM attempts WHERE try_no = 1 GROUP BY 1, 2`),
      pool.query(`SELECT profile_id, lesson, step, count(*)::int AS misses, max(at) AS last,
          (array_agg(answer ORDER BY at DESC))[1:3] AS answers
        FROM attempts WHERE NOT correct AND lesson <> 'practice' GROUP BY 1, 2, 3 ORDER BY misses DESC, last DESC`),
      pool.query('SELECT profile_id, day::text AS day, count(*)::int AS n FROM attempts WHERE day > current_date - 28 GROUP BY 1, 2'),
    ]);
    const of = (r, id) => r.rows.filter((x) => x.profile_id === id);
    res.json(profiles.rows.map((p) => ({
      ...p, done: of(done, p.id), first: of(first, p.id),
      missed: of(missed, p.id).filter((m) => findStep(m.lesson, m.step)).slice(0, 8), days: of(days, p.id),
    })));
  });

  api.use((req, res) => res.status(404).json({ error: 'Not found.' }));
  app.use('/api', api);
  app.use((err, req, res, next) => {
    if (err.status >= 400 && err.status < 500) return res.status(err.status).json({ error: 'Bad request.' });
    console.error(err);
    if (res.headersSent) return next(err);
    res.status(500).json({ error: 'Something went wrong on the server.' });
  });
  return app;
}

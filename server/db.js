import pg from 'pg';

export function makePool(url) {
  const pool = new pg.Pool({ connectionString: url, max: 5, idleTimeoutMillis: 30_000 });
  // Serverless Postgres drops idle connections. Without a listener that would crash the process.
  pool.on('error', (e) => console.error('idle database connection lost:', e.message));
  return pool;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS profiles (
  id serial PRIMARY KEY,
  name text NOT NULL,
  track text NOT NULL,
  colour text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX IF NOT EXISTS profiles_name ON profiles (lower(name));
CREATE TABLE IF NOT EXISTS attempts (
  id bigserial PRIMARY KEY,
  profile_id int NOT NULL REFERENCES profiles ON DELETE CASCADE,
  lesson text NOT NULL,          -- "course/lesson", or "practice"
  step text NOT NULL,            -- step id, or the practice skill
  try_no int NOT NULL,
  correct boolean NOT NULL,
  answer text,
  question text,                 -- practice only: the generated question
  day date NOT NULL,             -- the learner's own calendar day
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS attempts_profile ON attempts (profile_id, lesson, step);
CREATE TABLE IF NOT EXISTS completions (
  profile_id int NOT NULL REFERENCES profiles ON DELETE CASCADE,
  lesson text NOT NULL,
  day date NOT NULL,
  PRIMARY KEY (profile_id, lesson)
);
CREATE TABLE IF NOT EXISTS reviews (
  profile_id int NOT NULL REFERENCES profiles ON DELETE CASCADE,
  lesson text NOT NULL,
  step text NOT NULL,
  box int NOT NULL,
  due date NOT NULL,
  PRIMARY KEY (profile_id, lesson, step)
);`;

export async function migrate(pool, tries = 5) {
  for (let i = 1; ; i++) {
    try { return await pool.query(SCHEMA); } catch (e) {
      if (i >= tries) throw e;
      console.error(`database not ready (${e.message}), retrying`);
      await new Promise((r) => setTimeout(r, 1000 * i));
    }
  }
}

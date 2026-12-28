import { makeApp } from './app.js';
import { makePool, migrate } from './db.js';

const env = process.env;
const production = env.NODE_ENV === 'production';
const need = (name, fallback) => {
  if (env[name]) return env[name];
  if (production || fallback === undefined) {
    console.error(`Set the ${name} environment variable. See README.md.`);
    process.exit(1);
  }
  return fallback;
};

const config = {
  familyCode: need('FAMILY_CODE', 'family'),
  parentCode: need('PARENT_CODE', 'parent'),
  secret: need('SESSION_SECRET', 'only-for-development'),
  secure: production,
};
if (config.familyCode === config.parentCode) {
  console.error('FAMILY_CODE and PARENT_CODE must be different.');
  process.exit(1);
}
const pool = makePool(need('DATABASE_URL'));
await migrate(pool);
const port = Number(env.PORT) || 3000;
const server = makeApp({ pool, ...config }).listen(port, () => console.log(`Hunch is running on port ${port}`));
process.on('SIGTERM', () => server.close(() => pool.end().then(() => process.exit(0))));

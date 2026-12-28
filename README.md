# Hunch

Interactive maths and science practice for a family. Every lesson starts with a prediction, lets you test it on something you can move, explains the result, and ends with a harder stretch problem.

- 17 courses, 34 lessons, 18 kinds of interactive, and 30 endless practice sets
- Two levels: *brugklas mavo/havo* and *2 vwo*, each with this year's topics and a run-up to the next
- Dutch school terms beside every course; decimal commas are accepted
- Missed questions come back after 1, 3, 7 and 21 days
- A parent overview: first-try results per topic, and the questions that cause trouble
- No trackers, adverts or outside requests. It stores a nickname and answers, nothing else.

## Put it online (free)

1. Create a project at [neon.com](https://neon.com) in a European region and copy its connection string.
   Render's own free Postgres also works, but it expires 30 days after creation, along with all progress.
2. Open `https://render.com/deploy?repo=<this repository's URL>`.
3. Fill in `DATABASE_URL`, a `FAMILY_CODE` and a different `PARENT_CODE`. The site is public, so choose codes that are hard to guess.

Tables are created on first start. On Render's free plan the site sleeps after 15 minutes without visitors, and then takes about a minute to wake.

## Run it locally

```bash
npm install
DATABASE_URL=postgres://localhost/hunch npm run dev
```

Open http://localhost:3000. Without further settings the codes are `family` and `parent`.

```bash
TEST_DATABASE_URL=postgres://localhost/hunch_test npm test
```

The test database is wiped on each run. Without `TEST_DATABASE_URL`, only the content tests run.

## Change the content

| What | Where |
|---|---|
| Which courses each level sees, and in what order | `tracks` in `public/content/index.js` |
| Lessons | `public/content/{year1,maths,vwo,science}.js` |
| Stretch problems for shared lessons | `public/content/stretch.js` |
| Practice generators | `public/content/practice.js` |
| Dutch terms | `words` in `public/content/index.js` |

The tests check that every interactive can be solved, that none starts out solved, and that each wrong option has its own feedback. Do not rename lesson or step ids once in use: saved progress refers to them.

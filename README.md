# Logbook

A personal logbook that runs the day: training, skincare, study and work prep,
with points, levels and streaks. Built around the "Lean & Strong 2027" plan.

## Running it

```bash
npm install
npm run dev          # http://localhost:5173
```

Without Supabase keys it keeps everything in this browser. With them it asks
you to sign in and saves to your account.

| Command | What it does |
|---|---|
| `npm run dev` | Local dev server |
| `npm run build` | Type-check and production build to `dist/` (Netlify deploys this) |
| `npm run build:preview` | One self-contained `dist-preview/index.html` |

## Database

Run these in the Supabase SQL editor, in order:

1. `supabase/migrations/0001_init.sql`
2. `supabase/migrations/0002_lean_strong.sql` (**run this before deploying this version**)

Then set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` in `.env` and in
Netlify's environment variables, and add the site's URL to Supabase's allowed
redirect URLs.

An account on the old routine is moved to the new one the first time it signs
in. Old habits, formats and unused projects are archived, not deleted.

## How it works

- **The day ends at 04:00** (Settings), so a midnight session counts for the
  evening it follows. Read `TODAY` and `entryDay()` from `data/derive.ts`.
- **Training** comes from `data/plan.ts`. `sessionFor(date)` returns the session
  with that week's sets, reps, incline and rounds. Part 2 follows on its own.
- **Drawings and form cues** are in `data/exercises.json`.
- **Points, levels and streaks** are worked out in `data/points.ts` from ticks
  and logs. They are never stored.
- **Savings** (`data/savings.ts`): each of the 200 boxes and each goal payment is its
  own row in `settings`, so devices never overwrite each other.
- **Streak:** a day holds when all but one of its essentials are done. Every 7
  days held earns a rest token (two at most), which covers one missed day.

```
src/
  data/       dates, plan, exercises, tracker (boxes), points, defaults, derive
  lib/        db (Supabase), local (this browser), io (backups), sample, stats
  components/ Figure, Guided, Tracker, MonthSheet, CaptureSheet, Entries…
  pages/      Today, Train, Skin, Progress, Tracker, Calendar, Review…
  state.tsx   App state and every change that can be made to it
```

## Later

- Reminders while the app is closed (needs Web Push and a small server).
- Logging while offline when signed in.

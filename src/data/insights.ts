import { addDays, dayKey, mondayOf, parseDay, weekday } from './dates';
import { exercises, shortName } from './exercises';
import { exOfKey } from './plan';
import { bests, setsDone } from './points';
import { dayScore, habits, isScheduled, tickKey, type DailyMeta, type Habit, type Ticks } from './tracker';
import type { CheckIn, Entry, Workout } from './types';

/** Everything the Stats page shows, worked out from the record. */
export interface Source {
  ticks: Ticks;
  workouts: Workout[];
  entries: Entry[];
  daily: DailyMeta;
  checkins: CheckIn[];
  byDay: Record<string, number>;
  dayOf: (iso: string) => Date;
  today: Date;
}
export interface DayRow {
  date: Date;
  key: string;
  points: number;
  done: number;
  due: number;
  sets: number;
  trainMin: number;
  studyMin: number;
  sleep?: number;
  mood?: number;
  steps?: number;
  walk?: number;
  weight?: number;
}

/** The first day with anything recorded. */
export function firstDay(s: Source): Date | undefined {
  const keys = [
    ...Object.keys(s.ticks).map((k) => k.slice(0, 10)),
    ...s.workouts.map((w) => w.day),
    ...s.entries.map((e) => dayKey(s.dayOf(e.at))),
    ...Object.keys(s.daily).filter((k) => Object.values(s.daily[k]).some((v) => v !== undefined)),
    ...s.checkins.map((c) => c.day),
  ].sort();
  return keys[0] ? parseDay(keys[0]) : undefined;
}

export function dayRows(s: Source, from: Date, to: Date): DayRow[] {
  const study = new Map<string, number>();
  s.entries.forEach((e) => {
    const k = dayKey(s.dayOf(e.at));
    study.set(k, (study.get(k) ?? 0) + e.durationMin);
  });
  const train = new Map<string, { sets: number; min: number }>();
  s.workouts.forEach((w) => {
    const t = train.get(w.day) ?? { sets: 0, min: 0 };
    train.set(w.day, { sets: t.sets + setsDone(w), min: t.min + w.durationMin });
  });
  const out: DayRow[] = [];
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const key = dayKey(d);
    const score = dayScore(d, s.ticks);
    out.push({
      date: d,
      key,
      points: s.byDay[key] ?? 0,
      done: score.done,
      // Today's open boxes aren't missed yet.
      due: +d === +s.today ? score.done : score.due,
      sets: train.get(key)?.sets ?? 0,
      trainMin: train.get(key)?.min ?? 0,
      studyMin: study.get(key) ?? 0,
      ...s.daily[key],
    });
  }
  return out;
}

export const sum = (l: number[]) => l.reduce((a, b) => a + b, 0);
export const mean = (l: number[]) => (l.length ? sum(l) / l.length : undefined);
export const rate = (rows: DayRow[]) => {
  const due = sum(rows.map((r) => r.due));
  return due ? (sum(rows.map((r) => r.done)) / due) * 100 : undefined;
};

/** Group days into bars: one a day up to a month, one a week beyond that. */
export function buckets(rows: DayRow[]): { label: string; long: string; rows: DayRow[] }[] {
  const f = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleDateString('en-GB', o);
  if (rows.length <= 31)
    return rows.map((r) => ({
      label: rows.length <= 7 ? f(r.date, { weekday: 'short' }) : f(r.date, { day: 'numeric', month: 'short' }),
      long: f(r.date, { weekday: 'short', day: 'numeric', month: 'short' }),
      rows: [r],
    }));
  const by = new Map<string, DayRow[]>();
  rows.forEach((r) => {
    const k = dayKey(mondayOf(r.date));
    by.set(k, [...(by.get(k) ?? []), r]);
  });
  return [...by.entries()].map(([k, l]) => ({ label: f(parseDay(k), { day: 'numeric', month: 'short' }), long: `Week of ${f(parseDay(k), { day: 'numeric', month: 'short' })}`, rows: l }));
}

/* ---------- boxes ---------- */
export interface HabitStat {
  habit: Habit;
  done: number;
  due: number;
  pct?: number;
  streak: number;
  best: number;
  last?: string;
}
export function habitStats(ticks: Ticks, rows: DayRow[], first: Date, today: Date): HabitStat[] {
  return habits.map((habit) => {
    let done = 0;
    let due = 0;
    rows.forEach((r) => {
      if (!isScheduled(habit, r.date)) return;
      const on = !!ticks[tickKey(r.date, habit.id)];
      if (on) done++;
      if (on || +r.date !== +today) due++;
    });
    // Streaks always use the whole record, whatever period is shown.
    let run = 0;
    let best = 0;
    let last: string | undefined;
    for (let d = first; d <= today; d = addDays(d, 1)) {
      if (ticks[tickKey(d, habit.id)]) {
        run++;
        best = Math.max(best, run);
        last = dayKey(d);
      } else if (isScheduled(habit, d) && +d !== +today) run = 0;
    }
    return { habit, done, due, pct: due ? (done / due) * 100 : undefined, streak: run, best, last };
  });
}
export function weekdays(rows: DayRow[]) {
  return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((label, i) => {
    const l = rows.filter((r) => weekday(r.date) === i && r.due);
    return { label, value: rate(l), days: l.length };
  });
}

/* ---------- training ---------- */
const AREAS: [string, string[]][] = [
  ['Push', ['pushup', 'incline-pushup', 'pike-pushup', 'deep-pushup', 'planche-lean', 'pseudo-planche', 'triceps', 'handstand']],
  ['Pull', ['pullup', 'negative', 'band-row', 'face-pull', 'front-lever', 'lsit-pullup', 'scap-pull']],
  ['Legs', ['squat', 'glute-bridge', 'sl-bridge', 'lunge', 'split-squat', 'pistol', 'ham-curl', 'calf-raise', 'jump-squat']],
  ['Core', ['tuck-lsit', 'dead-bug', 'plank', 'side-plank', 'reverse-crunch', 'bird-dog', 'hollow', 'ab-wheel', 'vacuum', 'knee-raise', 'v-up', 'pike-lift', 'shoulder-taps', 'mountain-climber']],
  ['Cardio', ['incline-walk', 'walk-jog', 'tethered-swim', 'tread-water', 'wall-kicks', 'water-run', 'skipping', 'burpee']],
  ['Mobility', ['arm-circles', 'cat-cow', 'wrists', 'front-split', 'pancake', 'bridge']],
];
const areaOf = (ex: string) => AREAS.find(([, l]) => l.includes(ex))?.[0] ?? 'Mobility';

export interface ExerciseStat {
  id: string;
  name: string;
  unit: 'reps' | 's' | 'min';
  sessions: number;
  sets: number;
  total: number;
  best: number;
  first: number;
  last: number;
  lastDay: string;
}
export function training(workouts: Workout[], from: string, to: string) {
  const list = workouts.filter((w) => w.day >= from && w.day <= to && setsDone(w)).sort((a, b) => a.day.localeCompare(b.day));
  const area = new Map(AREAS.map(([a]) => [a, 0]));
  const ex = new Map<string, ExerciseStat>();
  let reps = 0;
  let held = 0;
  let walk = 0;
  list.forEach((w) =>
    Object.entries(w.sets).forEach(([k, l]) => {
      const vals = l.done.filter((v): v is number => v !== null && v !== undefined);
      if (!vals.length) return;
      const id = exOfKey(k);
      area.set(areaOf(id), area.get(areaOf(id))! + vals.length);
      const total = sum(vals);
      if (l.unit === 'reps') reps += total;
      if (l.unit === 's') held += total;
      if (l.unit === 'min' && (id === 'incline-walk' || id === 'walk-jog')) walk += total;
      if (k.startsWith('warm:') || !exercises[id]) return;
      const top = Math.max(...vals);
      const e = ex.get(`${id}|${l.unit}`);
      if (e) Object.assign(e, { sessions: e.sessions + 1, sets: e.sets + vals.length, total: e.total + total, best: Math.max(e.best, top), last: top, lastDay: w.day });
      else ex.set(`${id}|${l.unit}`, { id, name: shortName(id), unit: l.unit, sessions: 1, sets: vals.length, total, best: top, first: top, last: top, lastDay: w.day });
    }),
  );
  return {
    sessions: list,
    reps,
    held,
    walk,
    effort: mean(list.map((w) => w.effort).filter((e): e is number => !!e)),
    areas: [...area.entries()].map(([label, value]) => ({ label, value })),
    exercises: [...ex.values()].sort((a, b) => b.sets - a.sets),
    newBests: bests(workouts).filter((b) => !b.first && b.day >= from && b.day <= to).length,
  };
}

/* ---------- patterns ---------- */
export interface Pattern {
  a: string;
  b: string;
  av: number;
  bv: number;
  an: number;
  bn: number;
  what: string;
}
/** Compare two kinds of day. Needs at least 5 of each, or it says nothing. */
export function patterns(rows: DayRow[], ticks: Ticks): Pattern[] {
  const MIN = 5;
  const full = rows.filter((r) => r.due);
  const out: Pattern[] = [];
  const compare = (what: string, a: string, b: string, test: (r: DayRow) => boolean | undefined, score: (l: DayRow[]) => number | undefined) => {
    const A = full.filter((r) => test(r) === true);
    const B = full.filter((r) => test(r) === false);
    const av = score(A);
    const bv = score(B);
    if (A.length >= MIN && B.length >= MIN && av !== undefined && bv !== undefined) out.push({ what, a, b, av, bv, an: A.length, bn: B.length });
  };
  const ticked = (key: string) => (r: DayRow) => {
    const h = habits.find((x) => x.key === key);
    return h && isScheduled(h, r.date) ? !!ticks[tickKey(r.date, h.id)] : undefined;
  };
  const share = (key: string) => (l: DayRow[]) => {
    const v = l.map(ticked(key)).filter((x) => x !== undefined);
    return v.length >= MIN ? (v.filter(Boolean).length / v.length) * 100 : undefined;
  };
  compare('Boxes ticked', 'After 7+ hours of sleep', 'After less sleep', (r) => (r.sleep ? r.sleep >= 7 : undefined), rate);
  compare('CPTS study done', 'On days you trained', 'On days you didn’t', ticked('session'), share('study'));
  compare('Boxes ticked', 'When in bed by 02:00', 'When up later', ticked('bed'), rate);
  compare('Training done', 'On mood 4–5 days', 'On mood 1–3 days', (r) => (r.mood ? r.mood >= 4 : undefined), share('session'));
  return out;
}

/* ---------- export ---------- */
export function toCsv(rows: DayRow[], ticks: Ticks, workouts: Workout[]): string {
  const q = (v: unknown) => {
    const s = v === undefined || v === null ? '' : String(v);
    // Stop spreadsheets reading typed text as a formula.
    const safe = typeof v === 'string' && /^[=+\-@]/.test(s) ? `'${s}` : s;
    return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
  };
  const head = ['date', 'points', 'boxes_done', 'boxes_planned', 'session', 'effort', 'training_min', 'sets', 'study_work_min', 'sleep_h', 'mood', 'steps', 'daytime_treadmill_min', 'weight_kg', ...habits.map((h) => h.label)];
  const body = rows.map((r) => {
    const w = workouts.find((x) => x.day === r.key && setsDone(x));
    return [r.key, r.points, r.done, dayScore(r.date, ticks).due, w?.title, w?.effort, r.trainMin, r.sets, r.studyMin, r.sleep, r.mood, r.steps, r.walk, r.weight, ...habits.map((h) => (ticks[tickKey(r.date, h.id)] ? 1 : isScheduled(h, r.date) ? 0 : ''))];
  });
  return [head, ...body].map((l) => l.map(q).join(',')).join('\n');
}

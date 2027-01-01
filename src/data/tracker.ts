import type { Entry, Workout } from './types';
import { addDays, dayKey, mondayOf, parseDay, startOfDay, weekday } from './dates';
import { CHORES, config, planWeek, sessionFor, skinNight, stepsTarget } from './plan';

export { addDays, mondayOf, weekday };

/**
 * The daily boxes. Three essentials carry most of the points; the rest are
 * quick taps. Days a habit isn't scheduled are never counted as missed.
 */
export type HabitGroup = 'body' | 'skin' | 'study' | 'life';
export type CoreHabit = 'training' | 'skin' | 'study';

export interface Habit {
  id: string;
  /** Stable name for built-in habits; your own habits have none. */
  key?: string;
  group: HabitGroup;
  label: string;
  detail?: string;
  section?: string;
  /** 0 = Monday … 6 = Sunday. */
  days: number[];
  /** Marks an essential: it feeds the streak. */
  counts?: CoreHabit;
  /** Entry formats that tick this box automatically. */
  autoFrom?: string[];
  /** Shown, but not part of the day's score. */
  noScore?: boolean;
  points?: number;
  /** First day it applies, so older days aren't marked as missed. */
  since?: string;
}

const ALL = [0, 1, 2, 3, 4, 5, 6];

/** The seven boxes from the plan's 28-day tracker: 7 a day, 49 a week. */
export const PLAN_KEYS = ['session', 'steps', 'protein', 'water', 'nojunk', 'vacuum', 'bed'];

type Seed = Omit<Habit, 'id'>;
export const defaultHabits: Seed[] = [
  { key: 'session', group: 'body', label: 'Training session', detail: 'Tonight’s session from the plan', days: ALL, counts: 'training', points: 30 },
  { key: 'steps', group: 'body', label: 'Steps', detail: 'Treadmill walks count', days: ALL, points: 10 },
  { key: 'daywalk', group: 'body', label: 'Daytime treadmill', detail: '20 min easy walk or slow jog', days: [0, 1, 2, 3, 4, 5], points: 15 },
  { key: 'protein', group: 'body', label: 'Protein × 3', detail: 'A palm or two at 3–4 meals', days: ALL, points: 10 },
  { key: 'water', group: 'body', label: 'Water, 2.5–3 L', detail: 'Slow down after 22:00', days: ALL, points: 10 },
  { key: 'nojunk', group: 'body', label: 'No junk or fizzy drinks', detail: 'One relaxed meal a week is fine', days: ALL, points: 10 },
  { key: 'vacuum', group: 'body', label: 'Stomach vacuums', detail: '5 holds × 15–20 s, about 3 minutes', days: ALL, points: 10 },
  { key: 'bed', group: 'body', label: 'In bed by 02:00', detail: '8 hours, up at 10:00 every day', days: ALL, points: 10 },

  { key: 'skin-pm', group: 'skin', label: 'Night skincare', detail: 'Tonight’s steps', days: ALL, counts: 'skin', points: 30 },
  { key: 'skin-am', group: 'skin', label: 'Morning skincare', detail: 'Cleanse, vitamin C, lotion, sunscreen', days: ALL, points: 10 },
  { key: 'chore', group: 'skin', label: 'Skin chore', detail: 'One small thing a day', days: ALL, points: 5 },

  { key: 'study', group: 'study', label: 'CPTS study', detail: 'One focused block', days: ALL, counts: 'study', autoFrom: ['study-session', 'lab-attempt'], points: 30 },
  { key: 'lab', group: 'study', label: 'Lab: root one box', detail: '2–3 hours, HTB or Proving Grounds', days: [5], autoFrom: ['lab-attempt'], points: 40 },
  { key: 'writeup', group: 'study', label: 'Write up the box', detail: 'In your own words', days: [5], points: 20 },
  { key: 'revisit', group: 'study', label: 'Revisit one stuck concept', detail: 'The thing that tripped you up this week', days: [6], points: 20 },
  { key: 'work', group: 'study', label: 'Work prep', detail: 'Product study, demo practice or pentest prep', days: [0, 2, 4], autoFrom: ['work-prep'], points: 20 },
  { key: 'reading', group: 'study', label: 'Read 5+ pages', detail: 'A book, not a screen', days: ALL, autoFrom: ['reading'], points: 10 },
  { key: 'duolingo', group: 'study', label: 'Duolingo', detail: 'One lesson keeps the streak', days: ALL, points: 10 },
  { key: 'tryhackme', group: 'study', label: 'TryHackMe', detail: 'Answer one question to keep the streak', days: ALL, points: 10 },
];

export let habits: Habit[] = [];
export function setHabits(next: Habit[]): void {
  habits = next;
}

export const groupLabels: Record<HabitGroup, { name: string; color: number }> = {
  body: { name: 'Body', color: 2 },
  skin: { name: 'Skin', color: 3 },
  study: { name: 'Study and work', color: 1 },
  life: { name: 'Life', color: 4 },
};
export const groupOrder: HabitGroup[] = ['body', 'skin', 'study', 'life'];

export const coreLabels: Record<CoreHabit, { name: string; rule: string }> = {
  training: { name: 'Training', rule: 'Tonight’s session, or a recovery walk on Sunday' },
  study: { name: 'Study', rule: 'A CPTS block every day. Logging a lab counts too' },
  skin: { name: 'Night skincare', rule: 'Every night, including Calm night' },
};
export const cores: CoreHabit[] = ['training', 'study', 'skin'];

/** The label under a habit, filled in for the day (tonight's session, steps target…). */
export function habitDetail(h: Habit, date: Date): string | undefined {
  switch (h.key) {
    case 'session':
      return sessionFor(date).title;
    case 'steps': {
      const t = stepsTarget(date);
      return t ? `${t.toLocaleString('en-ZA').replace(/\u00a0/g, ' ')} today` : h.detail;
    }
    case 'skin-pm':
      return skinNight(date).title;
    case 'chore':
      return CHORES[weekday(date)];
    default:
      return h.detail;
  }
}

export const tickKey = (date: Date, habitId: string) => `${dayKey(date)}|${habitId}`;

export function isScheduled(h: Habit, date: Date): boolean {
  if (!h.days.includes(weekday(date))) return false;
  const k = dayKey(date);
  // The plan's own boxes run from the day you began, or the plan's start date if that is earlier.
  if (h.key && PLAN_KEYS.includes(h.key)) return k >= (h.since && h.since < config.start ? h.since : config.start) && !(h.key === 'session' && sessionFor(date).kind === 'rest');
  return !h.since || k >= h.since;
}

/** Ticks keyed by "YYYY-MM-DD|habitId". Value says how it was ticked. */
export type Ticks = Record<string, 'hand' | 'entry'>;

/** Ticks implied by logged entries and finished workouts. */
export function impliedTicks(entries: Entry[], workouts: Workout[], daily: DailyMeta, dayOf: (iso: string) => Date): Ticks {
  const out: Ticks = {};
  entries.forEach((e) => {
    const d = dayOf(e.at);
    const key = e.formatKey ?? e.formatId;
    habits.filter((h) => h.autoFrom?.includes(key) && isScheduled(h, d)).forEach((h) => (out[tickKey(d, h.id)] = 'entry'));
    // A lab entry with a write-up link also ticks the write-up.
    if (key === 'lab-attempt' && e.values.writeup) {
      const w = habits.find((h) => h.key === 'writeup');
      if (w && isScheduled(w, d)) out[tickKey(d, w.id)] = 'entry';
    }
  });
  // 20 minutes on the treadmill ticks the daytime box.
  const dw = habits.find((h) => h.key === 'daywalk');
  if (dw) Object.entries(daily).forEach(([k, m]) => (m.walk ?? 0) >= 20 && isScheduled(dw, parseDay(k)) && (out[`${k}|${dw.id}`] = 'entry'));
  // Steps at or over the day's target tick the steps box.
  const st = habits.find((h) => h.key === 'steps');
  if (st)
    Object.entries(daily).forEach(([k, m]) => {
      const d = parseDay(k);
      if (m.steps && m.steps >= stepsTarget(d) && isScheduled(st, d)) out[`${k}|${st.id}`] = 'entry';
    });
  const s = habits.find((h) => h.key === 'session');
  if (s) workouts.filter((w) => w.finishedAt).forEach((w) => (out[`${w.day}|${s.id}`] = 'entry'));
  return out;
}

export const scored = (h: Habit) => !h.noScore;
export const pointsOf = (h: Habit) => h.points ?? 10;

export function dueOn(date: Date): Habit[] {
  return habits.filter((h) => isScheduled(h, date));
}

/** Whether a core habit was held on a given day. */
export function coreHeld(core: CoreHabit, date: Date, ticks: Ticks): boolean {
  return habits.some((h) => h.counts === core && !!ticks[tickKey(date, h.id)]);
}
export function corePlanned(core: CoreHabit, date: Date): boolean {
  return habits.some((h) => h.counts === core && isScheduled(h, date));
}

/** Monday-start weeks covering the month that contains `d` (4 to 6 of them). */
export function monthWeeks(d: Date): Date[][] {
  const start = mondayOf(new Date(d.getFullYear(), d.getMonth(), 1));
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0);
  const out: Date[][] = [];
  for (let m = start; m <= last; m = addDays(m, 7)) out.push(Array.from({ length: 7 }, (_, i) => addDays(m, i)));
  return out;
}

export function dayScore(date: Date, ticks: Ticks): { done: number; due: number } {
  const due = dueOn(date).filter(scored);
  return { due: due.length, done: due.filter((h) => ticks[tickKey(date, h.id)]).length };
}

/** The plan's weekly score out of 49. */
export function planScore(monday: Date, ticks: Ticks): { done: number; due: number } {
  const plan = habits.filter((h) => h.key && PLAN_KEYS.includes(h.key));
  let done = 0;
  let due = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDays(monday, i);
    plan.forEach((h) => {
      if (!isScheduled(h, d)) return;
      due++;
      if (ticks[tickKey(d, h.id)]) done++;
    });
  }
  return { done, due };
}
export const planDayScore = (d: Date, ticks: Ticks) => {
  const plan = habits.filter((h) => h.key && PLAN_KEYS.includes(h.key) && isScheduled(h, d));
  return { due: plan.length, done: plan.filter((h) => ticks[tickKey(d, h.id)]).length };
};
export { planWeek };

export function daysInMonth(d: Date): Date[] {
  const n = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  return Array.from({ length: n }, (_, i) => new Date(d.getFullYear(), d.getMonth(), i + 1));
}

/** Mood (1–5), hours of sleep, morning weight, steps and treadmill minutes, one per day. */
export interface DayMeta {
  mood?: number;
  sleep?: number;
  weight?: number;
  steps?: number;
  /** Daytime treadmill minutes, on top of the night session. */
  walk?: number;
}
export type DailyMeta = Record<string, DayMeta>;

/** Boxes that follow a streak kept in another app. */
export const APP_STREAKS = ['duolingo', 'tryhackme'];

/**
 * Current and best run for one box. `before` is a streak you already had when
 * the box began; it counts until the first missed day.
 */
export function habitRun(h: Habit, ticks: Ticks, first: Date, today: Date, before = 0) {
  const since = h.since ? parseDay(h.since) : first;
  let run = before;
  let best = before;
  let last: string | undefined;
  for (let d = since < first ? since : first; d <= today; d = addDays(d, 1)) {
    if (ticks[tickKey(d, h.id)]) {
      run++;
      best = Math.max(best, run);
      last = dayKey(d);
    } else if (isScheduled(h, d) && +d !== +today) run = 0;
  }
  return { run, best, last };
}

/** First day with any tick, or undefined. */
export function firstTick(ticks: Ticks): string | undefined {
  let min: string | undefined;
  for (const k in ticks) {
    const d = k.slice(0, 10);
    if (!min || d < min) min = d;
  }
  return min;
}
export { startOfDay };

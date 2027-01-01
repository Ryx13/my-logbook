import { addDays, dayKey, parseDay } from './dates';
import type { CheckIn, Review, Workout } from './types';
import { exOfKey } from './plan';
import { quarters, SAVE_PTS, savingPoints, type Savings } from './savings';
import { corePlanned, coreHeld, cores, dueOn, habits, pointsOf, scored, tickKey, type Ticks } from './tracker';

/**
 * Points, levels and streaks. Nothing here is stored: it is all worked out from
 * what you ticked and logged, so it can never drift out of step with the record.
 */
export const PTS = { set: 2, perfect: 25, best: 15, checkin: 40, review: 40, milestone: 100, skill: 75 };

/** Ranks are the stages of a front lever. */
export const RANKS: { level: number; name: string }[] = [
  { level: 1, name: 'Dead hang' },
  { level: 4, name: 'Tuck' },
  { level: 8, name: 'Advanced tuck' },
  { level: 13, name: 'One leg out' },
  { level: 19, name: 'Straddle' },
  { level: 26, name: 'Full lever' },
];

/** Points needed to reach a level: 200 for level 2, and 100 more each time. */
export const pointsFor = (level: number) => 50 * (level - 1) * (level + 2);
export function levelOf(points: number) {
  let level = 1;
  while (points >= pointsFor(level + 1)) level++;
  const from = pointsFor(level);
  const to = pointsFor(level + 1);
  const rank = [...RANKS].reverse().find((r) => level >= r.level)!;
  const nextRank = RANKS.find((r) => r.level > level);
  return { level, into: points - from, span: to - from, toNext: to - points, rank, nextRank };
}

/* ---------- personal bests ---------- */
export interface Best {
  ex: string;
  value: number;
  unit: 'reps' | 's';
  day: string;
  first: boolean;
}
/** Every time a best set beat all earlier ones, oldest first. */
export function bests(workouts: Workout[]): Best[] {
  const top: Record<string, number> = {};
  const out: Best[] = [];
  [...workouts]
    .sort((a, b) => a.day.localeCompare(b.day))
    .forEach((w) => {
      const here: Record<string, { v: number; unit: 'reps' | 's' }> = {};
      Object.entries(w.sets).forEach(([k, l]) => {
        const unit = l.unit;
        if (unit === 'min' || k.startsWith('warm:')) return;
        const id = `${exOfKey(k)}|${unit}`;
        const v = Math.max(0, ...l.done.map((x) => x ?? 0));
        if (v > (here[id]?.v ?? 0)) here[id] = { v, unit };
      });
      Object.entries(here).forEach(([id, { v, unit }]) => {
        if (v > (top[id] ?? 0)) {
          out.push({ ex: id.split('|')[0], value: v, unit, day: w.day, first: !(id in top) });
          top[id] = v;
        }
      });
    });
  return out;
}
export const setsDone = (w: Workout) =>
  Object.values(w.sets).reduce((s, l) => s + l.done.filter((v) => v !== null && v !== undefined).length, 0);

/* ---------- points ---------- */
export interface Ledger {
  total: number;
  byDay: Record<string, number>;
}
export function ledger(d: {
  ticks: Ticks;
  workouts: Workout[];
  checkins: CheckIn[];
  reviews: Review[];
  milestonesDone: number;
  skillStages: number;
  savings: Savings;
}): Ledger {
  const byDay: Record<string, number> = {};
  const add = (k: string, n: number) => (byDay[k] = (byDay[k] ?? 0) + n);
  const byId = new Map(habits.map((h) => [h.id, h]));
  const days = new Set<string>();
  Object.keys(d.ticks).forEach((k) => {
    const day = k.slice(0, 10);
    const h = byId.get(k.slice(11));
    add(day, h ? pointsOf(h) : 10);
    days.add(day);
  });
  days.forEach((k) => {
    const date = parseDay(k);
    const due = dueOn(date).filter(scored);
    if (due.length >= 5 && due.every((h) => d.ticks[tickKey(date, h.id)])) add(k, PTS.perfect);
  });
  d.workouts.forEach((w) => add(w.day, setsDone(w) * PTS.set));
  bests(d.workouts).forEach((b) => !b.first && add(b.day, PTS.best));
  d.checkins.forEach((c) => add(c.day, PTS.checkin));
  d.reviews.forEach((r) => add(r.period, PTS.review));
  Object.entries(savingPoints(d.savings)).forEach(([k, n]) => add(k, n));
  const total = Object.values(byDay).reduce((a, b) => a + b, 0) + d.milestonesDone * PTS.milestone + d.skillStages * PTS.skill + quarters(d.savings.saved) * SAVE_PTS.quarter;
  return { total, byDay };
}

/* ---------- streaks ---------- */
/** A day holds when you finish all but one of its essentials (so 2 of 3). */
export function dayHolds(date: Date, ticks: Ticks): boolean {
  const planned = cores.filter((c) => corePlanned(c, date));
  if (!planned.length) return false;
  return planned.filter((c) => coreHeld(c, date, ticks)).length >= Math.max(1, planned.length - 1);
}

export interface Streak {
  current: number;
  best: number;
  /** Rest tokens in hand: one per 7 days held, two at most. */
  tokens: number;
  /** Days a token covered. */
  covered: Set<string>;
  todayDone: boolean;
}
export function mainStreak(ticks: Ticks, first: string | undefined, today: Date): Streak {
  const covered = new Set<string>();
  let run = 0;
  let best = 0;
  let tokens = 0;
  const todayDone = dayHolds(today, ticks);
  if (first) {
    const end = dayKey(today);
    for (let d = parseDay(first); dayKey(d) <= end; d = addDays(d, 1)) {
      const k = dayKey(d);
      const planned = cores.some((c) => corePlanned(c, d));
      if (dayHolds(d, ticks)) {
        run++;
        if (run % 7 === 0) tokens = Math.min(2, tokens + 1);
      } else if (k === end || !planned) {
        continue; // today is still open; unplanned days don't count either way
      } else if (run > 0 && tokens > 0) {
        tokens--;
        covered.add(k);
      } else {
        run = 0;
        tokens = 0;
      }
      best = Math.max(best, run);
    }
  }
  return { current: run, best, tokens, covered, todayDone };
}

/** Days in a row one essential was held, skipping days it isn't planned. */
export function coreStreak(core: (typeof cores)[number], ticks: Ticks, today: Date): number {
  let n = 0;
  for (let i = 0; i < 400; i++) {
    const d = addDays(today, -i);
    if (coreHeld(core, d, ticks)) n++;
    else if (i === 0 || !corePlanned(core, d)) {
      if (i > 30 && n === 0) break;
      continue;
    } else break;
  }
  return n;
}

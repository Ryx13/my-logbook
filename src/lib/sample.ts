import type { Snapshot } from './db';
import { boxKey, goalKey, payKey } from '../data/savings';
import { emptySnapshot } from './local';
import { addDays, dayKey, mondayOf } from '../data/dates';
import { aim, config, defaultConfig, itemKey, sessionFor, setPlanConfig } from '../data/plan';
import type { SetLog } from '../data/types';
import { newId } from '../data/defaults';

/**
 * Made-up history, so you can see what the app looks like in week 4. It is only
 * ever held in memory: your own logbook is untouched and comes back when you leave.
 */
export function sampleSnapshot(today: Date): Snapshot {
  const start = addDays(mondayOf(today), -21);
  const keep = config;
  const cfg = { ...defaultConfig, ...config, start: dayKey(start) };
  setPlanConfig(cfg);
  const s = emptySnapshot(dayKey(start));
  const fmt = (k: string) => s.formats.find((f) => f.key === k)!;
  const span = Math.round((+today - +start) / 86_400_000);
  for (let i = 0; i < span; i++) {
    const d = addDays(start, i);
    const k = dayKey(d);
    const off = i === 5 || i === 12; // two missed nights
    const session = sessionFor(d);
    s.habits.forEach((h, n) => {
      if (!h.days.includes((d.getDay() + 6) % 7) || h.key === 'session') return;
      if (off && (h.counts || n % 2)) return;
      if (h.counts || (i * 5 + n * 3) % 9 < 7) s.ticks[`${k}|${h.id}`] = 'hand';
    });
    if (off) continue;
    const week = Math.floor(i / 7);
    const sets: Record<string, SetLog> = {};
    session.blocks.forEach((b) =>
      b.items.forEach((it) => {
        const v = Math.max(1, aim(it.t, d) + (it.t.unit === 'min' ? 0 : week - 1));
        sets[itemKey(b, it)] = { unit: it.t.unit, done: Array.from({ length: it.t.sets }, (_, x) => Math.max(1, v - (x === it.t.sets - 1 && it.t.unit === 'reps' ? 1 : 0))) };
      }),
    );
    const at = new Date(+addDays(d, 1) + 10 * 60_000).toISOString();
    s.workouts.push({ id: newId(), day: k, sessionKey: session.key, title: session.title, startedAt: at, finishedAt: at, durationMin: 38 + ((i * 7) % 12), sets, swapped: {}, effort: 6 + (i % 3) });
    s.daily[k] = { weight: Math.round((80.5 - i * 0.1 + ((i * 3) % 5) * 0.12) * 10) / 10, sleep: 6 + ((i * 3) % 5) * 0.5, walk: i % 7 === 6 ? undefined : i % 4 ? 20 + (i % 3) * 5 : undefined, mood: 2 + ((i * 7) % 4), steps: Math.round((5400 + week * 1250 + ((i * 37) % 11) * 190) / 10) * 10 };
  }
  [-1, 6, 13, 20].forEach((n, x) => {
    if (n < span) s.checkins.push({ day: dayKey(addDays(start, n)), waist: [88, 86.8, 86, 85.1][x], weight: [80.6, 79.9, 79.3, 78.6][x], pushups: [12, 14, 17, 20][x], pullups: [1, 2, 2, 3][x], plank: [35, 45, 55, 65][x], photos: true });
  });
  const entry = (key: string, back: number, durationMin: number, values: any) => {
    const f = fmt(key);
    if (back < span) s.entries.push({ id: newId(), projectId: f.projectId, formatId: f.id, formatKey: f.key, formatVersion: 1, at: new Date(+addDays(today, -back) + 17 * 3_600_000).toISOString(), durationMin, values });
  };
  entry('study-session', 1, 55, { topic: 'Example: Kerberos basics', module: 'Example module' });
  entry('reading', 1, 0, { book: 'Example book', pages: 12 });
  entry('work-prep', 2, 30, { did: 'Example: rehearsed a product demo', kind: 'Demo practice' });
  entry('lab-attempt', 6, 140, { target: 'Example box', difficulty: 'Medium', rooted: true, technique: ['example'] });
  s.settings = { config: cfg, skills: { pull: 0, hs: 1 }, milestones: {} };
  // Example savings: a box or two most days.
  for (let i = 0; i < span; i++) if (i % 3) s.settings[boxKey(((i * 37) % 120) + 1)] = { on: dayKey(addDays(start, i)) };
  s.settings[goalKey('example')] = { name: 'Example: exam fee', target: 4000, created: start.toISOString() };
  s.settings[payKey('example')] = { goal: 'example', amount: 650, day: dayKey(addDays(start, 4)) };
  setPlanConfig(keep);
  return s;
}

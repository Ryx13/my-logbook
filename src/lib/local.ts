import type { Snapshot } from './db';
import { makeDefaults } from '../data/defaults';

/** Without an account the logbook is kept in this browser. */
const KEY = 'logbook.v2';

export function emptySnapshot(today: string): Snapshot {
  const d = makeDefaults(today);
  return {
    ...d, entries: [], ticks: {}, daily: {}, tasks: [], workouts: [], checkins: [], reviews: [], settings: {},
  };
}
export function loadLocal(): Snapshot | null {
  try {
    const raw = localStorage.getItem(KEY);
    const s = raw ? (JSON.parse(raw) as Snapshot) : null;
    return s && Array.isArray(s.habits) && s.habits.length ? s : null;
  } catch {
    return null;
  }
}
/** False when the browser won't store it, so the app can say so. */
export function saveLocal(s: Snapshot): boolean {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
    return true;
  } catch {
    return false;
  }
}

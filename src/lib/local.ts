import type { Snapshot } from './db';
import { makeDefaults } from '../data/defaults';

/** Without an account the logbook is kept in this browser. */
const KEY = 'logbook.v2';

export function emptySnapshot(today: string): Snapshot {
  const d = makeDefaults(today);
  return {
    ...d, entries: [], ticks: {}, daily: {}, tasks: [], workouts: [], checkins: [], reviews: [], settings: { draft: 2 },
  };
}
/** Logbooks started on the first draft get the later routine, once. Your own edits to names and points stay. */
function update(s: Snapshot): Snapshot {
  if (s.settings?.draft >= 2) return s;
  const d = makeDefaults('', s.projects);
  const habits = s.habits.map((h) => {
    const n = ['study', 'lab', 'revisit', 'work', 'skin-am'].includes(h.key ?? '') && d.habits.find((x) => x.key === h.key);
    return n ? { ...h, days: n.days, counts: n.counts, autoFrom: n.autoFrom, detail: n.detail } : h;
  });
  const formats = s.formats.map((f) => (f.key === 'work-prep' && f.version === 1 ? { ...f, fields: d.formats.find((x) => x.key === f.key)!.fields } : f));
  const projects = s.projects.map((p) => (p.name === 'Work prep' ? { ...p, description: d.projects.find((x) => x.name === p.name)!.description } : p));
  return { ...s, habits, formats, projects, settings: { ...s.settings, draft: 2 } };
}

export function loadLocal(): Snapshot | null {
  try {
    const raw = localStorage.getItem(KEY);
    const s = raw ? (JSON.parse(raw) as Snapshot) : null;
    return s && Array.isArray(s.habits) && s.habits.length ? update(s) : null;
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

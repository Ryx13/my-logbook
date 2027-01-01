import type { Snapshot } from './db';
import { makeDefaults } from '../data/defaults';
import { dayKey, TODAY } from '../data/derive';
import { APP_STREAKS } from '../data/tracker';

/** Without an account the logbook is kept in this browser. */
const KEY = 'logbook.v2';

export function emptySnapshot(today: string): Snapshot {
  const d = makeDefaults(today);
  return {
    ...d, entries: [], ticks: {}, daily: {}, tasks: [], workouts: [], checkins: [], reviews: [], settings: { draft: 4 },
  };
}
/** Logbooks started on the first draft get the later routine, once. Your own edits to names and points stay. */
function update(s: Snapshot): Snapshot {
  return streaks(later(first(s)));
}
/** Draft 4: Duolingo and TryHackMe, from today. */
function streaks(s: Snapshot): Snapshot {
  if (s.settings?.draft >= 4) return s;
  const add = makeDefaults(dayKey(TODAY), s.projects).habits.filter((h) => APP_STREAKS.includes(h.key ?? '') && !s.habits.some((x) => x.key === h.key));
  return { ...s, habits: [...s.habits, ...add], settings: { ...s.settings, draft: 4 } };
}
/** Draft 3: bed by 02:00, and a daytime treadmill box in place of the run. */
function later(s: Snapshot): Snapshot {
  if (s.settings?.draft >= 3) return s;
  const d = makeDefaults('', s.projects).habits;
  const pick = (k: string) => d.find((h) => h.key === k)!;
  const since = s.habits.find((h) => h.key === 'steps')?.since;
  const habits = s.habits.flatMap((h) =>
    h.key === 'bed' && h.label === 'In bed by 01:30'
      ? [{ ...h, label: pick('bed').label, detail: pick('bed').detail }]
      : h.key === 'steps' && !s.habits.some((x) => x.key === 'daywalk')
        ? [h, { ...pick('daywalk'), since }]
        : [h],
  );
  return { ...s, habits, settings: { ...s.settings, draft: 3 } };
}
function first(s: Snapshot): Snapshot {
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

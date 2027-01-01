import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { CheckIn, Entry, Format, Project, Review, SavedStat, Task, Workout } from './data/types';
import { setFormats, setProjects } from './data/defaults';
import { dayKey, entryDay, refreshToday, TODAY } from './data/derive';
import { defaultConfig, setPlanConfig, SKILLS, type PlanConfig } from './data/plan';
import { firstTick, impliedTicks, setHabits, tickKey, type DayMeta, type Habit, type Ticks } from './data/tracker';
import { readSavings } from './data/savings';
import { ledger, levelOf, mainStreak, type Ledger, type Streak } from './data/points';
import { isSupabase, supabase } from './lib/supabase';
import * as db from './lib/db';
import type { Snapshot } from './lib/db';
import { emptySnapshot, loadLocal, saveLocal } from './lib/local';
import { sampleSnapshot } from './lib/sample';

/**
 * App state: one snapshot of everything, changed through the functions below.
 * Signed in, each change is also written to Supabase. Without an account the
 * snapshot is kept in this browser. Example data is held in memory only.
 */
type SaveState = 'saved' | 'saving' | 'error' | 'memory';

interface AppState extends Snapshot {
  ready: boolean;
  loadError: boolean;
  retry: () => void;
  local: boolean;
  example: boolean;
  setExample: (on: boolean) => void;
  email: string | null;
  saveState: SaveState;

  /** Hand ticks plus the ones implied by entries and finished workouts. */
  allTicks: Ticks;
  config: PlanConfig;
  setConfig: (patch: Partial<PlanConfig>) => void;
  points: Ledger;
  level: ReturnType<typeof levelOf>;
  streak: Streak;

  saveEntry: (e: Entry) => void;
  removeEntry: (id: string) => void;
  toggleTick: (date: Date, h: Habit) => void;
  setDaily: (date: Date, patch: DayMeta) => void;
  upsertHabit: (h: Habit) => void;
  removeHabit: (id: string) => void;
  upsertProject: (p: Project) => void;
  upsertFormat: (f: Format) => void;
  upsertTask: (t: Task) => void;
  removeTask: (id: string) => void;
  upsertStat: (s: SavedStat) => void;
  saveWorkout: (w: Workout) => void;
  removeWorkout: (id: string) => void;
  saveCheckin: (c: CheckIn) => void;
  saveReview: (r: Review) => void;
  setSetting: (key: string, value: any) => void;
  restore: (b: Snapshot) => Promise<void>;
  snapshot: () => Snapshot;

  capture: { open: boolean; projectId?: string; formatId?: string; entry?: Entry };
  openCapture: (projectId?: string, formatId?: string, entry?: Entry) => void;
  closeCapture: () => void;
  selected: Entry | null;
  select: (e: Entry | null) => void;
  toast: string | null;
  notify: (msg: string) => void;
}

const Ctx = createContext<AppState | null>(null);

const put = <T extends { id: string }>(list: T[], x: T, front = false): T[] =>
  list.some((y) => y.id === x.id) ? list.map((y) => (y.id === x.id ? x : y)) : front ? [x, ...list] : [...list, x];

/** Keep the lists other modules read in step with the snapshot. */
function publish(s: Snapshot) {
  setPlanConfig(readConfig(s));
  setProjects(s.projects);
  setFormats(s.formats);
  setHabits(s.habits);
}
const readConfig = (s: Snapshot): PlanConfig => ({
  ...defaultConfig,
  ...(s.settings.config ?? {}),
  skin: { ...defaultConfig.skin, ...(s.settings.config?.skin ?? {}) },
});

function firstLocal(): Snapshot {
  const s = loadLocal() ?? emptySnapshot(dayKey(TODAY));
  publish(s);
  return s;
}

export function AppProvider({ children }: { children: ReactNode }) {
  const local = !isSupabase;
  const [snap, setSnap] = useState<Snapshot>(() => (local ? firstLocal() : emptySnapshot(dayKey(TODAY))));
  const own = useRef<Snapshot | null>(null); // your data, set aside while the example is open
  const [example, setExampleOn] = useState(false);
  const [ready, setReady] = useState(local);
  const [loadError, setLoadError] = useState(false);
  const [email, setEmail] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveState>('saved');
  const [, setDayTurn] = useState(0);

  const [capture, setCapture] = useState<AppState['capture']>({ open: false });
  const [selected, select] = useState<Entry | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef(0);
  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // Readers outside React (scoring, calendars) see the same data as this render.
  publish(snap);
  const latest = useRef(snap);
  latest.current = snap;
  const exampleRef = useRef(example);
  exampleRef.current = example;

  /* ---------- loading ---------- */
  const userId = useRef<string | null>(null);
  const hydrate = useCallback(async () => {
    setLoadError(false);
    setReady(false);
    try {
      let s = await db.loadAll();
      if (await db.ensureRoutine(s, dayKey(TODAY))) s = await db.loadAll();
      publish(s);
      setSnap(s);
      setReady(true);
    } catch (e) {
      // Never fall through to an empty logbook: it would look like lost data.
      console.error(e);
      setLoadError(true);
    }
  }, []);
  useEffect(() => {
    if (!supabase) return;
    const { data } = supabase.auth.onAuthStateChange((_e, session) => {
      const user = session?.user;
      setEmail(user?.email ?? null);
      if (!user) {
        userId.current = null;
        // Nothing queued for one account may be sent as another.
        waiting.current.forEach((w) => window.clearTimeout(w.timer));
        waiting.current.clear();
        failed.current.clear();
        setExampleOn(false);
        own.current = null;
        return;
      }
      if (userId.current === user.id) return;
      userId.current = user.id;
      db.setUid(user.id);
      // Supabase holds a lock during this callback, so load just after it.
      window.setTimeout(hydrate, 0);
    });
    // Keep userId: if React mounts this twice, the routine must still load once.
    return () => data.subscription.unsubscribe();
  }, [hydrate]);

  // Move to the new day while the app stays open.
  useEffect(() => {
    const check = () => refreshToday() && setDayTurn((n) => n + 1);
    const t = window.setInterval(check, 30_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      window.clearInterval(t);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);

  /* ---------- saving ---------- */
  useEffect(() => {
    if (!local || example) return;
    setSaveState(saveLocal(snap) ? 'saved' : 'memory');
  }, [snap, local, example]);

  // Writes for the same thing run in order, and quick edits are combined.
  const waiting = useRef(new Map<string, { timer: number; run: () => Promise<void> }>());
  const chain = useRef<Promise<void>>(Promise.resolve());
  const busy = useRef(0);
  const failed = useRef(new Map<string, number>()); // tries so far, per thing
  const write = useCallback(
    (key: string, run: () => Promise<void>, delay = 0) => {
      if (local || exampleRef.current) return;
      const old = waiting.current.get(key);
      if (old) window.clearTimeout(old.timer);
      const go = () => {
        waiting.current.delete(key);
        busy.current++;
        chain.current = chain.current
          .then(run)
          .then(() => {
            busy.current--;
            failed.current.delete(key);
            if (!busy.current && !waiting.current.size) setSaveState('saved');
          })
          .catch((e) => {
            busy.current--;
            console.error(e);
            setSaveState('error');
            const tries = (failed.current.get(key) ?? 0) + 1;
            failed.current.set(key, tries);
            if (tries === 1) notify('That didn’t save yet. I’ll keep trying while the app is open.');
            // Try again, waiting longer each time, unless a newer change is already queued.
            if (tries <= 30 && !waiting.current.has(key)) {
              const t = window.setTimeout(go, Math.min(60_000, 3000 * tries));
              waiting.current.set(key, { timer: t, run: async () => go() });
            }
          });
      };
      setSaveState('saving');
      waiting.current.set(key, { timer: window.setTimeout(go, delay), run: async () => go() });
    },
    [local, notify],
  );
  useEffect(() => {
    const flush = () => {
      if (document.visibilityState === 'hidden') [...waiting.current.values()].forEach((w) => (window.clearTimeout(w.timer), w.run()));
    };
    // Ask before closing with something unsaved.
    const warn = (e: BeforeUnloadEvent) => {
      if (failed.current.size) e.preventDefault();
    };
    document.addEventListener('visibilitychange', flush);
    window.addEventListener('beforeunload', warn);
    return () => {
      document.removeEventListener('visibilitychange', flush);
      window.removeEventListener('beforeunload', warn);
    };
  }, []);

  const change = useCallback((f: (s: Snapshot) => Snapshot) => setSnap((s) => f(s)), []);

  /* ---------- derived ---------- */
  const config = useMemo(() => readConfig(snap), [snap]);
  const todayKey = dayKey(TODAY);
  const derived = useMemo(() => {
    const allTicks: Ticks = { ...snap.ticks, ...impliedTicks(snap.entries, snap.workouts, snap.daily, entryDay) };
    const points = ledger({
      ticks: allTicks,
      workouts: snap.workouts,
      checkins: snap.checkins,
      reviews: snap.reviews,
      milestonesDone: Object.values(snap.settings.milestones ?? {}).filter(Boolean).length,
      savings: readSavings(snap.settings),
      skillStages: SKILLS.reduce((a, k) => a + (snap.settings.skills?.[k.id] ?? 0), 0),
    });
    return { allTicks, points, level: levelOf(points.total), streak: mainStreak(allTicks, firstTick(allTicks), TODAY) };
    // todayKey: streaks move on when the day does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [snap, todayKey]);

  // Say so when a level or rank is reached by something you just did.
  const seen = useRef<number | null>(null);
  useEffect(() => {
    if (!ready) return;
    const l = derived.level;
    if (seen.current !== null && l.level > seen.current) {
      notify(l.rank.level === l.level ? `Level ${l.level}. New rank: ${l.rank.name}` : `Level ${l.level} reached`);
    }
    seen.current = l.level;
  }, [derived.level, ready, notify]);

  const value: AppState = {
    ...snap,
    ...derived,
    ready,
    loadError,
    retry: hydrate,
    local,
    example,
    email,
    saveState,
    config,
    setExample: (on) => {
      seen.current = null;
      if (on && !example) {
        own.current = latest.current;
        setExampleOn(true);
        setSnap(sampleSnapshot(TODAY));
      } else if (!on && example && own.current) {
        setSnap(own.current);
        own.current = null;
        setExampleOn(false);
      }
    },
    setConfig: (patch) => {
      const next = { ...config, ...patch };
      change((s) => ({ ...s, settings: { ...s.settings, config: next } }));
      setPlanConfig(next);
      if (refreshToday()) setDayTurn((n) => n + 1);
      write('set:config', () => db.saveSetting('config', next), 400);
    },
    setSetting: (key, v) => {
      change((s) => ({ ...s, settings: { ...s.settings, [key]: v } }));
      write(`set:${key}`, () => db.saveSetting(key, v), 300);
    },
    saveEntry: (e) => {
      change((s) => ({ ...s, entries: put(s.entries, e, true) }));
      write(`entry:${e.id}`, () => db.saveEntry(e));
    },
    removeEntry: (id) => {
      change((s) => ({ ...s, entries: s.entries.filter((e) => e.id !== id) }));
      write(`entry:${id}`, () => db.deleteEntry(id));
    },
    toggleTick: (date, h) => {
      const key = tickKey(date, h.id);
      if (derived.allTicks[key] === 'entry') {
        notify(h.key === 'session' ? 'Ticked by your finished session. Reopen it on the Train page to change it.'
            : h.key === 'steps' || h.key === 'daywalk'
              ? 'Ticked by the number you logged. Change the number in Today’s numbers.'
              : 'Ticked by something you logged. Delete that entry to untick it.');
        return;
      }
      const on = !latest.current.ticks[key];
      change((s) => {
        const ticks = { ...s.ticks };
        if (on) ticks[key] = 'hand';
        else delete ticks[key];
        return { ...s, ticks };
      });
      write(`tick:${key}`, () => db.setTick(dayKey(date), h.id, on), 150);
    },
    setDaily: (date, patch) => {
      const k = dayKey(date);
      const next = { ...latest.current.daily[k], ...patch };
      change((s) => ({ ...s, daily: { ...s.daily, [k]: { ...s.daily[k], ...patch } } }));
      write(`daily:${k}`, () => db.saveDaily(k, next), 500);
    },
    upsertHabit: (h) => {
      change((s) => ({ ...s, habits: put(s.habits, h) }));
      const i = latest.current.habits.findIndex((x) => x.id === h.id);
      write(`habit:${h.id}`, () => db.saveHabit(h, i < 0 ? latest.current.habits.length : undefined), 600);
    },
    removeHabit: (id) => {
      change((s) => ({ ...s, habits: s.habits.filter((h) => h.id !== id) }));
      write(`habit:${id}`, () => db.archiveHabit(id));
    },
    upsertProject: (p) => {
      change((s) => ({ ...s, projects: put(s.projects, p) }));
      write(`project:${p.id}`, () => db.saveProject(p));
    },
    upsertFormat: (f) => {
      change((s) => ({ ...s, formats: put(s.formats, f) }));
      write(`format:${f.id}`, () => db.saveFormat(f));
    },
    upsertTask: (t) => {
      change((s) => ({ ...s, tasks: put(s.tasks, t, true) }));
      write(`task:${t.id}`, () => db.saveTask(t));
    },
    removeTask: (id) => {
      change((s) => ({ ...s, tasks: s.tasks.filter((t) => t.id !== id) }));
      write(`task:${id}`, () => db.deleteTask(id));
    },
    upsertStat: (st) => {
      change((s) => ({ ...s, savedStats: put(s.savedStats, st) }));
      write(`stat:${st.id}`, () => db.saveStat(st));
    },
    saveWorkout: (w) => {
      change((s) => ({ ...s, workouts: put(s.workouts, w) }));
      write(`workout:${w.id}`, () => db.saveWorkout(w), 500);
    },
    removeWorkout: (id) => {
      change((s) => ({ ...s, workouts: s.workouts.filter((w) => w.id !== id) }));
      write(`workout:${id}`, () => db.deleteWorkout(id));
    },
    saveCheckin: (c) => {
      change((s) => ({ ...s, checkins: [...s.checkins.filter((x) => x.day !== c.day), c].sort((a, b) => a.day.localeCompare(b.day)) }));
      write(`checkin:${c.day}`, () => db.saveCheckin(c));
    },
    saveReview: (r) => {
      change((s) => ({ ...s, reviews: [...s.reviews.filter((x) => !(x.kind === r.kind && x.period === r.period)), r] }));
      write(`review:${r.kind}:${r.period}`, () => db.saveReview(r));
    },
    restore: async (b) => {
      if (!local && !example) {
        await db.restore(b);
        b = await db.loadAll();
      }
      seen.current = null;
      setSnap(b);
    },
    snapshot: () => latest.current,
    capture,
    openCapture: (projectId, formatId, entry) => setCapture({ open: true, projectId, formatId, entry }),
    closeCapture: () => setCapture({ open: false }),
    selected: selected ? (snap.entries.find((e) => e.id === selected.id) ?? null) : null,
    select,
    toast,
    notify,
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp must be used inside AppProvider');
  return v;
}

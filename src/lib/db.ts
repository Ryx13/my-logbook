import { supabase } from './supabase';
import type { CheckIn, Entry, Format, Project, Review, SavedStat, Task, Workout } from '../data/types';
import type { DailyMeta, DayMeta, Habit, Ticks } from '../data/tracker';
import { makeDefaults } from '../data/defaults';

/**
 * The persistence layer. Every call runs as the signed-in user, and row-level
 * security limits it to their own rows. Ids are made in the app, so every save
 * is an upsert: saving the same thing twice can't create a duplicate.
 */
export type Settings = Record<string, any>;

export interface Snapshot {
  projects: Project[];
  formats: Format[];
  entries: Entry[];
  habits: Habit[];
  ticks: Ticks;
  daily: DailyMeta;
  tasks: Task[];
  savedStats: SavedStat[];
  workouts: Workout[];
  checkins: CheckIn[];
  reviews: Review[];
  settings: Settings;
}

/** Bump when the built-in routine changes; older accounts are moved over once. */
export const ROUTINE = 2;

let uid = '';
export function setUid(id: string) {
  uid = id;
}
const db = () => {
  if (!supabase) throw new Error('Supabase is not configured');
  return supabase;
};
const ok = ({ error }: { error: any }) => {
  if (error) throw error;
};

/** The API returns at most 1,000 rows at a time, so read long tables in pages. */
async function all(table: string, order: string[]): Promise<any[]> {
  const size = 1000;
  const out: any[] = [];
  for (let from = 0; ; from += size) {
    let q = db().from(table).select('*');
    order.forEach((o) => (q = q.order(o)));
    const { data, error } = await q.range(from, from + size - 1);
    if (error) throw error;
    out.push(...(data ?? []));
    if (!data || data.length < size) return out;
  }
}

/* ---------- rows to app ---------- */
const toProject = (r: any): Project => ({
  id: r.id, name: r.name, description: r.description ?? '', color: r.color, archived: r.archived, createdAt: r.created_at,
});
const toFormat = (r: any): Format => ({
  id: r.id, key: r.key ?? r.id, projectId: r.project_id, name: r.name, version: r.version, titleField: r.title_field,
  timed: r.timed, fields: r.fields ?? [], history: r.history ?? [], archived: r.archived ?? false,
});
const toHabit = (r: any): Habit => ({
  id: r.id, key: r.key ?? undefined, group: r.grp, section: r.section || undefined, label: r.label, detail: r.detail || undefined,
  days: r.days ?? [], counts: r.counts ?? undefined, autoFrom: r.auto_from ?? undefined, noScore: r.no_score || undefined,
  points: r.points ?? undefined, since: r.since ?? undefined,
});
const toTask = (r: any): Task => ({
  id: r.id, projectId: r.project_id ?? '', title: r.title, due: r.due ?? undefined, status: r.status, note: r.note || undefined,
});
const num = (v: any) => (v === null || v === undefined ? undefined : Number(v));

/* ---------- app to rows ---------- */
const projectRow = (p: Project, sort?: number) => ({
  id: p.id, user_id: uid, name: p.name, description: p.description, color: p.color, archived: p.archived, ...(sort === undefined ? {} : { sort }),
});
const formatRow = (f: Format, sort?: number) => ({
  id: f.id, user_id: uid, project_id: f.projectId, key: f.key ?? f.id, name: f.name, version: f.version, title_field: f.titleField,
  timed: f.timed, fields: f.fields, history: f.history, archived: !!f.archived, ...(sort === undefined ? {} : { sort }),
});
const habitRow = (h: Habit, sort?: number) => ({
  id: h.id, user_id: uid, key: h.key ?? null, grp: h.group, section: h.section ?? '', label: h.label, detail: h.detail ?? '',
  days: h.days, counts: h.counts ?? null, auto_from: h.autoFrom ?? [], no_score: !!h.noScore, points: h.points ?? null,
  since: h.since ?? null, ...(sort === undefined ? {} : { sort }),
});
const entryRow = (e: Entry) => ({
  id: e.id, user_id: uid, project_id: e.projectId, format_id: e.formatId, format_version: e.formatVersion, at: e.at,
  duration_min: e.durationMin, values: e.values, revisions: e.revisions ?? 0, earlier: e.earlier ?? [],
});
const taskRow = (t: Task) => ({
  id: t.id, user_id: uid, project_id: t.projectId || null, title: t.title, due: t.due ?? null, status: t.status, note: t.note ?? '',
});
const statRow = (s: SavedStat, sort?: number) => ({ id: s.id, user_id: uid, name: s.name, expr: s.expr, ...(sort === undefined ? {} : { sort }) });
const workoutRow = (w: Workout) => ({
  id: w.id, user_id: uid, day: w.day, session_key: w.sessionKey, title: w.title, started_at: w.startedAt, finished_at: w.finishedAt ?? null,
  duration_min: w.durationMin, sets: w.sets, swapped: w.swapped, effort: w.effort ?? null, note: w.note ?? null,
});
const checkinRow = (c: CheckIn) => ({
  user_id: uid, day: c.day, waist: c.waist ?? null, weight: c.weight ?? null, height: c.height ?? null, pushups: c.pushups ?? null,
  pullups: c.pullups ?? null, plank: c.plank ?? null, photos: !!c.photos,
});
const dailyRow = (day: string, m: DayMeta) => ({ user_id: uid, day, mood: m.mood ?? null, sleep: m.sleep ?? null, weight: m.weight ?? null, steps: m.steps ?? null, walk: m.walk ?? null });

/* ---------- load ---------- */
export async function loadAll(): Promise<Snapshot> {
  const [proj, fmt, ent, hab, tck, day, tsk, stat, wrk, chk, rev, set] = await Promise.all([
    all('projects', ['sort', 'id']),
    all('formats', ['sort', 'id']),
    all('entries', ['at', 'id']),
    all('habits', ['sort', 'id']),
    all('ticks', ['day', 'habit_id']),
    all('daily', ['day']),
    all('tasks', ['sort', 'id']),
    all('saved_stats', ['sort', 'id']),
    all('workouts', ['day', 'id']),
    all('checkins', ['day']),
    all('reviews', ['period', 'id']),
    all('settings', ['key']),
  ]);
  const formats = fmt.map(toFormat);
  const keyById = new Map(formats.map((f) => [f.id, f.key!]));
  return {
    projects: proj.map(toProject),
    formats,
    entries: ent
      .map((r: any): Entry => ({
        id: r.id, projectId: r.project_id, formatId: r.format_id, formatKey: keyById.get(r.format_id), formatVersion: r.format_version,
        at: r.at, durationMin: r.duration_min, values: r.values ?? {}, revisions: r.revisions ?? 0, earlier: r.earlier ?? [],
      }))
      .reverse(),
    habits: hab.filter((r: any) => !r.archived).map(toHabit),
    ticks: Object.fromEntries(tck.map((r: any) => [`${r.day}|${r.habit_id}`, r.source])),
    daily: Object.fromEntries(day.map((r: any) => [r.day, { mood: num(r.mood), sleep: num(r.sleep), weight: num(r.weight), steps: num(r.steps), walk: num(r.walk) }])),
    tasks: tsk.map(toTask),
    savedStats: stat.map((r: any) => ({ id: r.id, name: r.name, expr: r.expr, result: '', detail: '' })),
    workouts: wrk.map((r: any): Workout => ({
      id: r.id, day: r.day, sessionKey: r.session_key, title: r.title, startedAt: r.started_at, finishedAt: r.finished_at ?? undefined,
      durationMin: r.duration_min, sets: r.sets ?? {}, swapped: r.swapped ?? {}, effort: num(r.effort), note: r.note ?? undefined,
    })),
    checkins: chk.map((r: any): CheckIn => ({
      day: r.day, waist: num(r.waist), weight: num(r.weight), height: num(r.height), pushups: num(r.pushups), pullups: num(r.pullups),
      plank: num(r.plank), photos: r.photos,
    })),
    reviews: rev.map((r: any): Review => ({ kind: r.kind, period: r.period, fields: r.fields ?? {} })),
    settings: Object.fromEntries(set.map((r: any) => [r.key, r.value])),
  };
}

/**
 * New accounts get the routine; accounts on the old one are moved over once.
 * Old habits, formats and unused projects are archived, never deleted, and the
 * old ticks stay where they are. The version is written last, so a run that is
 * cut short starts again next time; the key checks stop it adding anything twice.
 */
export async function ensureRoutine(snap: Snapshot, today: string): Promise<boolean> {
  if ((snap.settings.routine?.version ?? 0) >= ROUTINE) return false;
  const s = db();
  const d = makeDefaults(today, snap.projects);
  const haveFormat = new Set(snap.formats.filter((f) => !f.archived).map((f) => f.key));
  const haveHabit = new Set(snap.habits.map((h) => h.key).filter(Boolean));
  const names = new Set(d.projects.map((p) => p.name.toLowerCase()));

  // Projects first: formats point at them.
  ok(await s.from('projects').upsert(d.projects.map((p, i) => projectRow(p, i))));
  const unused = snap.projects.filter((p) => !names.has(p.name.toLowerCase()) && !snap.entries.some((e) => e.projectId === p.id));
  if (unused.length) ok(await s.from('projects').update({ archived: true }).in('id', unused.map((p) => p.id)));

  const oldFormats = snap.formats.filter((f) => f.key === f.id && !f.archived);
  if (oldFormats.length) ok(await s.from('formats').update({ archived: true }).in('id', oldFormats.map((f) => f.id)));
  const formats = d.formats.filter((f) => !haveFormat.has(f.key));
  if (formats.length) ok(await s.from('formats').insert(formats.map((f, i) => formatRow(f, i))));

  const oldHabits = snap.habits.filter((h) => !h.key);
  const habits = d.habits.filter((h) => !haveHabit.has(h.key));
  if (habits.length) ok(await s.from('habits').insert(habits.map((h, i) => habitRow(h, i))));
  if (oldHabits.length) ok(await s.from('habits').update({ archived: true }).in('id', oldHabits.map((h) => h.id)));

  if (!snap.savedStats.length) ok(await s.from('saved_stats').insert(d.savedStats.map((x, i) => statRow(x, i))));
  await saveSetting('routine', { version: ROUTINE, movedOn: today });
  return true;
}

/* ---------- writes ---------- */
export const saveProject = async (p: Project) => ok(await db().from('projects').upsert(projectRow(p)));
export const saveFormat = async (f: Format) => ok(await db().from('formats').upsert(formatRow(f)));
export const saveEntry = async (e: Entry) => ok(await db().from('entries').upsert(entryRow(e)));
export const deleteEntry = async (id: string) => ok(await db().from('entries').delete().eq('id', id));
export const saveHabit = async (h: Habit, sort?: number) => ok(await db().from('habits').upsert(habitRow(h, sort)));
export const archiveHabit = async (id: string) => ok(await db().from('habits').update({ archived: true }).eq('id', id));
export const saveTask = async (t: Task) => ok(await db().from('tasks').upsert(taskRow(t)));
export const deleteTask = async (id: string) => ok(await db().from('tasks').delete().eq('id', id));
export const saveStat = async (st: SavedStat) => ok(await db().from('saved_stats').upsert(statRow(st)));
export const saveWorkout = async (w: Workout) => ok(await db().from('workouts').upsert(workoutRow(w)));
export const deleteWorkout = async (id: string) => ok(await db().from('workouts').delete().eq('id', id));
export const saveCheckin = async (c: CheckIn) => ok(await db().from('checkins').upsert(checkinRow(c)));
export const saveDaily = async (day: string, m: DayMeta) => ok(await db().from('daily').upsert(dailyRow(day, m)));
export const saveSetting = async (key: string, value: any) => ok(await db().from('settings').upsert({ user_id: uid, key, value }));
export const saveReview = async (r: Review) =>
  ok(await db().from('reviews').upsert({ user_id: uid, ...r }, { onConflict: 'user_id,kind,period' }));
export async function setTick(day: string, habitId: string, on: boolean) {
  const t = db().from('ticks');
  ok(
    on
      ? await t.upsert({ user_id: uid, day, habit_id: habitId, source: 'hand' })
      : await t.delete().match({ user_id: uid, day, habit_id: habitId }),
  );
}

/** Write a whole backup into the account. Rows with the same id are updated. */
export async function restore(b: Snapshot): Promise<void> {
  const put = async (table: string, rows: any[], opts?: { onConflict: string }) => {
    for (let i = 0; i < rows.length; i += 500) ok(await db().from(table).upsert(rows.slice(i, i + 500), opts));
  };
  await put('projects', b.projects.map((p, i) => projectRow(p, i)));
  await put('formats', b.formats.map((f, i) => formatRow(f, i)));
  // Ticks point at habits, so this comes before them.
  const { data, error } = await db().from('habits').select('id').eq('archived', false);
  if (error) throw error;
  const keep = new Set(b.habits.map((h) => h.id));
  const replaced = (data ?? []).map((r: any) => r.id).filter((id: string) => !keep.has(id));
  await put('habits', b.habits.map((h, i) => ({ ...habitRow(h, i), archived: false })));
  if (replaced.length) ok(await db().from('habits').update({ archived: true }).in('id', replaced));
  await put('entries', b.entries.map(entryRow));
  await put('tasks', b.tasks.map(taskRow));
  await put('saved_stats', b.savedStats.map((x, i) => statRow(x, i)));
  await put('ticks', Object.entries(b.ticks).filter(([k]) => keep.has(k.slice(11))).map(([k, source]) => ({ user_id: uid, day: k.slice(0, 10), habit_id: k.slice(11), source })));
  await put('daily', Object.entries(b.daily).map(([d, m]) => dailyRow(d, m)));
  await put('workouts', b.workouts.map(workoutRow));
  await put('checkins', b.checkins.map(checkinRow));
  await put('reviews', b.reviews.map((r) => ({ user_id: uid, ...r })), { onConflict: 'user_id,kind,period' });
  await put('settings', Object.entries(b.settings).map(([key, value]) => ({ user_id: uid, key, value })));
}

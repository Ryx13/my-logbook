import type { Entry, Format, Project } from './types';
import { formats, projects } from './defaults';
import { dayKey, startOfDay } from './dates';
import { config } from './plan';

export { dayKey, startOfDay };

/**
 * "Today" for the app. The day ends at config.dayEnds (04:00 by default), so a
 * session that starts at midnight belongs to the evening it follows. Refreshed
 * by the app while it is open; always read it at render time.
 */
export const logicalDay = (d: Date): Date => startOfDay(new Date(+d - config.dayEnds * 3_600_000));
export let TODAY: Date = logicalDay(new Date());
export function refreshToday(): boolean {
  const next = logicalDay(new Date());
  if (+next === +TODAY) return false;
  TODAY = next;
  return true;
}
/** The logbook day an entry belongs to. */
export const entryDay = (iso: string): Date => logicalDay(new Date(iso));

export const projectById = (id: string): Project | undefined => projects.find((p) => p.id === id);
export const formatById = (id: string): Format | undefined => formats.find((f) => f.id === id);
export const formatsFor = (projectId: string): Format[] => formats.filter((f) => f.projectId === projectId && !f.archived);
export const entriesFor = (projectId: string, list: Entry[]): Entry[] => list.filter((e) => e.projectId === projectId);

export function formatDuration(min: number): string {
  if (!min) return '';
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (!h) return `${m}m`;
  return m ? `${h}h ${m}m` : `${h}h`;
}
export function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
}
export function formatDay(iso: string): string {
  const d = entryDay(iso);
  const diff = Math.round((+TODAY - +d) / 86_400_000);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Yesterday';
  return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
}

/** Headline text for an entry, taken from its format's title field. */
export function entryTitle(entry: Entry): string {
  const fmt = formatById(entry.formatId);
  const v = fmt ? entry.values[fmt.titleField] : undefined;
  if (v === undefined || v === null || v === '') return fmt?.name ?? 'Entry';
  const unit = fmt?.fields.find((f) => f.id === fmt.titleField)?.unit;
  return unit ? `${v} ${unit}` : String(v);
}

/** Group entries by logbook day, newest first. */
export function groupByDay(list: Entry[]): [string, Entry[]][] {
  const map = new Map<string, Entry[]>();
  [...list]
    .sort((a, b) => +new Date(b.at) - +new Date(a.at))
    .forEach((e) => {
      const k = dayKey(entryDay(e.at));
      map.set(k, [...(map.get(k) ?? []), e]);
    });
  return [...map.entries()];
}

/** Minutes logged per project over the last 7 days. */
export function weekMinutes(list: Entry[]): { project: Project; minutes: number }[] {
  const since = startOfDay(TODAY);
  since.setDate(since.getDate() - 6);
  return projects
    .filter((p) => !p.archived)
    .map((project) => ({
      project,
      minutes: entriesFor(project.id, list)
        .filter((e) => entryDay(e.at) >= since)
        .reduce((s, e) => s + e.durationMin, 0),
    }));
}

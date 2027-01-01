/**
 * Core data model.
 *
 * The wireframe runs on hardcoded data, but these types are the real model:
 *  - A Project owns one or more Formats (the shape of an entry).
 *  - A Format is versioned. Every Entry is pinned to the format version it
 *    was written under, so changing a format never breaks old entries.
 *  - Entries are the record. Statistics are always derived from entries,
 *    never typed in by hand.
 */

export type FieldType =
  | 'text'
  | 'longtext'
  | 'number'
  | 'duration'
  | 'select'
  | 'tags'
  | 'checkbox'
  | 'rating'
  | 'link'
  | 'checklist'
  | 'entryref'
  | 'computed';

export interface Field {
  id: string;
  name: string;
  type: FieldType;
  required?: boolean;
  options?: string[]; // select
  unit?: string; // number
  max?: number; // rating
  /** How the capture form fills this field before you type. */
  prefill?: 'last' | 'none' | { value: FieldValue };
  /** Expression for computed fields, e.g. "total_reps / rounds". */
  expr?: string;
}

export type FieldValue = string | number | boolean | string[] | ChecklistItem[] | null;

export interface ChecklistItem {
  label: string;
  done: boolean;
}

export interface FormatVersion {
  version: number;
  date: string; // ISO date
  note: string; // what changed
}

export interface Format {
  id: string;
  /** Stable slug (e.g. "lab-attempt"), kept across DB ids so auto-ticks map. */
  key?: string;
  projectId: string;
  name: string;
  version: number;
  /** Field whose value is shown as the entry's headline. */
  titleField: string;
  fields: Field[];
  history: FormatVersion[];
  /** Whether this format tracks time. Almost all do. */
  timed: boolean;
  archived?: boolean;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  /** Index into the categorical palette (fixed order, see styles.css). */
  color: number;
  archived: boolean;
  createdAt: string;
}

export interface Entry {
  id: string;
  projectId: string;
  formatId: string;
  /** The format's stable key at log time, used to auto-tick the right habit. */
  formatKey?: string;
  formatVersion: number;
  /** When the work ended (capture time). */
  at: string;
  durationMin: number;
  values: Record<string, FieldValue>;
  /** Set when the entry has been corrected; the old versions are kept. */
  revisions?: number;
  earlier?: { savedAt: string; values: Record<string, FieldValue>; durationMin: number }[];
}

export type TaskStatus = 'todo' | 'doing' | 'done';

export interface Task {
  id: string;
  projectId: string;
  title: string;
  due?: string; // ISO date
  status: TaskStatus;
  note?: string;
}

export interface SavedStat {
  id: string;
  name: string;
  expr: string;
  result: string;
  detail: string;
}

/** Sets logged for one exercise. `null` means not done yet. */
export interface SetLog {
  unit: 'reps' | 's' | 'min';
  done: (number | null)[];
}

/** One training session on one day. Saved as you go, finished when you say so. */
export interface Workout {
  id: string;
  day: string; // the logbook day, YYYY-MM-DD
  sessionKey: string;
  title: string;
  startedAt: string;
  finishedAt?: string;
  durationMin: number;
  /** Keyed "block:exercise". */
  sets: Record<string, SetLog>;
  /** Items where you chose the swap. */
  swapped: Record<string, boolean>;
  /** How hard it felt, 1–10. */
  effort?: number;
  note?: string;
}

/** Sunday check-in (and Day 1). Weekly average weight comes from daily weights. */
export interface CheckIn {
  day: string;
  waist?: number;
  weight?: number;
  height?: number;
  pushups?: number;
  pullups?: number;
  plank?: number;
  photos?: boolean;
}

export interface Review {
  kind: 'week' | 'month';
  period: string;
  fields: Record<string, string>;
}

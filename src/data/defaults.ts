import type { Entry, Format, Project, SavedStat } from './types';
import type { Habit } from './tracker';
import { defaultHabits } from './tracker';

/**
 * What a new logbook starts with, and the live project and format lists the
 * rest of the app reads. Changes are stored per account or on this device.
 */
const PROJECTS: (Omit<Project, 'id' | 'createdAt' | 'archived'> & { slug: string })[] = [
  { slug: 'sec', name: 'SEC', description: 'CPTS study blocks, labs and machine write-ups.', color: 1 },
  { slug: 'oscp', name: 'OSCP', description: 'Certification prep, tracked as milestones.', color: 5 },
  { slug: 'work', name: 'Work prep', description: 'Pentests, product study and demo practice.', color: 4 },
  { slug: 'mind', name: 'Mind', description: 'Reading and the odd journal entry.', color: 3 },
];

const created = '2027-01-01';
const v1 = [{ version: 1, date: created, note: 'Created.' }];
const FORMATS: (Omit<Format, 'id' | 'projectId'> & { slug: string })[] = [
  {
    slug: 'sec', key: 'study-session', name: 'Study session', version: 1, titleField: 'topic', timed: true, history: v1,
    fields: [
      { id: 'topic', name: 'Topic', type: 'text', required: true },
      { id: 'module', name: 'Module', type: 'text', prefill: 'last' },
      { id: 'stuck', name: 'Still stuck on', type: 'text' },
      { id: 'notes', name: 'Notes', type: 'longtext' },
    ],
  },
  {
    slug: 'sec', key: 'lab-attempt', name: 'Lab attempt', version: 1, titleField: 'target', timed: true, history: v1,
    fields: [
      { id: 'target', name: 'Target', type: 'text', required: true },
      { id: 'difficulty', name: 'Difficulty', type: 'select', options: ['Easy', 'Medium', 'Hard', 'Insane'], required: true },
      { id: 'technique', name: 'Key technique', type: 'tags' },
      { id: 'rooted', name: 'Rooted', type: 'checkbox' },
      { id: 'writeup', name: 'Write-up', type: 'link' },
      { id: 'notes', name: 'Notes', type: 'longtext' },
    ],
  },
  {
    slug: 'work', key: 'work-prep', name: 'Work prep', version: 1, titleField: 'did', timed: true, history: v1,
    fields: [
      { id: 'did', name: 'What you did', type: 'text', required: true },
      { id: 'kind', name: 'Type', type: 'select', options: ['Product study', 'Demo practice', 'Pentest prep', 'Report writing', 'Certification'] },
      { id: 'next', name: 'Next step', type: 'text' },
    ],
  },
  {
    slug: 'mind', key: 'reading', name: 'Reading', version: 1, titleField: 'book', timed: false, history: v1,
    fields: [
      { id: 'book', name: 'Book', type: 'text', required: true, prefill: 'last' },
      { id: 'pages', name: 'Pages', type: 'number', unit: 'pages' },
      { id: 'notes', name: 'One thing worth keeping', type: 'longtext' },
    ],
  },
  {
    slug: 'mind', key: 'journal', name: 'Journal', version: 1, titleField: 'title', timed: false, history: v1,
    fields: [
      { id: 'title', name: 'Title', type: 'text', required: true },
      { id: 'body', name: 'Entry', type: 'longtext' },
    ],
  },
];

const STATS = [
  { name: 'Rooted boxes', expr: 'count(sec.lab-attempt where rooted == true)' },
  { name: 'Study sessions', expr: 'count(sec.study-session)' },
  { name: 'Average lab length (min)', expr: 'avg(sec.lab-attempt.durationMin)' },
  { name: 'Pages read', expr: 'sum(mind.reading.pages)' },
];

export const MILESTONES = [
  'Course material complete',
  '10 PG Practice boxes',
  'Active Directory set',
  'First full practice exam',
  'Report template ready',
  'Second practice exam',
  'Exam booked',
  'Exam passed',
];

export const newId = (): string =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16));

/** Fresh ids every time, so the same rows work on this device and in a database. */
export function makeDefaults(since: string, existing: Project[] = []) {
  const ids = new Map(PROJECTS.map((p) => [p.slug, existing.find((e) => e.name.toLowerCase() === p.name.toLowerCase())?.id ?? newId()]));
  const projects: Project[] = PROJECTS.map(({ slug, ...p }) => ({ ...p, id: ids.get(slug)!, archived: false, createdAt: created }));
  const formats: Format[] = FORMATS.map(({ slug, ...f }) => ({ ...f, id: newId(), projectId: ids.get(slug)! }));
  const habits: Habit[] = defaultHabits.map((h) => ({ ...h, id: newId(), since }));
  const savedStats: SavedStat[] = STATS.map((s) => ({ ...s, id: newId(), result: '', detail: '' }));
  return { projects, formats, habits, savedStats };
}

export let projects: Project[] = [];
export let formats: Format[] = [];
export function setProjects(p: Project[]) {
  projects = p;
}
export function setFormats(f: Format[]) {
  formats = f;
}
export type { Entry };

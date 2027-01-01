import type { Snapshot } from './db';
import { entryTitle, formatDuration, projectById } from '../data/derive';
import { rand, readSavings, TOTAL } from '../data/savings';
import { shortName } from '../data/exercises';
import { exOfKey } from '../data/plan';

export interface ExportBundle extends Snapshot {
  version: 2;
  exportedAt: string;
}
export const buildBundle = (data: Snapshot): ExportBundle => ({ version: 2, exportedAt: new Date().toISOString(), ...data });

/** A human-readable version you can open without the app. */
export function toMarkdown(b: ExportBundle): string {
  const out: string[] = ['# Logbook export', '', `Exported ${new Date(b.exportedAt).toLocaleString('en-GB')}`, ''];
  out.push(`## Training (${b.workouts.length})`, '');
  [...b.workouts].reverse().forEach((w) => {
    out.push(`- **${w.title}**, ${w.day}${w.durationMin ? ` · ${formatDuration(w.durationMin)}` : ''}${w.effort ? ` · effort ${w.effort}/10` : ''}`);
    Object.entries(w.sets).forEach(([k, l]) => {
      const done = l.done.filter((v) => v !== null);
      if (done.length) out.push(`  - ${shortName(exOfKey(k))}: ${done.join(', ')} ${l.unit}`);
    });
  });
  out.push('', `## Check-ins (${b.checkins.length})`, '');
  b.checkins.forEach((c) => out.push(`- ${c.day}: waist ${c.waist ?? '–'} cm, weight ${c.weight ?? '–'} kg`));
  const money = readSavings(b.settings);
  out.push('', `## Savings (R200 challenge: ${rand(money.saved)} of ${rand(TOTAL)})`, '');
  money.goals.forEach((g) => out.push(`- ${g.name}: ${rand(g.saved)} of ${rand(g.target)}`));
  money.list.forEach((x) => out.push(`- ${x.day}: ${x.label} ${rand(x.amount)}`));
  out.push('', `## Entries (${b.entries.length})`, '');
  b.entries.forEach((e) => {
    const dur = e.durationMin ? ` · ${formatDuration(e.durationMin)}` : '';
    out.push(`- **${entryTitle(e)}**, ${projectById(e.projectId)?.name ?? 'Unknown project'}${dur} · ${new Date(e.at).toLocaleString('en-GB')}`);
    Object.entries(e.values).forEach(([k, v]) => {
      if (v !== '' && v != null) out.push(`  - ${k}: ${Array.isArray(v) ? v.join(', ') : v}`);
    });
  });
  out.push('', `## Tasks (${b.tasks.length})`, '');
  b.tasks.forEach((t) => out.push(`- [${t.status === 'done' ? 'x' : ' '}] ${t.title}${t.due ? ` (due ${t.due})` : ''}`));
  return out.join('\n');
}

export function download(filename: string, content: string, type: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function parseBundle(text: string): Snapshot {
  const b = JSON.parse(text);
  const lists = ['projects', 'formats', 'entries', 'habits', 'tasks', 'savedStats', 'workouts', 'checkins', 'reviews'];
  if (b?.version !== 2 || lists.some((k) => !Array.isArray(b[k])) || typeof b.ticks !== 'object') {
    throw new Error('That file isn’t a backup from this version of the logbook');
  }
  const { version: _v, exportedAt: _e, ...snap } = b;
  return { ...snap, daily: snap.daily ?? {}, settings: snap.settings ?? {} };
}

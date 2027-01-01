import { useEffect, useMemo, useState } from 'react';
import { formats, newId } from '../data/defaults';
import { addDays, dayKey, mondayOf, parseDay } from '../data/dates';
import type { PlanConfig } from '../data/plan';
import { planScore } from '../data/tracker';
import { TODAY, weekMinutes, formatDuration, entryDay, projectById } from '../data/derive';
import type { SavedStat, Task, TaskStatus } from '../data/types';
import { useApp } from '../state';
import { evaluateStat } from '../lib/stats';
import { buildBundle, download, parseBundle, toMarkdown } from '../lib/io';
import { loadPrefs, requestPermission, savePrefs } from '../lib/reminders';
import { Bars } from '../components/Charts';
import { MonthlyGrid } from '../components/Tracker';
import { SignOutButton } from '../components/AuthGate';
import { Icon } from '../components/Icon';


/* ---------------- Tasks ---------------- */

export function Tasks() {
  const { tasks, projects, upsertTask, removeTask } = useApp();
  const [draft, setDraft] = useState<Task | null>(null);
  const cols: [TaskStatus, string][] = [
    ['todo', 'To do'],
    ['doing', 'In progress'],
    ['done', 'Done'],
  ];
  const next: Record<TaskStatus, TaskStatus> = { todo: 'doing', doing: 'done', done: 'todo' };
  const open = projects.filter((p) => !p.archived);
  const isNew = draft && !tasks.some((t) => t.id === draft.id);

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Tasks</h1>
          <p className="sub">Tap the circle to move a task along, or its title to edit it.</p>
        </div>
        <button className="btn primary" onClick={() => setDraft({ id: newId(), projectId: open[0]?.id ?? '', title: '', status: 'todo' })}>
          <Icon name="plus" size={16} /> New task
        </button>
      </div>
      {draft && (
        <form
          className="panel task-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!draft.title.trim()) return;
            upsertTask({ ...draft, title: draft.title.trim() });
            setDraft(null);
          }}
        >
          <label>
            <span className="label">Task</span>
            <input className="input" autoFocus value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
          </label>
          <label>
            <span className="label">Project</span>
            <select className="select" value={draft.projectId} onChange={(e) => setDraft({ ...draft, projectId: e.target.value })}>
              <option value="">None</option>
              {open.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            <span className="label">Due</span>
            <input className="input" type="date" value={draft.due ?? ''} onChange={(e) => setDraft({ ...draft, due: e.target.value || undefined })} />
          </label>
          <div className="g-row">
            <button className="btn primary" disabled={!draft.title.trim()}>
              {isNew ? 'Add task' : 'Save'}
            </button>
            <button type="button" className="btn ghost" onClick={() => setDraft(null)}>
              Cancel
            </button>
            {!isNew && (
              <button
                type="button"
                className="btn ghost"
                onClick={() => {
                  removeTask(draft.id);
                  setDraft(null);
                }}
              >
                Delete
              </button>
            )}
          </div>
        </form>
      )}
      <div className="task-cols">
        {cols.map(([status, label]) => {
          const list = tasks.filter((t) => t.status === status);
          return (
            <section key={status} className="task-col">
              <h2>
                {label} <span>{list.length}</span>
              </h2>
              {list.map((t) => {
                const p = projectById(t.projectId);
                const overdue = t.due && parseDay(t.due) < TODAY && status !== 'done';
                return (
                  <div key={t.id} className={`task row pc-${p?.color ?? 1}${status === 'done' ? ' done' : ''}`}>
                    <button
                      className={`state s-${status}`}
                      aria-label={`${t.title}: ${label}. Move to ${cols.find(([k]) => k === next[status])![1]}`}
                      onClick={() => upsertTask({ ...t, status: next[t.status] })}
                    >
                      {status === 'done' && <Icon name="check" size={14} />}
                    </button>
                    <button className="link-btn" onClick={() => setDraft(t)}>
                      <span className="t">{t.title}</span>
                      <span className="m">
                        {p && <span>{p.name}</span>}
                        {t.due && (
                          <span className={overdue ? 'overdue' : ''}>
                            {overdue ? 'Overdue, ' : 'Due '}
                            {parseDay(t.due).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}
                          </span>
                        )}
                        {t.note && <span>{t.note}</span>}
                      </span>
                    </button>
                  </div>
                );
              })}
            </section>
          );
        })}
      </div>
    </>
  );
}

/* ---------------- Statistics ---------------- */

export function Stats() {
  const { entries, projects, savedStats, upsertStat, notify } = useApp();
  const [name, setName] = useState('');
  const [expr, setExpr] = useState("count(sec.lab-attempt where rooted == true)");
  const ctx = useMemo(() => ({ entries, projects, formats }), [entries, projects]);
  const preview = useMemo(() => evaluateStat(expr, ctx), [expr, ctx]);

  const save = () => {
    if (!name.trim()) {
      notify('Give the statistic a name');
      return;
    }
    upsertStat({ id: newId(), name: name.trim(), expr, result: '', detail: '' });
    setName('');
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Statistics</h1>
          <p className="sub">Calculated from your entries. Training numbers are on the Progress page.</p>
        </div>
      </div>

      <section className="panel" style={{ marginBottom: 20 }}>
        <div className="panel-head">
          <h2>Consistency this month</h2>
          <span className="hint">From your tracker ticks</span>
        </div>
        <MonthlyGrid month={TODAY} />
      </section>

      <div className="grid-2">
        <div className="stack">
          <section className="panel">
            <div className="panel-head">
              <h2>Your statistics</h2>
              <span className="hint">Live from your entries</span>
            </div>
            <div className="stat-list">
              {savedStats.length === 0 && <p className="hint">None yet. Create one on the right.</p>}
              {savedStats.map((s) => (
                <StatRow key={s.id} stat={s} ctx={ctx} />
              ))}
            </div>
          </section>
        </div>

        <div className="stack">
          <section className="panel">
            <div className="panel-head">
              <h2>Time this week</h2>
            </div>
            <Bars rows={weekMinutes(entries)} />
          </section>

          <section className="panel">
            <h2 style={{ marginBottom: 12 }}>New statistic</h2>
            <label className="label" htmlFor="stat-name">
              Name
            </label>
            <input
              id="stat-name"
              className="input"
              placeholder="e.g. Rooted boxes"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
            <label className="label" htmlFor="expr" style={{ marginTop: 12 }}>
              Expression
            </label>
            <textarea
              id="expr"
              className="textarea expr-box"
              value={expr}
              onChange={(e) => setExpr(e.target.value)}
              spellCheck={false}
            />
            <div className="expr-out">
              <span className="hint">{preview.error ?? 'Preview over all entries'}</span>
              <b>{preview.display}</b>
            </div>
            <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
              <button className="btn primary" onClick={save}>
                Save statistic
              </button>
            </div>
            <p className="hint" style={{ marginTop: 10 }}>
              Try: <code>avg(sec.durationMin)</code>, <code>pct(sec.lab-attempt where rooted == true)</code>,{' '}
              <code>sum(mind.reading.pages)</code>.
            </p>
          </section>
        </div>
      </div>
    </>
  );
}

function StatRow({ stat, ctx }: { stat: SavedStat; ctx: any }) {
  const res = useMemo(() => evaluateStat(stat.expr, ctx), [stat.expr, ctx]);
  return (
    <div className="stat-item">
      <strong>{stat.name}</strong>
      <span className="res">{res.display}</span>
      <code>{stat.expr}</code>
    </div>
  );
}

/* ---------------- Review ---------------- */

export function Review() {
  const { entries, workouts, reviews, allTicks, points, saveReview, notify } = useApp();
  const [kind, setKind] = useState<'week' | 'month'>('week');
  // One review per week (kept under its Sunday) or per month (its first day).
  const sunday = addDays(mondayOf(TODAY), 6);
  const first = new Date(TODAY.getFullYear(), TODAY.getMonth(), 1);
  const from = kind === 'week' ? mondayOf(TODAY) : first;
  const to = kind === 'week' ? sunday : new Date(TODAY.getFullYear(), TODAY.getMonth() + 1, 0);
  const period = dayKey(kind === 'week' ? sunday : first);
  const saved = reviews.find((r) => r.kind === kind && r.period === period);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  useEffect(() => {
    setAnswers(saved?.fields ?? {});
    // Load when you switch period; typing isn't overwritten by other changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, period]);

  const inside = (d: Date) => d >= from && d <= to;
  const list = entries.filter((e) => inside(entryDay(e.at)));
  const trained = workouts.filter((w) => w.finishedAt && inside(parseDay(w.day)));
  const minutes = list.reduce((s, e) => s + e.durationMin, 0);
  const earned = Object.entries(points.byDay).reduce((s, [k, n]) => (inside(parseDay(k)) ? s + n : s), 0);
  const plan = planScore(mondayOf(TODAY), allTicks);
  const facts: [string, string][] = [
    [String(trained.length), trained.length === 1 ? 'Session finished' : 'Sessions finished'],
    [kind === 'week' && plan.due ? `${plan.done}/49` : String(new Set(trained.map((w) => w.day)).size), kind === 'week' && plan.due ? 'Plan score' : 'Days trained'],
    [earned.toLocaleString('en-GB'), 'Points'],
    [formatDuration(minutes) || '0m', 'Study and work logged'],
    [String(list.filter((e) => e.formatKey === 'lab-attempt').length), 'Lab attempts'],
    [String(list.length), 'Entries'],
  ];
  const past = [...reviews].filter((r) => r !== saved).sort((a, b) => b.period.localeCompare(a.period));

  const prompts =
    kind === 'week'
      ? ['What went well this week?', 'What got in the way?', 'One thing to change next week']
      : ['What moved forward this month?', 'What kept slipping?', 'Which part of the routine needs changing?'];

  return (
    <div className="review">
      <div className="page-head">
        <div>
          <h1>{kind === 'week' ? 'Weekly review' : 'Monthly review'}</h1>
          <p className="sub">
            {kind === 'week' ? 'Week ending ' : 'Month of '}
            {parseDay(period).toLocaleDateString('en-GB', kind === 'week' ? { day: 'numeric', month: 'long' } : { month: 'long', year: 'numeric' })}
          </p>
        </div>
        <div className="seg" role="group" aria-label="Review type">
          <button aria-pressed={kind === 'week'} onClick={() => setKind('week')}>
            Weekly
          </button>
          <button aria-pressed={kind === 'month'} onClick={() => setKind('month')}>
            Monthly
          </button>
        </div>
      </div>

      <div className="review-body">
        <div>
          <h2>{kind === 'week' ? 'This week' : 'This month'} in numbers</h2>
          <div className="review-facts">
            {facts.map(([n, w]) => (
              <div key={w}>
                <div className="n">{n}</div>
                <div className="w">{w}</div>
              </div>
            ))}
          </div>
          {past.length > 0 && (
            <div className="past">
              <h2>Earlier reviews</h2>
              {past.slice(0, 8).map((r) => (
                <details key={r.kind + r.period}>
                  <summary>
                    {r.kind === 'week' ? 'Week ending ' : ''}
                    {parseDay(r.period).toLocaleDateString('en-GB', r.kind === 'week' ? { day: 'numeric', month: 'long' } : { month: 'long', year: 'numeric' })}
                  </summary>
                  {Object.entries(r.fields).map(([q, a]) =>
                    a ? (
                      <p key={q}>
                        <b>{q}</b>
                        {a}
                      </p>
                    ) : null,
                  )}
                </details>
              ))}
            </div>
          )}
        </div>
        <div>
          <h2 style={{ marginBottom: 16 }}>Reflection</h2>
          {prompts.map((p, i) => (
            <div key={p} className="prompt-block">
              <label className="label" htmlFor={`p${i}`}>
                {p}
              </label>
              <textarea
                id={`p${i}`}
                className="textarea"
                value={answers[p] ?? ''}
                onChange={(e) => setAnswers((a) => ({ ...a, [p]: e.target.value }))}
              />
            </div>
          ))}
          <div style={{ display: 'flex', gap: 8, marginTop: 24 }}>
            <button
              className="btn primary"
              disabled={!prompts.some((p) => answers[p]?.trim())}
              onClick={() => {
                saveReview({ kind, period, fields: answers });
                notify(saved ? 'Review updated' : 'Review saved. +40 points');
              }}
            >
              {saved ? 'Update review' : 'Save review'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Settings ---------------- */

export function Settings() {
  const { snapshot, restore, local, example, setExample, saveState, email, config, setConfig, notify } = useApp();
  const [pending, setPending] = useState<ReturnType<typeof parseBundle> | null>(null);
  const plan = (patch: Partial<PlanConfig>) => setConfig(patch);
  const [theme, setTheme] = useState<string>(document.documentElement.dataset.theme ?? 'system');
  const [prefs, setPrefs] = useState(loadPrefs());

  const applyTheme = (t: string) => {
    setTheme(t);
    try {
      localStorage.setItem('logbook.theme', t);
    } catch {
      /* ignore */
    }
    if (t === 'system') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = t;
  };

  const doExport = (fmt: 'json' | 'md') => {
    if (import.meta.env.MODE === 'singlefile') return notify('Downloads are off in this preview. They work in the real app.');
    const bundle = buildBundle(snapshot());
    if (fmt === 'json') download('logbook-export.json', JSON.stringify(bundle, null, 2), 'application/json');
    else download('logbook-export.md', toMarkdown(bundle), 'text/markdown');
  };

  const doImport = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      try {
        setPending(parseBundle(String(reader.result)));
      } catch (e: any) {
        notify(e.message ?? 'Could not read that file');
      }
    };
    reader.readAsText(file);
  };

  const toggleReminders = async () => {
    if (!prefs.enabled) {
      const ok = await requestPermission();
      if (!ok) {
        notify('Allow notifications in your browser to enable reminders');
        return;
      }
    }
    const nextPrefs = { ...prefs, enabled: !prefs.enabled };
    setPrefs(nextPrefs);
    savePrefs(nextPrefs);
  };

  const setHour = (h: number) => {
    const nextPrefs = { ...prefs, hour: h };
    setPrefs(nextPrefs);
    savePrefs(nextPrefs);
  };

  return (
    <div>
      <div className="page-head">
        <div>
          <h1>Settings</h1>
        </div>
      </div>
      <div className="settings-grid">
        <section className="panel">
          <h2 style={{ marginBottom: 4 }}>Training plan</h2>
          <div className="setting">
            <div>
              <strong>Week 1 starts</strong>
              <p className="d">Always a Monday. Pick any day and it moves to that week’s Monday.</p>
            </div>
            <input type="date" className="input" style={{ width: 160 }} aria-label="Week 1 starts" value={config.start} onChange={(e) => e.target.value && plan({ start: dayKey(mondayOf(parseDay(e.target.value))) })} />
          </div>
          <div className="setting">
            <div>
              <strong>Nights a week after January</strong>
              <p className="d">6 for the full split, 4 in a busy term, 3 in exam weeks.</p>
            </div>
            <div className="seg" role="group" aria-label="Nights a week">
              {([6, 4, 3] as const).map((n) => (
                <button key={n} aria-pressed={config.nights === n} onClick={() => plan({ nights: n })}>
                  {n}
                </button>
              ))}
            </div>
          </div>
          <div className="setting">
            <div>
              <strong>Pool available</strong>
              <p className="d">Off swaps the pool night for a 30-minute incline walk.</p>
            </div>
            <button className="btn" aria-pressed={config.pool} onClick={() => plan({ pool: !config.pool })}>
              {config.pool ? 'On' : 'Off'}
            </button>
          </div>
          <div className="setting">
            <div>
              <strong>My day ends at</strong>
              <p className="d">Anything you do before this time counts for the day before, so midnight sessions land on the right day.</p>
            </div>
            <select className="select" style={{ width: 110 }} aria-label="My day ends at" value={config.dayEnds} onChange={(e) => plan({ dayEnds: Number(e.target.value) })}>
              {[0, 1, 2, 3, 4, 5, 6].map((h) => (
                <option key={h} value={h}>
                  {String(h).padStart(2, '0')}:00
                </option>
              ))}
            </select>
          </div>
        </section>

        <section className="panel">
          <h2 style={{ marginBottom: 4 }}>Appearance</h2>
          <div className="setting">
            <div>
              <strong>Theme</strong>
            </div>
            <div className="seg" role="group" aria-label="Theme">
              {['system', 'light', 'dark'].map((t) => (
                <button key={t} aria-pressed={theme === t} onClick={() => applyTheme(t)}>
                  {t[0].toUpperCase() + t.slice(1)}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="panel">
          <h2 style={{ marginBottom: 4 }}>Reminders</h2>
          <div className="setting">
            <div>
              <strong>Daily reminder</strong>
              <p className="d">A browser notification if boxes are still unticked. Works while the app is open.</p>
            </div>
            <button className="btn" onClick={toggleReminders}>
              {prefs.enabled ? 'On' : 'Off'}
            </button>
          </div>
          {prefs.enabled && (
            <div className="setting">
              <div>
                <strong>Remind me at</strong>
              </div>
              <select className="select" style={{ width: 120 }} value={prefs.hour} onChange={(e) => setHour(Number(e.target.value))}>
                {Array.from({ length: 24 }, (_, h) => (
                  <option key={h} value={h}>
                    {String(h).padStart(2, '0')}:00
                  </option>
                ))}
              </select>
            </div>
          )}
        </section>

        <section className="panel">
          <h2 style={{ marginBottom: 4 }}>Your data</h2>
          <div className="setting">
            <div>
              <strong>Export</strong>
              <p className="d">A JSON backup, or Markdown you can read anywhere.</p>
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button className="btn" onClick={() => doExport('json')}>
                <Icon name="download" size={16} /> JSON
              </button>
              <button className="btn" onClick={() => doExport('md')}>
                <Icon name="download" size={16} /> Markdown
              </button>
            </div>
          </div>
          <div className="setting">
            <div>
              <strong>Import</strong>
              <p className="d">Restore a JSON backup. It replaces what’s here, so export first.</p>
            </div>
            <label className="btn" style={{ cursor: 'pointer' }}>
              <Icon name="upload" size={16} /> Choose file
              <input
                type="file"
                accept="application/json"
                style={{ display: 'none' }}
                onChange={(e) => {
                  if (e.target.files?.[0]) doImport(e.target.files[0]);
                  e.target.value = '';
                }}
              />
            </label>
          </div>
          {pending && (
            <div className="notice" style={{ marginTop: 12 }}>
              <p>
                This backup has {pending.workouts.length} sessions, {pending.entries.length} entries and {Object.keys(pending.ticks).length} ticks. Replace your current logbook with it?
              </p>
              <div className="g-row" style={{ marginTop: 10 }}>
                <button
                  className="btn primary small"
                  onClick={() => {
                    restore(pending)
                      .then(() => notify('Backup restored'))
                      .catch(() => notify('The backup couldn’t be restored'));
                    setPending(null);
                  }}
                >
                  Replace
                </button>
                <button className="btn ghost small" onClick={() => setPending(null)}>
                  Cancel
                </button>
              </div>
            </div>
          )}
          <div className="setting">
            <div>
              <strong>Example data</strong>
              <p className="d">See what the app looks like in week 4. Your own logbook is left alone.</p>
            </div>
            <button className="btn" onClick={() => setExample(!example)}>
              {example ? 'Back to mine' : 'Show example'}
            </button>
          </div>
        </section>

        <section className="panel">
          <h2 style={{ marginBottom: 4 }}>Account</h2>
          <div className="setting">
            <div>
              <strong>{local ? 'This device only' : (email ?? 'Signed in')}</strong>
              <p className="d">
                {local
                  ? saveState === 'memory'
                    ? 'This browser isn’t letting the app store anything, so changes disappear when you close it. Export a backup to keep them.'
                    : 'Saved in this browser. Clearing site data removes it, so export a backup now and then.'
                  : 'Saved to your account and available on every device.'}
              </p>
            </div>
            <SignOutButton />
          </div>
        </section>
      </div>
    </div>
  );
}
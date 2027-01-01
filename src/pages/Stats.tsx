import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { LineChart } from '../components/Charts';
import { Icon } from '../components/Icon';
import { addDays, dayKey, mondayOf, parseDay } from '../data/dates';
import { formats, newId } from '../data/defaults';
import { entriesFor, entryDay, entryTitle, formatDuration, projectById, TODAY } from '../data/derive';
import { shortName } from '../data/exercises';
import { buckets, dayRows, firstDay, habitStats, mean, patterns, rate, sum, toCsv, training, weekdays, type DayRow } from '../data/insights';
import { exOfKey } from '../data/plan';
import { setsDone } from '../data/points';
import { rand, readSavings } from '../data/savings';
import { dayScore, dueOn, groupLabels, habitDetail, tickKey } from '../data/tracker';
import type { SavedStat } from '../data/types';
import { download } from '../lib/io';
import { evaluateStat } from '../lib/stats';
import { useApp } from '../state';

type Period = '7' | '30' | '90' | 'all';
const PERIODS: [Period, string][] = [
  ['7', '7 days'],
  ['30', '30 days'],
  ['90', '90 days'],
  ['all', 'All'],
];
const n0 = (n: number) => Math.round(n).toLocaleString('en-GB');
const n1 = (n: number) => (Math.round(n * 10) / 10).toLocaleString('en-GB');
const mins = (n: number) => formatDuration(Math.round(n)) || '0m';
const nice = (k: string) => parseDay(k).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

export function Stats() {
  const { allTicks, workouts, entries, daily, checkins, points, streak, settings, notify } = useApp();
  const [period, setPeriod] = useState<Period>('30');
  const money = useMemo(() => readSavings(settings), [settings]);
  const src = { ticks: allTicks, workouts, entries, daily, checkins, byDay: points.byDay, saved: money.byDay, dayOf: entryDay, today: TODAY };
  const today = dayKey(TODAY);
  const d = useMemo(() => {
    // Averages start with this routine; ticks from the old one only show in the year.
    const earliest = firstDay(src) ?? TODAY;
    const moved = settings.routine?.movedOn ? parseDay(settings.routine.movedOn) : earliest;
    const first = moved > earliest && moved <= TODAY ? moved : earliest;
    const want = period === 'all' ? first : addDays(TODAY, 1 - Number(period));
    const from = want < first ? first : want;
    const rows = dayRows(src, from, TODAY);
    // Only compare with the period before if it was recorded in full.
    const len = Number(period);
    const beforeFrom = period === 'all' ? null : addDays(want, -len);
    const before = beforeFrom && beforeFrom >= first ? dayRows(src, beforeFrom, addDays(want, -1)) : null;
    return {
      first,
      from,
      rows,
      before,
      all: dayRows(src, first, TODAY),
      year: dayRows(src, earliest, TODAY),
      train: training(workouts, dayKey(from), today),
      trainBefore: before ? training(workouts, before[0].key, before[before.length - 1].key) : null,
      habits: habitStats(allTicks, rows, first, TODAY, settings.streaksBefore),
      patterns: patterns(rows, allTicks),
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [period, allTicks, workouts, entries, daily, checkins, points, settings, today]);
  const empty = !Object.keys(allTicks).length && !workouts.length && !entries.length && !Object.keys(daily).length && !money.list.length;

  const csv = () => {
    if (import.meta.env.MODE === 'singlefile') return notify('Downloads are off in this preview. They work in the real app.');
    download('logbook-daily.csv', toCsv(d.all, allTicks, workouts), 'text/csv');
  };

  const r = d.rows;
  const b = d.before;
  const tiles: { label: string; value: string; now?: number; was?: number; unit?: string }[] = [
    { label: 'Points', value: n0(sum(r.map((x) => x.points))), now: sum(r.map((x) => x.points)), was: b ? sum(b.map((x) => x.points)) : undefined },
    { label: 'Boxes ticked', value: rate(r) === undefined ? '–' : `${n0(rate(r)!)}%`, now: rate(r), was: b ? rate(b) : undefined, unit: ' pts' },
    { label: 'Sessions', value: String(d.train.sessions.length), now: d.train.sessions.length, was: d.trainBefore?.sessions.length },
    { label: 'Sets', value: n0(sum(r.map((x) => x.sets))), now: sum(r.map((x) => x.sets)), was: b ? sum(b.map((x) => x.sets)) : undefined },
    { label: 'Training time', value: mins(sum(r.map((x) => x.trainMin))), now: sum(r.map((x) => x.trainMin)), was: b ? sum(b.map((x) => x.trainMin)) : undefined, unit: ' min' },
    { label: 'Study and work', value: mins(sum(r.map((x) => x.studyMin))), now: sum(r.map((x) => x.studyMin)), was: b ? sum(b.map((x) => x.studyMin)) : undefined, unit: ' min' },
  ];

  return (
    <div className="stats">
      <div className="page-head">
        <div>
          <h1>Stats</h1>
          <p className="sub">{empty ? 'Your first tick starts the record.' : `${d.all.length} ${d.all.length === 1 ? 'day' : 'days'} on record, since ${nice(dayKey(d.first))}.`}</p>
        </div>
        <button className="btn" onClick={csv} disabled={empty}>
          <Icon name="download" size={16} /> Daily log (CSV)
        </button>
      </div>

      <Year rows={d.year} />

      <div className="stats-bar">
        <div className="seg" role="group" aria-label="Period">
          {PERIODS.map(([k, l]) => (
            <button key={k} aria-pressed={period === k} onClick={() => setPeriod(k)}>
              {l}
            </button>
          ))}
        </div>
        <span className="hint">
          {b ? 'Changes compare with the same number of days before.' : 'Changes appear once there’s an earlier period to compare with.'}
        </span>
      </div>

      <div className="tiles">
        {tiles.map((t) => (
          <div key={t.label} className="tile">
            <span>{t.label}</span>
            <b>{t.value}</b>
            {t.now !== undefined && t.was !== undefined && <Delta n={t.now - t.was} unit={t.unit} />}
          </div>
        ))}
      </div>

      <div className="grid-2">
        <div className="stack">
          <PointsChart rows={r} />
          <BoxTable list={d.habits} />
          <Training t={d.train} day={sum(r.map((x) => x.walk ?? 0))} />
        </div>
        <div className="stack">
          <Records rows={d.all} bestStreak={streak.best} />
          <section className="panel">
            <h2>By weekday</h2>
            <p className="hint gap">Share of planned boxes ticked.</p>
            <HBars rows={weekdays(r).map((w) => ({ label: w.label, value: w.value ?? 0, text: w.value === undefined ? '–' : `${n0(w.value)}%` }))} max={100} />
          </section>
          <Patterns list={d.patterns} />
          <Body rows={r} />
          <Study from={d.from} />
        </div>
      </div>
      <Custom />
    </div>
  );
}

function Delta({ n, unit = '' }: { n: number; unit?: string }) {
  const v = Math.round(n);
  if (!v) return <small>No change</small>;
  return (
    <small className={v > 0 ? 'up' : 'down'}>
      {v > 0 ? '▲' : '▼'} {n0(Math.abs(v))}
      {unit} {v > 0 ? 'more' : 'less'}
    </small>
  );
}

/* ---------- the year, and everything from one day ---------- */
function Year({ rows }: { rows: DayRow[] }) {
  const [year, setYear] = useState(TODAY.getFullYear());
  const [picked, setPicked] = useState(dayKey(TODAY));
  const box = useRef<HTMLDivElement>(null);
  const by = useMemo(() => new Map(rows.map((r) => [r.key, r])), [rows]);
  const { allTicks } = useApp();
  const start = mondayOf(new Date(year, 0, 1));
  const weeks: Date[][] = [];
  for (let m = start; m <= new Date(year, 11, 31); m = addDays(m, 7)) weeks.push(Array.from({ length: 7 }, (_, i) => addDays(m, i)));
  const firstYear = rows[0]?.date.getFullYear() ?? year;
  useEffect(() => {
    const el = box.current?.querySelector<HTMLElement>('.now');
    if (el && box.current) box.current.scrollLeft = el.offsetLeft - box.current.clientWidth / 2;
  }, [year]);
  const level = (d: Date) => {
    const r = by.get(dayKey(d));
    if (!r?.done) return 0;
    const s = dayScore(d, allTicks);
    const p = s.due ? s.done / s.due : 1;
    return p >= 1 ? 4 : p >= 0.7 ? 3 : p >= 0.4 ? 2 : 1;
  };
  return (
    <section className="panel year">
      <div className="panel-head">
        <h2>Your {year}</h2>
        <span className="g-row">
          {year > firstYear && (
            <button className="btn ghost small" onClick={() => setYear(year - 1)}>
              <Icon name="left" size={16} /> {year - 1}
            </button>
          )}
          {year < TODAY.getFullYear() && (
            <button className="btn ghost small" onClick={() => setYear(year + 1)}>
              {year + 1} <Icon name="right" size={16} />
            </button>
          )}
          <span className="heat-key" aria-hidden>
            None {[0, 1, 2, 3, 4].map((l) => <i key={l} className={`l${l}`} />)} All boxes
          </span>
        </span>
      </div>
      <div className="heat-wrap" ref={box}>
        <div className="heat" style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(13px, 1fr))` }}>
          {weeks.map((w, i) => {
            const first = w.find((d) => d.getDate() === 1 && d.getFullYear() === year);
            return (
              <div key={i} className="heat-w">
                <span>{first ? first.toLocaleDateString('en-GB', { month: 'short' }) : ''}</span>
                {w.map((d) => {
                  const k = dayKey(d);
                  const future = d > TODAY;
                  if (d.getFullYear() !== year) return <i key={k} className="out" />;
                  return (
                    <button
                      key={k}
                      className={`l${level(d)}${future ? ' future' : ''}${+d === +TODAY ? ' now' : ''}${picked === k ? ' picked' : ''}`}
                      disabled={future}
                      tabIndex={by.has(k) ? 0 : -1}
                      title={`${d.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}${future ? '' : `: ${by.get(k)?.done ?? 0} boxes, ${by.get(k)?.points ?? 0} points`}`}
                      aria-label={`${d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}, ${by.get(k)?.done ?? 0} boxes ticked`}
                      onClick={() => setPicked(k)}
                    />
                  );
                })}
              </div>
            );
          })}
        </div>
      </div>
      <DayRecord k={picked} row={by.get(picked)} />
    </section>
  );
}

function DayRecord({ k, row }: { k: string; row?: DayRow }) {
  const { allTicks, workouts, entries, checkins } = useApp();
  const date = parseDay(k);
  const due = dueOn(date);
  const on = due.filter((h) => allTicks[tickKey(date, h.id)]);
  const off = due.filter((h) => !allTicks[tickKey(date, h.id)]);
  const w = workouts.filter((x) => x.day === k && setsDone(x));
  const e = entries.filter((x) => dayKey(entryDay(x.at)) === k);
  const c = checkins.find((x) => x.day === k);
  const facts = [
    row?.sleep && `${row.sleep} h sleep`,
    row?.mood && `Mood ${row.mood}/5`,
    row?.steps && `${n0(row.steps)} steps`,
    row?.walk && `${row.walk} min daytime treadmill`,
    (c?.weight ?? row?.weight) && `${c?.weight ?? row?.weight} kg`,
    c?.waist && `Waist ${c.waist} cm`,
    row?.saved && `${rand(row.saved)} saved`,
  ].filter(Boolean);
  const open = +date === +TODAY;
  return (
    <div className="day-rec" aria-live="polite">
      <div className="day-rec-head">
        <h3>{date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</h3>
        <b>{row?.points ?? 0} points</b>
        <span>
          {on.length} of {due.length} boxes
        </span>
        {facts.map((f) => (
          <span key={String(f)}>{f}</span>
        ))}
      </div>
      {!on.length && !w.length && !e.length && !facts.length ? (
        <p className="hint">{open ? 'Nothing recorded yet today.' : 'Nothing recorded.'}</p>
      ) : (
        <div className="day-rec-cols">
          <div>
            <h4>Ticked</h4>
            <p>{on.map((h) => h.label).join(', ') || 'None'}</p>
            {off.length > 0 && (
              <>
                <h4>{open ? 'Still open' : 'Missed'}</h4>
                <p className="muted">{off.map((h) => h.label).join(', ')}</p>
              </>
            )}
          </div>
          <div>
            <h4>Training</h4>
            {w.length ? (
              w.map((x) => (
                <details key={x.id}>
                  <summary>
                    {x.title}: {setsDone(x)} sets{x.durationMin ? `, ${mins(x.durationMin)}` : ''}
                    {x.effort ? `, effort ${x.effort}/10` : ''}
                  </summary>
                  <ul>
                    {Object.entries(x.sets)
                      .filter(([, l]) => l.done.some((v) => v !== null))
                      .map(([key, l]) => (
                        <li key={key}>
                          {shortName(exOfKey(key))}: <b>{l.done.filter((v) => v !== null).join(', ')}</b> {l.unit}
                        </li>
                      ))}
                  </ul>
                  {x.note && <p>{x.note}</p>}
                </details>
              ))
            ) : (
              <p className="muted">
                No sets logged. <Link to={`/train?day=${k}`}>Open session</Link>
              </p>
            )}
          </div>
          <div>
            <h4>Logged</h4>
            {e.length ? (
              <ul>
                {e.map((x) => (
                  <li key={x.id}>
                    {entryTitle(x)}
                    <span className="muted">
                      {' '}
                      {projectById(x.projectId)?.name}
                      {x.durationMin ? `, ${mins(x.durationMin)}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="muted">No entries</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/* ---------- charts ---------- */
function PointsChart({ rows }: { rows: DayRow[] }) {
  const [what, setWhat] = useState<'points' | 'sets' | 'trainMin' | 'studyMin' | 'saved'>('points');
  const [at, setAt] = useState<number | null>(null);
  const list = buckets(rows).map((b) => ({ ...b, v: Math.max(0, sum(b.rows.map((r) => r[what]))) }));
  const top = Math.max(1, ...list.map((l) => l.v));
  const weekly = rows.length > 31;
  const every = Math.ceil(list.length / 7);
  const text = (v: number) => what === 'saved' ? rand(Math.round(v)) : (what === 'points' || what === 'sets' ? n0(v) : mins(v));
  const shown = at !== null ? list[at] : undefined;
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>{weekly ? 'Week by week' : 'Day by day'}</h2>
        <select className="select slim" aria-label="Show" value={what} onChange={(e) => setWhat(e.target.value as typeof what)}>
          <option value="points">Points</option>
          <option value="sets">Sets</option>
          <option value="trainMin">Training time</option>
          <option value="studyMin">Study and work time</option>
          <option value="saved">Savings</option>
        </select>
      </div>
      <p className="readout">
        {shown ? (
          <>
            <b>{text(shown.v)}</b> {shown.long}
          </>
        ) : (
          <>
            <b>{text(sum(list.map((l) => l.v)) / (list.length || 1))}</b> average a {weekly ? 'week' : 'day'}
          </>
        )}
      </p>
      <div className="cols" onMouseLeave={() => setAt(null)}>
        <span className="cols-top">{text(top)}</span>
        {list.map((l, i) => (
          <button key={l.long} className={at === i ? 'on' : ''} aria-label={`${l.long}: ${text(l.v)}`} onMouseEnter={() => setAt(i)} onFocus={() => setAt(i)} onClick={() => setAt(i)}>
            <i style={{ height: `${(l.v / top) * 100}%` }} />
            <small>{(list.length - 1 - i) % every === 0 ? l.label : ''}</small>
          </button>
        ))}
      </div>
    </section>
  );
}

function HBars({ rows, max }: { rows: { label: string; value: number; text: string }[]; max?: number }) {
  const top = max ?? Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="hbars">
      {rows.map((r) => (
        <div key={r.label} title={`${r.label}: ${r.text}`}>
          <span>{r.label}</span>
          <span className="hbar">
            <i style={{ width: `${(r.value / top) * 100}%` }} />
          </span>
          <b>{r.text}</b>
        </div>
      ))}
    </div>
  );
}

function BoxTable({ list }: { list: ReturnType<typeof habitStats> }) {
  const [sort, setSort] = useState<'weak' | 'streak' | 'group'>('group');
  const rows = [...list].sort((a, b) => (sort === 'weak' ? (a.pct ?? 101) - (b.pct ?? 101) : sort === 'streak' ? b.streak - a.streak : 0));
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Every box</h2>
        <select className="select slim" aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
          <option value="group">In order</option>
          <option value="weak">Weakest first</option>
          <option value="streak">Longest streak first</option>
        </select>
      </div>
      <div className="tbl-wrap">
        <table className="tbl stat-tbl">
          <thead>
            <tr>
              <th>Box</th>
              <th>Done</th>
              <th className="wide">Rate</th>
              <th>Streak</th>
              <th>Best</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.habit.id}>
                <th title={habitDetail(s.habit, TODAY)}>
                  <span className={`dot pc-${groupLabels[s.habit.group].color}`} /> {s.habit.label}
                </th>
                <td>
                  {s.done}/{s.due}
                </td>
                <td className="wide">
                  <span className="hbar">
                    <i style={{ width: `${s.pct ?? 0}%` }} />
                  </span>
                  {s.pct === undefined ? '–' : `${n0(s.pct)}%`}
                </td>
                <td>{s.streak}</td>
                <td>{s.best}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="hint gap">Streaks count planned days in a row and use your whole record. Today’s open boxes aren’t counted as missed.</p>
    </section>
  );
}

function Training({ t, day }: { t: ReturnType<typeof training>; day: number }) {
  const [all, setAll] = useState(false);
  const list = all ? t.exercises : t.exercises.slice(0, 8);
  return (
    <section className="panel">
      <h2>Training</h2>
      {!t.sessions.length && !day ? (
        <p className="hint gap">Log a set on the Train page and the numbers start here.</p>
      ) : (
        <>
          <dl className="facts">
            {(
              [
                ['Reps', n0(t.reps)],
                ['Time under hold', `${n0(t.held / 60)} min`],
                ['Treadmill', `${n0(t.walk + day)} min`],
                ['Average effort', t.effort ? `${n1(t.effort)}/10` : '–'],
                ['New bests', String(t.newBests)],
              ] as [string, string][]
            ).map(([l, v]) => (
              <div key={l}>
                <dt>{l}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <h3>Sets by area</h3>
          <HBars rows={t.areas.map((a) => ({ ...a, text: String(a.value) }))} />
          <h3>By exercise</h3>
          <div className="tbl-wrap">
            <table className="tbl stat-tbl">
              <thead>
                <tr>
                  <th>Exercise</th>
                  <th>Sets</th>
                  <th>Total</th>
                  <th>Best</th>
                  <th>Change</th>
                </tr>
              </thead>
              <tbody>
                {list.map((e) => (
                  <tr key={e.id + e.unit}>
                    <th>{e.name}</th>
                    <td>{e.sets}</td>
                    <td>
                      {n0(e.total)} {e.unit}
                    </td>
                    <td>{e.best}</td>
                    <td>{e.sessions < 2 ? '–' : e.last === e.first ? 'Same' : `${e.last > e.first ? '+' : '−'}${Math.abs(e.last - e.first)}`}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {t.exercises.length > 8 && (
            <button className="btn ghost small" onClick={() => setAll(!all)}>
              {all ? 'Show fewer' : `Show all ${t.exercises.length}`}
            </button>
          )}
          <p className="hint gap">Change is your best set in the latest session against the first one in this period.</p>
        </>
      )}
    </section>
  );
}

function Records({ rows, bestStreak }: { rows: DayRow[]; bestStreak: number }) {
  const top = (k: 'points' | 'sets' | 'studyMin' | 'steps' | 'saved') => rows.reduce<DayRow | undefined>((a, r) => ((r[k] ?? 0) > (a?.[k] ?? 0) ? r : a), undefined);
  const weeks = new Map<string, number>();
  rows.forEach((r) => weeks.set(dayKey(mondayOf(r.date)), (weeks.get(dayKey(mondayOf(r.date))) ?? 0) + r.points));
  const week = [...weeks.entries()].sort((a, b) => b[1] - a[1])[0];
  const perfect = rows.filter((r) => r.due >= 5 && r.done === r.due && +r.date !== +TODAY).length;
  const list: [string, string, string?][] = [
    ['Longest streak', `${bestStreak} ${bestStreak === 1 ? 'day' : 'days'}`],
    ['Perfect days', String(perfect)],
    ['Best day', `${top('points')?.points ?? 0} points`, top('points')?.key],
    ['Best week', `${n0(week?.[1] ?? 0)} points`, week?.[1] ? week[0] : undefined],
    ['Most sets in a day', String(top('sets')?.sets ?? 0), top('sets')?.key],
    ['Most study in a day', mins(top('studyMin')?.studyMin ?? 0), top('studyMin')?.key],
    ['Most saved in a day', rand(top('saved')?.saved ?? 0), top('saved')?.key],
    ['Most steps', n0(top('steps')?.steps ?? 0), top('steps')?.key],
  ];
  return (
    <section className="panel">
      <h2>All-time records</h2>
      <dl className="recs">
        {list.map(([l, v, k]) => (
          <div key={l}>
            <dt>{l}</dt>
            <dd>
              {v}
              {k && <small>{l === 'Best week' ? `week of ${nice(k)}` : nice(k)}</small>}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

function Patterns({ list }: { list: ReturnType<typeof patterns> }) {
  return (
    <section className="panel">
      <h2>Patterns</h2>
      {list.length ? (
        <>
          <div className="pats">
            {list.map((p) => (
              <div key={p.what + p.a}>
                <h3>{p.what}</h3>
                <HBars
                  max={100}
                  rows={[
                    { label: p.a, value: p.av, text: `${n0(p.av)}%` },
                    { label: p.b, value: p.bv, text: `${n0(p.bv)}%` },
                  ]}
                />
                <p className="hint">
                  {p.an} days against {p.bn}
                </p>
              </div>
            ))}
          </div>
          <p className="hint gap">These go together in your record. That doesn’t prove one causes the other.</p>
        </>
      ) : (
        <p className="hint gap">This compares things like good sleep against your results. It needs at least 5 days of each kind, so log sleep and mood on the Today page.</p>
      )}
    </section>
  );
}

function Body({ rows }: { rows: DayRow[] }) {
  const b = buckets(rows);
  const line = (k: 'sleep' | 'steps' | 'mood') =>
    b.flatMap((x) => {
      const v = mean(x.rows.map((r) => r[k]).filter((n): n is number => !!n));
      return v === undefined ? [] : [{ label: x.label, value: k === 'steps' ? Math.round(v) : Math.round(v * 10) / 10 }];
    });
  const items = [
    { k: 'sleep' as const, name: 'Sleep', unit: ' h', f: (n: number) => `${n1(n)} h` },
    { k: 'steps' as const, name: 'Steps', unit: '', f: n0 },
    { k: 'mood' as const, name: 'Mood', unit: '/5', f: (n: number) => `${n1(n)}/5` },
  ];
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Sleep, steps, mood</h2>
        <Link to="/progress">Waist and weight</Link>
      </div>
      {items.map((i) => {
        const data = line(i.k);
        const avg = mean(rows.map((r) => r[i.k]).filter((n): n is number => !!n));
        return (
          <div key={i.k} className="body-line">
            <p>
              <b>{i.name}</b> {avg === undefined ? <span className="hint">Nothing logged in this period</span> : <span>{i.f(avg)} average</span>}
            </p>
            {data.length > 1 && <LineChart data={data} unit={i.unit} color="var(--p1)" height={150} range={i.k === 'mood' ? [1, 5] : undefined} />}
          </div>
        );
      })}
    </section>
  );
}

function Study({ from }: { from: Date }) {
  const { entries, projects } = useApp();
  const list = entries.filter((e) => entryDay(e.at) >= from);
  const labs = list.filter((e) => e.formatKey === 'lab-attempt');
  const pages = sum(list.filter((e) => e.formatKey === 'reading').map((e) => Number(e.values.pages) || 0));
  return (
    <section className="panel">
      <h2>Study and work</h2>
      {list.length ? (
        <>
          <dl className="facts">
            {(
              [
                ['Study sessions', String(list.filter((e) => e.formatKey === 'study-session').length)],
                ['Labs rooted', `${labs.filter((e) => e.values.rooted === true).length}/${labs.length}`],
                ['Pages read', n0(pages)],
              ] as [string, string][]
            ).map(([l, v]) => (
              <div key={l}>
                <dt>{l}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          <h3>Time by project</h3>
          <HBars
            rows={projects
              .filter((p) => !p.archived)
              .map((p) => ({ label: p.name, value: sum(entriesFor(p.id, list).map((e) => e.durationMin)) }))
              .map((x) => ({ ...x, text: mins(x.value) }))}
          />
        </>
      ) : (
        <p className="hint gap">Ticking CPTS counts the day. Use Log entry to also record how long, what topic and which box.</p>
      )}
    </section>
  );
}

/* ---------- your own formulas ---------- */
function Custom() {
  const { entries, projects, savedStats, upsertStat, notify } = useApp();
  const [name, setName] = useState('');
  const [expr, setExpr] = useState('count(sec.lab-attempt where rooted == true)');
  const ctx = { entries, projects, formats };
  const preview = evaluateStat(expr, ctx);
  return (
    <details className="panel custom">
      <summary>Your own statistics</summary>
      <div className="grid-2" style={{ marginTop: 18 }}>
        <div className="stat-list">
          {savedStats.map((s: SavedStat) => (
            <div key={s.id} className="stat-item">
              <strong>{s.name}</strong>
              <span className="res">{evaluateStat(s.expr, ctx).display}</span>
              <code>{s.expr}</code>
            </div>
          ))}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim() || preview.error) return notify(preview.error ?? 'Give the statistic a name');
            upsertStat({ id: newId(), name: name.trim(), expr, result: '', detail: '' });
            setName('');
          }}
        >
          <label className="label" htmlFor="stat-name">
            Name
          </label>
          <input id="stat-name" className="input" value={name} onChange={(e) => setName(e.target.value)} />
          <label className="label" htmlFor="expr" style={{ marginTop: 12 }}>
            Formula
          </label>
          <textarea id="expr" className="textarea expr-box" value={expr} onChange={(e) => setExpr(e.target.value)} spellCheck={false} />
          <div className="expr-out">
            <span className="hint">{preview.error ?? 'Over all entries'}</span>
            <b>{preview.display}</b>
          </div>
          <button className="btn primary" style={{ marginTop: 12 }}>
            Save statistic
          </button>
          <p className="hint" style={{ marginTop: 10 }}>
            Try <code>avg(sec.durationMin)</code> or <code>sum(mind.reading.pages)</code>.
          </p>
        </form>
      </div>
    </details>
  );
}

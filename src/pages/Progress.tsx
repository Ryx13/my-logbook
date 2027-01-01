import { useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { LineChart } from '../components/Charts';
import { Thumb } from '../components/Figure';
import { Icon } from '../components/Icon';
import { addDays, dayKey, mondayOf, parseDay } from '../data/dates';
import { TODAY } from '../data/derive';
import { exercises, shortName } from '../data/exercises';
import { exOfKey, sessionFor, SKILLS } from '../data/plan';
import { bests, coreStreak, PTS, RANKS } from '../data/points';
import { coreLabels, cores, planDayScore, planScore } from '../data/tracker';
import { MILESTONES as MILES } from '../data/defaults';
import type { CheckIn } from '../data/types';
import { useApp } from '../state';

const short = (k: string) => parseDay(k).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });

export function Progress() {
  const { hash } = useLocation();
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' });
  }, [hash]);
  return (
    <>
      <div className="page-head">
        <h1>Progress</h1>
      </div>
      <Level />
      <div className="grid-2">
        <div className="stack">
          <Path />
          <Measures />
          <Strength />
        </div>
        <div className="stack">
          <CheckInForm />
          <Skills />
          <Milestones />
        </div>
      </div>
    </>
  );
}

function Level() {
  const { level, points, streak, allTicks } = useApp();
  return (
    <section className="level-card">
      <div className="level-main">
        <b className="level-n">{level.level}</b>
        <div>
          <h2>{level.rank.name}</h2>
          <p>
            {points.total.toLocaleString('en-GB')} points. {level.toNext} more to level {level.level + 1}.
          </p>
          <span className="lvl-bar">
            <span style={{ width: `${(level.into / level.span) * 100}%` }} />
          </span>
        </div>
      </div>
      <ol className="ranks" aria-label="Ranks">
        {RANKS.map((r) => (
          <li key={r.name} className={level.level >= r.level ? 'got' : ''} aria-current={r === level.rank ? 'step' : undefined}>
            <i />
            <b>{r.name}</b>
            <small>Level {r.level}</small>
          </li>
        ))}
      </ol>
      <dl className="streaks4">
        <div>
          <dt>Streak</dt>
          <dd>{streak.current}</dd>
          <small>Best {streak.best}</small>
        </div>
        {cores.map((c) => (
          <div key={c}>
            <dt>{coreLabels[c].name}</dt>
            <dd>{coreStreak(c, allTicks, TODAY)}</dd>
            <small>in a row</small>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** The 28-day path, or the current four weeks once Part 1 is over. */
function Path() {
  const { config, allTicks } = useApp();
  const start = parseDay(config.start);
  const day28 = addDays(start, 27);
  const late = TODAY > day28;
  const from = late ? addDays(mondayOf(TODAY), -21) : start;
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>{late ? 'Last 4 weeks' : 'Your 28 days'}</h2>
        <span className="hint">7 plan boxes a day, 49 a week</span>
      </div>
      <div className="path">
        {[0, 1, 2, 3].map((w) => {
          const mon = addDays(from, w * 7);
          const s = planScore(mon, allTicks);
          return (
            <div key={w} className="path-row">
              <span className="path-w">{late ? short(dayKey(mon)) : `Week ${w + 1}`}</span>
              {Array.from({ length: 7 }, (_, i) => {
                const d = addDays(mon, i);
                const p = planDayScore(d, allTicks);
                const future = d > TODAY;
                return (
                  <span
                    key={i}
                    className={`path-d${+d === +TODAY ? ' now' : ''}${!future && p.due > 0 && p.done === p.due ? ' full' : ''}`}
                    title={`${short(dayKey(d))}: ${sessionFor(d).title}${future ? '' : `, ${p.done} of ${p.due}`}`}
                  >
                    <i style={{ height: future || !p.due ? 0 : `${(p.done / p.due) * 100}%` }} />
                    <b>{future || !p.due ? '' : p.done}</b>
                  </span>
                );
              })}
              <span className={`path-s${s.done >= 40 ? ' good' : ''}`}>{mon > TODAY ? '' : `${s.done}/49`}</span>
            </div>
          );
        })}
      </div>
      <p className="hint">40 or more in a week means the plan is working. Below 35, fix the habits before changing the plan.</p>
    </section>
  );
}

function Measures() {
  const { checkins, daily } = useApp();
  const waist = checkins.filter((c) => c.waist);
  const weeks = useMemo(() => weeklyWeight(daily, checkins), [daily, checkins]);
  const first = waist[0];
  const last = waist[waist.length - 1];
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Waist</h2>
        {waist.length > 1 && (
          <b className="num">
            {diff(last.waist! - first.waist!)}<small> cm since {short(first.day)}</small>
          </b>
        )}
      </div>
      {waist.length > 1 ? (
        <LineChart data={waist.map((c) => ({ label: short(c.day), value: c.waist! }))} unit=" cm" color="var(--accent-line)" />
      ) : (
        <p className="hint">{waist.length ? `First measurement: ${first.waist} cm. The line starts with your next check-in.` : 'Your first check-in starts this chart.'}</p>
      )}
      {weeks.length > 1 && (
        <>
          <div className="panel-head" style={{ marginTop: 26 }}>
            <h2>Weight, weekly average</h2>
            <b className="num">
              {diff(weeks[weeks.length - 1].value - weeks[0].value)}<small> kg</small>
            </b>
          </div>
          <LineChart data={weeks} unit=" kg" color="var(--p1)" height={150} />
        </>
      )}
    </section>
  );
}
const diff = (n: number) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${Math.abs(Math.round(n * 10) / 10)}`;

function weeklyWeight(daily: ReturnType<typeof useApp>['daily'], checkins: CheckIn[]) {
  const by = new Map<string, number[]>();
  const add = (k: string, v: number) => {
    const w = dayKey(mondayOf(parseDay(k)));
    by.set(w, [...(by.get(w) ?? []), v]);
  };
  Object.entries(daily).forEach(([k, m]) => m.weight && add(k, m.weight));
  // Without daily weights, use the one from the check-in.
  checkins.forEach((c) => c.weight && !by.has(dayKey(mondayOf(parseDay(c.day)))) && add(c.day, c.weight));
  return [...by.entries()].sort().map(([k, v]) => ({ label: short(k), value: Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 }));
}

function Strength() {
  const { workouts } = useApp();
  const all = bests(workouts);
  const series = useMemo(() => {
    const out: Record<string, { label: string; value: number }[]> = {};
    [...workouts]
      .sort((a, b) => a.day.localeCompare(b.day))
      .forEach((w) => {
        const day: Record<string, number> = {};
        Object.entries(w.sets).forEach(([k, l]) => {
          if (l.unit === 'min' || k.startsWith('warm:')) return;
          const id = `${exOfKey(k)}|${l.unit}`;
          const v = Math.max(0, ...l.done.map((x) => x ?? 0));
          if (v) day[id] = Math.max(day[id] ?? 0, v);
        });
        Object.entries(day).forEach(([id, value]) => (out[id] ??= []).push({ label: short(w.day), value }));
      });
    return out;
  }, [workouts]);
  const ids = Object.keys(series).filter((id) => series[id].length > 1 && exercises[id.split('|')[0]]);
  const [pick, setPick] = useState('');
  const id = ids.includes(pick) ? pick : (ids.find((i) => i.startsWith('pushup|reps')) ?? ids[0]);
  const recent = all.filter((b) => !b.first && exercises[b.ex]).slice(-5).reverse();
  const unitName = (u: string) => (u === 's' ? 'seconds' : 'reps');
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Strength</h2>
        {id && (
          <select className="select slim" aria-label="Exercise" value={id} onChange={(e) => setPick(e.target.value)}>
            {ids.map((i) => (
              <option key={i} value={i}>
                {shortName(i.split('|')[0])}, {unitName(i.split('|')[1])}
              </option>
            ))}
          </select>
        )}
      </div>
      {id ? (
        <LineChart data={series[id].slice(-12)} unit={id.endsWith('|s') ? ' s' : ' reps'} color="var(--p1)" />
      ) : (
        <p className="hint">Log the same exercise in two sessions and your best set starts to chart here.</p>
      )}
      {recent.length > 0 && (
        <>
          <h3 className="side-h" style={{ marginTop: 20 }}>Latest bests, +{PTS.best} each</h3>
          <ul className="bests">
            {recent.map((b, i) => (
              <li key={i}>
                <Thumb ex={b.ex} />
                <span>{shortName(b.ex)}</span>
                <b>
                  {b.value} {b.unit}
                </b>
                <small>{short(b.day)}</small>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

const FIELDS: [keyof CheckIn, string, string][] = [
  ['waist', 'Waist', 'cm'],
  ['weight', 'Weight', 'kg'],
  ['pushups', 'Max push-ups', 'reps'],
  ['pullups', 'Max pull-ups', 'reps'],
  ['plank', 'Plank', 's'],
  ['height', 'Height', 'cm'],
];
function CheckInForm() {
  const { checkins, daily, setDaily, saveCheckin, notify } = useApp();
  const [day, setDay] = useState(dayKey(TODAY));
  const saved = checkins.find((c) => c.day === day);
  const [form, setForm] = useState<Record<string, string>>({});
  const [photos, setPhotos] = useState(false);
  useEffect(() => {
    setForm(Object.fromEntries(FIELDS.map(([k]) => [k, saved?.[k] !== undefined ? String(saved[k]) : ''])));
    setPhotos(!!saved?.photos);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, saved]);
  const n = (v?: string) => {
    const x = parseFloat((v ?? '').replace(',', '.'));
    return Number.isFinite(x) && x > 0 ? x : undefined;
  };
  const any = FIELDS.some(([k]) => n(form[k]));
  const first = !checkins.length;
  const todayWeight = daily[dayKey(TODAY)]?.weight;
  return (
    <section className="panel" id="checkin">
      <div className="panel-head">
        <h2>{first ? 'Day 1 measurements' : 'Check-in'}</h2>
        <span className="hint">+{PTS.checkin} points</span>
      </div>
      <p className="hint" style={{ marginBottom: 14 }}>Morning, after the toilet, before food. Tape at your belly button, relaxed.</p>
      <label className="label" htmlFor="ci-day">Date</label>
      <input id="ci-day" type="date" className="input" max={dayKey(TODAY)} value={day} onChange={(e) => e.target.value && setDay(e.target.value)} />
      <div className="fields">
        {FIELDS.map(([k, l, u]) => (
          <label key={k}>
            <span>{l}</span>
            <span className="unit">
              <input className="input" inputMode="decimal" value={form[k] ?? ''} onChange={(e) => setForm({ ...form, [k]: e.target.value })} />
              <small>{u}</small>
            </span>
          </label>
        ))}
      </div>
      <label className="check" style={{ margin: '14px 0' }}>
        <input type="checkbox" checked={photos} onChange={(e) => setPhotos(e.target.checked)} /> Front and side photos taken
      </label>
      <button
        className="btn primary"
        disabled={!any}
        onClick={() => {
          const vals = Object.fromEntries(FIELDS.map(([k]) => [k, n(form[k])]));
          const whole = (v?: number) => (v === undefined ? undefined : Math.round(v));
          saveCheckin({ day, ...vals, pushups: whole(vals.pushups), pullups: whole(vals.pullups), plank: whole(vals.plank), photos });
          notify(saved ? 'Check-in updated' : `Check-in saved. +${PTS.checkin} points`);
        }}
      >
        {saved ? 'Update check-in' : 'Save check-in'}
      </button>
      <div className="quick-weight">
        <label htmlFor="qw">
          This morning’s weight
          <small>Optional. Only weekly averages are charted.</small>
        </label>
        <span className="unit">
          <input id="qw" className="input" inputMode="decimal" key={String(todayWeight)} defaultValue={todayWeight ?? ''} onBlur={(e) => {
            const v = n(e.target.value);
            if (v !== todayWeight) setDaily(TODAY, { weight: v });
          }} />
          <small>kg</small>
        </span>
      </div>
    </section>
  );
}

function Skills() {
  const { settings, setSetting } = useApp();
  const skills: Record<string, number> = settings.skills ?? {};
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Skills</h2>
        <span className="hint">+{PTS.skill} per stage</span>
      </div>
      <p className="hint" style={{ marginBottom: 14 }}>Tap a stage when you pass its test two sessions in a row. The star is a realistic 3-month target.</p>
      <div className="skills">
        {SKILLS.map((s) => {
          const at = skills[s.id] ?? 0;
          return (
            <div key={s.id}>
              <p>
                <b>{s.name}</b> <small>Test: {s.test}</small>
              </p>
              <div className="stages">
                {s.stages.map((st, i) => (
                  <button
                    key={st}
                    className={i < at ? 'got' : i === at ? 'next' : ''}
                    aria-pressed={i < at}
                    onClick={() => setSetting('skills', { ...skills, [s.id]: i < at ? i : i + 1 })}
                    title={st}
                  >
                    <i>{i < at ? <Icon name="check" size={14} /> : i === s.star ? '★' : i + 1}</i>
                    <span>{st}</span>
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

export function Milestones() {
  const { settings, setSetting } = useApp();
  const done: Record<string, boolean> = settings.milestones ?? {};
  const list: string[] = settings.milestoneList ?? MILES;
  const n = list.filter((m) => done[m]).length;
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>OSCP milestones</h2>
        <span className="hint">
          {n} of {list.length}, +{PTS.milestone} each
        </span>
      </div>
      <ul className="miles">
        {list.map((m) => (
          <li key={m}>
            <label className="check">
              <input type="checkbox" checked={!!done[m]} onChange={(e) => setSetting('milestones', { ...done, [m]: e.target.checked })} />
              <span>{m}</span>
            </label>
          </li>
        ))}
      </ul>
    </section>
  );
}

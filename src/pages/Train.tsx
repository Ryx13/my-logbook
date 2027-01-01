import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Cues, Figures, Thumb } from '../components/Figure';
import { Guided, nameOf, stepsOf } from '../components/Guided';
import { Icon } from '../components/Icon';
import { newId } from '../data/defaults';
import { dayKey, TODAY } from '../data/derive';
import { addDays, mondayOf, parseDay } from '../data/dates';
import { exerciseIds, exercises, shortName } from '../data/exercises';
import { aim, itemKey, sessionFor, targetText, WALK, type Block, type Item, type Session } from '../data/plan';
import { bests, PTS, setsDone } from '../data/points';
import type { Workout } from '../data/types';
import { useApp } from '../state';

type Tab = 'session' | 'library' | 'guide';
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function Train() {
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as Tab) || 'session';
  const dayParam = params.get('day');
  const date = dayParam && /^\d{4}-\d\d-\d\d$/.test(dayParam) ? parseDay(dayParam) : TODAY;
  const go = (t: Tab) => setParams(t === 'session' ? {} : { tab: t });
  const pick = (d: Date) => setParams(+d === +TODAY ? {} : { day: dayKey(d) });

  return (
    <>
      <div className="page-head">
        <h1>Train</h1>
        <div className="seg" role="group" aria-label="Section">
          {(
            [
              ['session', 'Session'],
              ['library', 'Exercises'],
              ['guide', 'Plan guide'],
            ] as [Tab, string][]
          ).map(([k, l]) => (
            <button key={k} aria-pressed={tab === k} onClick={() => go(k)}>
              {l}
            </button>
          ))}
        </div>
      </div>
      {tab === 'session' && (
        <>
          <WeekPicker date={date} onPick={pick} />
          <SessionView key={dayKey(date)} date={date} />
        </>
      )}
      {tab === 'library' && <Library />}
      {tab === 'guide' && <Guide />}
    </>
  );
}

function WeekPicker({ date, onPick }: { date: Date; onPick: (d: Date) => void }) {
  const { workouts } = useApp();
  const mon = mondayOf(date);
  return (
    <div className="wk">
      <button className="btn ghost small" aria-label="Previous week" onClick={() => onPick(addDays(date, -7))}>
        <Icon name="left" size={18} />
      </button>
      <div className="wk-days">
        {DAYS.map((n, i) => {
          const d = addDays(mon, i);
          const s = sessionFor(d);
          const done = workouts.some((w) => w.day === dayKey(d) && w.finishedAt);
          return (
            <button key={n} aria-pressed={+d === +date} className={`wk-day${+d === +TODAY ? ' today' : ''}${done ? ' done' : ''}`} onClick={() => onPick(d)}>
              <span>{n}</span>
              <b>{d.getDate()}</b>
              <small>{done ? 'Done' : s.title.replace('Session ', '').replace(/:.*/, '')}</small>
            </button>
          );
        })}
      </div>
      <button className="btn ghost small" aria-label="Next week" onClick={() => onPick(addDays(date, 7))}>
        <Icon name="right" size={18} />
      </button>
    </div>
  );
}

function SessionView({ date }: { date: Date }) {
  const { workouts, saveWorkout, removeWorkout, notify, config } = useApp();
  const session = sessionFor(date);
  const day = dayKey(date);
  const workout = workouts.find((w) => w.day === day && w.sessionKey === session.key);
  const [guided, setGuided] = useState(false);
  const [finishing, setFinishing] = useState(false);
  const future = date > TODAY;
  const steps = stepsOf(session, workout?.swapped ?? {});
  const total = steps.length;
  const done = steps.filter((s) => (workout?.sets[s.key]?.done[s.set] ?? null) !== null).length;
  const finished = !!workout?.finishedAt;

  const base = (): Workout =>
    workout ?? { id: newId(), day, sessionKey: session.key, title: session.title, startedAt: new Date().toISOString(), durationMin: 0, sets: {}, swapped: {} };

  /** The last time you did this exercise, before this day. */
  const lastTime = (item: Item): number[] | undefined => {
    const tail = `:${item.ex ?? item.name}`;
    const w = [...workouts]
      .filter((x) => x.day < day)
      .sort((a, b) => b.day.localeCompare(a.day))
      .find((x) => Object.entries(x.sets).some(([k, l]) => k.endsWith(tail) && l.unit === item.t.unit && l.done.some((v) => v !== null)));
    const hit = w && Object.entries(w.sets).find(([k, l]) => k.endsWith(tail) && l.unit === item.t.unit);
    return hit ? hit[1].done.filter((v): v is number => v !== null) : undefined;
  };
  const suggest = (key: string, item: Item, set: number): number => {
    const before = workout?.sets[key]?.done.slice(0, set).filter((v): v is number => v !== null);
    if (before?.length) return before[before.length - 1];
    // "Your max − 2" has no fixed target, so start from last time.
    if (item.t.text && item.t.sets > 1) return lastTime(item)?.[0] ?? item.t.lo;
    return aim(item.t, date);
  };
  const log = (key: string, item: Item, set: number, value: number | null) => {
    const w = base();
    const old = w.sets[key]?.done ?? [];
    const next = Array.from({ length: Math.max(item.t.sets, old.length) }, (_, i) => (i === set ? value : (old[i] ?? null)));
    saveWorkout({ ...w, sets: { ...w.sets, [key]: { unit: item.t.unit, done: next } } });
  };
  const swap = (key: string) => {
    const w = base();
    saveWorkout({ ...w, swapped: { ...w.swapped, [key]: !w.swapped[key] } });
  };
  const finish = (effort?: number, note?: string) => {
    const w = base();
    const mins = Math.round((Date.now() - +new Date(w.startedAt)) / 60_000);
    const planned = parseInt(session.time, 10) || 30;
    // Filled in afterwards, or left open for hours: use the planned time.
    const durationMin = mins >= 5 && mins <= 180 ? mins : planned;
    saveWorkout({ ...w, title: session.title, finishedAt: new Date().toISOString(), durationMin, effort, note });
    setFinishing(false);
    const records = bests([...workouts.filter((x) => x.id !== w.id), w]).filter((b) => b.day === day && !b.first);
    notify(
      records.length
        ? `Session done. ${records.length === 1 ? 'New best' : `${records.length} new bests`}: ${shortName(records[0].ex)}, ${records[0].value}${records[0].unit === 's' ? ' s' : ''}`
        : `Session done. +${30 + setsDone(w) * PTS.set} points`,
    );
  };

  return (
    <div className="train">
      <section className={`session-head k-${session.kind}`}>
        <div>
          <p className="when">
            {+date === +TODAY ? 'Today' : date.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })} · {session.when}
          </p>
          <h2>{session.title}</h2>
          <p>
            {session.summary}
            {session.time && `. ${session.time}.`}
          </p>
        </div>
        {session.kind !== 'rest' && !future && (
          <div className="session-actions">
            {finished ? (
              <>
                <span className="done-badge">
                  <Icon name="check" size={18} /> Finished{workout!.durationMin ? `, ${workout!.durationMin} min` : ''}
                </span>
                <button className="btn small" onClick={() => saveWorkout({ ...workout!, finishedAt: undefined })}>
                  Reopen
                </button>
              </>
            ) : (
              <>
                <button className="btn primary big" onClick={() => setGuided(true)}>
                  <Icon name="play" /> {done ? 'Continue' : 'Start session'}
                </button>
                <button className="btn" onClick={() => setFinishing(true)}>
                  Finish
                </button>
              </>
            )}
          </div>
        )}
        {total > 0 && (
          <div className="session-bar" role="img" aria-label={`${done} of ${total} sets done`}>
            <div style={{ width: `${(done / total) * 100}%` }} />
          </div>
        )}
      </section>

      {session.safety && (
        <p className="safety">
          <b>{session.kind === 'pool' ? 'Night pool safety.' : 'Good to know.'}</b> {session.safety}
        </p>
      )}
      {finishing && <FinishForm done={done} total={total} onSave={finish} onCancel={() => setFinishing(false)} />}

      {session.blocks.map((b) => (
        <BlockView key={b.id} block={b} workout={workout} date={date} locked={future || finished} lastTime={lastTime} suggest={suggest} onLog={log} onSwap={swap} />
      ))}
      {session.kind === 'recovery' && (
        <p className="hint">
          <Link to="/progress#checkin">{day < config.start ? 'Record your Day 1 measurements' : 'Do your Sunday check-in'}</Link>
        </p>
      )}
      {session.kind !== 'recovery' && session.kind !== 'rest' && (
        <p className="hint">Stop any exercise that causes sharp or joint pain. Muscle burn is fine.</p>
      )}
      {workout && !finished && done === 0 && (
        <button className="btn ghost small" onClick={() => removeWorkout(workout.id)}>
          Clear this session
        </button>
      )}

      {guided && (
        <Guided
          session={session}
          workout={workout}
          date={date}
          suggest={suggest}
          onLog={log}
          onClose={() => setGuided(false)}
          onFinish={() => {
            setGuided(false);
            setFinishing(true);
            window.scrollTo({ top: 0 });
          }}
        />
      )}
    </div>
  );
}

function FinishForm({ done, total, onSave, onCancel }: { done: number; total: number; onSave: (e?: number, n?: string) => void; onCancel: () => void }) {
  const [effort, setEffort] = useState<number>();
  const [note, setNote] = useState('');
  return (
    <section className="panel finish">
      <h3>How hard was it?</h3>
      <p className="hint">
        {done} of {total} sets ticked. {done < total ? 'A shorter session still counts.' : 'Every set done.'}
      </p>
      <div className="rating" role="group" aria-label="Effort from 1 to 10">
        {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
          <button key={n} aria-pressed={effort === n} onClick={() => setEffort(effort === n ? undefined : n)}>
            {n}
          </button>
        ))}
      </div>
      <input className="input" placeholder="Note for next time (optional)" aria-label="Note" value={note} onChange={(e) => setNote(e.target.value)} />
      <div className="g-row">
        <button className="btn primary" onClick={() => onSave(effort, note.trim() || undefined)}>
          Save session
        </button>
        <button className="btn ghost" onClick={onCancel}>
          Not yet
        </button>
      </div>
    </section>
  );
}

function BlockView({
  block,
  workout,
  date,
  locked,
  lastTime,
  suggest,
  onLog,
  onSwap,
}: {
  block: Block;
  workout?: Workout;
  date: Date;
  locked: boolean;
  lastTime: (i: Item) => number[] | undefined;
  suggest: (key: string, item: Item, set: number) => number;
  onLog: (key: string, item: Item, set: number, v: number | null) => void;
  onSwap: (key: string) => void;
}) {
  return (
    <section className="block">
      <div className="block-head">
        <h3>{block.title}</h3>
        {block.note && <p className="hint">{block.note}</p>}
      </div>
      <div className="ex-list">
        {block.items.map((raw) => {
          const rawKey = itemKey(block, raw);
          const item = raw.alt && workout?.swapped[rawKey] ? raw.alt.item : raw;
          return (
            <ExerciseRow
              key={rawKey}
              item={item}
              k={itemKey(block, item)}
              circuit={!!block.circuit}
              log={workout?.sets[itemKey(block, item)]?.done ?? []}
              date={date}
              locked={locked}
              last={lastTime(item)}
              suggest={suggest}
              onLog={onLog}
              swapLabel={raw.alt ? (item === raw ? raw.alt.label : nameOf(raw)) : undefined}
              onSwap={() => onSwap(rawKey)}
            />
          );
        })}
      </div>
    </section>
  );
}

function ExerciseRow({
  item,
  k,
  circuit,
  log,
  date,
  locked,
  last,
  suggest,
  onLog,
  swapLabel,
  onSwap,
}: {
  item: Item;
  k: string;
  circuit: boolean;
  log: (number | null)[];
  date: Date;
  locked: boolean;
  last?: number[];
  suggest: (key: string, item: Item, set: number) => number;
  onLog: (key: string, item: Item, set: number, v: number | null) => void;
  swapLabel?: string;
  onSwap: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [edit, setEdit] = useState<number | null>(null);
  const unit = item.t.unit;
  const bump = unit === 's' ? 5 : 1;
  const allDone = Array.from({ length: item.t.sets }, (_, i) => log[i] ?? null).every((v) => v !== null);
  const plain = (item.t.text && item.t.sets === 1) || unit === 'min';
  const range = item.t.hi !== undefined && unit !== 'min' ? `Aim for ${aim(item.t, date)} this week` : '';

  return (
    <article className={`ex${allDone ? ' done' : ''}${item.t.sets === 1 ? ' one' : ''}`}>
      <button className="ex-open" aria-expanded={open} disabled={!item.ex} onClick={() => setOpen((o) => !o)}>
        <Thumb ex={item.ex} />
        <span className="ex-text">
          <span className="ex-name">{nameOf(item)}</span>
          <span className="ex-target">{targetText(item.t)}</span>
          <span className="ex-meta">
            {[range, !circuit && item.t.rest ? `Rest ${item.t.rest >= 120 ? `${item.t.rest / 60} min` : `${item.t.rest} s`}` : '', last && !plain ? `Last time ${last.join(', ')}` : '']
              .filter(Boolean)
              .join(' · ')}
          </span>
        </span>
      </button>
      <div className="sets" role="group" aria-label={`${nameOf(item)} sets`}>
        {Array.from({ length: item.t.sets }, (_, i) => {
          const v = log[i] ?? null;
          return (
            <button
              key={i}
              className={`set${v !== null ? ' on' : ''}${edit === i ? ' editing' : ''}`}
              disabled={locked}
              aria-pressed={v !== null}
              aria-label={`Set ${i + 1}: ${v !== null ? `${v} ${unit} done. Tap to change` : 'not done. Tap when done'}`}
              onClick={() => {
                if (v === null) {
                  onLog(k, item, i, suggest(k, item, i));
                  setEdit(plain ? null : i);
                } else if (plain) onLog(k, item, i, null);
                else setEdit(edit === i ? null : i);
              }}
            >
              {plain ? <Icon name="check" size={18} /> : (v ?? suggest(k, item, i))}
            </button>
          );
        })}
      </div>
      {edit !== null && (log[edit] ?? null) !== null && !locked && (
        <div className="set-edit">
          <span>Set {edit + 1}</span>
          <div className="stepper small" role="group" aria-label={`Set ${edit + 1}, ${unit}`}>
            <button aria-label="Less" onClick={() => onLog(k, item, edit, Math.max(1, log[edit]! - bump))}>
              <Icon name="minus" size={16} />
            </button>
            <b>
              {log[edit]}
              <small> {unit}</small>
            </b>
            <button aria-label="More" onClick={() => onLog(k, item, edit, log[edit]! + bump)}>
              <Icon name="plus" size={16} />
            </button>
          </div>
          <button
            className="btn ghost small"
            onClick={() => {
              onLog(k, item, edit, null);
              setEdit(null);
            }}
          >
            Undo set
          </button>
          <button className="btn small" onClick={() => setEdit(null)}>
            OK
          </button>
        </div>
      )}
      {item.note && <p className="ex-note">{item.note}</p>}
      {swapLabel && !locked && (
        <button className="btn ghost small ex-swap" onClick={onSwap}>
          <Icon name="swap" size={16} /> Swap to {swapLabel.toLowerCase()}
        </button>
      )}
      {open && item.ex && (
        <div className="ex-detail">
          <Figures ex={item.ex} />
          <Cues ex={item.ex} />
        </div>
      )}
    </article>
  );
}

/* ---------- Exercise library ---------- */
function Library() {
  const { workouts } = useApp();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState<string | null>(null);
  const top: Record<string, string> = {};
  bests(workouts).forEach((b) => (top[b.ex] = `${b.value} ${b.unit}`));
  const list = exerciseIds.filter((id) => exercises[id].name.toLowerCase().includes(q.trim().toLowerCase()));
  return (
    <>
      <div className="search" style={{ marginBottom: 20, maxWidth: 420 }}>
        <Icon name="search" size={18} />
        <input className="input" type="search" placeholder="Find an exercise" aria-label="Find an exercise" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {!list.length && <p className="empty">No exercise matches “{q}”.</p>}
      <div className="lib">
        {list.map((id) => (
          <article key={id} className={`lib-card${open === id ? ' open' : ''}`}>
            <button aria-expanded={open === id} onClick={() => setOpen(open === id ? null : id)}>
              <Figures ex={id} captions={open === id} />
              <span className="ex-name">{exercises[id].name}</span>
              {top[id] && <span className="lib-best">Best {top[id]}</span>}
            </button>
            {open === id && (
              <>
                <p className="ex-target">{exercises[id].target}</p>
                <Cues ex={id} />
              </>
            )}
          </article>
        ))}
      </div>
    </>
  );
}

/* ---------- Plan guide ---------- */
function Guide() {
  return (
    <div className="guide">
      <section className="panel">
        <h2>Treadmill settings</h2>
        <table className="tbl">
          <thead>
            <tr>
              <th>Week</th>
              <th>Speed (km/h)</th>
              <th>Incline</th>
              <th>After strength</th>
              <th>Saturday</th>
            </tr>
          </thead>
          <tbody>
            {WALK.map((w, i) =>
              w ? (
                <tr key={i}>
                  <th>{i}</th>
                  <td>{w.speed}</td>
                  <td>{w.incline}</td>
                  <td>{w.after} min</td>
                  <td>{w.long} min</td>
                </tr>
              ) : null,
            )}
          </tbody>
        </table>
        <p>Aim for about 6 out of 10: breathing hard, but able to say a short sentence. If the treadmill stops below a level, use its top level and add 0.3 km/h.</p>
        <ul>
          <li>Clip the safety key to your clothes. Start and stop standing on the side rails.</li>
          <li>Bring the incline and speed down gradually. Don’t jump off a moving belt.</li>
          <li>Unplug it when you’re done, in case of load-shedding surges.</li>
        </ul>
      </section>
      <section className="panel">
        <h2>Food</h2>
        <p>Build each main meal with your hand. No counting.</p>
        <table className="tbl">
          <tbody>
            {[
              ['Protein, ¼ plate', '1–2 palms', 'Chicken, 3 eggs, fish, mince, beans, amasi'],
              ['Vegetables, ½', '2 fists', 'Spinach, cabbage, butternut, salad'],
              ['Carbs, ¼', '1 cupped hand', 'Pap, rice, potatoes, brown bread, oats'],
              ['Fats', '1 thumb', 'Oil, peanut butter, cheese, avocado'],
            ].map((r) => (
              <tr key={r[0]}>
                <th>{r[0]}</th>
                <td>{r[1]}</td>
                <td>{r[2]}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <ul>
          <li>No sugary or fizzy drinks. Coffee and tea before 16:00 only.</li>
          <li>Go easy on salt and processed food.</li>
          <li>Vegetables at two meals, protein first at every meal.</li>
          <li>Dinner around 21:00. After training, only milk or yoghurt if you’re hungry.</li>
          <li>Eat slowly. Sweets and pastries at one relaxed meal a week.</li>
          <li>Never below 3 meals, and never skip protein.</li>
        </ul>
      </section>
      <section className="panel">
        <h2>Sleep</h2>
        <ul>
          <li>Same wake-up time every day, even after a bad night.</li>
          <li>After training: 3 minutes of slow breathing, a warm shower, dim lights, phone away.</li>
          <li>10 minutes of daylight within an hour of waking.</li>
          <li>Awake after 20 minutes? Get up, do something dull in dim light, go back when sleepy.</li>
        </ul>
      </section>
      <section className="panel">
        <h2>Gear and safety</h2>
        <ul>
          <li>Pull-up bar: test it with a gentle bounce every session. No swinging, kipping or muscle-ups.</li>
          <li>Door anchor: hinge side, door opening away from you, locked if possible. Tug hard first.</li>
          <li>Check tubes and clips for cracks. Replace damaged ones straight away.</li>
          <li>Clip-on tubes can’t be looped over a bar safely. Build pull-ups with slow negatives.</li>
          <li>Pool: someone in the house must know you’re in. Lights on, phone on the edge, no breath-hold drills.</li>
          <li>If you have a medical condition, check with a doctor before starting.</li>
        </ul>
      </section>
      <section className="panel">
        <h2>After January</h2>
        <ul>
          <li>When you hit the top of the range on every set, make the exercise harder next time.</li>
          <li>Every 5th week, do half the sets. The app switches this on for you.</li>
          <li>Pick 6, 4 or 3 nights a week in <Link to="/settings">Settings</Link>.</li>
        </ul>
      </section>
    </div>
  );
}

export type { Session };

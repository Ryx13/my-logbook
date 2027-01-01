import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Thumb } from '../components/Figure';
import { nameOf } from '../components/Guided';
import { Icon } from '../components/Icon';
import { MorningSteps, SkinSteps } from '../components/SkinSteps';
import { TickBox } from '../components/Tracker';
import { addDays, mondayOf } from '../data/dates';
import { dayKey, TODAY } from '../data/derive';
import { sessionFor, skinNight, targetText } from '../data/plan';
import { rand, readSavings, TOTAL } from '../data/savings';
import { dayHolds, type Streak } from '../data/points';
import { APP_STREAKS, habitRun, corePlanned, cores, dayScore, dueOn, groupLabels, groupOrder, habitDetail, planScore, pointsOf, scored, tickKey } from '../data/tracker';
import { maybeNotify } from '../lib/reminders';
import { useApp } from '../state';

export function Today() {
  const { allTicks, points, level, streak, workouts, tasks, projects } = useApp();
  const score = dayScore(TODAY, allTicks);
  useEffect(() => maybeNotify(score.due - score.done), [score.due, score.done]);
  const session = sessionFor(TODAY);
  const workout = workouts.find((w) => w.day === dayKey(TODAY) && w.sessionKey === session.key);
  const main = session.blocks.filter((b) => b.id !== 'warm').flatMap((b) => b.items);
  const shown = main.filter((i) => i.ex);
  const due = tasks.filter((t) => t.status !== 'done' && t.due).sort((a, b) => a.due!.localeCompare(b.due!)).slice(0, 4);
  const earned = points.byDay[dayKey(TODAY)] ?? 0;
  const sunday = TODAY.getDay() === 0;

  return (
    <div className="today">
      <header className="today-head">
        <div>
          <h1>{TODAY.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</h1>
          <p>{session.when}</p>
        </div>
        <Link to="/progress" className="lvl" aria-label={`Level ${level.level}, ${level.rank.name}. ${level.toNext} points to the next level`}>
          <b>{level.level}</b>
          <span>
            <strong>{level.rank.name}</strong>
            <span className="lvl-bar">
              <span style={{ width: `${(level.into / level.span) * 100}%` }} />
            </span>
            <small>{level.toNext} points to level {level.level + 1}</small>
          </span>
        </Link>
      </header>

      <WeekStrip streak={streak} />

      <div className="today-grid">
        <div className="stack">
          <section className={`hero k-${session.kind}`}>
            <div className="hero-top">
              <div>
                <p>{session.kind === 'recovery' || session.kind === 'rest' ? 'Today' : 'Tonight'}</p>
                <h2>{session.title}</h2>
                <p>{session.summary}{session.time && `. ${session.time}.`}</p>
              </div>
              {session.kind !== 'rest' && (
                <Link to="/train" className={`btn big ${workout?.finishedAt ? '' : 'primary'}`}>
                  {workout?.finishedAt ? (
                    <>
                      <Icon name="check" /> Finished
                    </>
                  ) : (
                    <>
                      <Icon name="play" /> {workout ? 'Continue' : 'Open session'}
                    </>
                  )}
                </Link>
              )}
            </div>
            {shown.length > 1 && (
              <ul className="hero-strip" aria-label="Exercises">
                {shown.map((i, n) => (
                  <li key={n}>
                    <Thumb ex={i.ex} />
                    <b>{nameOf(i)}</b>
                    <span>{targetText(i.t)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <Boxes earned={earned} score={score} />
        </div>

        <div className="stack">
          <Numbers />
          <SkinCard />
          <WeekScore />
          <SavingsCard />
          {sunday && (
            <section className="panel">
              <h2>Sunday</h2>
              <p className="hint" style={{ margin: '4px 0 14px' }}>Measure, then look back on the week. Each is worth 40 points.</p>
              <div className="g-row">
                <Link to="/progress#checkin" className="btn">Check-in</Link>
                <Link to="/review" className="btn">Weekly review</Link>
              </div>
            </section>
          )}
          {due.length > 0 && (
            <section className="panel">
              <div className="panel-head">
                <h2>Coming up</h2>
                <Link to="/tasks">All tasks</Link>
              </div>
              {due.map((t) => (
                <p key={t.id} className={`due-row pc-${projects.find((p) => p.id === t.projectId)?.color ?? 1}`}>
                  <span className="dot" /> {t.title}
                  <small>{new Date(t.due!).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</small>
                </p>
              ))}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}

/** Seven days as lanes that fill with the day's score, plus the streak. */
function WeekStrip({ streak }: { streak: Streak }) {
  const { allTicks } = useApp();
  const mon = mondayOf(TODAY);
  const planned = cores.filter((c) => corePlanned(c, TODAY)).length;
  const need = Math.max(1, planned - 1);
  return (
    <section className="strip" aria-label="This week">
      <div className={`streak-big${streak.todayDone ? ' lit' : ''}`}>
        <Icon name="flame" size={30} />
        <b>{streak.current}</b>
        <span>
          day streak
          <small>{streak.todayDone ? 'Today counts' : `Finish ${need} of ${planned} essentials`}</small>
        </span>
      </div>
      <ol className="lanes">
        {Array.from({ length: 7 }, (_, i) => {
          const d = addDays(mon, i);
          const s = dayScore(d, allTicks);
          const future = d > TODAY;
          const held = dayHolds(d, allTicks);
          const covered = streak.covered.has(dayKey(d));
          return (
            <li key={i} className={`${+d === +TODAY ? 'now' : ''}${held ? ' held' : ''}${covered ? ' covered' : ''}`}>
              <span className="lane" title={future ? undefined : covered ? 'Covered by a rest token' : `${s.done} of ${s.due} boxes`}>
                <span style={{ height: future || !s.due ? 0 : `${(s.done / s.due) * 100}%` }} />
                {held && <Icon name="check" size={16} />}
                {covered && <Icon name="shield" size={16} />}
              </span>
              {d.toLocaleDateString('en-GB', { weekday: 'short' })}
            </li>
          );
        })}
      </ol>
      <p className="tokens" title="Earned every 7 days of streak. Covers one missed day.">
        <Icon name="shield" size={18} /> <b>{streak.tokens}</b> rest {streak.tokens === 1 ? 'token' : 'tokens'}
      </p>
    </section>
  );
}

function Boxes({ earned, score }: { earned: number; score: { done: number; due: number } }) {
  const { allTicks, toggleTick, settings } = useApp();
  const due = dueOn(TODAY);
  const before: Record<string, number> = settings.streaksBefore ?? {};
  const left = score.due - score.done;
  const essentials = due.filter((h) => h.counts);
  const detail = (h: (typeof due)[number]) => {
    if (!h.key || !APP_STREAKS.includes(h.key)) return habitDetail(h, TODAY);
    const { run } = habitRun(h, allTicks, TODAY, TODAY, before[h.key]);
    return run ? `${run}-day streak` : h.detail;
  };
  const row = (h: (typeof due)[number], big = false) => {
    const on = !!allTicks[tickKey(TODAY, h.id)];
    return (
      <div key={h.id} className={`box pc-${groupLabels[h.group].color}${on ? ' on' : ''}${big ? ' big' : ''}`} onClick={(e) => (e.target as HTMLElement).closest('button') || toggleTick(TODAY, h)}>
        <TickBox habit={h} date={TODAY} label={h.label} />
        <span className="box-text">
          <b>{h.label}</b>
          <small>{detail(h)}</small>
        </span>
        <span className="pts">{scored(h) ? `+${pointsOf(h)}` : 'Optional'}</span>
      </div>
    );
  };
  return (
    <section className="panel boxes">
      <div className="panel-head">
        <h2>Today’s boxes</h2>
        <span className="earned">
          <b>{earned}</b> points today
        </span>
      </div>
      {essentials.length > 0 && (
        <>
          <h3>Essentials</h3>
          <div className="box-list">{essentials.map((h) => row(h, true))}</div>
        </>
      )}
      {groupOrder.map((g) => {
        const list = due.filter((h) => h.group === g && !h.counts);
        return list.length ? (
          <div key={g}>
            <h3>{groupLabels[g].name}</h3>
            <div className="box-list two">{list.map((h) => row(h))}</div>
          </div>
        ) : null;
      })}
      <p className="hint" style={{ marginTop: 14 }}>
        {left > 0 ? `${left} to go. Tick them all for a 25-point bonus.` : 'Every box ticked. Perfect day, +25.'}{' '}
        <Link to="/habits">Edit boxes</Link>
      </p>
    </section>
  );
}

/** The day's measurements. Everything here feeds the Stats page. */
function Numbers() {
  const { daily, setDaily } = useApp();
  const m = daily[dayKey(TODAY)] ?? {};
  const field = (k: 'sleep' | 'steps' | 'weight' | 'walk', label: string, unit: string, max: number) => (
    <label>
      <span>{label}</span>
      <span className="unit">
        <input
          className="input"
          inputMode="decimal"
          key={`${dayKey(TODAY)}-${m[k] ?? ''}`}
          defaultValue={m[k] ?? ''}
          onBlur={(e) => {
            const v = parseFloat(e.target.value.replace(/\s/g, '').replace(',', '.'));
            const ok = Number.isFinite(v) && v > 0 && v <= max ? (k === 'steps' || k === 'walk' ? Math.round(v) : v) : undefined;
            if (ok === undefined) e.target.value = '';
            if (ok !== m[k]) setDaily(TODAY, { [k]: ok });
          }}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        />
        {unit && <small>{unit}</small>}
      </span>
    </label>
  );
  return (
    <section className="panel numbers">
      <div className="panel-head">
        <h2>Today’s numbers</h2>
        <Link to="/stats">Stats</Link>
      </div>
      <div className="num-fields">
        {field('sleep', 'Sleep', 'h', 24)}
        {field('steps', 'Steps', '', 100000)}
        {field('walk', 'Daytime treadmill', 'min', 300)}
        {field('weight', 'Weight', 'kg', 400)}
      </div>
      <div className="mood" role="group" aria-label="Mood from 1, low, to 5, great">
        <span>Mood</span>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} aria-pressed={m.mood === n} onClick={() => setDaily(TODAY, { mood: m.mood === n ? undefined : n })}>
            {n}
          </button>
        ))}
      </div>
      <p className="hint">All optional. 1 is low, 5 is great. Your step target and 20 treadmill minutes tick their boxes for you.</p>
    </section>
  );
}

function SkinCard() {
  const hour = new Date().getHours();
  const [part, setPart] = useState<'am' | 'pm'>(hour >= 4 && hour < 16 ? 'am' : 'pm');
  const n = skinNight(TODAY);
  const next = skinNight(addDays(TODAY, 1));
  return (
    <section className={`skin n-${part === 'am' ? 'am' : n.type}`}>
      <div className="skin-head">
        <h2>{part === 'am' ? 'Morning face' : n.title}</h2>
        <div className="seg" role="group" aria-label="Skincare">
          <button aria-pressed={part === 'am'} onClick={() => setPart('am')}>
            Morning
          </button>
          <button aria-pressed={part === 'pm'} onClick={() => setPart('pm')}>
            Night
          </button>
        </div>
      </div>
      {part === 'am' ? (
        <MorningSteps />
      ) : (
        <>
          {n.epilate && <p className="skin-note">Epilate first, then keep it gentle.</p>}
          {n.warn && <p className="skin-note">{n.warn}</p>}
          <SkinSteps steps={n.steps} />
        </>
      )}
      <p className="skin-foot">
        {part === 'am' ? 'Outside? Reapply sunscreen every 2 hours and after heavy sweating.' : `Tomorrow: ${next.title}.`} <Link to="/skin">Full week</Link>
      </p>
    </section>
  );
}

function SavingsCard() {
  const { settings } = useApp();
  const s = readSavings(settings);
  const today = s.byDay[dayKey(TODAY)];
  return (
    <section className="panel">
      <div className="panel-head" style={{ marginBottom: 8 }}>
        <h2>Savings</h2>
        <b className="num">
          {rand(s.saved)}
          <small>/{rand(TOTAL)}</small>
        </b>
      </div>
      <div className="goalbar" aria-hidden>
        <div style={{ width: `${(s.saved / TOTAL) * 100}%` }} />
      </div>
      <p className="hint">
        {today && today > 0 ? `${rand(today)} saved today.` : `${s.boxes.size} of 200 boxes ticked.`} <Link to="/savings">Open savings</Link>
      </p>
    </section>
  );
}

function WeekScore() {
  const { allTicks, config } = useApp();
  const mon = mondayOf(TODAY);
  const s = planScore(mon, allTicks);
  if (dayKey(TODAY) < config.start)
    return (
      <section className="panel">
        <h2>Week 1 starts {new Date(config.start + 'T12:00').toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}</h2>
        <p className="hint" style={{ margin: '6px 0 14px' }}>
          Measure your waist in the morning, before food, and take front and side photos. Anything you train or tick before then still earns points and counts for your streak. The score out of 49 starts with week 1.
        </p>
        <Link to="/progress#checkin" className="btn">
          Record Day 1
        </Link>
      </section>
    );
  return (
    <section className="panel">
      <div className="panel-head" style={{ marginBottom: 8 }}>
        <h2>Plan score this week</h2>
        <b className="num">
          {s.done}<small>/49</small>
        </b>
      </div>
      <div className="goalbar" aria-hidden>
        <div style={{ width: `${(s.done / 49) * 100}%` }} />
        <i style={{ left: `${(40 / 49) * 100}%` }} />
      </div>
      <p className="hint">{s.done >= 40 ? '40 or more: the plan is working.' : `${40 - s.done} more to reach 40, the plan’s target for a good week.`}</p>
    </section>
  );
}

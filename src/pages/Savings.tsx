import { useState } from 'react';
import { Icon } from '../components/Icon';
import { addDays, dayKey, mondayOf, parseDay } from '../data/dates';
import { newId } from '../data/defaults';
import { TODAY } from '../data/derive';
import { boxKey, BOXES, fit, goalKey, payKey, PLAN_KEY, quarters, QUARTERS, rand, readAmount, readSavings, SAVE_PTS, TOTAL, type Goal, type Savings as Data } from '../data/savings';
import { useApp } from '../state';

const day = (k: string, year = false) => parseDay(k).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) });

export function Savings() {
  const { settings } = useApp();
  const s = readSavings(settings);
  return (
    <div className="savings">
      <div className="page-head">
        <div>
          <h1>Savings</h1>
          <p className="sub">Move the money first, then tick it here. This page keeps the record; it isn’t connected to your bank.</p>
        </div>
      </div>
      <Total s={s} />
      <div className="grid-2">
        <div className="stack">
          <Grid s={s} />
          <History s={s} />
        </div>
        <div className="stack">
          <Fit s={s} />
          <Goals s={s} />
          <Plan s={s} />
        </div>
      </div>
    </div>
  );
}

/** Tick or untick boxes, with the points and quarter marks announced. */
function useBoxes(s: Data) {
  const { setSetting, notify } = useApp();
  return (list: number[], on: boolean) => {
    list.forEach((n) => setSetting(boxKey(n), { on: on ? dayKey(TODAY) : null }));
    const sum = list.reduce((a, b) => a + b, 0);
    if (!on) return notify(`${rand(sum)} unticked`);
    const now = quarters(s.saved + sum);
    const crossed = now - quarters(s.saved);
    if (s.boxes.size + list.length === BOXES) notify(`Challenge complete. You saved ${rand(TOTAL)}!`);
    else if (crossed) notify(`${QUARTERS[now - 1]}% saved. +${list.length * SAVE_PTS.box + crossed * SAVE_PTS.quarter} points`);
    else notify(`${rand(sum)} saved. +${list.length * SAVE_PTS.box} points`);
  };
}

function Total({ s }: { s: Data }) {
  const pct = (s.saved / TOTAL) * 100;
  return (
    <section className="level-card save-total">
      <div className="save-top">
        <div>
          <p>R200 challenge{s.plan.purpose ? `, for ${s.plan.purpose}` : ''}</p>
          <b className="save-n">{rand(s.saved)}</b>
          <p>
            of {rand(TOTAL)}. {s.saved === TOTAL ? 'Every box ticked.' : `${rand(TOTAL - s.saved)} to go.`}
          </p>
        </div>
        <dl>
          <div>
            <dt>Boxes</dt>
            <dd>
              {s.boxes.size}
              <small>/{BOXES}</small>
            </dd>
          </div>
          <div>
            <dt>Done</dt>
            <dd>{pct > 0 && pct < 1 ? '<1' : Math.floor(pct)}%</dd>
          </div>
        </dl>
      </div>
      <div className="save-bar" role="img" aria-label={`${Math.floor(pct)}% saved`}>
        <span style={{ width: `${pct}%` }} />
      </div>
      <ol className="save-marks">
        {QUARTERS.map((q) => (
          <li key={q} className={pct >= q ? 'got' : ''}>
            <b>{rand((TOTAL * q) / 100)}</b>
            <small>{pct >= q ? 'Reached' : (<>{q}%<i>, +{SAVE_PTS.quarter} points</i></>)}</small>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Grid({ s }: { s: Data }) {
  const tick = useBoxes(s);
  const [sure, setSure] = useState<number | null>(null);
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>200 boxes</h2>
        <span className="hint">+{SAVE_PTS.box} points each, big or small</span>
      </div>
      <div className="save-grid" role="group" aria-label="R1 to R200">
        {Array.from({ length: BOXES }, (_, i) => i + 1).map((n) => {
          const on = s.boxes.get(n);
          return (
            <button
              key={n}
              role="checkbox"
              aria-checked={!!on}
              aria-label={`R${n}${on ? `, saved ${day(on)}` : ''}`}
              title={on ? `Saved ${day(on, true)}` : undefined}
              className={sure === n ? 'sure' : ''}
              onClick={() => (on ? setSure(sure === n ? null : n) : (setSure(null), tick([n], true)))}
            >
              R{n}
            </button>
          );
        })}
      </div>
      {sure !== null && s.boxes.has(sure) ? (
        <p className="save-undo">
          R{sure} was saved on {day(s.boxes.get(sure)!)}.
          <button
            className="btn small"
            onClick={() => {
              tick([sure], false);
              setSure(null);
            }}
          >
            Untick it
          </button>
          <button className="btn ghost small" onClick={() => setSure(null)}>
            Keep it
          </button>
        </p>
      ) : (
        <p className="hint gap">Any order works. R1 to R100 adds up to R5,050 and R101 to R200 to R15,050, so mixing in big ones early leaves less for the end.</p>
      )}
    </section>
  );
}

/** Turns "I have R350" into boxes to tick. */
function Fit({ s }: { s: Data }) {
  const tick = useBoxes(s);
  const [text, setText] = useState('');
  const [pick, setPick] = useState<number | null>(null);
  const open = Array.from({ length: BOXES }, (_, i) => i + 1).filter((n) => !s.boxes.has(n));
  const amount = readAmount(text);
  const list = amount ? fit(amount, open) : [];
  const sum = list.reduce((a, b) => a + b, 0);
  const shown = pick !== null && !s.boxes.has(pick) ? pick : null;
  if (!open.length)
    return (
      <section className="panel">
        <h2>Challenge complete</h2>
        <p className="hint gap">You ticked all 200 boxes. Start your next target under Other goals.</p>
      </section>
    );
  return (
    <section className="panel fit-card">
      <h2>What can I save today?</h2>
      <label className="label" htmlFor="have" style={{ marginTop: 14 }}>
        I have this much to save
      </label>
      <span className="unit rand">
        <small>R</small>
        <input id="have" className="input" inputMode="decimal" placeholder="350" value={text} onChange={(e) => setText(e.target.value)} />
      </span>
      {text && !amount && <p className="hint gap">Type an amount in rand, like 350.</p>}
      {amount !== undefined && (
        <div className="fit">
          {list.length ? (
            <>
              <p>
                {list.length === 1 ? 'Tick this box' : `Tick these ${list.length} boxes`}:
              </p>
              <p className="chips">
                {list.map((n) => (
                  <b key={n}>R{n}</b>
                ))}
              </p>
              {sum < amount && <p className="hint">That’s {rand(sum)}. The other {rand(Math.round((amount - sum) * 100) / 100)} doesn’t fit an open box.</p>}
              <button
                className="btn primary"
                onClick={() => {
                  tick(list, true);
                  setText('');
                }}
              >
                I’ve saved {rand(sum)}, tick {list.length === 1 ? 'it' : 'them'}
              </button>
            </>
          ) : (
            <p className="hint">Your smallest open box is R{open[0]}.</p>
          )}
        </div>
      )}
      <div className="draw">
        {shown === null ? (
          <button className="btn" onClick={() => setPick(open[Math.floor(Math.random() * open.length)])}>
            Draw a random box
          </button>
        ) : (
          <>
            <b className="drawn">R{shown}</b>
            <button
              className="btn primary"
              onClick={() => {
                tick([shown], true);
                setPick(null);
              }}
            >
              I’ve saved it
            </button>
            <button
              className="btn ghost"
              onClick={() => {
                const rest = open.filter((n) => n !== shown);
                setPick(rest.length ? rest[Math.floor(Math.random() * rest.length)] : shown);
              }}
            >
              Draw again
            </button>
          </>
        )}
      </div>
    </section>
  );
}

function Plan({ s }: { s: Data }) {
  const { setSetting } = useApp();
  const set = (patch: Partial<Data['plan']>) => setSetting(PLAN_KEY, { ...s.plan, ...patch });
  const left = TOTAL - s.saved;
  const today = dayKey(TODAY);
  const days = s.plan.by ? Math.round((+parseDay(s.plan.by) - +TODAY) / 86_400_000) : 0;
  const firstBox = [...s.boxes.values()].sort()[0];
  const run = firstBox ? Math.round((+TODAY - +parseDay(firstBox)) / 86_400_000) + 1 : 0;
  // Two weeks of saving before guessing a finish date.
  const guess = run >= 14 && s.saved ? addDays(TODAY, Math.ceil(left / (s.saved / run))) : undefined;
  return (
    <section className="panel">
      <h2>Your target</h2>
      <label className="label" htmlFor="sv-for" style={{ marginTop: 14 }}>
        What it’s for
      </label>
      <input id="sv-for" className="input" maxLength={60} placeholder="Optional" key={s.plan.purpose ?? ''} defaultValue={s.plan.purpose ?? ''} onBlur={(e) => e.target.value.trim() !== (s.plan.purpose ?? '') && set({ purpose: e.target.value.trim() })} />
      <label className="label" htmlFor="sv-by" style={{ marginTop: 12 }}>
        Finish by
      </label>
      <input id="sv-by" type="date" className="input" min={today} value={s.plan.by ?? ''} onChange={(e) => set({ by: e.target.value })} />
      {left > 0 && s.plan.by && (
        <p className="gap">
          {days > 0 ? (
            <>
              That’s <b>{rand(Math.ceil((left / days) * Math.min(7, days)))}</b> {days < 7 ? `in the ${days} days left` : 'a week'}, or about {Math.max(1, Math.ceil(((BOXES - s.boxes.size) / days) * Math.min(7, days)))} boxes.
            </>
          ) : (
            'That date has passed. Pick a new one.'
          )}
        </p>
      )}
      {left > 0 && guess && (
        <p className="hint gap">At your pace so far you’d finish around {guess.toLocaleDateString('en-GB', { month: 'long', year: 'numeric' })}.</p>
      )}
    </section>
  );
}

function Goals({ s }: { s: Data }) {
  const { setSetting, notify } = useApp();
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [target, setTarget] = useState('');
  const amount = readAmount(target);
  return (
    <section className="panel">
      <div className="panel-head">
        <h2>Other goals</h2>
        {!adding && (
          <button className="btn small" onClick={() => setAdding(true)}>
            <Icon name="plus" size={16} /> New goal
          </button>
        )}
      </div>
      {adding && (
        <form
          className="goal-form"
          onSubmit={(e) => {
            e.preventDefault();
            if (!name.trim() || !amount) return;
            setSetting(goalKey(newId()), { name: name.trim(), target: amount, created: new Date().toISOString() });
            setName('');
            setTarget('');
            setAdding(false);
            notify('Goal added');
          }}
        >
          <label>
            <span className="label">Goal</span>
            <input className="input" autoFocus maxLength={60} placeholder="New laptop" value={name} onChange={(e) => setName(e.target.value)} />
          </label>
          <label>
            <span className="label">Target in rand</span>
            <input className="input" inputMode="decimal" placeholder="15000" value={target} onChange={(e) => setTarget(e.target.value)} />
          </label>
          <div className="g-row">
            <button className="btn primary" disabled={!name.trim() || !amount}>
              Add goal
            </button>
            <button type="button" className="btn ghost" onClick={() => setAdding(false)}>
              Cancel
            </button>
          </div>
        </form>
      )}
      {!s.goals.length && !adding && <p className="hint">For anything outside the challenge, like a laptop, exam fees or an emergency fund.</p>}
      {s.goals.map((g) => (
        <GoalRow key={g.id} g={g} />
      ))}
    </section>
  );
}

function GoalRow({ g }: { g: Goal & { saved: number } }) {
  const { setSetting, notify } = useApp();
  const [text, setText] = useState('');
  const [sure, setSure] = useState(false);
  const amount = readAmount(text);
  const pay = (sign: 1 | -1) => {
    if (!amount) return;
    if (sign < 0 && amount > g.saved) return notify(`There’s only ${rand(g.saved)} in ${g.name}`);
    setSetting(payKey(newId()), { goal: g.id, amount: amount * sign, day: dayKey(TODAY) });
    setText('');
    notify(sign > 0 ? (g.saved < g.target && g.saved + amount >= g.target ? `${g.name}: target reached!` : `${rand(amount)} added to ${g.name}`) : `${rand(amount)} taken out of ${g.name}`);
  };
  const { saved, ...plain } = g;
  return (
    <div className="goal">
      <p>
        <b>{g.name}</b>
        <span>
          {rand(saved)} of {rand(g.target)}
        </span>
      </p>
      <div className="goalbar" aria-hidden>
        <div style={{ width: `${Math.min(100, Math.max(0, (saved / g.target) * 100))}%` }} />
      </div>
      <div className="goal-pay">
        <span className="unit rand">
          <small>R</small>
          <input className="input" inputMode="decimal" aria-label={`Amount for ${g.name}`} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && pay(1)} />
        </span>
        <button className="btn small" disabled={!amount} onClick={() => pay(1)}>
          Add
        </button>
        <button className="btn ghost small" disabled={!amount || saved <= 0} onClick={() => pay(-1)}>
          Take out
        </button>
        <button
          className={`btn small${sure ? '' : ' ghost'}`}
          aria-label={sure ? `Yes, remove ${g.name}` : `Remove ${g.name}`}
          onBlur={() => setSure(false)}
          onClick={() => (sure ? setSetting(goalKey(g.id), { ...plain, archived: true }) : setSure(true))}
        >
          {sure ? 'Remove?' : <Icon name="trash" size={16} />}
        </button>
      </div>
    </div>
  );
}

function History({ s }: { s: Data }) {
  const { setSetting, notify } = useApp();
  const [all, setAll] = useState(false);
  const mon = mondayOf(TODAY);
  // Twelve weeks up to this one.
  const weeks = Array.from({ length: 12 }, (_, i) => {
    const from = addDays(mon, (i - 11) * 7);
    const a = dayKey(from);
    const b = dayKey(addDays(from, 6));
    return { a, v: Math.max(0, s.list.filter((x) => x.day >= a && x.day <= b).reduce((t, x) => t + x.amount, 0)) };
  });
  const top = Math.max(1, ...weeks.map((w) => w.v));
  const month = dayKey(TODAY).slice(0, 7);
  const inMonth = s.list.filter((x) => x.day.startsWith(month)).reduce((t, x) => t + x.amount, 0);
  const shown = all ? s.list : s.list.slice(0, 8);
  return (
    <section className="panel">
      <h2>What you’ve saved</h2>
      {!s.list.length ? (
        <p className="hint gap">Your first box starts the list.</p>
      ) : (
        <>
          <p className="readout gap">
            <b>{rand(Math.round(inMonth * 100) / 100)}</b> in {TODAY.toLocaleDateString('en-GB', { month: 'long' })}, <b>{rand(Math.round(weeks[11].v * 100) / 100)}</b> this week
          </p>
          <div className="cols save-cols">
            <span className="cols-top">{rand(Math.round(top))}</span>
            {weeks.map((w, i) => (
              <span key={w.a} className="col" title={`Week of ${day(w.a)}: ${rand(Math.round(w.v * 100) / 100)}`}>
                <i style={{ height: `${(w.v / top) * 100}%` }} />
                <small>{(11 - i) % 3 === 0 ? day(w.a) : ''}</small>
              </span>
            ))}
          </div>
          <p className="hint">By week, starting Monday.</p>
          <ul className="save-list">
            {shown.map((x) => (
              <li key={x.key}>
                <span>{x.label}</span>
                <small>{day(x.day)}</small>
                <b>{x.amount > 0 ? '+' : ''}{rand(x.amount)}</b>
                {x.key.startsWith('save/pay/') ? (
                  <button
                    className="btn ghost small"
                    aria-label={`Undo ${rand(x.amount)} for ${x.label}`}
                    onClick={() => {
                      setSetting(x.key, { gone: true });
                      notify('Payment removed');
                    }}
                  >
                    Undo
                  </button>
                ) : (
                  <span />
                )}
              </li>
            ))}
          </ul>
          {s.list.length > 8 && (
            <button className="btn ghost small" onClick={() => setAll(!all)}>
              {all ? 'Show fewer' : `Show all ${s.list.length}`}
            </button>
          )}
        </>
      )}
    </section>
  );
}

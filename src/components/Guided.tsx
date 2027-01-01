import { useEffect, useMemo, useRef, useState } from 'react';
import { exercises } from '../data/exercises';
import { aim, itemKey, targetText, type Block, type Item, type Phase, type Session } from '../data/plan';
import type { Workout } from '../data/types';
import { Figures } from './Figure';
import { Icon } from './Icon';

export interface Step {
  block: Block;
  item: Item;
  key: string;
  set: number;
}

/** The session as one list of sets; circuits go round by round. */
export function stepsOf(session: Session, swapped: Record<string, boolean>): Step[] {
  const out: Step[] = [];
  session.blocks.forEach((block) => {
    const items = block.items.map((i) => (i.alt && swapped[itemKey(block, i)] ? i.alt.item : i));
    if (block.circuit) {
      const n = Math.max(...items.map((i) => i.t.sets));
      for (let set = 0; set < n; set++) items.forEach((item) => out.push({ block, item, key: itemKey(block, item), set }));
    } else items.forEach((item) => Array.from({ length: item.t.sets }, (_, set) => out.push({ block, item, key: itemKey(block, item), set })));
  });
  return out;
}
export const nameOf = (i: Item) => i.name ?? (i.ex ? exercises[i.ex].name.replace(/\s*\(.*\)$/, '') : 'Exercise');
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

/* A short tone, made on the spot. Browsers only allow it after a tap. */
let audio: AudioContext | null = null;
function beep(high = false) {
  try {
    audio ??= new AudioContext();
    const o = audio.createOscillator();
    const g = audio.createGain();
    o.frequency.value = high ? 880 : 587;
    g.gain.setValueAtTime(0.12, audio.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + 0.25);
    o.connect(g).connect(audio.destination);
    o.start();
    o.stop(audio.currentTime + 0.26);
  } catch {
    /* sound is a bonus */
  }
  navigator.vibrate?.(high ? [80, 60, 80] : 60);
}

/** Counts down to a fixed end time, so it stays right if the phone sleeps. */
function useCountdown(seconds: number, running: boolean, onDone: () => void) {
  const [left, setLeft] = useState(seconds);
  const done = useRef(onDone);
  done.current = onDone;
  const leftRef = useRef(seconds);
  const end = useRef(0);
  useEffect(() => {
    setLeft(seconds);
    leftRef.current = seconds;
  }, [seconds]);
  useEffect(() => {
    if (!running) return;
    end.current = Date.now() + leftRef.current * 1000;
    const t = window.setInterval(() => {
      const l = Math.max(0, Math.ceil((end.current - Date.now()) / 1000));
      if (l !== leftRef.current) {
        leftRef.current = l;
        setLeft(l);
        if (l > 0 && l <= 3) beep();
      }
      if (l === 0) {
        window.clearInterval(t);
        beep(true);
        done.current();
      }
    }, 200);
    return () => window.clearInterval(t);
  }, [running]);
  const add = (n: number) => {
    end.current += n * 1000;
    leftRef.current = Math.max(1, leftRef.current + n);
    setLeft(leftRef.current);
  };
  return { left, add };
}

function Dial({ left, total, label, hard }: { left: number; total: number; label: string; hard?: boolean }) {
  const C = 2 * Math.PI * 54;
  return (
    <div className={`dial${hard ? ' hard' : ''}`}>
      <svg viewBox="0 0 120 120" aria-hidden>
        <circle cx="60" cy="60" r="54" className="dial-bg" />
        <circle cx="60" cy="60" r="54" className="dial-fg" strokeDasharray={`${(left / total) * C} ${C}`} transform="rotate(-90 60 60)" />
      </svg>
      <div role="timer" aria-label={`${label}, ${left} seconds left`}>
        <b>{clock(left)}</b>
        <span>{label}</span>
      </div>
    </div>
  );
}

function PhaseTimer({ phases, onDone }: { phases: Phase[]; onDone: () => void }) {
  const [i, setI] = useState(0);
  const [running, setRunning] = useState(false);
  const p = phases[i];
  const next = phases[i + 1];
  return (
    <>
      <PhaseRun
        key={i}
        phase={p}
        running={running}
        onDone={() => (next ? setI(i + 1) : onDone())}
      />
      <p className="g-sub">
        Part {i + 1} of {phases.length}
        {next ? `. Next: ${next.label.toLowerCase()}, ${clock(next.seconds)}` : '. Last one'}
      </p>
      <div className="g-row">
        <button className="btn" onClick={() => setRunning((r) => !r)}>
          <Icon name={running ? 'pause' : 'play'} size={16} /> {running ? 'Pause' : i || running ? 'Resume' : 'Start timer'}
        </button>
        <button className="btn ghost" disabled={!next} onClick={() => setI(i + 1)}>
          Next part
        </button>
      </div>
    </>
  );
}
function PhaseRun({ phase, running, onDone }: { phase: Phase; running: boolean; onDone: () => void }) {
  const { left } = useCountdown(phase.seconds, running, onDone);
  return <Dial left={left} total={phase.seconds} label={phase.label} hard={phase.hard} />;
}
function HoldTimer({ seconds, label, onDone }: { seconds: number; label: string; onDone: () => void }) {
  const [running, setRunning] = useState(false);
  const { left } = useCountdown(seconds, running, () => {
    setRunning(false);
    onDone();
  });
  return (
    <>
      <Dial left={left} total={seconds} label={running ? label : 'Ready'} hard={running} />
      <button className="btn" onClick={() => setRunning((r) => !r)}>
        <Icon name={running ? 'pause' : 'play'} size={16} /> {running ? 'Pause' : left < seconds ? 'Resume' : 'Start timer'}
      </button>
    </>
  );
}
function Rest({ seconds, next, onDone }: { seconds: number; next?: Step; onDone: () => void }) {
  const [total, setTotal] = useState(seconds);
  const { left, add } = useCountdown(seconds, true, onDone);
  return (
    <div className="g-body">
      <h2>Rest</h2>
      <Dial left={left} total={Math.max(total, left)} label="Breathe" />
      <div className="g-row">
        <button
          className="btn"
          onClick={() => {
            add(15);
            setTotal((t) => t + 15);
          }}
        >
          +15 s
        </button>
        <button className="btn primary" onClick={onDone}>
          Skip rest
        </button>
      </div>
      {next && (
        <div className="g-next">
          {next.item.ex && <Figures ex={next.item.ex} captions={false} />}
          <p>
            Next: <b>{nameOf(next.item)}</b>, set {next.set + 1} of {next.item.t.sets}
          </p>
        </div>
      )}
    </div>
  );
}

/** Full-screen, one set at a time. */
export function Guided({
  session,
  workout,
  date,
  suggest,
  onLog,
  onClose,
  onFinish,
}: {
  session: Session;
  workout: Workout | undefined;
  date: Date;
  suggest: (key: string, item: Item, set: number) => number;
  onLog: (key: string, item: Item, set: number, value: number) => void;
  onClose: () => void;
  onFinish: () => void;
}) {
  const steps = useMemo(() => stepsOf(session, workout?.swapped ?? {}), [session, workout?.swapped]);
  const isDone = (s: Step) => (workout?.sets[s.key]?.done[s.set] ?? null) !== null;
  const [at, setAt] = useState(() => {
    const i = steps.findIndex((s) => !isDone(s));
    return i < 0 ? steps.length : i;
  });
  const [rest, setRest] = useState(0);
  const step = steps[at] as Step | undefined;
  const [value, setValue] = useState(0);
  const box = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (step) setValue(workout?.sets[step.key]?.done[step.set] ?? suggest(step.key, step.item, step.set));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at]);
  useEffect(() => {
    box.current?.focus();
    const key = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', key);
    document.body.style.overflow = 'hidden';
    // Keep the screen on while you train, where the browser allows it.
    let lock: any;
    (navigator as any).wakeLock?.request('screen').then((l: any) => (lock = l)).catch(() => {});
    return () => {
      window.removeEventListener('keydown', key);
      document.body.style.overflow = '';
      lock?.release?.().catch?.(() => {});
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const log = (v = value) => {
    if (!step) return;
    onLog(step.key, step.item, step.set, v);
    const next = steps[at + 1];
    const endOfRound = step.block.circuit && (!next || next.set !== step.set || next.block !== step.block);
    const pause = !next ? 0 : endOfRound ? step.block.circuit!.roundRest : step.item.t.rest;
    setAt(at + 1);
    setRest(pause);
  };
  const bump = step?.item.t.unit === 's' ? 5 : 1;
  const total = steps.length;

  return (
    <div className="guided" role="dialog" aria-modal="true" aria-label={`${session.title}, guided`} tabIndex={-1} ref={box}>
      <header className="g-head">
        <button className="btn ghost small" onClick={onClose}>
          <Icon name="close" size={18} /> Close
        </button>
        <span>
          {Math.min(at + 1, total)} / {total}
        </span>
      </header>
      <div className="g-bar" aria-hidden>
        <div style={{ width: `${(at / total) * 100}%` }} />
      </div>

      {!step ? (
        <div className="g-body">
          <h2>That’s the whole session.</h2>
          <p className="g-sub">Finish it to bank your points.</p>
          <button className="btn primary big" onClick={onFinish}>
            Finish session
          </button>
        </div>
      ) : rest > 0 ? (
        <Rest key={at} seconds={rest} next={step} onDone={() => setRest(0)} />
      ) : (
        <div className="g-body" key={at}>
          {step.item.ex && <Figures ex={step.item.ex} />}
          <div className="g-title">
            <p className="g-block">{step.block.title}</p>
            <h2>{nameOf(step.item)}</h2>
            <p className="g-target">
              {step.item.t.sets > 1 ? `Set ${step.set + 1} of ${step.item.t.sets} · ` : ''}
              {targetText({ ...step.item.t, sets: 1 })}
            </p>
            {step.item.note && <p className="g-sub">{step.item.note}</p>}
          </div>

          {step.item.phases ? (
            <PhaseTimer phases={step.item.phases} onDone={() => log()} />
          ) : step.item.t.unit === 's' && !step.item.t.text ? (
            <HoldTimer
              key={value}
              seconds={Math.max(1, value)}
              label={step.item.t.each ? `Each ${step.item.t.each}` : 'Hold'}
              onDone={() => {}}
            />
          ) : step.item.t.unit === 'min' ? (
            <HoldTimer seconds={aim(step.item.t, date) * 60} label="Keep going" onDone={() => {}} />
          ) : null}

          {!step.item.phases && !(step.item.t.text && step.item.t.sets === 1) && (
            <div className="stepper" role="group" aria-label={step.item.t.unit === 'reps' ? 'Reps' : step.item.t.unit === 's' ? 'Seconds' : 'Minutes'}>
              <button onClick={() => setValue((v) => Math.max(1, v - bump))} aria-label="Less">
                <Icon name="minus" />
              </button>
              <b>
                {value}
                <small> {step.item.t.unit}</small>
              </b>
              <button onClick={() => setValue((v) => v + bump)} aria-label="More">
                <Icon name="plus" />
              </button>
            </div>
          )}
          <button className="btn primary big" onClick={() => log()}>
            <Icon name="check" /> Done
          </button>
          <div className="g-row">
            <button className="btn ghost small" disabled={at === 0} onClick={() => setAt(at - 1)}>
              Back
            </button>
            <button className="btn ghost small" onClick={() => setAt(at + 1)}>
              Skip
            </button>
          </div>
          {step.item.ex && exercises[step.item.ex].avoid && (
            <p className="avoid">
              <b>Avoid:</b> {exercises[step.item.ex].avoid}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

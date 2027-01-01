import { addDays, dayKey, parseDay, weekday } from './dates';

/**
 * "Lean & Strong 2027" as data. `sessionFor(date)` answers one question: what
 * is tonight's session, with the right sets, reps, incline and rounds for that
 * week? Part 1 is the 4-week kick-start; Part 2 follows it automatically.
 */

export type Unit = 'reps' | 's' | 'min';

export interface Target {
  sets: number;
  lo: number;
  hi?: number;
  unit: Unit;
  /** Per side or per leg. */
  each?: 'side' | 'leg';
  /** Rest after each set, in seconds. */
  rest: number;
  /** Replaces the automatic wording, e.g. "max − 2". */
  text?: string;
}

export interface Phase {
  label: string;
  seconds: number;
  hard?: boolean;
}

export interface Item {
  ex?: string; // exercise id; absent for moves without a drawing
  name?: string;
  t: Target;
  note?: string;
  /** A swap the plan allows, e.g. slow negatives for pull-ups. */
  alt?: { label: string; item: Item };
  /** Interval timer for this item. */
  phases?: Phase[];
}

export interface Block {
  id: string;
  title: string;
  note?: string;
  /** Moves done back to back, one set of each per round. */
  circuit?: { roundRest: number };
  items: Item[];
}

export type SessionKind = 'strength' | 'treadmill' | 'pool' | 'recovery' | 'rest';

export interface Session {
  key: string;
  title: string;
  summary: string;
  time: string;
  kind: SessionKind;
  blocks: Block[];
  safety?: string;
  /** Where we are, e.g. "Week 2 of 4". */
  when: string;
}

export interface SkinConfig {
  /** Epilation day, 0 = Monday … 6 = Sunday. */
  epDay: number;
  /** 1 = weeks 1–2, 2 = from week 3, 3 = after about 6 weeks. */
  stage: 1 | 2 | 3;
  irritated: boolean;
}

export interface PlanConfig {
  /** Monday that week 1 starts. */
  start: string;
  /** Nights free per week in Part 2. */
  nights: 6 | 4 | 3;
  /** No pool: Thursday becomes an incline walk. */
  pool: boolean;
  /** The day ends at this hour, so a midnight session counts for the evening before. */
  dayEnds: number;
  skin: SkinConfig;
}

export const defaultConfig: PlanConfig = {
  start: '2027-01-04',
  nights: 6,
  pool: true,
  dayEnds: 4,
  skin: { epDay: 6, stage: 1, irritated: false },
};

export let config: PlanConfig = defaultConfig;
export function setPlanConfig(c: PlanConfig) {
  config = c;
}

/* ---------- where are we in the plan ---------- */

export function planDay(d: Date): number {
  return Math.round((+new Date(d.getFullYear(), d.getMonth(), d.getDate()) - +parseDay(config.start)) / 86_400_000);
}
/** 1–4 in Part 1, 5+ in Part 2, 0 before the start. */
export function planWeek(d: Date): number {
  const n = planDay(d);
  return n < 0 ? 0 : Math.floor(n / 7) + 1;
}
/** Every 5th week of Part 2 is an easy week: half the sets. */
export const isEasyWeek = (week: number) => week > 4 && (week - 4) % 5 === 0;

export const STEPS = [0, 6000, 7500, 9000, 10000];
export function stepsTarget(d: Date): number {
  const w = planWeek(d);
  return w === 0 ? 0 : w <= 4 ? STEPS[w] : 8000;
}

export const WALK = [
  null,
  { speed: '4.8–5.2', incline: '4–6', after: 15, long: 30 },
  { speed: '5.0–5.4', incline: '6–8', after: 15, long: 35 },
  { speed: '5.2–5.6', incline: '8–10', after: 15, long: 40 },
  { speed: '5.2–5.8', incline: '10–12', after: 15, long: 45 },
] as const;

/* ---------- small builders ---------- */
const T = (sets: number, lo: number, hi: number | undefined, unit: Unit, rest: number, each?: 'side' | 'leg'): Target => ({
  sets, lo, hi, unit, rest, each,
});
const reps = (ex: string, sets: number, lo: number, hi: number | undefined, rest: number, each?: 'side' | 'leg', note?: string): Item => ({
  ex, t: T(sets, lo, hi, 'reps', rest, each), note,
});
const hold = (ex: string, sets: number, lo: number, hi: number | undefined, rest: number, each?: 'side' | 'leg', note?: string): Item => ({
  ex, t: T(sets, lo, hi, 's', rest, each), note,
});
const mins = (ex: string | undefined, lo: number, hi: number | undefined, note?: string, name?: string): Item => ({
  ex, name, t: T(1, lo, hi, 'min', 0), note,
});
const rounds = (n: number, work: [string, number], easy: [string, number]): Phase[] =>
  Array.from({ length: n }, () => [
    { label: work[0], seconds: work[1], hard: true },
    { label: easy[0], seconds: easy[1] },
  ]).flat();

const warmup: Block = {
  id: 'warm',
  title: 'Warm-up',
  note: '5 minutes. Gets your shoulders, wrists and spine ready.',
  items: [
    mins('incline-walk', 2, undefined, 'Flat and easy, or skip with the rope.', 'Easy walk or skipping'),
    { ex: 'arm-circles', t: { ...T(1, 10, undefined, 'reps', 0), text: '10 forwards + 10 backwards per arm' } },
    reps('scap-pull', 1, 10, undefined, 0),
    reps('cat-cow', 1, 10, undefined, 0),
    { ex: 'wrists', t: { ...T(1, 30, undefined, 's', 0), text: '30 s circles, then 10 rocks each way' } },
  ],
};

const pullups = (negReps: number, rest: number, sets = 4): Item => ({
  ex: 'pullup',
  t: { ...T(sets, 3, undefined, 'reps', rest), text: 'your max − 2' },
  note: 'Fewer than 3 strict reps? Swap to slow negatives.',
  alt: {
    label: 'Slow negatives',
    item: reps('negative', 4, negReps, undefined, 120, undefined, '5 seconds down, every rep.'),
  },
});

function walkAfter(week: number): Block {
  const w = WALK[Math.min(week, 4)]!;
  return {
    id: 'walk',
    title: 'Incline walk',
    items: [mins('incline-walk', w.after, undefined, `Incline ${w.incline} at ${w.speed} km/h. Hands off the rails.`)],
  };
}

function waistCircuit(week: number): Block {
  const late = week >= 3;
  const n = late ? 4 : 3;
  return {
    id: 'waist',
    title: 'Waist circuit',
    note: `${n} rounds, back to back. Rest 60–90 s after each round.`,
    circuit: { roundRest: 75 },
    items: [
      reps('dead-bug', n, 10, undefined, 0, 'side'),
      reps('bird-dog', n, 8, undefined, 0, 'side', 'Hold each rep 2 seconds.'),
      reps('reverse-crunch', n, 12, undefined, 0),
      hold('side-plank', n, 30, undefined, 0, 'side'),
      hold('hollow', n, 20, 30, 0, undefined, 'Knees bent if needed.'),
      ...(late ? [reps('ab-wheel', n, 6, 8, 0)] : []),
    ],
  };
}
const vacuumFinish: Block = { id: 'vac', title: 'Finish', items: [hold('vacuum', 5, 15, 20, 15)] };

/* ---------- Part 1 ---------- */
function strengthA(week: number): Block[] {
  const late = week >= 3;
  const s = late ? 4 : 3;
  return [
    warmup,
    {
      id: 'main',
      title: 'Strength A',
      note: 'Skill first, while you’re fresh.',
      items: [
        late ? hold('tuck-lsit', 5, 15, undefined, 60) : hold('tuck-lsit', 4, 10, undefined, 60),
        {
          ...reps('pushup', s, 10, 15, 75),
          alt: { label: 'Incline push-ups', item: reps('incline-pushup', s, 8, 15, 75) },
        },
        reps('squat', s, 15, 20, 60),
        reps('band-row', s, 12, 15, 60),
        late ? reps('sl-bridge', 3, 10, undefined, 45, 'leg') : reps('glute-bridge', 3, 15, undefined, 45),
        reps('dead-bug', 3, late ? 12 : 8, undefined, 45, 'side'),
        late ? hold('plank', 3, 45, 60, 45) : hold('plank', 3, 30, undefined, 45),
      ],
    },
    walkAfter(week),
  ];
}
function strengthB(week: number): Block[] {
  const late = week >= 3;
  return [
    warmup,
    {
      id: 'main',
      title: 'Strength B',
      note: 'Skill first, while you’re fresh.',
      items: [
        late
          ? hold('handstand', 4, 25, 35, 90)
          : hold('handstand', 4, 15, 20, 90, undefined, 'New to it? Walk your feet only halfway up the wall.'),
        pullups(late ? 4 : 3, 120),
        reps('lunge', late ? 4 : 3, late ? 12 : 10, undefined, 60, 'leg'),
        reps('pike-pushup', late ? 4 : 3, 6, late ? 10 : 8, 90),
        reps('face-pull', 3, 15, undefined, 60, undefined, late ? 'Use a heavier tube.' : undefined),
        late ? hold('side-plank', 3, 40, undefined, 30, 'side') : hold('side-plank', 3, 20, 30, 30, 'side'),
        reps('reverse-crunch', 3, late ? 15 : 10, undefined, 45),
      ],
    },
    walkAfter(week),
  ];
}
function intervals(week: number): Block {
  const n = [0, 8, 10, 10, 12][week];
  const late = week >= 3;
  const easy5 = (label: string): Phase => ({ label, seconds: 300 });
  const hill: Item = {
    ex: 'incline-walk',
    name: 'Hill-walk intervals',
    t: { ...T(1, 10 + n * 2, undefined, 'min', 0), text: `${n} hill rounds, ${10 + n * 2} min in all` },
    note: late
      ? `5 min easy, then ${n} × (1 min at incline 12 / 1 min at incline 3), then 5 min easy.`
      : `5 min easy, then ${n} × (1 min at incline 10, 5.5 km/h / 1 min at incline 2, 5 km/h), then 5 min easy.`,
    phases: [easy5('Easy walk'), ...rounds(n, [late ? 'Incline 12' : 'Incline 10', 60], [late ? 'Incline 3' : 'Incline 2', 60]), easy5('Easy walk')],
  };
  if (late) {
    const jog = week === 3 ? 60 : 120;
    const rest = week === 3 ? 120 : 90;
    hill.alt = {
      label: 'Walk-jog',
      item: {
        ex: 'walk-jog',
        name: 'Walk-jog intervals',
        t: { ...T(1, Math.round((600 + 6 * (jog + rest)) / 60), undefined, 'min', 0), text: `6 jog rounds` },
        note:
          week === 3
            ? '5 min easy, then 6 × (1 min slow jog at 7–7.5 km/h, flat / 2 min brisk walk), then 5 min easy.'
            : '5 min easy, then 6 × (2 min slow jog / 90 s brisk walk), then 5 min easy.',
        phases: [easy5('Easy walk'), ...rounds(6, ['Slow jog', jog], ['Brisk walk', rest]), easy5('Easy walk')],
      },
    };
  }
  return { id: 'main', title: 'Treadmill intervals', items: [hill] };
}

const poolStretch: Block = {
  id: 'stretch',
  title: 'Stretch, 10 minutes',
  items: [
    hold('pancake', 2, 60, undefined, 0),
    hold('front-split', 2, 60, undefined, 0, 'side'),
    { name: 'Deep squat hold', t: T(2, 60, undefined, 's', 0) },
    { name: 'Band shoulder dislocates', t: T(2, 10, undefined, 'reps', 0) },
  ],
};
const POOL_SAFETY =
  'Someone in the house must know you’re in the pool. Never swim at midnight if you’re home alone. Pool lights on, phone on the edge, no breath-hold drills, quick-release clip on the band. Dizzy or cramping? Get out straight away.';

const walkOnly = (min: number, note: string): Block => ({
  id: 'main',
  title: 'Incline walk',
  items: [mins('incline-walk', min, undefined, note)],
});
const recovery: Block = {
  id: 'main',
  title: 'Recovery',
  items: [
    mins('incline-walk', 20, 30, 'Easy pace, flat, in the daytime if you can.', 'Easy walk'),
    mins(undefined, 10, undefined, 'Anything that feels tight.', 'Stretching'),
  ],
};

function part1(week: number, wd: number): Omit<Session, 'when'> {
  const w = WALK[week]!;
  const walkNote = `Incline ${w.incline} at ${w.speed} km/h. About 6 out of 10 effort.`;
  const A = { key: 'strength-a', title: 'Strength A', summary: `L-sit, push-ups, squats, rows, core + ${w.after} min incline walk`, time: '45–50 min', kind: 'strength' as const, blocks: strengthA(week) };
  const B = { key: 'strength-b', title: 'Strength B', summary: `Handstand, pull-ups, lunges, shoulders, core + ${w.after} min incline walk`, time: '45–50 min', kind: 'strength' as const, blocks: strengthB(week) };
  switch (wd) {
    case 0:
      return A;
    case 1:
      return { key: 'intervals', title: 'Intervals + waist', summary: 'Treadmill intervals, then the waist circuit', time: '40 min', kind: 'treadmill', blocks: [intervals(week), waistCircuit(week), vacuumFinish], safety: 'Hard intervals late at night can keep you awake. Do this one in the afternoon or early evening if you can.' };
    case 2:
      return B;
    case 3:
      if (!config.pool) return { key: 'pool-walk', title: 'Incline walk', summary: '30 minutes, in place of the pool', time: '30 min', kind: 'treadmill', blocks: [walkOnly(30, walkNote)] };
      return {
        key: 'pool',
        title: 'Pool + mobility',
        summary: 'Tethered swim, treading water, wall kicks, then stretching',
        time: '35–40 min',
        kind: 'pool',
        safety: POOL_SAFETY,
        blocks: [
          {
            id: 'main',
            title: 'In the water',
            items: [
              mins(undefined, 3, undefined, undefined, 'Easy swim or water walking'),
              hold('tethered-swim', week >= 3 ? 8 : 6, 30, undefined, 30, undefined, week >= 3 ? 'Swim hard. Up to 10 rounds if you’re fresh.' : 'Swim hard.'),
              hold('tread-water', 4, 45, 60, 30),
              hold('wall-kicks', 4, 30, undefined, 30, undefined, 'Fast.'),
              mins(undefined, 2, undefined, undefined, 'Easy float, cool-down'),
            ],
          },
          poolStretch,
        ],
      };
    case 4:
      return week % 2 ? A : B;
    case 5:
      return { key: 'long-walk', title: 'Long walk + waist', summary: `${w.long} min incline walk, then the waist circuit`, time: '45–55 min', kind: 'treadmill', blocks: [walkOnly(w.long, walkNote), waistCircuit(week), vacuumFinish] };
    default:
      return { key: 'recovery', title: 'Recovery', summary: 'Easy walk, 10 min stretching, Sunday check-in', time: '30 min', kind: 'recovery', blocks: [recovery] };
  }
}

/* ---------- Part 2 ---------- */
const incline2: Block = { id: 'walk', title: 'Incline walk', items: [mins('incline-walk', 20, 30, 'Incline level 10–15.')] };
const P2: Record<string, Omit<Session, 'when'>> = {
  A: {
    key: 'a', title: 'Session A: pull and core', summary: 'Front lever, pull-ups, rows, core', time: '40 min', kind: 'strength',
    blocks: [warmup, { id: 'main', title: 'Pull and core', items: [
      hold('front-lever', 5, 8, 12, 120),
      pullups(3, 90),
      reps('band-row', 3, 12, 15, 60),
      reps('face-pull', 3, 15, undefined, 60),
      reps('knee-raise', 3, 8, 12, 60),
      reps('ab-wheel', 3, 6, 10, 60),
      hold('hollow', 3, 20, 40, 45, undefined, 'Finisher.'),
    ] }],
  },
  B: {
    key: 'b', title: 'Session B: push and handstand', summary: 'Handstand, pike push-ups, planche work', time: '40 min', kind: 'strength',
    blocks: [warmup, { id: 'main', title: 'Push and handstand', items: [
      hold('handstand', 4, 20, 45, 120),
      reps('pike-pushup', 4, 6, 10, 90),
      reps('deep-pushup', 3, 10, 15, 60),
      hold('planche-lean', 4, 15, 20, 90),
      reps('pseudo-planche', 3, 6, 10, 90),
      reps('triceps', 2, 15, undefined, 45),
      hold('shoulder-taps', 3, 30, undefined, 30, undefined, 'Finisher.'),
    ] }],
  },
  C: {
    key: 'c', title: 'Session C: pool conditioning', summary: 'Tethered swim, treading, kicks, deep-water running', time: '35–40 min', kind: 'pool', safety: POOL_SAFETY,
    blocks: [{ id: 'main', title: 'In the water', items: [
      mins(undefined, 3, undefined, undefined, 'Easy swim or water walking'),
      hold('tethered-swim', 8, 30, undefined, 30, undefined, 'Swim hard. Up to 12 rounds.'),
      hold('tread-water', 4, 60, undefined, 30),
      hold('wall-kicks', 4, 30, undefined, 30, undefined, 'Fast.'),
      hold('water-run', 5, 30, undefined, 30, undefined, '30 s hard, 30 s easy.'),
      mins(undefined, 2, undefined, undefined, 'Easy float, cool-down'),
    ] }, { id: 'stretch', title: 'Mobility', items: [mins(undefined, 10, undefined, undefined, 'Mobility')] }],
  },
  D: {
    key: 'd', title: 'Session D: legs and compression', summary: 'L-sit, split squats, pistols, hamstrings', time: '40 min', kind: 'strength',
    blocks: [warmup, { id: 'main', title: 'Legs and compression', items: [
      hold('tuck-lsit', 5, 10, 20, 90),
      reps('split-squat', 4, 8, 12, 90, 'leg'),
      reps('pistol', 3, 5, 8, 90, 'leg'),
      reps('sl-bridge', 3, 12, undefined, 60, 'leg'),
      reps('ham-curl', 3, 10, 15, 60),
      reps('calf-raise', 3, 15, undefined, 45, 'leg'),
      reps('pike-lift', 3, 10, undefined, 60, undefined, 'Finisher.'),
    ] }],
  },
  E: {
    key: 'e', title: 'Session E: pull-up strength + circuit', summary: 'Slow negatives, L-sit pull-ups, full-body circuit', time: '40–45 min', kind: 'strength',
    blocks: [warmup, { id: 'main', title: 'Pull-up strength', note: 'No muscle-ups: a doorway bar has no room above it.', items: [
      reps('negative', 4, 3, undefined, 120, undefined, '5 seconds down.'),
      reps('lsit-pullup', 3, 3, 6, 120),
    ] }, {
      id: 'circuit', title: 'Full-body circuit', note: '40 s work, 20 s rest. Rest 1 minute after all six.', circuit: { roundRest: 60 },
      items: [
        hold('burpee', 3, 40, undefined, 20),
        { ...hold('pullup', 3, 40, undefined, 20), alt: { label: 'Band rows', item: hold('band-row', 3, 40, undefined, 20) } },
        hold('pushup', 3, 40, undefined, 20),
        hold('jump-squat', 3, 40, undefined, 20),
        hold('mountain-climber', 3, 40, undefined, 20),
        hold('ab-wheel', 3, 40, undefined, 20),
      ],
    }],
  },
  F: {
    key: 'f', title: 'Session F: intervals, core, flexibility', summary: 'Skipping intervals, V-ups, splits, pancake, bridge', time: '40 min', kind: 'treadmill',
    blocks: [warmup, { id: 'main', title: 'Intervals', items: [{
      ex: 'skipping', t: { ...T(1, 10, undefined, 'min', 0), text: '10 × 40 s fast / 20 s easy' }, note: 'Or do the Part 1 treadmill intervals.',
      phases: rounds(10, ['Fast', 40], ['Easy', 20]),
    }] }, { id: 'core', title: 'Core', items: [
      reps('v-up', 3, 10, 15, 60),
      hold('side-plank', 3, 30, 45, 30, 'side'),
      reps('ab-wheel', 3, 6, 10, 60),
    ] }, { id: 'flex', title: 'Flexibility', items: [
      hold('front-split', 2, 60, undefined, 0, 'side'),
      hold('pancake', 2, 60, undefined, 0),
      hold('bridge', 2, 20, 60, 0),
    ] }],
  },
};
const withWalk = (s: Omit<Session, 'when'>): Omit<Session, 'when'> => ({
  ...s, summary: `${s.summary} + incline walk`, time: '40 min + walk', blocks: [...s.blocks, incline2],
});
const REST: Omit<Session, 'when'> = { key: 'rest', title: 'Rest', summary: 'Nothing planned. Sleep is training too.', time: '', kind: 'rest', blocks: [] };
const WALK30: Omit<Session, 'when'> = { key: 'walk-30', title: 'Incline walk', summary: '30 minutes, if you can', time: '30 min', kind: 'treadmill', blocks: [walkOnly(30, 'Incline level 10–15.')] };
const SUNDAY: Omit<Session, 'when'> = { key: 'recovery', title: 'Rest day', summary: 'Easy walk, stretch, check-in', time: '20–30 min', kind: 'recovery', blocks: [recovery] };

function part2(wd: number): Omit<Session, 'when'> {
  const poolNight = config.pool ? P2.C : WALK30;
  if (config.nights === 6) return [withWalk(P2.A), withWalk(P2.B), poolNight, withWalk(P2.D), P2.E, P2.F, SUNDAY][wd];
  if (config.nights === 4) return [withWalk(P2.A), withWalk(P2.B), WALK30, withWalk(P2.D), WALK30, P2.F, SUNDAY][wd];
  const long = { ...part1(4, 5), key: 'long-walk', title: 'Long incline walk', summary: '45 min incline walk', time: '45 min', blocks: [walkOnly(45, 'Incline level 10–15.')] };
  return [part1(4, 0), REST, part1(4, 2), REST, REST, long, SUNDAY][wd];
}

/** Half the sets, rounded up, on every exercise with more than one. */
const easier = (s: Omit<Session, 'when'>): Omit<Session, 'when'> => ({
  ...s,
  blocks: s.blocks.map((b) => ({ ...b, items: b.items.map((i) => ({ ...i, t: { ...i.t, sets: Math.ceil(i.t.sets / 2) } })) })),
});

export function sessionFor(date: Date): Session {
  const week = planWeek(date);
  const wd = weekday(date);
  if (week === 0) {
    const away = -planDay(date);
    return {
      key: 'setup', title: 'Set-up day', summary: 'Measure, set up your gear, and take an easy walk', time: '20–30 min', kind: 'recovery',
      when: away === 1 ? 'Plan starts tomorrow' : `Plan starts in ${away} days`,
      blocks: [{ id: 'main', title: 'Before you start', items: [mins('incline-walk', 20, 30, 'Easy pace. Get used to the treadmill and the safety key.', 'Easy walk')] }],
    };
  }
  if (week <= 4) return { ...part1(week, wd), when: `Week ${week} of 4` };
  const easy = isEasyWeek(week);
  const s = part2(wd);
  return { ...(easy ? easier(s) : s), when: easy ? `Week ${week} · easy week, half the sets` : `Week ${week} · long-term plan` };
}

/* ---------- targets ---------- */

/** Odd weeks of Part 1 aim for the low end of the range, even weeks the top. */
export function aim(t: Target, date: Date): number {
  const w = planWeek(date);
  if (t.hi === undefined) return t.lo;
  return w >= 1 && w <= 4 && w % 2 === 0 ? t.hi : t.lo;
}
export function targetText(t: Target): string {
  if (t.text) return t.sets > 1 ? `${t.sets} × ${t.text}` : t.text;
  const range = t.hi !== undefined ? `${t.lo}–${t.hi}` : `${t.lo}`;
  const unit = t.unit === 'reps' ? '' : ` ${t.unit}`;
  return `${t.sets > 1 ? `${t.sets} × ` : ''}${range}${unit}${t.unit === 'reps' && t.sets === 1 ? ' reps' : ''}${t.each ? ` each ${t.each}` : ''}`;
}
export const itemKey = (b: Block, i: Item) => `${b.id}:${i.ex ?? i.name}`;
export const exOfKey = (k: string) => k.slice(k.indexOf(':') + 1);

/* ---------- skincare nights ---------- */
export type NightType = 'calm' | 'bha' | 'glow' | 'spot';
export interface SkinNight {
  type: NightType;
  title: string;
  epilate: boolean;
  steps: { what: string; how?: string }[];
  warn?: string;
}
const ROTATION: NightType[] = ['calm', 'bha', 'glow', 'spot', 'glow', 'bha', 'spot'];
export const nightNames: Record<NightType, string> = { calm: 'Calm night', bha: 'BHA night', glow: 'Glow night', spot: 'Spot night' };

export function skinNight(date: Date): SkinNight {
  const { epDay, stage, irritated } = config.skin;
  const i = (weekday(date) - epDay + 7) % 7;
  let type = ROTATION[i];
  if (i === 3 && stage >= 2 && !irritated) type = 'bha';
  if (i === 5 && irritated) type = 'spot';
  const swapGlow = type === 'glow' && stage === 3 && !irritated;
  const steps: SkinNight['steps'] =
    type === 'calm'
      ? [{ what: 'Cleanse gently', how: 'Fingertips and lukewarm water.' }, { what: 'Hyaluronic acid' }, { what: 'CeraVe PM lotion', how: 'Nothing else on your skin tonight.' }]
      : type === 'glow'
        ? [
            { what: 'CeraVe SA cleanser', how: 'Fingertips, lukewarm water. Then dry your face completely.' },
            swapGlow
              ? { what: 'Glycolic tonic', how: 'Cotton pad over your face, but not the beard area or armpits. Skip around the eyes.' }
              : { what: 'Glycolic tonic', how: 'Cotton pad over your face and armpits. Focus on the beard and moustache area, skip around the eyes.' },
            ...(swapGlow ? [{ what: 'Salicylic Acid 2%', how: 'Only on the beard area and armpits, instead of glycolic there.' }] : []),
            { what: 'Wait 10 minutes' },
            { what: 'Hyaluronic acid', how: 'On slightly damp skin.' },
            { what: 'CeraVe PM lotion' },
          ]
        : type === 'spot'
          ? [
              { what: 'CeraVe SA cleanser', how: 'Fingertips, lukewarm water. Then dry your face completely.' },
              { what: 'Alpha arbutin', how: '3–4 drops.' },
              { what: 'Niacinamide', how: '2–3 drops.' },
              { what: 'Hyaluronic acid' },
              { what: 'CeraVe PM lotion' },
            ]
          : [
              { what: 'CeraVe SA cleanser', how: 'Fingertips, lukewarm water. Then dry your face completely.' },
              { what: 'Salicylic Acid 2%', how: 'Beard and moustache area, armpits and any breakout spots. Shavex on stubborn bumps instead.' },
              { what: 'Wait 5 minutes' },
              { what: 'Niacinamide' },
              { what: 'Hyaluronic acid' },
              { what: 'CeraVe PM lotion' },
            ];
  // Calm night is "nothing else", so the antiperspirant waits until tomorrow.
  if (type !== 'calm') steps.push({ what: 'Mitchum', how: 'On clean, dry armpits.' });
  steps.push({ what: 'Teeth', how: 'Floss, brush 2 minutes, spit, don’t rinse.' });
  return { type, title: nightNames[type], epilate: i === 0, steps, warn: i === 6 ? 'No acids tonight: you epilate tomorrow.' : undefined };
}

/** Every morning, around the run. */
export const MORNING: { title: string; steps: SkinNight['steps'] }[] = [
  {
    title: 'Before your run',
    steps: [
      { what: 'Rinse your face', how: 'Just water.' },
      { what: 'Sunscreen', how: 'Portia M SPF 50 on face, neck and ears. Cap if you run outdoors.' },
    ],
  },
  {
    title: 'After your run, in the shower',
    steps: [
      { what: 'Hair first, then body', how: 'Nivea gel after runs, shower oil on other days.' },
      { what: 'Face last: CeraVe SA cleanser', how: 'Fingertips, 30–60 seconds. If your face feels tight, just rinse it.' },
      { what: 'Pat dry', how: 'Clean, face-only towel.' },
      { what: 'Vitamin C serum', how: '3–4 drops.' },
      { what: 'CeraVe PM lotion', how: 'A pea-to-cherry-sized amount.' },
      { what: 'Sunscreen again', how: 'Two finger-lengths for face and neck, plus ears.' },
      { what: 'Lip balm', how: 'With SPF if you have it.' },
    ],
  },
];

/** One small skin chore a day, spread across the week. */
export const CHORES = [
  'Fresh face towel',
  'Wipe your phone screen',
  'Change your pillowcase',
  'Fresh face towel',
  'Wipe your phone screen',
  'Fresh face towel',
  'Change your pillowcase, wash the silicone scrubber',
];

/* ---------- day plan for the calendar ---------- */
export function dayPlan(date: Date): { time: string; what: string; color: number }[] {
  const wd = weekday(date);
  const s = sessionFor(date);
  return [
    { time: '10:00', what: 'Morning skincare', color: 3 },
    { time: 'Day', what: 'CPTS study block', color: 1 },
    ...(wd === 5 ? [{ time: 'Day', what: 'Lab: root one box, then write it up', color: 1 }] : []),
    ...(wd === 6 ? [{ time: 'Day', what: 'Revisit one stuck concept', color: 1 }] : []),
    ...([0, 2, 4].includes(wd) ? [{ time: 'Day', what: 'Work prep', color: 4 }] : []),
    { time: s.key === 'setup' || s.kind === 'recovery' ? 'Day' : 'Midnight', what: s.title, color: 2 },
    { time: '01:00', what: skinNight(date).title, color: 3 },
  ];
}

/* ---------- long-term skills ---------- */
export const SKILLS: { id: string; name: string; stages: string[]; star: number; test: string }[] = [
  { id: 'lever', name: 'Front lever', stages: ['Tuck hold', 'Advanced tuck', 'One leg extended', 'Straddle'], star: 1, test: '5 × 12 s' },
  { id: 'pull', name: 'Pull-up strength', stages: ['10 strict pull-ups', '5 tuck L-sit pull-ups', '5 full L-sit pull-ups', 'Backpack-weighted pull-ups'], star: 1, test: 'Clean reps' },
  { id: 'hs', name: 'Handstand', stages: ['Chest-to-wall 45 s', 'Wall push-up negatives', 'Partial wall push-up', 'Full wall push-up'], star: 1, test: '3 × target' },
  { id: 'planche', name: 'Planche', stages: ['Leans 20 s', 'Frog stand 30 s', 'Tuck planche on bars', 'Advanced tuck'], star: 1, test: '4 × 20 s' },
  { id: 'lsit', name: 'L-sit / V-sit', stages: ['Tuck L-sit 20 s', 'One leg out', 'Full L-sit 15 s', 'V-sit progressions'], star: 1, test: '5 × 15 s' },
  { id: 'flex', name: 'Flexibility', stages: ['Front split ~30 cm off floor', 'Pancake, chest near floor', 'Full front split', 'Straight-arm bridge'], star: 2, test: '60 s relaxed' },
];

export { addDays, dayKey };

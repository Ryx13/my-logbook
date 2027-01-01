/**
 * Savings: the R200 challenge (tick R1 to R200 to save R20,100) and your own goals.
 * Every box and payment is its own row in settings, so two devices can't
 * overwrite each other's savings. The app keeps the record; it never moves money.
 */
export const BOXES = 200;
export const TOTAL = (BOXES * (BOXES + 1)) / 2; // 20,100
export const QUARTERS = [25, 50, 75, 100];
export const SAVE_PTS = { box: 10, quarter: 50, payment: 10 };

export const boxKey = (n: number) => `save/box/${n}`;
export const goalKey = (id: string) => `save/goal/${id}`;
export const payKey = (id: string) => `save/pay/${id}`;
export const PLAN_KEY = 'save/plan';

export interface Goal {
  id: string;
  name: string;
  target: number;
  created: string;
  archived?: boolean;
}
/** Money into a goal, or out of it when negative. */
export interface Payment {
  id: string;
  goal: string;
  amount: number;
  day: string;
  gone?: boolean;
}
export interface SavePlan {
  /** What the challenge is for. */
  purpose?: string;
  /** Finish by this day. */
  by?: string;
}
export interface Saving {
  key: string;
  day: string;
  amount: number;
  label: string;
}
export interface Savings {
  boxes: Map<number, string>;
  saved: number;
  goals: (Goal & { saved: number })[];
  payments: Payment[];
  plan: SavePlan;
  /** Everything, newest first. */
  list: Saving[];
  byDay: Record<string, number>;
  first?: string;
}

const cents = (n: number) => Math.round(n * 100) / 100;

export function readSavings(settings: Record<string, any>): Savings {
  const boxes = new Map<number, string>();
  const goals: Goal[] = [];
  const payments: Payment[] = [];
  for (const k in settings) {
    if (!k.startsWith('save/')) continue;
    const v = settings[k];
    const [, kind, id] = k.split('/');
    const n = Number(id);
    if (kind === 'box' && v?.on && Number.isInteger(n) && n >= 1 && n <= BOXES) boxes.set(n, v.on);
    if (kind === 'goal' && v?.name) goals.push({ ...v, id });
    if (kind === 'pay' && v && !v.gone) payments.push({ ...v, id });
  }
  const names = new Map(goals.map((g) => [g.id, g.name]));
  const list: Saving[] = [
    ...[...boxes].map(([n, day]) => ({ key: boxKey(n), day, amount: n, label: `Box R${n}` })),
    ...payments.map((p) => ({ key: payKey(p.id), day: p.day, amount: p.amount, label: names.get(p.goal) ?? 'Savings goal' })),
  ].sort((a, b) => b.day.localeCompare(a.day) || b.amount - a.amount);
  const byDay: Record<string, number> = {};
  list.forEach((x) => (byDay[x.day] = cents((byDay[x.day] ?? 0) + x.amount)));
  return {
    boxes,
    saved: [...boxes.keys()].reduce((a, b) => a + b, 0),
    goals: goals
      .filter((g) => !g.archived)
      .sort((a, b) => a.created.localeCompare(b.created))
      .map((g) => ({ ...g, saved: cents(payments.filter((p) => p.goal === g.id).reduce((a, p) => a + p.amount, 0)) })),
    payments,
    plan: settings[PLAN_KEY] ?? {},
    list,
    byDay,
    first: list.length ? list[list.length - 1].day : undefined,
  };
}

export const quarters = (saved: number) => QUARTERS.filter((q) => saved >= (TOTAL * q) / 100).length;

/** Points by day: each box, plus the first payment into a goal that day. Amounts don't matter. */
export function savingPoints(s: Savings): Record<string, number> {
  const out: Record<string, number> = {};
  s.boxes.forEach((day) => (out[day] = (out[day] ?? 0) + SAVE_PTS.box));
  new Set(s.payments.filter((p) => p.amount > 0).map((p) => p.day)).forEach((day) => (out[day] = (out[day] ?? 0) + SAVE_PTS.payment));
  return out;
}

/**
 * Open boxes that add up to an amount, using as few as possible. When nothing
 * fits exactly it gets as close as it can without going over.
 */
export function fit(amount: number, open: number[]): number[] {
  let left = Math.floor(amount);
  const free = new Set(open);
  const out: number[] = [];
  const take = (n: number) => {
    out.push(n);
    free.delete(n);
    left -= n;
  };
  const exact = (): number[] | undefined => {
    if (free.has(left)) return [left];
    const l = [...free].filter((n) => n < left).sort((a, b) => b - a);
    for (const a of l) if (a * 2 !== left && free.has(left - a)) return [a, left - a];
    for (const a of l) for (const b of l) if (b < a && left - a - b > 0 && left - a - b < b && free.has(left - a - b)) return [a, b, left - a - b];
  };
  while (left > 0 && free.size) {
    const hit = left <= 600 ? exact() : undefined;
    if (hit) {
      hit.forEach(take);
      break;
    }
    const next = Math.max(0, ...[...free].filter((n) => n <= left));
    if (!next) break;
    take(next);
  }
  return out.sort((a, b) => b - a);
}

export const rand = (n: number): string => {
  const a = Math.abs(n);
  const s = a.toLocaleString('en-GB', { minimumFractionDigits: a % 1 ? 2 : 0, maximumFractionDigits: 2 });
  return `${n < 0 ? '−' : ''}R${s}`;
};
/** "1 250,50", "R1,250.50" and "1250" all work. */
export function readAmount(text: string): number | undefined {
  let t = text.replace(/[Rr\s]/g, '');
  if (/,\d{1,2}$/.test(t) && !t.includes('.')) t = t.replace(/,(\d{1,2})$/, '.$1');
  t = t.replace(/,/g, '');
  if (!/^\d+(\.\d+)?$/.test(t)) return undefined;
  const n = cents(Number(t));
  return n > 0 && n <= 10_000_000 ? n : undefined;
}

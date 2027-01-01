/** Date helpers with no other dependencies. Days are local, never UTC. */
export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
export function parseDay(k: string): Date {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}
export function addDays(d: Date, n: number): Date {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
}
/** Monday = 0 … Sunday = 6. */
export const weekday = (d: Date) => (d.getDay() + 6) % 7;
export function mondayOf(d: Date): Date {
  return addDays(startOfDay(d), -weekday(d));
}

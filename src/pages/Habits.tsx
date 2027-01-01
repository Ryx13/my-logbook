import { useApp } from '../state';
import { useState } from 'react';
import { parseDay } from '../data/dates';
import { newId } from '../data/defaults';
import { dayKey, TODAY } from '../data/derive';
import { APP_STREAKS, groupLabels, groupOrder as groups, habitDetail, type Habit, type HabitGroup } from '../data/tracker';
import { Icon } from '../components/Icon';

const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

export function Habits() {
  const { habits, upsertHabit, removeHabit } = useApp();

  const addTo = (group: HabitGroup) =>
    upsertHabit({ id: newId(), group, label: 'New box', days: [0, 1, 2, 3, 4, 5, 6], points: 10, since: dayKey(TODAY) });

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Edit boxes</h1>
          <p className="sub">Add, rename, reschedule or retire a daily box. Retiring keeps its past ticks and points.</p>
        </div>
      </div>

      {groups.map((g) => {
        const list = habits.filter((h) => h.group === g);
        return (
          <section className="panel" key={g} style={{ marginBottom: 20 }}>
            <div className="panel-head">
              <h2 className={`pc-${groupLabels[g].color}`} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="dot" /> {groupLabels[g].name}
              </h2>
              <button className="btn small" onClick={() => addTo(g)}>
                <Icon name="plus" size={16} /> Add
              </button>
            </div>
            {list.length === 0 && <p className="hint">Nothing here yet.</p>}
            {list.map((h) => (
              <HabitRow key={h.id} habit={h} onChange={upsertHabit} onRemove={removeHabit} />
            ))}
          </section>
        );
      })}
    </>
  );
}

function HabitRow({
  habit,
  onChange,
  onRemove,
}: {
  habit: Habit;
  onChange: (h: Habit) => void;
  onRemove: (id: string) => void;
}) {
  const { settings, setSetting } = useApp();
  const before: Record<string, number> = settings.streaksBefore ?? {};
  const key = habit.key ?? '';
  const [sure, setSure] = useState(false);
  const builtIn = ['session', 'skin-pm', 'chore', 'steps'].includes(habit.key ?? '');
  const toggleDay = (d: number) => {
    const days = habit.days.includes(d) ? habit.days.filter((x) => x !== d) : [...habit.days, d].sort();
    onChange({ ...habit, days });
  };

  return (
    <div className="habit-editor-row">
      <div>
        <input
          className="input"
          aria-label="Name"
          value={habit.label}
          onChange={(e) => onChange({ ...habit, label: e.target.value })}
        />
        <label className="check" style={{ fontWeight: 400, fontSize: '0.82rem', marginTop: 6 }}>
          <input
            type="checkbox"
            checked={!!habit.noScore}
            onChange={(e) => onChange({ ...habit, noScore: e.target.checked })}
          />
          Optional (doesn’t count towards the day’s score)
        </label>
        <label className="pts-edit">
          <input
            className="input"
            inputMode="numeric"
            aria-label={`Points for ${habit.label}`}
            value={habit.points ?? 10}
            onChange={(e) => onChange({ ...habit, points: Math.min(100, Number(e.target.value.replace(/\D/g, '')) || 0) })}
          />{' '}
          points
        </label>
        {APP_STREAKS.includes(key) && (
          <label className="pts-edit" style={{ marginLeft: 14 }}>
            <input
              className="input"
              inputMode="numeric"
              aria-label={`${habit.label} streak before you started this logbook`}
              value={before[key] ?? ''}
              placeholder="0"
              onChange={(e) => setSetting('streaksBefore', { ...before, [key]: Math.min(99999, Number(e.target.value.replace(/\D/g, '')) || 0) })}
            />{' '}
            day streak before {habit.since ? parseDay(habit.since).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }) : 'this'}
          </label>
        )}
      </div>
      <input
        className="input"
        aria-label="Details"
        placeholder="How, or how much"
        value={builtIn ? (habitDetail(habit, TODAY) ?? '') : (habit.detail ?? '')}
        disabled={builtIn}
        title={builtIn ? 'Filled in from your plan each day' : undefined}
        onChange={(e) => onChange({ ...habit, detail: e.target.value })}
      />
      <div className="day-toggles" role="group" aria-label="Days">
        {DAYS.map((d, i) => (
          <button
            key={i}
            className="day-toggle"
            aria-pressed={habit.days.includes(i)}
            aria-label={`Day ${i + 1}`}
            onClick={() => toggleDay(i)}
          >
            {d}
          </button>
        ))}
      </div>
      <button
        className={`btn small${sure ? '' : ' ghost'}`}
        aria-label={sure ? `Yes, retire ${habit.label}` : `Retire ${habit.label}`}
        onClick={() => (sure ? onRemove(habit.id) : setSure(true))}
        onBlur={() => setSure(false)}
      >
        {sure ? 'Retire?' : <Icon name="trash" size={16} />}
      </button>
    </div>
  );
}

import { MorningSteps, SkinSteps } from '../components/SkinSteps';
import { addDays, mondayOf } from '../data/dates';
import { TODAY } from '../data/derive';
import { CHORES, skinNight, type SkinConfig } from '../data/plan';
import { useApp } from '../state';

const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export function Skin() {
  const { config, setConfig } = useApp();
  const set = (patch: Partial<SkinConfig>) => setConfig({ skin: { ...config.skin, ...patch } });
  const mon = mondayOf(TODAY);
  const week = Array.from({ length: 7 }, (_, i) => addDays(mon, i));
  const kinds = [...new Map(week.map((d) => [skinNight(d).type, skinNight(d)])).values()];
  return (
    <>
      <div className="page-head">
        <div>
          <h1>Skincare</h1>
          <p className="sub">Acids go first, on dry skin. Glycolic stays at night, vitamin C in the morning.</p>
        </div>
      </div>
      <div className="grid-2">
        <div className="stack">
          <section className="panel">
            <h2 style={{ marginBottom: 14 }}>This week</h2>
            <ul className="nights">
              {week.map((d, i) => {
                const n = skinNight(d);
                return (
                  <li key={i} className={`n-${n.type}${+d === +TODAY ? ' now' : ''}`}>
                    <b>{DAYS[i].slice(0, 3)}</b>
                    <span>
                      {n.epilate && 'Epilate, then '}
                      {n.title}
                    </span>
                    <small>{CHORES[i]}</small>
                  </li>
                );
              })}
            </ul>
          </section>
          <section className="panel">
            <h2 style={{ marginBottom: 14 }}>The nights, about 01:00</h2>
            <div className="kinds">
              {kinds.map((n) => (
                <div key={n.type} className={`skin n-${n.type}`}>
                  <h3>{n.title}</h3>
                  <SkinSteps steps={n.steps} />
                </div>
              ))}
            </div>
          </section>
        </div>
        <div className="stack">
          <section className="skin n-am">
            <h2>Every morning, about 10:00</h2>
            <MorningSteps />
            <p className="skin-foot">Outside 2–4 hours a day? Reapply sunscreen every 2 hours and after heavy sweating. It’s the best thing for fading dark spots.</p>
          </section>
          <p className="safety">
            <b>Silicone scrubber: body only.</b> Scrubbing plus acids plus epilating is too much for your face, and irritation leads to more dark marks.
          </p>
          <section className="panel">
            <h2 style={{ marginBottom: 14 }}>Your skin right now</h2>
            <label className="check">
              <input type="checkbox" checked={config.skin.irritated} onChange={(e) => set({ irritated: e.target.checked })} />
              Stinging, redness or peeling
            </label>
            <p className="hint" style={{ margin: '6px 0 20px' }}>
              Turns the second BHA night back into a Spot night until your skin calms down. Irritated skin leaves more dark marks.
            </p>
            <span className="label">BHA stage</span>
            <div className="opts">
              {(
                [
                  [1, 'Weeks 1–2', 'Two BHA nights'],
                  [2, 'From week 3', 'A third BHA night, if there’s no stinging or peeling'],
                  [3, 'After about 6 weeks', 'BHA on the beard area and armpits on Glow nights too'],
                ] as [SkinConfig['stage'], string, string][]
              ).map(([v, l, d]) => (
                <label key={v}>
                  <input type="radio" name="stage" checked={config.skin.stage === v} onChange={() => set({ stage: v })} />
                  <span>
                    <b>{l}</b>
                    <small>{d}</small>
                  </span>
                </label>
              ))}
            </div>
            <label className="label" htmlFor="ep" style={{ marginTop: 20 }}>
              Epilation day
            </label>
            <select id="ep" className="select" value={config.skin.epDay} onChange={(e) => set({ epDay: Number(e.target.value) })}>
              {DAYS.map((d, i) => (
                <option key={d} value={i}>
                  {d}
                </option>
              ))}
            </select>
            <p className="hint" style={{ marginTop: 6 }}>The whole week shifts so Calm night lands on this day.</p>
          </section>
        </div>
      </div>
    </>
  );
}

import { MORNING, type SkinNight } from '../data/plan';

export function SkinSteps({ steps, from = 1 }: { steps: SkinNight['steps']; from?: number }) {
  return (
    <ol start={from}>
      {steps.map((s) => (
        <li key={s.what}>
          <b>{s.what}</b>
          {s.how && <span> {s.how}</span>}
        </li>
      ))}
    </ol>
  );
}

export function MorningSteps() {
  let from = 1;
  return (
    <>
      {MORNING.map((m) => {
        const start = from;
        from += m.steps.length;
        return (
          <div key={m.title}>
            <p className="skin-note">{m.title}</p>
            <SkinSteps steps={m.steps} from={start} />
          </div>
        );
      })}
    </>
  );
}

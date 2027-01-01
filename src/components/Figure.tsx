import { exercises, type Figure as Fig } from '../data/exercises';

/** One drawing from the plan. Colours come from the theme (see --fig-* tokens). */
export function FigureSvg({ fig, title }: { fig: Fig; title?: string }) {
  return (
    <svg viewBox={`0 0 ${fig.w} ${fig.h}`} className="fig-svg" role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      {fig.els.map(([d, fill, stroke, width, round, dash], i) => (
        <path
          key={i}
          d={d}
          fill={fill ? `var(--fig-${fill})` : 'none'}
          stroke={stroke ? `var(--fig-${stroke})` : 'none'}
          strokeWidth={width || undefined}
          strokeLinecap={round ? 'round' : 'butt'}
          strokeLinejoin="round"
          strokeDasharray={dash}
        />
      ))}
    </svg>
  );
}

/** All the drawings for an exercise, with their captions. */
export function Figures({ ex, captions = true }: { ex: string; captions?: boolean }) {
  const e = exercises[ex];
  if (!e) return null;
  return (
    <div className="figs">
      {e.figs.map((f, i) => (
        <figure key={i} className="fig">
          <FigureSvg fig={f} title={`${e.name}${f.label ? `: ${f.label}` : ''}`} />
          {captions && f.label && <figcaption>{f.label}</figcaption>}
        </figure>
      ))}
    </div>
  );
}

/** The most telling drawing (the working position), for thumbnails. */
export function Thumb({ ex }: { ex?: string }) {
  const e = ex ? exercises[ex] : undefined;
  return <span className="thumb">{e && <FigureSvg fig={e.figs[e.figs.length - 1]} />}</span>;
}

/** Form cues, what to avoid, and the video link. */
export function Cues({ ex }: { ex: string }) {
  const e = exercises[ex];
  if (!e) return null;
  return (
    <div className="cues">
      <ol>
        {e.steps.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ol>
      {e.avoid && (
        <p className="avoid">
          <b>Avoid:</b> {e.avoid}
        </p>
      )}
      <a className="btn small" href={e.url} target="_blank" rel="noreferrer">
        Video demos on YouTube
      </a>
    </div>
  );
}

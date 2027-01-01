import raw from './exercises.json';

/**
 * The exercise library from "Lean & Strong 2027": drawings, form cues, what to
 * avoid and a link to video demos. Drawings are stored as vector paths with
 * named colours, so they follow the light and dark themes.
 */
export type FigurePath = [d: string, fill: string | 0, stroke: string | 0, width: number, round: number, dash?: string];
export interface Figure {
  label: string;
  w: number;
  h: number;
  els: FigurePath[];
}
export interface Exercise {
  name: string;
  target: string;
  steps: string[];
  avoid: string;
  url: string;
  figs: Figure[];
}

export const exercises = raw as unknown as Record<string, Exercise>;
export const exerciseIds = Object.keys(exercises);

/** Names without the bracketed notes, for tight spaces. */
export const shortName = (id: string) => (exercises[id]?.name ?? id).replace(/\s*\(.*\)$/, '').replace(' → toes-to-bar', '');

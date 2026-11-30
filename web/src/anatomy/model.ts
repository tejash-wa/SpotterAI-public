import { bodyAreas, bodyRegions, type AreaId, type BodyView, type ExercisePack, type RegionId } from '../../../src/brain/index.ts';

// Navigation state for the anatomy home (SPT-45). Pure: no React, no DOM.
//
// figure → area sheet (sub-regions) → exercise list → exercise page.
// Each step is one level deeper; `back` always returns exactly one level.

export type AnatomyScreen =
  | { readonly kind: 'figure' }
  | { readonly kind: 'regions'; readonly area: AreaId }
  | { readonly kind: 'exercises'; readonly area: AreaId; readonly region: RegionId }
  | { readonly kind: 'exercise'; readonly area: AreaId; readonly region: RegionId; readonly exerciseId: string };

export interface AnatomyState {
  readonly view: BodyView;
  readonly screen: AnatomyScreen;
}

export type AnatomyAction =
  | { readonly type: 'flip' }
  | { readonly type: 'open_area'; readonly area: AreaId }
  | { readonly type: 'open_region'; readonly region: RegionId }
  | { readonly type: 'open_exercise'; readonly exerciseId: string }
  | { readonly type: 'back' };

export const initialAnatomyState: AnatomyState = { view: 'front', screen: { kind: 'figure' } };

/** How many levels below the figure the screen is; used to keep browser history in step. */
export function screenDepth(screen: AnatomyScreen): number {
  return { figure: 0, regions: 1, exercises: 2, exercise: 3 }[screen.kind];
}

/** Keep the current side when the area is drawn on it; otherwise turn to a side that shows it. */
export function viewForArea(area: AreaId, current: BodyView): BodyView {
  const { views } = bodyAreas[area];
  return views.includes(current) ? current : (views[0] ?? current);
}

export function anatomyReducer(state: AnatomyState, action: AnatomyAction): AnatomyState {
  const { screen } = state;
  switch (action.type) {
    case 'flip':
      return { ...state, view: state.view === 'front' ? 'back' : 'front' };
    case 'open_area':
      return { view: viewForArea(action.area, state.view), screen: { kind: 'regions', area: action.area } };
    case 'open_region': {
      if (screen.kind !== 'regions' || !bodyAreas[screen.area].regions.includes(action.region)) return state;
      return { view: bodyRegions[action.region].view, screen: { kind: 'exercises', area: screen.area, region: action.region } };
    }
    case 'open_exercise':
      if (screen.kind !== 'exercises') return state;
      return { ...state, screen: { ...screen, kind: 'exercise', exerciseId: action.exerciseId } };
    case 'back':
      switch (screen.kind) {
        case 'figure': return state;
        case 'regions': return { ...state, screen: { kind: 'figure' } };
        case 'exercises': return { ...state, screen: { kind: 'regions', area: screen.area } };
        case 'exercise': return { ...state, screen: { kind: 'exercises', area: screen.area, region: screen.region } };
      }
  }
  return state;
}

export type RegionTone = 'idle' | 'area' | 'selected';

/** How each region on the figure should be painted for the current screen. */
export function regionTone(screen: AnatomyScreen, region: RegionId): RegionTone {
  if (screen.kind === 'figure') return 'idle';
  if ('region' in screen && screen.region === region) return 'selected';
  return bodyAreas[screen.area].regions.includes(region) ? 'area' : 'idle';
}

/** Areas that have something to tap on the given side of the figure, in contract order. */
export function areasOnView(view: BodyView): readonly AreaId[] {
  return Object.values(bodyAreas).filter((area) => area.views.includes(view)).map((area) => area.id);
}

export function startDayLabel(area: AreaId): string {
  return `Start ${bodyAreas[area].name.toLowerCase()} day`;
}

export function exerciseCountLabel(count: number): string {
  if (count === 0) return 'Coming soon';
  return count === 1 ? '1 exercise' : `${count} exercises`;
}

export interface SpokenHows {
  readonly movement: string;
  readonly position: string;
  readonly mentalCue: string;
}

/** The three hows as single lines for text-to-speech; the position list is read in order. */
export function spokenHows(pack: ExercisePack): SpokenHows {
  const position = pack.how.position.map((line) => line.trim().replace(/[.!?]*$/, '.')).join(' ');
  return { movement: pack.how.movement, position, mentalCue: pack.how.mentalCue };
}

import { describe, expect, it } from 'vitest';
import { bodyAreas, bodyRegions, packById, regionIds, type AreaId } from '../../../src/brain/index.ts';
import { areaOfRegion } from '../../../src/brain/index.ts';
import { ellipsePath, figureShapes, shapesOn } from './figureShapes';
import {
  anatomyReducer, areasOnView, exerciseCountLabel, initialAnatomyState, regionTone, screenDepth,
  spokenHows, startDayLabel, viewForArea, type AnatomyAction, type AnatomyState,
} from './model';

const run = (actions: AnatomyAction[], from: AnatomyState = initialAnatomyState) => actions.reduce(anatomyReducer, from);

describe('anatomy navigation', () => {
  it('walks figure → area → region → exercise and back one level at a time', () => {
    const deep = run([
      { type: 'open_area', area: 'chest' },
      { type: 'open_region', region: 'chest.middle' },
      { type: 'open_exercise', exerciseId: 'seated-pec-fly' },
    ]);
    expect(deep.screen).toEqual({ kind: 'exercise', area: 'chest', region: 'chest.middle', exerciseId: 'seated-pec-fly' });
    expect(screenDepth(deep.screen)).toBe(3);

    const kinds = [1, 2, 3, 4].map((steps) => run(Array<AnatomyAction>(steps).fill({ type: 'back' }), deep).screen.kind);
    expect(kinds).toEqual(['exercises', 'regions', 'figure', 'figure']);
  });

  it('turns the figure to a side that shows the tapped area', () => {
    expect(run([{ type: 'open_area', area: 'back' }]).view).toBe('back');
    expect(run([{ type: 'flip' }, { type: 'open_area', area: 'core' }]).view).toBe('front');
    expect(viewForArea('legs', 'back')).toBe('back');
  });

  it('turns to the side a chosen sub-region is drawn on', () => {
    const state = run([{ type: 'open_area', area: 'shoulders' }, { type: 'open_region', region: 'shoulders.rear' }]);
    expect(state.view).toBe('back');
  });

  it('ignores steps that do not fit the current screen', () => {
    expect(run([{ type: 'open_region', region: 'abs' }])).toEqual(initialAnatomyState);
    expect(run([{ type: 'open_area', area: 'chest' }, { type: 'open_region', region: 'abs' }]).screen.kind).toBe('regions');
    expect(run([{ type: 'open_exercise', exerciseId: 'seated-pec-fly' }])).toEqual(initialAnatomyState);
  });

  it('highlights the open area and the chosen sub-region', () => {
    const regions = run([{ type: 'open_area', area: 'chest' }]).screen;
    expect(regionTone(regions, 'chest.upper')).toBe('area');
    expect(regionTone(regions, 'abs')).toBe('idle');
    const exercises = run([{ type: 'open_region', region: 'chest.middle' }], { view: 'front', screen: regions }).screen;
    expect(regionTone(exercises, 'chest.middle')).toBe('selected');
    expect(regionTone(exercises, 'chest.lower')).toBe('area');
    expect(regionTone(initialAnatomyState.screen, 'chest.middle')).toBe('idle');
  });
});

describe('anatomy copy', () => {
  it('labels the start button and exercise counts in plain words', () => {
    expect(startDayLabel('chest')).toBe('Start chest day');
    expect(exerciseCountLabel(0)).toBe('Coming soon');
    expect(exerciseCountLabel(1)).toBe('1 exercise');
    expect(exerciseCountLabel(3)).toBe('3 exercises');
  });

  it('reads the position list as sentences', () => {
    const pack = packById('seated-pec-fly');
    expect(pack).not.toBeNull();
    const hows = spokenHows({ ...pack!, how: { ...pack!.how, position: ['Sit tall', 'Feet flat.'] } });
    expect(hows.position).toBe('Sit tall. Feet flat.');
    expect(hows.mentalCue).toBe(pack!.how.mentalCue);
  });
});

describe('anatomy figure', () => {
  it('draws every region on the side the contract puts it', () => {
    for (const region of regionIds) {
      expect(figureShapes.some((shape) => shape.region === region && shape.view === bodyRegions[region].view), region).toBe(true);
    }
  });

  it('gives every area a tap zone on each side it lists, and only those sides', () => {
    for (const view of ['front', 'back'] as const) {
      const drawn = new Set<AreaId>(shapesOn(view).map((shape) => areaOfRegion(shape.region)));
      expect([...drawn].sort()).toEqual([...areasOnView(view)].sort());
    }
    expect(areasOnView('front')).toEqual(Object.values(bodyAreas).filter((a) => a.views.includes('front')).map((a) => a.id));
  });

  it('builds a closed ellipse path', () => {
    expect(ellipsePath(10, 20, 4, 5)).toBe('M6 20a4 5 0 1 0 8 0a4 5 0 1 0 -8 0Z');
  });
});

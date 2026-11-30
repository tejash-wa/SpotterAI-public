import { describe, expect, test } from 'vitest';

import { interpretFormConcernWords, mergeFeltRegions } from './formConcernInput';
import { toggleFeltRegion } from './bodyRegionConcern';

describe('form concern speech interpretation', () => {
  test('extracts multiple side-aware regions from natural words', () => {
    expect(interpretFormConcernWords('I feel it in my left triceps and the back of my left shoulder')).toEqual({
      kind: 'report',
      words: 'I feel it in my left triceps and the back of my left shoulder',
      regions: [
        { muscle: 'shoulders', side: 'left', view: 'back' },
        { muscle: 'triceps', side: 'left', view: 'back' },
      ],
      needsReview: false,
    });
  });

  test('flags an ambiguous shoulder view for correction', () => {
    expect(interpretFormConcernWords('My right shoulder is doing the work')).toMatchObject({
      kind: 'report', regions: [{ muscle: 'shoulders', side: 'right', view: 'front' }], needsReview: true,
    });
  });

  test('keeps different sides separate in a multi-region report', () => {
    expect(interpretFormConcernWords('right triceps and back of my left shoulder').regions).toEqual([
      { muscle: 'shoulders', side: 'left', view: 'back' },
      { muscle: 'triceps', side: 'right', view: 'back' },
    ]);
  });

  test('routes spoken pain before interpreting a form concern', () => {
    expect(interpretFormConcernWords('I have a sharp pain in my left shoulder')).toMatchObject({ kind: 'pain', regions: [] });
  });

  test('adds speech regions without dropping regions selected by touch', () => {
    expect(mergeFeltRegions(
      [{ muscle: 'triceps', side: 'left', view: 'back' }],
      [{ muscle: 'shoulders', side: 'left', view: 'back' }, { muscle: 'triceps', side: 'left', view: 'back' }],
    )).toEqual([
      { muscle: 'triceps', side: 'left', view: 'back' },
      { muscle: 'shoulders', side: 'left', view: 'back' },
    ]);
  });

  test('lets touch correct a side that speech recognition interpreted incorrectly', () => {
    const heard = interpretFormConcernWords('I feel it in my left triceps').regions;
    const withoutWrongSide = toggleFeltRegion(heard, { muscle: 'triceps', side: 'left', view: 'back' });
    expect(toggleFeltRegion(withoutWrongSide, { muscle: 'triceps', side: 'right', view: 'back' })).toEqual([
      { muscle: 'triceps', side: 'right', view: 'back' },
    ]);
  });
});

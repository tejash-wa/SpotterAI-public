import { expect, test } from 'vitest';

import { frameIndexForProgress, nextFrameIndex, pecFlyFrames } from './pecFlyStoryboard';

test('drag progress chooses stable discrete movement frames and clamps at the ends', () => {
  expect(pecFlyFrames.map(({ id }) => id)).toEqual(['open', 'moving', 'together']);
  expect([-1, 0, 0.24, 0.25, 0.74, 0.75, 1, 2].map(frameIndexForProgress))
    .toEqual([0, 0, 0, 1, 1, 2, 2, 2]);
  expect(frameIndexForProgress(Number.NaN)).toBe(0);
  expect(nextFrameIndex(0, -1)).toBe(0);
  expect(nextFrameIndex(2, 1)).toBe(2);
});

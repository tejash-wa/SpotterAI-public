export const pecFlyFrames = [
  { id: 'open', label: 'Handles apart', description: 'Start with the handles apart.', leftElbow: [82, 108], leftHand: [52, 154], rightElbow: [238, 108], rightHand: [268, 154] },
  { id: 'moving', label: 'Handles moving', description: 'The handles travel inward in front of the body.', leftElbow: [112, 126], leftHand: [119, 165], rightElbow: [208, 126], rightHand: [201, 165] },
  { id: 'together', label: 'Handles together', description: 'The handles meet in front of the body, then return along the same path.', leftElbow: [138, 137], leftHand: [152, 166], rightElbow: [182, 137], rightHand: [168, 166] },
] as const;

export type PecFlyFrameIndex = 0 | 1 | 2;

export function frameIndexForProgress(progress: number): PecFlyFrameIndex {
  if (!Number.isFinite(progress)) return 0;
  return Math.max(0, Math.min(2, Math.round(progress * 2))) as PecFlyFrameIndex;
}

export function nextFrameIndex(current: PecFlyFrameIndex, direction: -1 | 1): PecFlyFrameIndex {
  return Math.max(0, Math.min(2, current + direction)) as PecFlyFrameIndex;
}

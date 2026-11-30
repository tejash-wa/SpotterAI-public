import { expect, test } from 'vitest';

import { analogyMemory, composeSpokenCue, splitSpokenCue } from './coachCueChain';
import { composeFormCoachResponse, formCoachModelContext, rememberedFormCoach } from './formCoachModel';

const request = {
  exerciseId: 'seated-cable-row', exerciseName: 'Seated cable row', target: 'lats' as const,
  feltRegions: [{ muscle: 'lower_back' as const, side: 'center' as const, view: 'back' as const }],
  previousCue: null, previousActionId: null, feedback: 'first_try' as const, priorOutcomes: [],
};
const canoe = 'Like sitting tall in a canoe while your arms paddle.';
const chain = {
  actionId: 'steady_torso', movementReason: 'Rocking the torso can shift effort into the lower back.',
  focusId: 'tall_chest', analogy: canoe, possibleChecks: ['Notice whether your torso rocks backward.'],
};

test('only the focus (layer 2) and analogy (layer 3) are spoken; the movement stays internal', () => {
  const response = composeFormCoachResponse(request, chain);
  expect(response.spokenCue).toBe(`Keep your chest tall while only your arms move. ${canoe}`);
  expect(response.spokenCue).not.toContain(chain.movementReason);
  expect(response.mentalCue).toBe(canoe);
  expect(response.cueChain).toMatchObject({ focusId: 'tall_chest', movementReason: chain.movementReason });
});

test('the model receives each action with its fixed movement and reviewed focus cues', () => {
  const action = formCoachModelContext(request).eligibleActions.find(({ id }) => id === 'elbow_path');
  expect(action?.movement).toMatch(/elbows backward/);
  expect(Object.keys(action?.focus ?? {})).toEqual(['elbows_back', 'elbows_lead']);
});

test('a spoken cue splits back into its focus and analogy for memory', () => {
  expect(splitSpokenCue(composeSpokenCue('steady_torso', 'tall_chest', canoe)))
    .toEqual({ actionId: 'steady_torso', focusId: 'tall_chest', analogy: canoe });
  expect(splitSpokenCue('Some older free-form cue.')).toBeNull();
});

test('an analogy that felt right is kept; one that stayed off is never reused', () => {
  const spoken = composeSpokenCue('steady_torso', 'tall_chest', canoe);
  expect(analogyMemory({ ...request, priorOutcomes: [{ spokenCue: spoken, outcome: 'felt_right' }] }))
    .toEqual({ failedAnalogies: [], helpfulAnalogies: { steady_torso: canoe } });
  const failed = { ...request, feedback: 'still_off' as const, previousCue: spoken, previousActionId: 'steady_torso' as const };
  expect(analogyMemory(failed).failedAnalogies).toEqual([canoe]);
  expect(() => composeFormCoachResponse(failed, { ...chain, focusId: 'handle_comes' })).toThrow('analogy that stayed off');
  expect(composeFormCoachResponse(failed, { ...chain, focusId: 'handle_comes', analogy: 'Like a statue whose arms row.' }).actionId)
    .toBe('steady_torso');
});

test('rejects a focus from another action, medical analogies, and overlong analogies', () => {
  expect(() => composeFormCoachResponse(request, { ...chain, focusId: 'elbows_back' })).toThrow('does not belong');
  expect(() => composeFormCoachResponse(request, { ...chain, analogy: 'Like a brace that will fix your back pain.' })).toThrow('medical');
  expect(() => composeFormCoachResponse(request, { ...chain, analogy: 'Like a very calm and very tall and very proud old oak tree in a park.' })).toThrow('too long');
});

test('a cue that felt right for the same report is replayed from memory without a model call', () => {
  const rails = 'Like sliding your elbows along two rails.';
  const spoken = composeSpokenCue('elbow_path', 'elbows_back', rails);
  const helpful = { ...request, priorOutcomes: [{ spokenCue: spoken, actionId: 'elbow_path' as const, outcome: 'felt_right' as const }] };
  expect(rememberedFormCoach(helpful)).toMatchObject({ actionId: 'elbow_path', spokenCue: spoken, mentalCue: rails });
  expect(rememberedFormCoach({ ...helpful, feedback: 'still_off', previousCue: spoken, previousActionId: 'elbow_path' })).toBeNull();
  expect(rememberedFormCoach({ ...helpful, priorOutcomes: [...helpful.priorOutcomes,
    { spokenCue: spoken, actionId: 'elbow_path', outcome: 'still_off' }] })).toBeNull();
  expect(rememberedFormCoach(request)).toBeNull();
});

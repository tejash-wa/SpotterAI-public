import { describe, expect, test } from 'vitest';

import type { CoachPhase, Intent, RegionId } from './contract';
import { exercisePacks } from './packs/index';
import { createParser } from './parser';
import { seatedRowFixture } from './testFixtures';

const parse = createParser([...exercisePacks, seatedRowFixture]);

interface Case {
  readonly text: string;
  readonly intent: Intent;
  readonly phase?: CoachPhase;
  readonly exerciseId?: string | null;
  readonly regions?: readonly RegionId[];
  readonly weightKg?: number | null;
  readonly reps?: number | null;
}

const cases: readonly Case[] = [
  // Reports, English and Hinglish.
  { text: 'doing pec fly, feeling it in my shoulder', intent: 'report', exerciseId: 'seated-pec-fly', regions: ['shoulders.front'] },
  { text: 'Pec deck kar raha hoon, kandhe mein lag raha hai', intent: 'report', exerciseId: 'seated-pec-fly', regions: ['shoulders.front'] },
  { text: 'feeling it in the back of my shoulder', intent: 'report', exerciseId: null, regions: ['shoulders.rear'] },
  { text: 'my shoulders and biceps', intent: 'report', regions: ['shoulders.front', 'biceps'] },
  { text: 'doing seated row, feeling it in my biceps', intent: 'report', exerciseId: 'seated-cable-row', regions: ['biceps'] },
  { text: 'chest fly', intent: 'select_exercise', exerciseId: 'seated-pec-fly', regions: [] },
  // SPT-50 upper-body packs: longer exercise names win over shorter ones and region words.
  { text: 'doing lateral raise, feeling it in my traps', intent: 'report', exerciseId: 'lateral-raise', regions: ['upper_back'] },
  { text: 'shoulder press, feeling it in my lower back', intent: 'report', exerciseId: 'dumbbell-shoulder-press', regions: ['lower_back'] },
  { text: 'hammer curl', intent: 'select_exercise', exerciseId: 'hammer-curl', regions: [] },
  { text: 'wrist curl', intent: 'select_exercise', exerciseId: 'wrist-curl', regions: [] },
  { text: 'doing curls, feeling it in my forearm', intent: 'report', exerciseId: 'dumbbell-curl', regions: ['forearms'] },
  { text: 'reverse pec deck', intent: 'select_exercise', exerciseId: 'reverse-pec-deck', regions: [] },
  { text: 'cable lateral raise', intent: 'select_exercise', exerciseId: 'cable-lateral-raise', regions: [] },
  { text: 'tricep pushdown, feeling it in my shoulder', intent: 'report', exerciseId: 'triceps-pushdown', regions: ['shoulders.front'] },
  { text: 'back extension', intent: 'select_exercise', exerciseId: 'back-extension', regions: [] },
  { text: 'low to high cable fly', intent: 'select_exercise', exerciseId: 'low-to-high-cable-fly', regions: [] },
  { text: 'cable crossover', intent: 'select_exercise', exerciseId: 'high-to-low-cable-crossover', regions: [] },
  // Numbers.
  { text: '30 kilo 10 reps', intent: 'log_load', weightKg: 30, reps: 10 },
  { text: 'tees kilo', intent: 'log_load', weightKg: 30, reps: null },
  { text: 'twenty five kg, twelve reps', intent: 'log_load', weightKg: 25, reps: 12 },
  { text: '22.5kg', intent: 'log_load', weightKg: 22.5 },
  { text: '30 kilo 10', intent: 'log_load', weightKg: 30, reps: 10 },
  { text: 'pachchis kilo barah baar', intent: 'log_load', weightKg: 25, reps: 12 },
  { text: 'done, 30 kilo 12 reps', intent: 'done', weightKg: 30, reps: 12 },
  // Set flow.
  { text: 'done', intent: 'done' },
  { text: 'ho gaya', intent: 'done' },
  { text: 'bas', intent: 'done' },
  { text: 'set shuru', intent: 'start_set' },
  { text: 'starting now', intent: 'start_set' },
  // Yes / no.
  { text: 'haan', intent: 'yes' },
  { text: 'yes they do', intent: 'yes' },
  { text: 'nahi', intent: 'no' },
  { text: 'nope', intent: 'no' },
  { text: 'yes my shoulders lift', intent: 'yes', phase: 'awaiting_probe' },
  // Pain, including garbles, always wins.
  { text: 'shoulder mein dard ho raha hai', intent: 'pain' },
  { text: 'it hurts', intent: 'pain' },
  { text: 'sharp pinch in my shoulder, yes', intent: 'pain', phase: 'awaiting_probe' },
  { text: 'pane in my shoulder', intent: 'pain' },
  { text: 'ouch', intent: 'pain' },
  { text: 'kalai mein chot lagi', intent: 'pain' },
  // Open questions and noise go to the LLM adapter.
  { text: 'how many sets should I do?', intent: 'question' },
  { text: 'ye sahi hai kya', intent: 'question' },
  { text: 'banana telephone', intent: 'unclear' },
  { text: '', intent: 'unclear' },
];

describe('parser', () => {
  test.each(cases)('"$text" → $intent', (c) => {
    const parsed = parse(c.text, c.phase);
    expect(parsed.intent).toBe(c.intent);
    if (c.exerciseId !== undefined) expect(parsed.exerciseId).toBe(c.exerciseId);
    if (c.regions !== undefined) expect(parsed.feltRegions).toEqual(c.regions);
    if (c.weightKg !== undefined) expect(parsed.weightKg).toBe(c.weightKg);
    if (c.reps !== undefined) expect(parsed.reps).toBe(c.reps);
    expect(parsed.confidence).toBeGreaterThanOrEqual(0);
    expect(parsed.confidence).toBeLessThanOrEqual(1);
  });

  test('pain is certain and noise is below the LLM threshold', () => {
    expect(parse('dard').confidence).toBe(1);
    expect(parse('banana telephone').confidence).toBeLessThan(0.5);
    expect(parse('doing pec fly, feeling it in my shoulder').confidence).toBeGreaterThanOrEqual(0.9);
  });
});

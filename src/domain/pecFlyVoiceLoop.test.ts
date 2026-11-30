import { describe, expect, test } from 'vitest';

import { GroundedCoachDecisionSchema, type GroundedCoachDecision } from './groundedCoachDecision';
import {
  cachedAnalogies, classifyUtterance, composeLoopCue, cueForSetStart, cueFromCoach, defaultLoopCue, emptyLoopMemory,
  LoopMemorySchema, loopLines, markHelpful, markStillOff, maximumLoopCueWords, priorOutcomesFor, regionsInReport,
  registerMiss, stillOffRequestWords, withTrialCue, wordCount, type LoopActionId,
} from './pecFlyVoiceLoop';

function coachCue(actionFamilyId: LoopActionId, analogy: string): GroundedCoachDecision {
  return GroundedCoachDecisionSchema.parse({
    decision: 'cue', actionId: `${actionFamilyId}:focus-0`, actionFamilyId,
    spokenCue: `Focus. ${analogy}`, mentalCue: analogy, reason: 'test',
    provenance: { contentPackId: 'seated-pec-fly-machine-v1', contentPackVersion: 1, contentStatus: 'prototype', evidenceIds: ['ace-lying-chest-fly'] },
    visualDirective: null,
  });
}

describe('pec fly voice loop', () => {
  test('every cached cue says where to feel it, a focus and an analogy within 25 words', () => {
    expect(defaultLoopCue.text).toBe('Feel it in your chest. Guide both handles through the same smooth arc. Like hugging a big tree trunk.');
    for (const [actionId, analogies] of Object.entries(cachedAnalogies)) {
      for (const analogy of analogies) {
        const cue = composeLoopCue(actionId as LoopActionId, analogy, 'cached');
        expect(cue, analogy).not.toBeNull();
        expect(wordCount(cue!.text)).toBeLessThanOrEqual(maximumLoopCueWords);
      }
    }
    expect(composeLoopCue('soft_elbows', 'Like slowly carrying a very wide and very heavy laundry basket upstairs.', 'coach')).toBeNull();
  });

  test('1 and 4: a set opens with the helpful cue word for word, else the default', () => {
    expect(cueForSetStart(emptyLoopMemory)).toEqual(defaultLoopCue);
    const helpful = composeLoopCue('soft_elbows', 'Like carrying a big beach ball.', 'coach')!;
    const memory = markHelpful(emptyLoopMemory, helpful);
    expect(cueForSetStart(memory).text).toBe(helpful.text);
    // The memory survives storage unchanged.
    expect(cueForSetStart(LoopMemorySchema.parse(JSON.parse(JSON.stringify(memory)))).text).toBe(helpful.text);
  });

  test('2: a shoulder report keeps chest out when it is negated', () => {
    expect(classifyUtterance('I feel it in my shoulder, not chest', false)).toBe('report');
    expect(regionsInReport('I feel it in my shoulder, not chest').map(({ muscle }) => muscle)).toEqual(['shoulders']);
    expect(regionsInReport('kandhe mein lag raha hai').map(({ muscle }) => muscle)).toEqual(['shoulders']);
    expect(regionsInReport('mostly chest and a bit of arms').map(({ muscle }) => muscle)).toEqual(['chest', 'biceps']);
  });

  test('2: a coach cue is recomposed with the chest prefix and validated', () => {
    const { cue, usedCoach } = cueFromCoach(emptyLoopMemory, coachCue('soft_elbows', 'Like carrying a big beach ball.'), null);
    expect(usedCoach).toBe(true);
    expect(cue.text).toBe('Feel it in your chest. Keep the elbow shape quiet while the arms move inward. Like carrying a big beach ball.');
    expect(wordCount(cue.text)).toBeLessThanOrEqual(25);
    expect(cueFromCoach(emptyLoopMemory, coachCue('soft_elbows', 'Like slowly carrying a very wide heavy laundry basket upstairs today.'), null).usedCoach).toBe(false);
  });

  test('7: coach or network failure plays the cached default cue', () => {
    expect(cueFromCoach(emptyLoopMemory, null, null).cue.text).toBe(defaultLoopCue.text);
    const unknownAction = GroundedCoachDecisionSchema.parse({ ...coachCue('soft_elbows', 'Like a hug.'), actionFamilyId: 'elbow_path' });
    expect(cueFromCoach(emptyLoopMemory, unknownAction, null).cue.text).toBe(defaultLoopCue.text);
  });

  test('3: done, ho gaya and bas finish the set; the chest question reads yes, no and skip', () => {
    for (const words of ['done', 'ho gaya', 'bas', 'हो गया']) expect(classifyUtterance(words, false)).toBe('done');
    for (const words of ['yes', 'haan', 'yes in my chest']) expect(classifyUtterance(words, true)).toBe('yes');
    for (const words of ['no', 'nahi', 'still in my shoulder']) expect(classifyUtterance(words, true)).toBe('no');
    expect(classifyUtterance('skip', true)).toBe('skip');
    expect(loopLines.feelQuestion).toBe('Did you feel it in your chest?');
  });

  test('3: the first no keeps the action with a new analogy, the second changes the action', () => {
    const first = defaultLoopCue;
    const afterFirst = markStillOff(withTrialCue(emptyLoopMemory, first), first);
    expect(afterFirst.plan).toEqual({ kind: 'new_analogy', actionId: 'controlled_fly_arc' });
    // A coach reply that switches action too early is replaced by a cached new analogy.
    const early = cueFromCoach(afterFirst.memory, coachCue('soft_elbows', 'Like carrying a big beach ball.'), afterFirst.plan);
    expect(early.usedCoach).toBe(false);
    expect(early.cue.actionId).toBe('controlled_fly_arc');
    expect(early.cue.analogy).not.toBe(first.analogy);
    // Repeating the failed analogy is refused.
    expect(cueFromCoach(afterFirst.memory, coachCue('controlled_fly_arc', first.analogy), afterFirst.plan).usedCoach).toBe(false);
    const second = cueFromCoach(afterFirst.memory, coachCue('controlled_fly_arc', 'Like closing a big book.'), afterFirst.plan).cue;
    expect(second.source).toBe('coach');

    const afterSecond = markStillOff(withTrialCue(afterFirst.memory, second), second);
    expect(afterSecond.plan).toEqual({ kind: 'new_action', excludedActions: ['controlled_fly_arc'] });
    expect(cueFromCoach(afterSecond.memory, coachCue('controlled_fly_arc', 'Like a new thing.'), afterSecond.plan).cue.actionId).not.toBe('controlled_fly_arc');
    expect(cueFromCoach(afterSecond.memory, null, afterSecond.plan).cue.actionId).toBe('soft_elbows');
    expect(stillOffRequestWords(afterSecond.plan, 'shoulder')).toContain('different action than controlled_fly_arc');
    expect(priorOutcomesFor(afterSecond.memory).map(({ outcome }) => outcome)).toEqual(['still_off', 'still_off']);
  });

  test('4: a no on the helpful cue forgets it', () => {
    const helpful = markHelpful(emptyLoopMemory, defaultLoopCue);
    expect(markStillOff(helpful, defaultLoopCue).memory.helpfulCue).toBeNull();
  });

  test('5: pain, dard, and garbled possible pain stop the set, even mid-question', () => {
    for (const words of ['pain', 'it hurts', 'dard ho raha hai', 'दर्द', 'there is a pane in my shoulder', 'dart', 'yes but it hurts']) {
      expect(classifyUtterance(words, false), words).toBe('pain');
      expect(classifyUtterance(words, true), words).toBe('pain');
    }
    expect(loopLines.pain).toBe('Put the weight down and check with the trainer on the floor.');
  });

  test('6: unclear speech retries once, then shows the chips', () => {
    expect(classifyUtterance('hmm blah', false)).toBe('unclear');
    expect(classifyUtterance('', false)).toBe('unclear');
    expect(registerMiss(0)).toEqual({ misses: 1, line: "Didn't catch that, say it again.", showChips: false });
    expect(registerMiss(1).showChips).toBe(true);
  });

  test('start and question phrases route away from the cue path', () => {
    expect(classifyUtterance('start set', false)).toBe('start_set');
    expect(classifyUtterance('set shuru karo', false)).toBe('start_set');
    expect(classifyUtterance('how many sets are left?', false)).toBe('question');
  });
});

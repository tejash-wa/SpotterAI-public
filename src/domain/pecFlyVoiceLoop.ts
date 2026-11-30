import { z } from 'zod';

import type { FeltRegion } from './bodyRegionConcern';
import type { GroundedCoachDecision, GroundedCoachRequest } from './groundedCoachDecision';
import { seatedPecFlyContentPack } from './movementContentPack';

// The hackathon seated-pec-fly voice loop: start set → report → cue → done →
// "did you feel it in your chest?" → remember what helped. Every rule here is
// deterministic so the web app only performs effects (speech, storage, network).

export const loopActionIds = ['controlled_fly_arc', 'soft_elbows', 'neutral_wrists'] as const;
export type LoopActionId = typeof loopActionIds[number];

export const loopLines = {
  pain: 'Put the weight down and check with the trainer on the floor.',
  retry: "Didn't catch that, say it again.",
  chips: 'Tap where you feel it.',
  feelQuestion: 'Did you feel it in your chest?',
  helpfulSaved: 'Saved. Your next set opens with that cue.',
  skipped: 'Okay, skipped.',
  noSet: 'No set is running. Say start set first.',
  setsFinished: 'All sets are done for this session.',
} as const;

// Layer 1 (movement) stays internal; spoken cue = where to feel it + focus + analogy.
const feelPrefix = 'Feel it in your chest.';
export const maximumLoopCueWords = 25;

// Prototype analogies cached on the device so a cue plays without network or model.
export const cachedAnalogies: Record<LoopActionId, readonly string[]> = {
  controlled_fly_arc: ['Like hugging a big tree trunk.', 'Like closing two heavy doors slowly.', 'Like wrapping your arms around a barrel.'],
  soft_elbows: ['Like carrying a big beach ball.', 'Like holding a wide laundry basket.'],
  neutral_wrists: ['Like your hands are simple hooks.', 'Like carrying two full cups without spilling.'],
};

export const LoopCueSchema = z.strictObject({
  actionId: z.enum(loopActionIds),
  analogy: z.string().min(1).max(100),
  text: z.string().min(1).max(200),
  source: z.enum(['default', 'cached', 'coach']),
});
export type LoopCue = z.infer<typeof LoopCueSchema>;

export const LoopMemorySchema = z.strictObject({
  version: z.literal(1),
  helpfulCue: LoopCueSchema.nullable(),
  // The cue in play for the current or next set, when it is not the helpful one.
  trialCue: LoopCueSchema.nullable(),
  stillOff: z.array(LoopCueSchema).max(20),
});
export type LoopMemory = z.infer<typeof LoopMemorySchema>;
export const emptyLoopMemory: LoopMemory = { version: 1, helpfulCue: null, trialCue: null, stillOff: [] };

function focusFor(actionId: LoopActionId): string {
  const action = seatedPecFlyContentPack.actionFamilies.find(({ id }) => id === actionId);
  const focus = action?.focusOptions[0];
  if (!focus) throw new Error(`Content pack has no focus for ${actionId}.`);
  return focus;
}

export function wordCount(text: string) {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

function sentence(text: string) {
  const trimmed = text.trim();
  return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

function normalized(text: string) {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

/** Composes a spoken cue, or null when it would exceed the 25-word limit. */
export function composeLoopCue(actionId: LoopActionId, analogy: string, source: LoopCue['source']): LoopCue | null {
  const text = `${feelPrefix} ${sentence(focusFor(actionId))} ${sentence(analogy)}`;
  return wordCount(text) <= maximumLoopCueWords ? { actionId, analogy: sentence(analogy), text, source } : null;
}

export const defaultLoopCue: LoopCue = composeLoopCue('controlled_fly_arc', 'Like hugging a big tree trunk.', 'default')!;

/** Set start speaks the helpful cue word for word, else a cue still on trial, else the default. */
export function cueForSetStart(memory: LoopMemory): LoopCue {
  return memory.helpfulCue ?? memory.trialCue ?? defaultLoopCue;
}

// ---------- Speech classification ----------

export type LoopUtterance = 'pain' | 'done' | 'start_set' | 'report' | 'question' | 'yes' | 'no' | 'skip' | 'unclear';

function clean(transcript: string) {
  return transcript.toLowerCase().normalize('NFKC').replace(/[.,!?;:"“”]/g, ' ').replace(/\s+/g, ' ').trim();
}

// Errs toward a stop: near-misses an STT engine produces for "pain" and "dard" also stop the set.
const painPattern = /\b(pain\w*|pane|panes|payne|pein|paine|hurt\w*|hurd|ouch|injur\w*|pinch\w*|sprain\w*|dard\w*|darad|durd|dhard|dart|chot)\b|दर्द|चोट|दुख/;
const donePattern = /\b(done|dun|finished|finish|complete|completed|end set|set over|ho gaya|hogaya|ho gya|hogya|bas|khatam)\b|हो गया|हो गई|बस|खत्म/;
const startPattern = /\b(start|stat|begin|shuru|chalu)\b|शुरू|चालू/;
const skipPattern = /\b(skip|skipp|chhodo|chodo|later|never mind|nevermind|pata nahi)\b|छोड़ो/;
const noPattern = /\b(no|nope|nah|not really|nahi|nahin|nai|na|still off|same)\b|नहीं|ना\b/;
const yesPattern = /\b(yes|yeah|yep|yup|yah|haan|han|haa|ha|ji|sahi|helped|better|felt it|correct|right)\b|हाँ|हां|सही/;
const questionStart = /^(what|how|why|when|which|where|can|could|should|is|are|do|does|kya|kaise|kitna|kitne|kab|kyun)\b/;

const regionWords: readonly { pattern: RegExp; region: FeltRegion }[] = [
  { pattern: /\b(shoulders?|kandha|kandhe|kaandha)\b|कंधा|कंधे/, region: { muscle: 'shoulders', side: 'center', view: 'front' } },
  { pattern: /\b(arms?|biceps?|forearms?|wrists?|elbows?|haath|baah|baazu)\b|हाथ|बाजू/, region: { muscle: 'biceps', side: 'center', view: 'front' } },
  { pattern: /\b(triceps?)\b/, region: { muscle: 'triceps', side: 'center', view: 'back' } },
  { pattern: /\b(back|upper back|peeth|lats?)\b|पीठ/, region: { muscle: 'lats', side: 'center', view: 'back' } },
];
const chestPattern = /\b(chest|chhati|chati|seena|sina|pecs?)\b|छाती|सीना/;
const negatedChest = /\b(not|no|nahi|nahin|instead of|rather than|except)\b(\s+\w+){0,3}\s+(chest|chhati|chati|seena|pecs?)\b|\b(chest|chhati|seena)\s+(me\s+|mein\s+)?(nahi|nahin|not)\b/;

/** Felt regions named in a report; chest is included only when it is not negated. */
export function regionsInReport(transcript: string): FeltRegion[] {
  const text = clean(transcript);
  const regions = regionWords.filter(({ pattern }) => pattern.test(text)).map(({ region }) => region);
  const unique = regions.filter((region, index) => regions.findIndex((other) => other.muscle === region.muscle) === index);
  if (chestPattern.test(text) && !negatedChest.test(text)) unique.unshift({ muscle: 'chest', side: 'center', view: 'front' });
  return unique;
}

function mentionsReport(text: string) {
  return /\b(feel|feeling|felt|lag raha|lagta|lagti|form)\b/.test(text) || chestPattern.test(text) ||
    regionWords.some(({ pattern }) => pattern.test(text));
}

/** Classifies one utterance. Pain always wins; an open chest question reads yes/no first. */
export function classifyUtterance(transcript: string, awaitingChestAnswer: boolean): LoopUtterance {
  const text = clean(transcript);
  if (!text) return 'unclear';
  if (painPattern.test(text)) return 'pain';
  if (awaitingChestAnswer) {
    if (skipPattern.test(text)) return 'skip';
    if (noPattern.test(text)) return 'no';
    const regions = regionsInReport(text);
    if (regions.some(({ muscle }) => muscle !== 'chest')) return 'no';
    if (yesPattern.test(text) || regions.length > 0) return 'yes';
  }
  if (donePattern.test(text)) return 'done';
  if (startPattern.test(text)) return 'start_set';
  if (mentionsReport(text)) return 'report';
  if (questionStart.test(text) || transcript.trim().endsWith('?')) return 'question';
  if (skipPattern.test(text)) return 'skip';
  return 'unclear';
}

// ---------- Unclear speech ----------

export interface MissResult { readonly misses: number; readonly line: string; readonly showChips: boolean }
/** First miss asks again; the second and later show the Shoulder/Arms/Back/Pain chips. */
export function registerMiss(previousMisses: number): MissResult {
  const misses = previousMisses + 1;
  return misses >= 2 ? { misses, line: loopLines.chips, showChips: true } : { misses, line: loopLines.retry, showChips: false };
}

export const fallbackChips = [
  { label: 'Shoulder', words: 'I feel it in my shoulder' },
  { label: 'Arms', words: 'I feel it in my arms' },
  { label: 'Back', words: 'I feel it in my back' },
  { label: 'Pain', words: 'pain' },
] as const;

// ---------- Feedback ----------

/** Yes: the cue in play becomes the helpful cue and later sets open with it word for word. */
export function markHelpful(memory: LoopMemory, cue: LoopCue): LoopMemory {
  return { ...memory, helpfulCue: cue, trialCue: null };
}

export type StillOffPlan =
  | { readonly kind: 'new_analogy'; readonly actionId: LoopActionId }
  | { readonly kind: 'new_action'; readonly excludedActions: readonly LoopActionId[] };

/** No: records the miss. The first miss on an action keeps it with a new analogy; the second changes action. */
export function markStillOff(memory: LoopMemory, cue: LoopCue): { memory: LoopMemory; plan: StillOffPlan } {
  const helpfulCue = memory.helpfulCue && normalized(memory.helpfulCue.text) === normalized(cue.text) ? null : memory.helpfulCue;
  const stillOff = [...memory.stillOff, cue].slice(-20);
  const missesOnAction = stillOff.filter(({ actionId }) => actionId === cue.actionId).length;
  const exhausted = loopActionIds.filter((id) => stillOff.filter(({ actionId }) => actionId === id).length >= 2);
  const plan: StillOffPlan = missesOnAction >= 2
    ? { kind: 'new_action', excludedActions: [...new Set([...exhausted, cue.actionId])] }
    : { kind: 'new_analogy', actionId: cue.actionId };
  return { memory: { ...memory, helpfulCue, stillOff }, plan };
}

function failedAnalogies(memory: LoopMemory) {
  return new Set(memory.stillOff.map(({ analogy }) => normalized(analogy)));
}

/** A device-cached cue that satisfies a still-off plan, used when the coach is unavailable. */
export function cachedCueFor(memory: LoopMemory, plan: StillOffPlan): LoopCue {
  const failed = failedAnalogies(memory);
  const actions = plan.kind === 'new_analogy'
    ? [plan.actionId]
    : loopActionIds.filter((id) => !plan.excludedActions.includes(id));
  for (const actionId of actions.length ? actions : [...loopActionIds]) {
    const analogy = cachedAnalogies[actionId].find((item) => !failed.has(normalized(item)));
    if (analogy) return composeLoopCue(actionId, analogy, 'cached')!;
  }
  return { ...defaultLoopCue, source: 'cached' };
}

export function withTrialCue(memory: LoopMemory, cue: LoopCue): LoopMemory {
  return memory.helpfulCue && memory.helpfulCue.text === cue.text ? memory : { ...memory, trialCue: cue };
}

// ---------- Coach boundary ----------

/** Prior outcomes the grounded coach sees, so it avoids analogies that stayed off. */
export function priorOutcomesFor(memory: LoopMemory): GroundedCoachRequest['priorOutcomes'] {
  const helpful = memory.helpfulCue ? [{ actionFamilyId: memory.helpfulCue.actionId, spokenCue: memory.helpfulCue.text, outcome: 'helpful' as const }] : [];
  const off = memory.stillOff.map((cue) => ({ actionFamilyId: cue.actionId, spokenCue: cue.text, outcome: 'still_off' as const }));
  return [...off, ...helpful].slice(-20);
}

/** Words sent to the coach for a still-off follow-up; the plan is also enforced on the reply. */
export function stillOffRequestWords(plan: StillOffPlan, reportWords: string) {
  const report = reportWords.trim() || 'I did not feel it in my chest.';
  const instruction = plan.kind === 'new_analogy'
    ? `Still not in my chest. Keep ${plan.actionId} and give a new analogy.`
    : `Still not in my chest after two tries. Use a different action than ${plan.excludedActions.join(', ')}.`;
  return `${instruction} ${report}`.slice(0, 300);
}

export type CoachCueResult = { readonly cue: LoopCue; readonly usedCoach: boolean };

/**
 * Turns a grounded coach decision into a spoken loop cue. Anything outside the plan,
 * the action list, the 25-word limit, or that repeats a failed analogy falls back to a cached cue.
 */
export function cueFromCoach(memory: LoopMemory, decision: GroundedCoachDecision | null, plan: StillOffPlan | null): CoachCueResult {
  const fallback = plan ? cachedCueFor(memory, plan) : { ...defaultLoopCue, source: 'cached' as const };
  if (!decision || decision.decision !== 'cue' || !decision.mentalCue) return { cue: fallback, usedCoach: false };
  const actionId = loopActionIds.find((id) => id === decision.actionFamilyId);
  if (!actionId) return { cue: fallback, usedCoach: false };
  if (plan?.kind === 'new_analogy' && actionId !== plan.actionId) return { cue: fallback, usedCoach: false };
  if (plan?.kind === 'new_action' && plan.excludedActions.includes(actionId)) return { cue: fallback, usedCoach: false };
  if (failedAnalogies(memory).has(normalized(decision.mentalCue))) return { cue: fallback, usedCoach: false };
  const cue = composeLoopCue(actionId, decision.mentalCue, 'coach');
  return cue ? { cue, usedCoach: true } : { cue: fallback, usedCoach: false };
}

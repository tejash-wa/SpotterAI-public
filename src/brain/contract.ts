import { z } from 'zod';

// SpotterAI coach brain contract (SPT-42). Every agent builds against these shapes.
//
// The brain is deterministic: an exercise knowledge pack (curated data) plus the
// user's memory decide what the coach says, in milliseconds, with no model call.
// An LLM is only an optional adapter for open questions or low-confidence parses.
//
// Rules that hold across the contract:
// - Every line the brain speaks is either a pack string or a fixed template in
//   `brainLines`, so the voice layer can pre-render clips. Only lines with numbers
//   (weights, reps) may need runtime text-to-speech.
// - Packs describe movement and likely technique causes. They never diagnose,
//   never treat pain, and are marked `prototype` until a trainer reviews them.
// - Pain always stops the set and points to the on-site trainer.

// ── Anatomy ──────────────────────────────────────────────────────────────────

export const regionIds = [
  'chest.upper', 'chest.middle', 'chest.lower',
  'shoulders.front', 'shoulders.side', 'shoulders.rear',
  'biceps', 'triceps', 'forearms',
  'lats', 'upper_back', 'lower_back',
  'abs', 'quads', 'hamstrings', 'glutes', 'calves',
] as const;
export const RegionIdSchema = z.enum(regionIds);
export type RegionId = z.infer<typeof RegionIdSchema>;

export const areaIds = ['chest', 'shoulders', 'arms', 'back', 'core', 'legs'] as const;
export const AreaIdSchema = z.enum(areaIds);
/** A tappable body area on the figure, which opens its sub-regions. Also a workout day. */
export type AreaId = z.infer<typeof AreaIdSchema>;

export type BodyView = 'front' | 'back';

export interface BodyRegion {
  readonly id: RegionId;
  readonly name: string;
  readonly view: BodyView;
  /** Words a user may say for this region, English and Hinglish, lower case. */
  readonly spoken: readonly string[];
}

export interface BodyArea {
  readonly id: AreaId;
  readonly name: string;
  readonly views: readonly BodyView[];
  readonly regions: readonly RegionId[];
}

// ── Exercise knowledge pack ──────────────────────────────────────────────────

const Line = z.string().trim().min(1).max(160);

export const LoadAdjustSchema = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('none') }),
  /** Lower the working weight by this percentage for the next set. */
  z.strictObject({ kind: z.literal('reduce_percent'), percent: z.number().int().min(5).max(40) }),
  /** Add a light set first so the target muscle "switches on" before working sets. */
  z.strictObject({ kind: z.literal('activation_set'), reps: z.number().int().min(1).max(15), percent: z.number().int().min(20).max(70) }),
]);
export type LoadAdjust = z.infer<typeof LoadAdjustSchema>;

/** Movement controls the interactive SVG can expose; each moves the pressure glow. */
export const movementControlIds = [
  'elbows_drop', 'elbows_behind_body', 'shoulders_roll_forward', 'shoulder_blades_lift',
  'wrists_bend', 'torso_lean_back', 'pull_with_hands',
  // SPT-49+: controls for the wider exercise set.
  'elbows_flare', 'elbows_forward', 'momentum_swing', 'shrug_shoulders', 'lower_back_arches',
  'back_rounds', 'knees_cave', 'heels_lift', 'hips_lift_off', 'partial_range', 'lock_out_hard', 'lean_forward',
] as const;
export const MovementControlIdSchema = z.enum(movementControlIds);
export type MovementControlId = z.infer<typeof MovementControlIdSchema>;

/**
 * Interactive movement SVGs and the mistake controls each one can draw. A pack that uses
 * an SVG may only give its faults `visual.control` values from that SVG's list.
 */
export const movementSvgControls = {
  pec_fly: ['elbows_drop', 'elbows_behind_body', 'shoulders_roll_forward', 'shoulder_blades_lift', 'pull_with_hands'],
  // Upper body (SPT-51)
  lat_pulldown: ['torso_lean_back', 'pull_with_hands', 'shrug_shoulders', 'partial_range'],
  seated_row: ['torso_lean_back', 'pull_with_hands', 'shrug_shoulders', 'back_rounds'],
  bench_press: ['elbows_flare', 'shoulder_blades_lift', 'lower_back_arches', 'partial_range'],
  shoulder_press: ['lower_back_arches', 'elbows_flare', 'shrug_shoulders', 'partial_range'],
  lateral_raise: ['momentum_swing', 'shrug_shoulders', 'wrists_bend', 'partial_range'],
  biceps_curl: ['momentum_swing', 'elbows_forward', 'wrists_bend', 'partial_range'],
  triceps_pushdown: ['elbows_flare', 'elbows_forward', 'lean_forward', 'partial_range'],
  // Lower body (SPT-52)
  leg_press: ['knees_cave', 'hips_lift_off', 'partial_range', 'lock_out_hard'],
  leg_extension: ['momentum_swing', 'hips_lift_off', 'partial_range', 'lock_out_hard'],
  leg_curl: ['hips_lift_off', 'momentum_swing', 'partial_range'],
  squat: ['knees_cave', 'heels_lift', 'back_rounds', 'lean_forward'],
  hip_thrust: ['lower_back_arches', 'knees_cave', 'partial_range'],
} as const satisfies Record<string, readonly (typeof movementControlIds)[number][]>;
export type MovementSvgId = keyof typeof movementSvgControls;
export const movementSvgIds = Object.keys(movementSvgControls) as [MovementSvgId, ...MovementSvgId[]];
export const MovementSvgIdSchema = z.enum(movementSvgIds);

export const FaultSchema = z.strictObject({
  id: z.string().regex(/^[a-z][a-z0-9_]*$/),
  /** Short name shown on screen, e.g. "Elbows travel behind you". */
  name: z.string().min(1).max(60),
  /** Where the user tends to feel it when this fault happens. */
  feltRegions: z.array(RegionIdSchema).min(1),
  /** Base likelihood (0–1) among faults sharing a felt region, before personal history. */
  prior: z.number().min(0).max(1),
  /** One yes/no question the coach can ask mid-set. A "yes" confirms the fault. */
  probe: Line,
  /** Spoken fix: focus line then everyday analogy (the cue chain's layers 2 and 3). */
  fix: z.strictObject({ focus: Line, analogy: Line }),
  loadAdjust: LoadAdjustSchema,
  /** How the interactive SVG shows this fault; absent for voice-only exercises. */
  visual: z.strictObject({
    control: MovementControlIdSchema,
    pressureMovesTo: z.array(RegionIdSchema).min(1),
  }).optional(),
});
export type Fault = z.infer<typeof FaultSchema>;

export const ExercisePackSchema = z.strictObject({
  id: z.string().regex(/^[a-z][a-z0-9-]*$/),
  name: z.string().min(1),
  /** Words a user may say for this exercise, lower case (e.g. "pec deck", "butterfly"). */
  spoken: z.array(z.string().min(1)).min(1),
  machine: z.string().min(1),
  area: AreaIdSchema,
  /** Where the user should feel the work. Drives the region → exercise list. */
  targetRegions: z.array(RegionIdSchema).min(1),
  /** The three "hows", shown and spoken on the exercise page. */
  how: z.strictObject({
    movement: Line,
    position: z.array(Line).min(1).max(4),
    mentalCue: Line,
  }),
  faults: z.array(FaultSchema),
  /** The interactive movement SVG to show, if one exists. */
  movementSvg: MovementSvgIdSchema.nullable(),
  loading: z.strictObject({
    unit: z.literal('kg'),
    /** Smallest weight jump on this machine. */
    stepKg: z.number().positive(),
    repRange: z.tuple([z.number().int().positive(), z.number().int().positive()]),
    sets: z.number().int().min(1).max(6),
  }),
  status: z.enum(['prototype', 'reviewed']),
  sources: z.array(z.strictObject({ title: z.string().min(1), url: z.url() })).min(1),
});
export type ExercisePack = z.infer<typeof ExercisePackSchema>;

// ── Memory (local, per user) ─────────────────────────────────────────────────

export const SetLogSchema = z.strictObject({
  sessionId: z.string().min(1),
  exerciseId: z.string().min(1),
  setNumber: z.number().int().positive(),
  weightKg: z.number().nonnegative().nullable(),
  reps: z.number().int().nonnegative().nullable(),
  feltRegions: z.array(RegionIdSchema),
  faultId: z.string().nullable(),
  /** Did the user feel it where they should? */
  outcome: z.enum(['target', 'off', 'unknown']),
  at: z.number().int().nonnegative(),
});
export type SetLog = z.infer<typeof SetLogSchema>;

export const FaultBeliefSchema = z.strictObject({
  confirmed: z.number().int().nonnegative(),
  ruledOut: z.number().int().nonnegative(),
  lastAt: z.number().int().nonnegative(),
});
export type FaultBelief = z.infer<typeof FaultBeliefSchema>;

export const UserMemorySchema = z.strictObject({
  version: z.literal(1),
  sessions: z.array(z.strictObject({
    id: z.string().min(1),
    area: AreaIdSchema,
    startedAt: z.number().int().nonnegative(),
    endedAt: z.number().int().nonnegative().nullable(),
  })),
  sets: z.array(SetLogSchema),
  /** exerciseId → faultId → how often this user's reports confirmed or ruled it out. */
  faultBeliefs: z.record(z.string(), z.record(z.string(), FaultBeliefSchema)),
  /** exerciseId → the last fix that made the user feel it in the target. */
  helpfulFix: z.record(z.string(), z.strictObject({ faultId: z.string(), at: z.number().int().nonnegative() })),
});
export type UserMemory = z.infer<typeof UserMemorySchema>;

export const emptyMemory: UserMemory = { version: 1, sessions: [], sets: [], faultBeliefs: {}, helpfulFix: {} };

// ── Engine I/O ───────────────────────────────────────────────────────────────

export interface SpokenLine {
  /** Stable key for a pre-rendered clip; the voice layer derives it from `text`. */
  readonly text: string;
  /** True when the text contains numbers or names that cannot be pre-rendered. */
  readonly dynamic: boolean;
}

export type Intent =
  | 'report'        // "doing pec fly, feeling it in my shoulder"
  | 'start_set'     // "start set", "set shuru"
  | 'done'          // "done", "ho gaya", "bas"
  | 'yes' | 'no'
  | 'pain'          // "pain", "it hurts", "dard", garbled possible pain
  | 'log_load'      // "30 kilo 10 reps"
  | 'select_exercise' // "I'm doing lat pulldown"
  | 'question'      // anything open-ended → LLM adapter
  | 'unclear';

export interface ParsedUtterance {
  readonly intent: Intent;
  readonly exerciseId: string | null;
  readonly feltRegions: readonly RegionId[];
  readonly weightKg: number | null;
  readonly reps: number | null;
  /** 0–1. Below `brainThresholds.llmFallback`, the caller may ask the LLM adapter. */
  readonly confidence: number;
}

export type CoachPhase = 'idle' | 'briefing' | 'in_set' | 'post_set' | 'awaiting_probe' | 'awaiting_feel_check' | 'stopped' | 'ended';

export interface CoachState {
  readonly phase: CoachPhase;
  readonly sessionId: string | null;
  readonly area: AreaId | null;
  readonly exerciseId: string | null;
  readonly setNumber: number;
  /** The fault being asked about or just coached, if any. */
  readonly faultId: string | null;
  /** Faults already ruled out for this report, so the next probe moves on. */
  readonly ruledOut: readonly string[];
  readonly feltRegions: readonly RegionId[];
  readonly misses: number;
}

export const initialCoachState: CoachState = {
  phase: 'idle', sessionId: null, area: null, exerciseId: null, setNumber: 0,
  faultId: null, ruledOut: [], feltRegions: [], misses: 0,
};

export type BrainEvent =
  | { readonly type: 'start_session'; readonly area: AreaId; readonly sessionId: string }
  | { readonly type: 'select_exercise'; readonly exerciseId: string }
  | { readonly type: 'start_set' }
  | { readonly type: 'end_set' }
  | { readonly type: 'utterance'; readonly text: string }
  | { readonly type: 'end_session' };

export type BrainAction =
  | 'briefing' | 'probe' | 'cue' | 'feel_check' | 'ack' | 'log_set'
  | 'plan' | 'pain_stop' | 'clarify' | 'needs_llm';

export interface PlanItem {
  readonly exerciseId: string;
  readonly sets: number;
  readonly reps: readonly [number, number];
  readonly weightKg: number | null;
  readonly activationSet: { readonly reps: number; readonly weightKg: number | null } | null;
  /** The fix to open this exercise with, from memory. */
  readonly openingFaultId: string | null;
}

export interface SessionPlan {
  readonly area: AreaId;
  readonly items: readonly PlanItem[];
}

export interface BrainDecision {
  readonly action: BrainAction;
  readonly say: readonly SpokenLine[];
  readonly state: CoachState;
  readonly memory: UserMemory;
  readonly parsed: ParsedUtterance | null;
  /** What the screen should show alongside the voice. */
  readonly show: { readonly exerciseId?: string; readonly faultId?: string; readonly plan?: SessionPlan };
  /** Present only when action is `needs_llm`: what the adapter should answer. */
  readonly llm?: { readonly reason: 'open_question' | 'low_confidence'; readonly text: string };
}

/** The whole brain: a pure function. Same input, same output, no I/O. */
export type Decide = (event: BrainEvent, state: CoachState, memory: UserMemory, now: number) => BrainDecision;

export const brainThresholds = {
  /** Parser confidence below this lets the caller try the LLM adapter. */
  llmFallback: 0.5,
  /** Spoken cue cap, in words. */
  maxCueWords: 25,
} as const;

/** Fixed lines the brain may speak; all can be pre-rendered. */
export const brainLines = {
  painStop: 'Stop the set. Put the weight down and check with the trainer on the floor.',
  feelCheck: 'Did you feel it in your chest?',
  feelCheckGeneric: 'Did you feel it where you wanted to?',
  retry: "Didn't catch that, say it again.",
  noted: 'Got it.',
  moveOn: "Let's try a different fix.",
  setStart: 'Set started. Tap me if anything feels off.',
  oneSec: 'One second.',
  nothingLeft: 'Ask the trainer on the floor to watch one rep.',
  // When every known cause is ruled out: reset the basics instead of handing off.
  backToBasics: 'None of those. Back to basics.',
  goLighter: 'Go one step lighter next set.',
  // Added by SPT-43 (additive; existing keys unchanged).
  whichExercise: 'Which exercise are you on?',
  onTarget: "That's the right spot. Keep going.",
  whereFelt: 'Where did you feel it instead?',
  lastTimeWorked: 'This fix worked for you last time.',
  openWithFix: 'Open with this fix from the first rep.',
  lighterFirstSet: 'Go a little lighter on the first set.',
  planIntro: "Here's your plan for next time.",
} as const;

/**
 * Fixed sentence shapes with slots (SPT-43, additive). Slots `{area}`, `{exercise}`
 * and `{region}` take names from the finite anatomy and pack lists, so the filled
 * line can still be pre-rendered per pack. Slots with numbers (`{weight}`, `{sets}`,
 * `{low}`, `{high}`, `{reps}`) make the line `dynamic`.
 */
export const brainTemplates = {
  briefingNone: '{area} day. Tap a muscle or tell me your first exercise.',
  briefingOff: 'Last {area} day, you felt the {exercise} in the {region}.',
  feelCheck: 'Did you feel it in your {region}?',
  lighterFirstSetKg: 'Go lighter on the first set: {weight} kilos.',
  planItem: '{exercise}: {sets} sets of {low} to {high} reps at {weight} kilos.',
  planItemNoWeight: '{exercise}: {sets} sets of {low} to {high} reps.',
  activationSet: 'Warm up first with {reps} light reps at {weight} kilos.',
  activationSetNoWeight: 'Warm up first with {reps} light reps.',
} as const;
export type BrainTemplateId = keyof typeof brainTemplates;

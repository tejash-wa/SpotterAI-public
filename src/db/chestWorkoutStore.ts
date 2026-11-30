import type { SQLiteDatabase } from 'expo-sqlite';

import { chestDayPlan } from '../domain/chestDayPlan';
import { discoveryExercises } from '../domain/exerciseDiscovery';
import { planForExercise, WorkoutPlanSnapshotSchema } from '../domain/workoutPlans';
import {
  createWorkoutState,
  getCadencePrediction,
  transitionWorkout,
  type WorkoutEvent,
  type WorkoutState,
  type WorkoutPlan,
} from '../engine/workoutMachine';

export interface ChestWorkout {
  readonly sessionId: string;
  readonly state: WorkoutState;
}

export interface WorkoutEventRow {
  readonly id: number;
  readonly event_json: string;
  readonly requested_at_ms: number;
  readonly recorded_at_ms: number;
  readonly write_duration_ms: number | null;
}

export function createChestWorkout(sessionId: string): ChestWorkout {
  if (!sessionId.startsWith('chest-')) throw new Error('chest workout ID must start with chest-');
  return { sessionId, state: createWorkoutState(chestDayPlan) };
}

export function createExerciseWorkout(sessionId: string, exerciseId: string): ChestWorkout {
  if (!sessionId.startsWith('workout-')) throw new Error('exercise workout ID must start with workout-');
  const plan = planForExercise(exerciseId);
  if (!plan) throw new Error('No workout plan is prepared for this exercise.');
  return { sessionId, state: createWorkoutState(plan) };
}

function parseSavedPlan(json: string | null): WorkoutPlan {
  if (json === null) return chestDayPlan;
  const plan = WorkoutPlanSnapshotSchema.parse(JSON.parse(json));
  return {
    exerciseId: plan.exerciseId,
    restDurationSec: plan.restDurationSec,
    sets: plan.sets.map(({ tempoHoldSec, ...set }) =>
      tempoHoldSec === undefined ? set : { ...set, tempoHoldSec }),
  };
}

export async function loadLatestChestWorkout(db: SQLiteDatabase): Promise<ChestWorkout | null> {
  const session = await db.getFirstAsync<{ id: string }>(
    "SELECT id FROM workout_sessions WHERE id LIKE 'chest-%' OR id LIKE 'workout-%' ORDER BY started_at DESC LIMIT 1",
  );
  if (!session) return null;
  const savedPlan = await db.getFirstAsync<{ plan_json: string }>(
    'SELECT plan_json FROM workout_session_plans WHERE session_id = ?', session.id,
  );
  const rows = await db.getAllAsync<WorkoutEventRow>(
    'SELECT id, event_json, requested_at_ms, recorded_at_ms, write_duration_ms FROM workout_events WHERE session_id = ? ORDER BY id',
    session.id,
  );
  let state = createWorkoutState(parseSavedPlan(savedPlan?.plan_json ?? null));
  for (const row of rows) {
    state = transitionWorkout(state, JSON.parse(row.event_json) as WorkoutEvent);
  }
  return { sessionId: session.id, state };
}

export async function readWorkoutEventTrail(
  db: SQLiteDatabase,
  sessionId: string,
): Promise<readonly WorkoutEventRow[]> {
  return db.getAllAsync<WorkoutEventRow>(
    'SELECT id, event_json, requested_at_ms, recorded_at_ms, write_duration_ms FROM workout_events WHERE session_id = ? ORDER BY id',
    sessionId,
  );
}

export async function recordWorkoutEvent(
  db: SQLiteDatabase,
  workout: ChestWorkout,
  event: WorkoutEvent,
  requestedAtMs: number,
): Promise<ChestWorkout> {
  const next = transitionWorkout(workout.state, event);
  if (next === workout.state) return workout;
  const started = performance.now();
  let eventRowId = 0;
  await db.withExclusiveTransactionAsync(async (txn) => {
    const now = new Date(requestedAtMs).toISOString();
    if (event.type === 'START_BRIEFING') {
      const option = discoveryExercises.find((exercise) => exercise.id === workout.state.plan.exerciseId);
      if (!option) throw new Error('Selected workout exercise is not in the local catalog.');
      await txn.runAsync(
        `INSERT OR IGNORE INTO exercises
          (id, name, primary_muscles_json, secondary_muscles_json, mental_cues_json,
           common_compensations_json, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        option.id, option.name, JSON.stringify([option.primaryMuscle]),
        JSON.stringify(option.secondaryMuscles), '[]', '[]', now, now,
      );
      await txn.runAsync(
        `INSERT INTO workout_sessions
          (id, started_at, coaching_mode, time_budget_min, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?)`,
        workout.sessionId, new Date(event.atMs).toISOString(), 'guided', 45, now, now,
      );
      await txn.runAsync(
        'INSERT INTO workout_session_plans (session_id, plan_json) VALUES (?, ?)',
        workout.sessionId, JSON.stringify(WorkoutPlanSnapshotSchema.parse(workout.state.plan)),
      );
    }

    const previousCount = workout.state.setResults.length;
    const result = next.setResults.at(-1);
    if (result && next.setResults.length > previousCount) {
      const planned = workout.state.plan.sets[result.setNumber - 1];
      if (!planned) throw new Error('set result has no matching plan');
      const prediction = getCadencePrediction(workout.state);
      await txn.runAsync(
        `INSERT INTO workout_sets
          (id, session_id, exercise_id, set_number, set_type, weight_kg, reps,
           duration_sec, predicted_duration_sec, reported_pain_area, outcome, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        `${workout.sessionId}-${planned.id}`,
        workout.sessionId,
        workout.state.plan.exerciseId,
        result.setNumber,
        planned.setType,
        planned.weightKg,
        result.reps,
        result.durationSec,
        prediction?.predictedDurationSec ?? null,
        result.outcome === 'stopped_for_pain' ? 'pain reported' : null,
        result.outcome,
        now,
        now,
      );
    }

    if (event.type === 'FINISH_WORKOUT') {
      await txn.runAsync(
        'UPDATE workout_sessions SET completed_at = ?, updated_at = ? WHERE id = ?',
        new Date(event.atMs).toISOString(), now, workout.sessionId,
      );
    }
    const inserted = await txn.runAsync(
      `INSERT INTO workout_events
        (session_id, event_json, requested_at_ms, recorded_at_ms)
       VALUES (?, ?, ?, ?)`,
      workout.sessionId, JSON.stringify(event), requestedAtMs, Date.now(),
    );
    eventRowId = inserted.lastInsertRowId;
  });

  // This measurement includes the commit. A failed telemetry update does not
  // roll back the workout action that already committed.
  try {
    await db.runAsync(
      'UPDATE workout_events SET write_duration_ms = ? WHERE id = ?',
      performance.now() - started, eventRowId,
    );
  } catch {
    // The event itself is durable; an absent duration remains visible in export.
  }
  return { sessionId: workout.sessionId, state: next };
}

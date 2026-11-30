import { chestDayPlan } from '../../src/domain/chestDayPlan';
import { createWorkoutState, type WorkoutState } from '../../src/engine/workoutMachine';
import { FormCheckHistoryEventSchema, type FormCheckHistoryEvent } from '../../src/domain/formCheckHistory';
import { emptyLoopMemory, LoopMemorySchema, type LoopMemory } from '../../src/domain/pecFlyVoiceLoop';

const databaseName = 'spotterai-hackathon';
const storeName = 'workout';
const stateKey = 'current';
const formEventsKey = 'form-events';

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(databaseName, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function loadWorkout(): Promise<WorkoutState> {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction(storeName, 'readonly').objectStore(storeName).get(stateKey);
      request.onsuccess = () => {
        const stored = request.result as WorkoutState | undefined;
        resolve(stored?.plan.exerciseId === chestDayPlan.exerciseId ? stored : createWorkoutState(chestDayPlan));
      };
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}

export async function saveWorkout(state: WorkoutState): Promise<void> {
  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(storeName, 'readwrite');
      transaction.objectStore(storeName).put(state, stateKey);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  } finally { db.close(); }
}

export async function loadFormEvents(): Promise<FormCheckHistoryEvent[]> {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction(storeName, 'readonly').objectStore(storeName).get(formEventsKey);
      request.onsuccess = () => {
        const parsed = FormCheckHistoryEventSchema.array().safeParse(request.result ?? []);
        resolve(parsed.success ? parsed.data : []);
      };
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}

export async function saveFormEvents(events: readonly FormCheckHistoryEvent[]): Promise<void> {
  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(storeName, 'readwrite');
      transaction.objectStore(storeName).put(FormCheckHistoryEventSchema.array().parse(events), formEventsKey);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  } finally { db.close(); }
}

const loopMemoryKey = 'pec-fly-loop-memory';

export async function loadLoopMemory(): Promise<LoopMemory> {
  const db = await openDatabase();
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction(storeName, 'readonly').objectStore(storeName).get(loopMemoryKey);
      request.onsuccess = () => {
        const parsed = LoopMemorySchema.safeParse(request.result);
        resolve(parsed.success ? parsed.data : emptyLoopMemory);
      };
      request.onerror = () => reject(request.error);
    });
  } finally { db.close(); }
}

export async function saveLoopMemory(memory: LoopMemory): Promise<void> {
  const db = await openDatabase();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(storeName, 'readwrite');
      transaction.objectStore(storeName).put(LoopMemorySchema.parse(memory), loopMemoryKey);
      transaction.oncomplete = () => resolve();
      transaction.onerror = () => reject(transaction.error);
    });
  } finally { db.close(); }
}

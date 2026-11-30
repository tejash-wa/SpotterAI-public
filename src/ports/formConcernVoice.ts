import type { WorkoutRecognizerId } from './androidWorkoutVoice';
import type { SpeechToTextResult } from './voice';

export interface FormConcernVoicePort {
  prepare(): Promise<void>;
  listen(): Promise<SpeechToTextResult>;
  cancel(): Promise<void>;
}

export type FormConcernVoicePhase = 'preparing' | 'listening' | 'interpreting';

export async function captureFormConcernWords(
  voice: FormConcernVoicePort,
  onPhase: (phase: FormConcernVoicePhase) => void,
): Promise<SpeechToTextResult> {
  onPhase('preparing');
  await voice.prepare();
  onPhase('listening');
  const result = await voice.listen();
  onPhase('interpreting');
  return result;
}

export function androidFormConcernVoice(recognizerId: WorkoutRecognizerId = 'android-default'): FormConcernVoicePort {
  return {
    async prepare() {
      const { prepareAndroidWorkoutVoice } = await import('./androidWorkoutVoice');
      await prepareAndroidWorkoutVoice(recognizerId);
    },
    async listen() {
      const { listenForAndroidWorkoutRequest } = await import('./androidWorkoutVoice');
      return listenForAndroidWorkoutRequest(recognizerId);
    },
    async cancel() {
      const { stopListeningForAndroidWorkoutRequest } = await import('./androidWorkoutVoice');
      await stopListeningForAndroidWorkoutRequest();
    },
  };
}

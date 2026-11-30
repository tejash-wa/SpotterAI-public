import { requireNativeModule } from 'expo-modules-core';

export interface AudioFocusPreparation {
  readonly engine: string;
  readonly loadMs: number;
}

export interface AudioFocusCueResult {
  readonly engine: string;
  readonly focusRequestMs: number;
  readonly cueStartMs: number;
  readonly cuePlaybackMs: number;
  readonly releaseAfterDoneMs: number;
  readonly focusGranted: boolean;
  readonly focusAbandoned: boolean;
}

interface SpotterAudioFocusNativeModule {
  prepare(): Promise<AudioFocusPreparation>;
  playCue(text: string): Promise<AudioFocusCueResult>;
  stopCue(): Promise<void>;
}

export default requireNativeModule<SpotterAudioFocusNativeModule>('SpotterAudioFocus');

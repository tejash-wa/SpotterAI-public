// Earbud play/pause → tap (SPT-47).
//
// Chrome routes headset media keys to the page only while it owns an active media
// session, which needs a playing media element. While a coaching session is active
// we loop a silent WAV and map Media Session play/pause to the tap handler.
//
// Known limits (see web/src/voice/README.md):
// - If another app (Spotify, YouTube Music…) holds audio focus, Android sends the
//   earbud press to that app, not to us. Starting our loop takes focus back, which
//   pauses the user's music on some phones. There is no web API to share focus.
// - Chrome shows the media notification only for media longer than ~5 s, so the
//   loop is 10 s long. Some earbuds send "next track" for a double tap; only
//   play/pause is mapped.
// - Not verifiable on an emulator; needs the physical-device gate.
import type { MediaKeys } from './ports.ts';

/** 10 s of 8 kHz, 8-bit mono silence (unsigned PCM midpoint 0x80). */
export function silentWav(seconds = 10, sampleRate = 8_000): Uint8Array {
  const samples = seconds * sampleRate;
  const bytes = new Uint8Array(44 + samples);
  const view = new DataView(bytes.buffer);
  const ascii = (offset: number, text: string) => { for (let i = 0; i < text.length; i += 1) bytes[offset + i] = text.charCodeAt(i); };
  ascii(0, 'RIFF'); view.setUint32(4, 36 + samples, true); ascii(8, 'WAVE');
  ascii(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true); view.setUint32(28, sampleRate, true); view.setUint16(32, 1, true); view.setUint16(34, 8, true);
  ascii(36, 'data'); view.setUint32(40, samples, true);
  bytes.fill(0x80, 44);
  return bytes;
}

export function createMediaKeys(): MediaKeys {
  let element: HTMLAudioElement | null = null;
  let url: string | null = null;
  let handler: (() => void) | null = null;
  const session = typeof navigator !== 'undefined' ? navigator.mediaSession : undefined;

  const press = () => {
    // The browser paused our loop for the key press; resume so we keep the session.
    void element?.play().catch(() => undefined);
    if (session) session.playbackState = 'playing';
    handler?.();
  };

  return {
    activate(onPress) {
      handler = onPress;
      if (!session || element) return;
      url = URL.createObjectURL(new Blob([silentWav() as BlobPart], { type: 'audio/wav' }));
      element = new Audio(url);
      element.loop = true;
      element.volume = 1;
      // Needs a prior user gesture; the first tap usually provides it.
      void element.play().catch(() => undefined);
      session.metadata = new MediaMetadata({ title: 'SpotterAI coach', artist: 'Tap your earbud to talk' });
      session.playbackState = 'playing';
      session.setActionHandler('play', press);
      session.setActionHandler('pause', press);
    },
    deactivate() {
      handler = null;
      if (session) {
        session.setActionHandler('play', null);
        session.setActionHandler('pause', null);
        session.playbackState = 'none';
      }
      element?.pause();
      element = null;
      if (url) URL.revokeObjectURL(url);
      url = null;
    },
  };
}

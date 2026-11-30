/** One foreground, tap-to-talk recording. No transcript or provider state lives here. */
export interface VoiceCaptureResult {
  readonly audio: Blob;
  readonly startedAtMs: number;
  readonly stoppedAtMs: number;
  readonly durationMs: number;
  readonly reason: 'tap' | 'quiet' | 'limit';
}

export interface VoiceCaptureSession {
  /** Resolves on a tap, quiet endpoint, or the eight-second cap; null means cancelled. */
  readonly result: Promise<VoiceCaptureResult | null>;
  stop(): Promise<VoiceCaptureResult | null>;
  cancel(): void;
}

const maximumRecordingMs = 8_000;
const quietEndpointMs = 1_200;
const speechThreshold = 0.025;
const quietThreshold = 0.016;
const minimumSpeechMs = 100;

function supportedMimeType(): string | undefined {
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  return typeof MediaRecorder.isTypeSupported === 'function'
    ? candidates.find((type) => MediaRecorder.isTypeSupported(type))
    : undefined;
}

/** Requests the mic only when called from a user gesture. Stop from a second tap. */
export async function startVoiceCapture(): Promise<VoiceCaptureSession> {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
    throw new Error('Microphone recording is unavailable in this browser.');
  }
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true }, video: false });
  let recorder: MediaRecorder;
  try {
    const mimeType = supportedMimeType();
    recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
  } catch (error) {
    stream.getTracks().forEach((track) => track.stop());
    throw error;
  }

  const startedAtMs = Date.now();
  const startedAtClock = performance.now();
  const chunks: BlobPart[] = [];
  let reason: VoiceCaptureResult['reason'] = 'tap';
  let cancelled = false;
  let settled = false;
  let animationFrame: number | null = null;
  let maximumTimer: number | null = null;
  let context: AudioContext | null = null;
  let source: MediaStreamAudioSourceNode | null = null;
  let analyser: AnalyserNode | null = null;
  let resolveResult!: (value: VoiceCaptureResult | null) => void;
  let rejectResult!: (reason: unknown) => void;
  const result = new Promise<VoiceCaptureResult | null>((resolve, reject) => {
    resolveResult = resolve;
    rejectResult = reject;
  });

  function cleanup() {
    if (maximumTimer !== null) window.clearTimeout(maximumTimer);
    if (animationFrame !== null) window.cancelAnimationFrame(animationFrame);
    source?.disconnect();
    analyser?.disconnect();
    if (context) void context.close().catch(() => {});
    stream.getTracks().forEach((track) => track.stop());
  }

  function settle(value: VoiceCaptureResult | null, error?: unknown) {
    if (settled) return;
    settled = true;
    cleanup();
    if (error) rejectResult(error);
    else resolveResult(value);
  }

  function stopWithReason(nextReason: VoiceCaptureResult['reason']) {
    if (settled || recorder.state === 'inactive') return;
    reason = nextReason;
    recorder.stop();
  }

  recorder.ondataavailable = (event) => {
    if (event.data.size > 0) chunks.push(event.data);
  };
  recorder.onerror = () => settle(null, new Error('Microphone recording failed.'));
  recorder.onstop = () => {
    if (cancelled) return settle(null);
    const audio = new Blob(chunks, { type: recorder.mimeType || 'audio/webm' });
    if (audio.size === 0) return settle(null, new Error('No audio was captured.'));
    settle({
      audio,
      startedAtMs,
      stoppedAtMs: Date.now(),
      durationMs: Math.max(0, performance.now() - startedAtClock),
      reason,
    });
  };

  try {
    recorder.start(250);
    maximumTimer = window.setTimeout(() => stopWithReason('limit'), maximumRecordingMs);
    // A missing Web Audio analyser affects auto-endpointing only; the second tap
    // and eight-second ceiling remain available.
    try {
      context = new AudioContext();
      source = context.createMediaStreamSource(stream);
      analyser = context.createAnalyser();
      analyser.fftSize = 1024;
      source.connect(analyser);
      const samples = new Float32Array(analyser.fftSize);
      let lastFrameMs = performance.now();
      let speechMs = 0;
      let heardSpeech = false;
      let quietSinceMs: number | null = null;
      const observe = () => {
        if (settled || !analyser || recorder.state !== 'recording') return;
        analyser.getFloatTimeDomainData(samples);
        let energy = 0;
        for (const sample of samples) energy += sample * sample;
        const rms = Math.sqrt(energy / samples.length);
        const now = performance.now();
        const elapsed = Math.min(100, now - lastFrameMs);
        lastFrameMs = now;
        if (rms >= speechThreshold) {
          speechMs += elapsed;
          if (speechMs >= minimumSpeechMs) heardSpeech = true;
          quietSinceMs = null;
        } else if (heardSpeech && rms <= quietThreshold) {
          quietSinceMs ??= now;
          if (now - quietSinceMs >= quietEndpointMs) {
            stopWithReason('quiet');
            return;
          }
        }
        animationFrame = window.requestAnimationFrame(observe);
      };
      animationFrame = window.requestAnimationFrame(observe);
    } catch {
      source?.disconnect();
      analyser?.disconnect();
      if (context) void context.close().catch(() => {});
      context = null;
      source = null;
      analyser = null;
    }
  } catch (error) {
    // The session was never returned to a caller, so do not leave an unhandled
    // rejection on its internal result promise.
    settle(null);
    throw error;
  }

  return {
    result,
    stop() {
      stopWithReason('tap');
      return result;
    },
    cancel() {
      cancelled = true;
      if (recorder.state !== 'inactive') recorder.stop();
      settle(null);
    },
  };
}

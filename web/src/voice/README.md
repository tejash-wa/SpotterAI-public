# Voice coach runtime (SPT-47)

Tap the button (or the earbud), speak, and the coach answers out loud. Every fixed line is a pre-rendered clip, so a reply starts in well under 100 ms after the final transcript.

```
tap ─▶ Chrome SpeechRecognition (en-IN, interim results)
          │ final transcript
          ▼
       decide(event, state, memory, now)        src/brain (pure, ms)
          │ say[]                │ needs_llm
          ▼                      ▼
   clip (AudioBuffer)      "One second." clip + /api/coach workout-turn (6 s deadline)
   or speechSynthesis       → reply via speechSynthesis, or the fixed retry line
```

## Files

| File | Role |
| --- | --- |
| `VoiceCoach.ts` | The turn loop. Talks only through `ports.ts`. |
| `ports.ts` | Recognizer, AudioOut, CoachStore, LlmClient, MediaKeys, Clock. |
| `chromeRecognizer.ts` | Web Speech recognition. Acts on the first final result instead of waiting for `onend`. |
| `cueAudio.ts` | Loads `/cues/manifest.json`, decodes every clip at start-up, and plays with `AudioBufferSourceNode`. Falls back to `speechSynthesis`. |
| `idbStore.ts` | Coach state and `UserMemory` in IndexedDB (`spotter-voice`/`coach`). Memory is validated with `UserMemorySchema` when it loads. |
| `coachClient.ts` | `/api/coach` route `workout-turn`. Request and reply are checked against the shared workout-turn schemas. |
| `mediaSession.ts` | Earbud play/pause mapped to `tap()` through a silent media loop. |
| `createVoiceCoach.ts` | Wires the browser adapters to the controller. |
| `VoiceDock.tsx` | Talk button, status pill, transcript, last cue, and a latency debug panel. |
| `harness.html` / `harness.tsx` | Dev-only test page with a benchmark. |

## Integrating

```tsx
import { createBrowserVoiceCoach } from './voice/createVoiceCoach';
import { VoiceDock } from './voice/VoiceDock';

const { coach, ready } = createBrowserVoiceCoach();   // module scope: one per page
// screen buttons: coach.startSession('chest'), coach.send({ type: 'start_set' }), coach.send({ type: 'end_set' })
<VoiceDock coach={coach} showDebug={false} />
```

`coach.hear(text)` feeds typed text through the same loop.

## Clips

```powershell
npm run cues:render
```

- The script collects every `brainLines` entry and every pack's three hows, probes, fix focus lines and analogies.
- It renders each line with Google Cloud Text-to-Speech in the GCP project named by `CUES_GCP_PROJECT` to `web/public/cues/<sha1(text)>.mp3` and writes `manifest.json` (text → file).
- Existing clips with the same voice are skipped.
- It authenticates with `gcloud auth print-access-token`; set `GCLOUD_BIN` if `gcloud` is not on `PATH`.
- The default voice is `en-IN-Chirp3-HD-Sulafat` (Google's "warm" en-IN Chirp 3 HD voice) at rate 1.05. Override it with `CUES_VOICE` and `CUES_RATE`.
- Re-run the script whenever a pack or `brainLines` changes. A line without a clip still works, through `speechSynthesis`.

At the time of SPT-47 there are 20 lines totalling 292 KB.

## Harness and latency

Run `npm run web:dev`, then open `http://localhost:3000/src/voice/harness.html`. Type or tap a sample, or press **Run benchmark** to play 20 turns of a pre-rendered reply. The result is also stored in `window.__voiceBench`.

- **Transcript → first audio** runs from the final recognition result to `AudioBufferSourceNode.start()`.
- **Speech end → first audio** runs from the recognizer's `speechend` event to the same point. It needs a real microphone.
- `outputLatencyMs` is the browser's own estimate of the time from `start()` to sound at the speaker.

The table below is a desktop measurement, not a phone measurement:

| Date | Browser | Line | Transcript → `start()` p50 / p90 | Output latency | Audible estimate p50 / p90 |
| --- | --- | --- | --- | --- | --- |
| 2026-11-30 | Chromium 156, Windows 11 desktop (Claude app pane), 20 runs | pec fly shoulder cue (clip) | 0.2 / 0.3 ms | 82 ms | 82.2 / 82.3 ms |

Speech end → first audio, microphone behaviour, earbud keys and ducking are not measured here. They need the CMF Phone 1 gate. Per `AGENTS.md`, do not quote desktop numbers as phone numbers.

## Earbud play/pause: known limits

- While a session is active, a 10 s silent WAV loops in an `<audio>` element. Chrome only gives media keys and a media notification to a page with playing media that lasts more than about 5 s.
- Media Session `play`/`pause` call `tap()`, and the loop restarts right away so the page keeps the session.
- **If another music app holds audio focus, the press goes to that app.** Android routes headset keys to the most recent media session. Spotify or YouTube Music playing after our loop started will take the press. Starting our loop can also take focus from the user's music, and some phones pause it when that happens. No web API shares focus. Earbud interception remains an open research problem (see `docs/OPEN_PROBLEMS.md`).
- Only play/pause is mapped. A double tap sends "next track" on many earbuds, and that is ignored.
- Autoplay rules: the loop needs one prior user gesture, normally the first on-screen tap.

## Not done here (integrator follow-ups)

- Mount `<VoiceDock>` in the app screen. `VoiceWorkoutApp.tsx` was left untouched on purpose.
- Add `/cues/*` to the service-worker precache (`web/src/pwa/pwa.ts` `staticShell`) so clips work offline in the TWA.
- Pre-render, or move into `brainLines`, the stub briefing line in `src/brain/engine.ts` ("Chest day. Tap a muscle…"). Today it plays through synthesis.
- Record the SPT-47 gates in `docs/VERIFICATION.md`, and the earbud focus limit in `docs/OPEN_PROBLEMS.md`.

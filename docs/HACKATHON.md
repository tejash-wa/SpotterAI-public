# Built during the hackathon

The public repository is a clean snapshot without the private history, because that history once contained a provider key that has since been removed. This page records what was written during the hackathon (2026-11-29 to 2026-12-02), measured against the last commit before hackathon work began in the private repository.

About **12,000 lines of source code** were added across 147 files (generated voice clips, the lock file and docs excluded):

| Area | What it does | Lines added |
| --- | --- | ---: |
| `src/brain/` | Deterministic coach brain: contract, English/Hinglish parser, fault ranking, memory, session briefing, next-session planner, and knowledge packs for 33 exercises covering every body region, with tests | 3,876 |
| `web/src/voice/` | Voice runtime: tap and earbud input, Chrome speech recognition, pre-rendered clips loaded per exercise, server voice for number lines, LLM fallback, latency log | 1,496 |
| `web/src/movement/` | Interactive movement SVGs for 13 exercises (pec fly, lat pulldown, seated row, bench press, shoulder press, lateral raise, biceps curl, triceps pushdown, leg press, leg extension, leg curl, squat, hip thrust): animated rep, pressure glow, mistake controls that move the glow | 3,202 |
| `web/src/anatomy/` | Body-figure first screen: front/back figure, regions, exercise lists, exercise page with the three hows | 742 |
| `web/src/landing/` | About page (`/about`) | 394 |
| `server/` | Node server: static app, coach proxy, speech proxy, Google voice for lines without clips, Android asset links | 272 |
| `src/domain/pecFlyVoiceLoop.ts` | The first single-exercise voice loop (kept at `/app`) | 241 |
| `web/src/pwa/` | Installable web app and offline shell | 149 |
| `web/src/app/` | App shell that wires the body figure, movement view, voice dock and session controls | 157 |
| `scripts/` | Voice-clip renderer, Android TWA build, Cloud Run deploy | 353 |

Also built during the hackathon: the Docker image and Cloud Run hosting, the signed Android APK (Trusted Web Activity), and 442 voice clips in Google's `en-IN-Chirp3-HD` voice.

**Brought in from before the hackathon:** the workout state machine and cadence estimator, the chest-day plan, region selection, the earlier cue-chain and coaching contracts, the coaching Worker that proxies the LLM, and the Expo Android app in `app/` and `modules/`, which was the earlier native track and is not part of the demo.

The two later commits in this repository's history show the last stages of hackathon work as diffs: the installable app and APK build, then the coach brain, body figure, movement SVG and voice clips.

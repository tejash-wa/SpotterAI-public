# SpotterAI

**A voice gym coach for beginners in Indian gyms.** Mid-set, you tap once, say what feels wrong in English or Hinglish, and hear one short cue you can use on the next rep.

First-timers in a busy gym often feel a lift in the wrong place, like the shoulders instead of the chest. Nobody is free to ask, and a phone screen is no help with your hands on the handles.

- **Live demo:** <https://spotterai-1068305280706.asia-south1.run.app>. The landing page is at `/`, and the workout is at [`/app`](https://spotterai-1068305280706.asia-south1.run.app/app). Use Chrome; the mic needs HTTPS, which the live URL has.
- **Android APK:** [v0.1.0 release](https://github.com/tejash-wa/SpotterAI-public/releases/tag/v0.1.0). The APK is a Trusted Web Activity: it opens the live web app full screen, so the phone needs Chrome installed and an internet connection. To build it yourself, see `scripts/build-twa.ps1`.
- **Demo video:** _coming soon_

![SpotterAI landing page](docs/screenshots/landing.png)

## The loop

The demo exercise is the **seated pec fly**.

1. **Start.** Tap **Talk** and say "start set" (or "set shuru karo"). The set opens with a cue: the default cue, or the one that helped you last time.
2. **Report.** Mid-set, tap and say what you feel, for example "I feel it in my shoulder, not chest" or "kandhe mein lag raha hai". If the app can't catch it twice, it shows tap chips (Shoulder, Arms, Back, Pain) instead.
3. **Hear one fix.** The coach answers with a single spoken cue of about 20 words.
4. **Finish.** Say "done" (or "ho gaya", "bas"). The app asks one question: *did you feel it in your chest?*
5. **Remember.** A "yes" saves that cue as helpful, and your next set opens with it, even after a reload. A "no" keeps the same movement fix with a new analogy. A second "no" moves to a different fix.
6. **Pain stops everything.** Say "pain" or "dard" at any point, even mid-request. The set stops, any pending cue is dropped, and you hear: *put the weight down and check with the trainer on the floor.*

![SpotterAI voice workout screen](docs/screenshots/app.png)

## The three-layer cue

Every form cue is built as a chain of three layers.

| Layer | Example | Spoken? |
|---|---|---|
| **Movement**: the mechanical fix, picked from a reviewed list for the exercise | `soft_elbows` | No, it stays internal |
| **Focus**: where to put your attention | "Feel it in your chest. Keep the elbow shape quiet while the arms move inward." | Yes |
| **Analogy**: a picture that makes it stick | "Like hugging a big barrel." | Yes |

Beginners don't act on anatomy terms. So the movement name stays in the app, and only focus and analogy are spoken. The model can only choose a movement from the reviewed list for the exercise. The Worker rejects any output that names an unknown movement or pairs a focus with the wrong movement, and the app then plays a cached cue. See [`coachCueChain.ts`](src/domain/coachCueChain.ts) and its tests.

## Run it locally

You need Docker, or Node.js 22.16+.

```bash
docker compose up --build
```

Open <http://localhost:3000> for the landing page and <http://localhost:3000/app> for the workout, in Chrome.

**No-key path.** You need no `.env` file or API key. The workout uses the browser's speech recognition (`en-IN`) and voice, and shows **Coach offline · cached cues**. Set, rest, the pain stop, local save, cue memory and cached cues all still work.

**Optional providers.** Copy `.env.example` to `.env` and fill in:

- `SPOTTER_COACH_API_BASE_URL` and `SPOTTER_COACH_ACCESS_TOKEN`: a deployed coach Worker, for live model cues.
- `SARVAM_API_KEY`: Sarvam speech-to-text and text-to-speech instead of browser speech.

Keys stay on the server and never enter the web bundle.

**Without Docker:**

```bash
npm install
npm run web:build
node server/index.mjs
```

**Run your own coach Worker.** Copy `.dev.vars.example` to `.dev.vars`, add an OpenRouter key and an access token you make up, then run `npx wrangler dev`. To deploy, use `npm run coach:worker:deploy` with the same two secrets set by `wrangler secret put`.

**Checks:** `npm run verify` runs the docs check, type checks, the web build, lint and the unit tests.

## Architecture

```
Browser (web/, Vite + React)
  │  mic → browser speech or Sarvam STT
  │  local command routing, felt-area chips, IndexedDB workout + cue memory
  ▼
Node proxy (server/index.mjs)        /api/coach  /api/stt  /api/tts  /api/config
  │  holds the provider keys; serves the built web app
  ▼
Coach Worker (workers/coach, Cloudflare)
  │  access token, 30 requests/min, 16 KiB request limit
  │  validates the request and the model's answer against shared schemas
  ▼
OpenRouter → deepseek/deepseek-v4.1-flash-1017 (reasoning off)
```

- **Domain logic** ([`src/domain`](src/domain)): the workout state machine, the voice loop rules, the cue chain, outcome memory and the pain stop. It is plain TypeScript with no framework or provider code, and it has deterministic tests.
- **Adapters** ([`src/ports`](src/ports)): speech, the coach and storage each sit behind a typed interface, so a provider can be swapped without touching the loop.
- **Local first:** the workout and cue memory are saved in the browser. Nothing needs an account.
- **The model is configuration.** `SPOTTER_COACH_MODEL` is a Worker variable. `GET /health` on the Worker reports the active model.
- **Hosting:** the live demo runs on Google Cloud Run (`asia-south1`) from this repo's `Dockerfile`. Secrets come from Secret Manager. See [`scripts/deploy-cloud-run.ps1`](scripts/deploy-cloud-run.ps1).

The repo also holds an earlier **Expo Android app** (`app/`, `modules/`), the native track for on-device speech and music ducking. It shares the same domain code but is not the hackathon demo. Its notes are in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

## Safety and limits

- **Not a medical device.** SpotterAI does not diagnose. A pain report stops the set and sends you to the trainer on the floor. A felt-area report is treated as what you felt, not as a diagnosis.
- **One exercise.** Only the seated pec fly has reviewed cues. Other exercises are not coached.
- **Cue quality is unproven.** Cues come from a reviewed list, but no qualified coach has signed off on them. Whether they help in a real gym has not been tested.
- **Not measured in a gym.** Speech recognition accuracy in a noisy gym and real phone latency have not been measured. The loop trace in [docs/traces](docs/traces/SPT-34-loop-trace.md) used typed input and a stubbed mic.
- **Open demo URL.** The live URL has no user login. Anyone with the link uses the demo's shared coach quota. That quota is rate-limited, and the secrets will be rotated after judging.
- **Data.** When the coach is used, what you said and the area you reported go to the Worker and the model provider. With Sarvam set up, your recorded audio goes to Sarvam. Your workout history stays in the browser.

More detail: [docs/OPEN_PROBLEMS.md](docs/OPEN_PROBLEMS.md) and [docs/VERIFICATION.md](docs/VERIFICATION.md).

## What's next

1. **More exercises.** Reviewed movement packs for the rest of chest day, then the other split days.
2. **A real gym test.** Measure speech accuracy, time from tap to cue, and whether cues helped, on a mid-range Android phone.
3. **On-device speech and music.** Finish the Android app so cues duck your music instead of stopping it, and work with patchy gym internet.
4. **Real accounts.** Replace the shared demo token with per-install sign-in, then sync history across devices.
5. **Coach review.** Have qualified trainers review every cue before it ships.

## Project docs

[Product](docs/PRODUCT.md) · [Roadmap](docs/ROADMAP.md) · [Glossary](CONTEXT.md) · [Architecture decisions](docs/adr/) · [Verification](docs/VERIFICATION.md) · [Open problems](docs/OPEN_PROBLEMS.md) · [Model bake-off](docs/MODEL_BAKEOFF.md) · [Development notes](docs/DEVELOPMENT.md) · [Demo script](docs/demo/VIDEO_SCRIPT.md)

## Licence

Apache License 2.0. See [LICENSE](LICENSE). Third-party visual assets and data sources are listed in [docs/ASSET_LICENSES.md](docs/ASSET_LICENSES.md).

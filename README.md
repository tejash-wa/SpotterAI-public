# SpotterAI

**A voice gym coach for beginners in Indian gyms.** Mid-set, you tap once, say what feels wrong in English or Hinglish, and hear one short fix you can use on the next rep.

First-timers in a busy gym often feel a lift in the wrong place, like the shoulders instead of the chest. Nobody is free to ask, and a phone screen is no help with your hands on the handles.

- **Live demo:** <https://spotterai-1068305280706.asia-south1.run.app>. The coach opens at `/` (and `/app`), and the landing page is at [`/about`](https://spotterai-1068305280706.asia-south1.run.app/about). Use Chrome; the mic needs HTTPS, which the live URL has.
- **Android APK:** [v0.1.0 release](https://github.com/tejash-wa/SpotterAI-public/releases/tag/v0.1.0). The APK is a Trusted Web Activity: it opens the live web app full screen, so the phone needs Chrome installed and an internet connection. To build it yourself, see `scripts/build-twa.ps1`.
- **Demo video:** <https://youtu.be/vjyPaRZJXmM>
- **Built during the hackathon:** about 12,000 lines across the coach brain, voice runtime, body figure, movement SVGs and server. See [docs/HACKATHON.md](docs/HACKATHON.md) for the breakdown.

![SpotterAI coach: tap a muscle on the body figure](docs/screenshots/coach.png)

## The journey

The demo exercise is the **seated pec fly**. Tap **Load demo history** first to see what the coach does with a past session.

1. **Body figure.** Tap any muscle on the front or back figure, then a sub-region. You see the two to four exercises that train it. There are 33 exercises in all, each with its own knowledge pack, covering chest, back, shoulders, arms, legs and core.
2. **Pec fly SVG.** The exercise page shows an animated pec-fly figure. You can play it, pause it, or scrub it with a slider, and tap a fault to see where the pressure moves. Thirteen exercises have a movement figure like this, including lat pulldown, shoulder press, squat and hip thrust. It also lists the three hows (movement, position, mental cue), and has a **Start chest day** button.
3. **Memory briefing.** Starting the day, the coach recalls last time: *"Last chest day, you felt the seated pec fly in the back of the shoulder."* It suggests a lighter first set or a warm-up set. When a fix is already known, it says to open with that fix.
4. **Probe.** Mid-set, tap and say what you feel, for example "shoulder mein lag raha hai". The coach ranks the likely faults for that exercise and that spot, and asks one yes/no question: *"Do your shoulders lift off the pad when the handles meet?"*
5. **Fix.** A "yes" earns that fault's fix, and the SVG highlights where the pressure moved. A "no" rules the fault out and moves to the next. A fault you confirmed before is fixed at once, without asking again. If every likely fault is ruled out, the coach goes back to basics: it repeats the exercise's mental cue and suggests one step lighter next set.
6. **Feel check.** Say "done" and the coach asks *"Did you feel it in your chest?"* The answer marks the set on or off target, and decides whether the fix is remembered as helpful.
7. **Plan.** At the end of the workout, the coach speaks and shows the next session: sets, rep range and weight for each exercise. An off-target set lowers the weight or adds a light warm-up set. Clean sets at the top of the rep range add one machine step.

**Pain stops everything.** Say "pain", "hurt" or "dard" at any point, even when speech recognition mishears it as "pane". The set stops, and you hear: *"Stop the set. Put the weight down and check with the trainer on the floor."*

## The three-layer cue

Every fix in a knowledge pack is built as a chain of three layers.

| Layer | Example (seated pec fly) | Spoken? |
|---|---|---|
| **Movement**: the technique fault and its mechanical fix | `shoulders_roll_forward` | No, it stays internal and drives the SVG |
| **Focus**: where to put your attention | "Keep your shoulder blades pinned to the pad and stop when your hands meet." | Yes |
| **Analogy**: a picture that makes it stick | "Like closing two big doors without leaning in." | Yes |

Beginners don't act on anatomy terms. So the fault name stays in the app, and only focus and analogy are spoken. See the packs in [`src/brain/packs`](src/brain/packs).

## How it works

```
tap ─▶ Chrome speech-to-text (en-IN)
          │ transcript
          ▼
   parser (src/brain/parser.ts)          intent, exercise, body region, yes/no, numbers, pain
          │ event
          ▼
   decide(event, state, memory)          src/brain: pure TypeScript, a few milliseconds
          │   ├─ knowledge packs: faults, probes, fixes, load changes
          │   └─ local memory (IndexedDB): confirmed faults, helpful fixes, last loads
          ▼
   say[] ─▶ pre-rendered voice clip       web/public/cues: 442 en-IN MP3s
            lines with numbers or LLM replies ─▶ /api/tts, same Google voice
            (browser voice if neither is available)

   open question only ─▶ "One second." ─▶ Node proxy /api/coach ─▶ coach Worker ─▶ OpenRouter
```

- **The brain decides.** Every probe, fix, feel check, briefing and plan comes from [`src/brain`](src/brain). Nothing is generated at run time, so the same words give the same answer, and there's no model latency. The brain has deterministic tests.
- **Pre-rendered voice.** Each fixed line is an MP3 rendered once by [`scripts/render-cues.mjs`](scripts/render-cues.mjs) with a Google Chirp 3 HD Indian-English voice. The coach's fixed lines are decoded at start-up, and an exercise's lines when you open it, so a reply begins within about 100 ms of the final transcript. Any other clip loads when it's needed. The latency was measured on desktop, not yet on a phone in a gym. Lines that can't be pre-rendered, like ones with weights and rep counts, go to the server's `/api/tts`. It speaks them with Google Text-to-Speech in the same voice, and caches the result.
- **LLM only for open questions.** Speech the parser can't place goes to the coach Worker. That includes a question like "how many sets should a beginner do?". The Worker holds the OpenRouter key, checks an access token, allows 30 requests a minute, and validates both the request and the model's answer against shared schemas. The model is `deepseek/deepseek-v4.1-flash-1017`, set as a Worker variable.
- **Local first.** Coach state and memory live in the browser's IndexedDB, with no account. Memory is validated against a schema when it loads.
- **Hosting.** The live demo runs on Google Cloud Run (`asia-south1`) from this repo's `Dockerfile`. Secrets come from Secret Manager. See [`scripts/deploy-cloud-run.ps1`](scripts/deploy-cloud-run.ps1).

The voice runtime is described in [`web/src/voice/README.md`](web/src/voice/README.md). `/app` also serves the coach, because that is the page the APK opens. The earlier single-exercise voice loop is at `/classic`. The repo also holds an earlier **Expo Android app** (`app/`, `modules/`), the native track for on-device speech and music ducking, which is not the hackathon demo. Its notes are in [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).

## Run it locally

You need Docker, or Node.js 22.16+.

```bash
docker compose up --build
```

Open <http://localhost:3000> in Chrome.

**No-key path.** You need no `.env` file or API key. The brain, the pre-rendered voice, Chrome speech recognition, memory, the plan and the pain stop all run without a provider. Only open questions need the coach Worker; without it, the coach says it didn't catch that.

**Optional providers.** Copy `.env.example` to `.env` and fill in:

- `SPOTTER_COACH_API_BASE_URL` and `SPOTTER_COACH_ACCESS_TOKEN`: a deployed coach Worker, for open questions.
- `SARVAM_API_KEY`: Sarvam speech for the older `/classic` loop.

Keys stay on the server and never enter the web bundle.

**Without Docker:**

```bash
npm install
npm run web:build
node server/index.mjs
```

**Run your own coach Worker.** Copy `.dev.vars.example` to `.dev.vars`, add an OpenRouter key and an access token you make up, then run `npx wrangler dev`. To deploy, use `npm run coach:worker:deploy` with the same two secrets set by `wrangler secret put`.

**Re-render the voice clips** (only needed after a pack changes): sign in with `gcloud`, set `CUES_GCP_PROJECT` to a project with Text-to-Speech enabled, and run `npm run cues:render`.

**Checks:** `npm run verify` runs the docs check, type checks, the web build, lint and the unit tests.

## Safety and limits

- **Not a medical device.** SpotterAI does not diagnose. A pain report stops the set and sends you to the trainer on the floor. A "likely fault" is a possibility to check with a yes/no question, not a diagnosis.
- **33 exercises.** Only exercises with a knowledge pack are coached. Every body region has two to four, but a gym's other machines are not covered yet.
- **Cue quality is unproven.** The packs were written for this prototype, but no qualified coach has reviewed them. Whether the fixes help in a real gym has not been tested.
- **Not measured in a gym.** Speech recognition accuracy in a noisy gym and real phone latency have not been measured.
- **Open demo URL.** The live URL has no user login. Anyone with the link uses the demo's shared coach quota. That quota is rate-limited, and the secrets will be rotated after judging.
- **Data.** Your workout history and coach memory stay in the browser. Chrome's speech recognition may send audio to Google. An open question sends its text to the Worker and the model provider. A spoken line without a clip goes to Google Text-to-Speech as text; that line is the coach's reply, not what you said.

More detail: [docs/OPEN_PROBLEMS.md](docs/OPEN_PROBLEMS.md) and [docs/VERIFICATION.md](docs/VERIFICATION.md).

## What's next

1. **More exercises and figures.** Packs for more machines and free weights, and a movement figure for every exercise that has a pack.
2. **A real gym test.** Measure speech accuracy, time from tap to fix, and whether fixes helped, on a mid-range Android phone.
3. **On-device speech and music.** Finish the Android app so cues duck your music instead of stopping it, and work with patchy gym internet.
4. **Real accounts.** Replace the shared demo token with per-install sign-in, then sync history across devices.
5. **Coach review.** Have qualified trainers review every pack before it ships.

## Project docs

[Product](docs/PRODUCT.md) · [Roadmap](docs/ROADMAP.md) · [Glossary](CONTEXT.md) · [Architecture decisions](docs/adr/) · [Verification](docs/VERIFICATION.md) · [Open problems](docs/OPEN_PROBLEMS.md) · [Model bake-off](docs/MODEL_BAKEOFF.md) · [Development notes](docs/DEVELOPMENT.md) · [Built during the hackathon](docs/HACKATHON.md)

## Licence

Apache License 2.0. See [LICENSE](LICENSE). Third-party visual assets and data sources are listed in [docs/ASSET_LICENSES.md](docs/ASSET_LICENSES.md).

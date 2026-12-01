# SpotterAI development notes

Internal build history and setup notes. The judge-facing overview is the top-level [README](../README.md).

## Hackathon web prototype (SPT-34)

### Run it locally

1. `npm install`, then `npm run web:build`.
2. Optional coach: set `SPOTTER_COACH_API_BASE_URL` and `SPOTTER_COACH_ACCESS_TOKEN`. Without them, cached cues play.
3. `node server/index.mjs`, then open <http://localhost:3000> in Chrome.
4. Tap **Talk**, say "start set", then "I feel it in my shoulder, not chest", then "done". Browser speech is used unless `SARVAM_API_KEY` is set.
5. Say "pain" or "dard" at any time to stop the set. The written loop trace is in `docs/traces/SPT-34-loop-trace.md`.

Or with Docker, from the repository root:

```bash
docker compose up --build
```

Open <http://localhost:3000> (or `/app`, which the APK opens) for the coach: the body figure with the voice dock. `/about` is the landing page and `/classic` the earlier single-exercise loop. Landing-page outbound links (APK, GitHub, demo video) are set in `web/src/landing/links.ts` and show a "Coming soon" placeholder until filled. No `.env` file or provider key is required: the voice workout screen opens, uses browser speech recognition (en-IN) and browser speech, shows **Coach offline · cached cues**, and its set, rest, pain-stop, local save, and cached-cue controls still work. For Sarvam speech instead, copy `.env.example` to `.env` and set `SARVAM_API_KEY`. For SPT-28 coaching, set `SPOTTER_COACH_API_BASE_URL` and `SPOTTER_COACH_ACCESS_TOKEN` for the existing Worker. Keys stay in `server/` and are never included in the web bundle. Keep a key-configured instance local/private until caller authentication is added. `docker compose down` stops the app. For local production-style testing, run `npm run web:build` and `node server/index.mjs`. For Vite development, run the server with `PORT=3001` in one shell and `npm run web:dev` in another; Vite proxies `/api` to port 3001.

**Built during the hackathon:** `web/` voice-first workout UI, tap and quiet-endpoint recording, local command routing, felt-area chips, IndexedDB workout and cue-outcome persistence; `server/` Sarvam STT/TTS and coach Worker proxy; Docker packaging; and the no-key startup path. **Brought from Round 1:** the domain workout state machine, chest-day plan, region selection, SPT-26 outcome memory, SPT-28 grounded cue contract, pain-stop behavior, and shared runtime schemas. The web slice is a parallel demo; it does not replace the Android physical-device gate. Live provider quality, gym latency, earbud controls, and body-map art remain unverified.

### Cloud Run deployment (SPT-38)

The mic needs HTTPS, so the hackathon demo is served from Google Cloud Run in `asia-south1`. [`scripts/deploy-cloud-run.ps1`](../scripts/deploy-cloud-run.ps1) builds the existing `Dockerfile` with Cloud Build (`gcloud run deploy --source .`; no local Docker), sets min 1 / max 2 instances, allows unauthenticated page access, passes `SPOTTER_COACH_API_BASE_URL` as a plain variable, and mounts `SPOTTER_COACH_ACCESS_TOKEN` (and `SARVAM_API_KEY` only if its secret exists) from Secret Manager. [`.gcloudignore`](../.gcloudignore) keeps `.env*`, `node_modules`, native trees, and build output out of the upload. Secrets never enter the image, the web bundle, or the repository.

Steps only the project owner can do, in PowerShell:

1. Install the [Google Cloud CLI](https://cloud.google.com/sdk/docs/install), then sign in: `gcloud auth login`.
2. Create or pick a GCP project and link a billing account in the Cloud Console (**Billing → Link a billing account**).
3. Add a budget alert (**Billing → Budgets & alerts → Create budget**, for example 500 INR with 50/90/100% email thresholds), or: `gcloud billing budgets create --billing-account=<BILLING_ACCOUNT_ID> --display-name=spotterai-demo --budget-amount=500INR --threshold-rule=percent=0.5 --threshold-rule=percent=0.9 --threshold-rule=percent=1.0`. A budget alerts; it does not cap spend.
4. Enable Secret Manager and create the secrets (each `Read-Host` prompts for the value so it is not saved in shell history; the trailing newline is trimmed by the server):
   - `gcloud services enable secretmanager.googleapis.com --project=<PROJECT_ID>`
   - `Read-Host 'Coach access token' | gcloud secrets create spotter-coach-access-token --data-file=- --project=<PROJECT_ID>`
   - Optional: `Read-Host 'Sarvam API key' | gcloud secrets create sarvam-api-key --data-file=- --project=<PROJECT_ID>`
5. Deploy (add `-DryRun` first to print the commands without changing anything): `./scripts/deploy-cloud-run.ps1 -ProjectId <PROJECT_ID> -CoachApiBaseUrl https://spotterai-coach-dev.<your-subdomain>.workers.dev`. The script enables the Run, Cloud Build, Artifact Registry, and Secret Manager APIs, grants the default compute service account read access to the secrets it uses, deploys, and checks `/` and `/api/config`.
6. After the demo, stop paying for the warm instance: `gcloud run services update spotterai --min-instances=0 --region=asia-south1 --project=<PROJECT_ID>`.

The public URL has no caller authentication: anyone with it can spend the Worker cohort credential's quota and the Sarvam key. Share it only for judging, keep max instances at 2, and rotate both secrets after the hackathon.

SpotterAI is an Android-first, local-first gym companion that combines adaptive set timing, concise voice coaching, and biomechanics visuals without interrupting the user's music.

The SPT-15 body-map prototype uses an original tappable front/back SVG. Tap a muscle to see a small local set of exercise and equipment options, with the current seated pec fly pinned first. In form-concern mode, the selected exercise supplies the target; tap one or more left/right regions where work was felt. The SPT-18 integrated draft adds a seated-cable-row/lower-back example, two source-backed prototype cues, and explicit retry or resolution. It saves the open form check in local SQLite. Other exercise/region combinations retain the report but do not receive unreviewed generated form advice. The SPT-19 draft adds an explicit start action for seated pec fly or seated cable row, saves that plan with the workout, and links row form outcomes to its real set. Opening a form check from the workout selects its active exercise; any older open report is parked and can be resumed. Selecting an option alone does not change the active workout. The standalone APK passed a CMF Phone 1 install, launch, row-plan restart, and form-draft restart check. A real row cue and next-set outcome remain open, as do physical cue usefulness and qualified content review. The prototype does not infer a cause or claim that equipment is present or free at the user's gym.

The SPT-18 checkpoint records each form report, presented cue, and user outcome locally, and shows the three most recent cue attempts for the selected exercise. This preserves explicit feedback for later coaching without treating a reported improvement as proof of cause. The recent-tries view survived a CMF Phone 1 app restart. SPT-19 now sends the seated-row/lower-back report and relevant prior outcomes to a host-side model when the coaching service is configured. The response must name an eligible source-backed action, and a failed action is excluded from the next request. During rest, the host may prepare one next-set cue or choose silence; the app delivers a saved cue once at the following briefing. If the configured host is unreachable, the narrow local form cue is labeled as a fallback; invalid model output still fails visibly. Workout controls remain local. The latest standalone APK installed on CMF Phone 1 without clearing data, restored the saved row briefing with no host reverse, and stayed alive. The preceding build answered one connected set-count question. A real next-set coaching check and qualified content review remain open.

The SPT-27 branch makes the in-set form report reachable directly from the active-set controls. Its form screen carries the exercise and set number, accepts multiple side-aware taps, Android speech, or both, and keeps the report available through cancel, empty recognition, errors, and retry. The recognized words and selected regions are shown for correction; typed input remains available. Spoken pain takes the existing stop-and-consult-trainer route. This path reuses the configured recognizer and cue audio-focus adapters; it does not add hosting or select a production recognizer. Repository tests pass, while Android microphone, cancellation, restart, and full tap/voice cases still require the CMF Phone 1 gate.

The SPT-26 memory checkpoint adds explicit provenance to each stored cue attempt and labels it as a performed-set, exploratory, or synthetic event. Only explicit helpful or still-off outcomes from matching performed sets and compatible equipment/setup context are exposed to later coaching. The exact spoken cue, mental model, action, content/model provenance and set link are retained; unknown legacy context remains readable but cannot silently steer a known setup. Stored action identifiers are exercise-neutral so future reviewed movements can use the same history, while current generated guidance remains limited to its reviewed row contract. Device persistence and a real two-day behavior change remain to be verified.

The SPT-23 entry path opens the selected exercise in its own lesson. Seated pec fly shows the existing movement storyboard and can explicitly start a seated-pec-fly session from that same canonical exercise ID. Exercises without a prepared lesson or set plan say so. Browsing no longer clears or rewrites an unresolved form report, and equipment is described as required without claiming it is available at the gym. On the CMF Phone 1, the integrated standalone build preserved the existing seated-row workout and unresolved form report, opened the pec-fly lesson by touch, and showed honest equipment status. The final pec-fly start-and-restart check remains open because the app correctly refused to replace that active row workout.

The current target is a verified vertical slice on a CMF Phone 1 running Android 16. After that gate passes, development moves directly into the complete product roadmap.

### Android APK (SPT-39)

The web app is an installable PWA, and `./scripts/build-twa.ps1` wraps it as a Trusted Web Activity (`ai.spotter.web`) signed with an upload keystore kept outside the repo. See `docs/VERIFICATION.md` (SPT-39) for the build, signing, and phone check.

## Current status

- Repository phase: Expo 57 foundation built and verified on the CMF Phone 1
- SPT-43 coach brain: `src/brain` decides each coach turn deterministically (parser, fault ranking, probe/fix flow, feel check, briefing, next-session plan) in under 5 ms on the host; it is not yet wired into the web or Android UI
- Integration: SPT-2, SPT-3, SPT-4, SPT-15, SPT-16, SPT-17, SPT-18, and SPT-19 drafts merged into `validation-framework` on 2026-11-11 after `npm run verify`; their physical-device gates remain open, so `main` is unchanged
- Current development: SPT-19 model-driven seated-row form response and next-set speak-or-silence path under verification; its physical coaching gate remains open
- SPT-27 development: in-set form help accepts touch, speech, combined, correction, retry, typed fallback, and pain routing; physical Android acceptance remains open
- Current development: SPT-22 defines the first evidence-bounded seated-pec-fly movement content pack; SPT-26 adds compatible cross-day coaching memory; and SPT-28 exposes a validated HTTPS decision for the real exercise, set phase, report and prior outcomes. Grounded pec-fly actions carry server-derived content/evidence provenance and compatible visual directives, while unsupported exercises can only receive a bounded answer, clarification or silence. The production SPT-25 SVG interaction remains deferred for visual-system design clarity.
- SPT-3 model evaluation: fixed, contextual, and proactive host comparisons completed; guidance and speak/silence failures remain, and no candidate met the provisional cloud latency ceiling, so no coaching model has been selected
- Visual library foundation: SPT-13 defines versioned, evidenced, human-reviewed guidance assets. The current body map is an original SVG prototype on SPT-15; automatic SVG generation and a large exercise catalog are future work.
- SPT-16 prototype: the original seated-pec-fly movement storyboard is reachable from the workout screen or `spotterai://pec-fly-prototype` in a development build. Drag or tap through three handle positions; the seat and dotted handle path explain the view, and optional vibration marks phase changes. It is not a form assessment, and phone clarity, frame-rate, and haptic checks are pending.
- SPT-23 entry path: body-map exercise choices open a lesson keyed by the chosen exercise; the lesson owns the explicit session-start action, while old form reports remain intact during browsing. Its CMF Phone 1 path is partially verified; the existing active row session was deliberately preserved, so the pec-fly start/restart sub-gate remains open.
- SPT-32 launcher identity: the user-supplied SpotterAI badge is retained as the source asset, with a separate transparent, adaptive-icon-safe foreground configured through Expo. The CMF Phone 1 / Android 16 launcher-search and recent-app surfaces rendered the complete badge without visible clipping on 2026-11-19.
- Linear project: [SpotterAI](https://linear.app/bongulus-labs/project/spotterai-6a582fd7bed1)
- Delivery map: [SpotterAI delivery wayfinder](https://linear.app/bongulus-labs/issue/SPT-1/spotterai-delivery-wayfinder)
- SPT-42–48 coach brain: the app opens on a tappable body figure. A deterministic brain (knowledge packs plus local memory) decides every probe, fix, briefing and next-session plan in milliseconds, and speaks pre-rendered Indian-English clips. An LLM answers only open questions. Live on Cloud Run; the phone gate is open.
- SPT-28 cue chain: form cues are reasoned as movement → focus → analogy, and only focus and analogy are spoken. One still-off outcome permits a new analogy; a second suppresses that action family. The provisional coach model is `deepseek/deepseek-v4.1-flash-1017` with reasoning off; the route is deployed and its authorized live/phone gates remain open.
- Active ticket: [Connect a tapped muscle and exercise to its movement lesson](https://linear.app/bongulus-labs/issue/SPT-23/connect-a-tapped-muscle-and-exercise-to-its-movement-lesson)
- Active model evaluation: [Choose the coaching model through a measured bake-off](https://linear.app/bongulus-labs/issue/SPT-3/choose-the-coaching-model-through-a-measured-bake-off)
- Stable branch: `main`
- Integration branch: `validation-framework`
- Ticket branches: `feat/SPT-<number>-<description>`
- Data: local `expo-sqlite`; cloud sync deliberately deferred
- Mobile baseline: Expo SDK 57 development build, not Expo Go
- Required target device: CMF Phone 1, Android 16

## Start locally

Prerequisites: Node.js 22.16+, npm, Android Studio with a Gradle-compatible JDK (17 minimum; bundled JBR 21 is acceptable when the generated build passes), Android SDK platform tools, and a USB-debug-enabled Android device visible to `adb devices`.

```bash
npm install
npm run verify
npm run android
```

Native ONNX components require a custom development build. A normal Expo Go session is not a valid voice-stack test.

The chest-day screen starts a 45-minute seated-pec-fly session, logs warm-up and working sets, tracks rest from wall-clock deadlines, and restores the most recent session from local SQLite after an app restart. Set outcomes and an exportable action trail are stored on the phone. The screen's persistence and pain-stop flow passed on the CMF Phone 1 running Android 16 on 2026-10-20; see [docs/VERIFICATION.md](VERIFICATION.md). A contextual text coaching turn is available on the SPT-17 branch; device voice remains open.

SPT-17 connects text and an experimental voice request to the same chest-day workout handler. The voice screen can compare Android's default recognition service (which may use a network) with offline SenseVoice plus VAD; both feed the same validated decision, persisted workout action, and one cue through Android system TTS with temporary audio focus. It displays capture, decode, coaching, TTS `onStart`, TTS-to-focus-release, and request-to-silence timings; `onStart` is not measured audible onset. Set-count and timer answers come from local state even when the model's wording is wrong. The pain-stop control remains available during a request. The integrated APK installed on the CMF Phone 1, both native components prepared, and 40 saved speech trials remained accessible. Two Android-default turns took 16.0 and 11.0 seconds from tap to silence; one offline SenseVoice/VAD turn took 14.1 seconds. The user rated the second answer poor. These different requests do not rank recognizers; neither recognizer nor the system voice is a selected product default.

For the coaching host, set `EXPO_PUBLIC_SPOTTER_API_BASE_URL=http://127.0.0.1:8787` in the development app's `.env.local`. Keep `OPENROUTER_API_KEY` only in the host's ignored `.env.coach.local`, run `npm run coach:serve`, and use `adb reverse tcp:8787 tcp:8787` for a USB-connected phone. The repository Expo plugin permits HTTP only to loopback on Android; after changing native app configuration in an existing checkout, rerun `npx expo prebuild --platform android --no-install` before building. The experimental host default is `openai/gpt-4.1-nano`; `SPOTTER_COACH_MODEL` overrides it. The model may receive a form report and set-linked feedback through the host, so use synthetic data for a smoke test unless the participant has authorized that provider transfer. `npm run coach:smoke` makes one bounded host request. Do not put the key in Expo's `.env.local`; Expo logs loaded env values to its local start log. Manual workout controls remain available without the service.

SPT-24 deploys the controlled-test coach at `https://spotterai-coach-dev.<your-subdomain>.workers.dev`. The Cloudflare account name predates SpotterAI, but the user confirmed that the account-wide namespace may host this independently named Worker. Current Cloudflare version `b6ab855c-9793-4d79-9635-eadfe0b453fd` includes SPT-26/27's integrated request schema and SPT-28's `/grounded-coach` route; `GET /health` reports `deepseek/deepseek-v4.1-flash-1017` with reasoning off. The preceding validated phone build passed an authorized synthetic form request and a standalone CMF Phone 1 workout request over Jio mobile data with no ADB reverse on 2026-11-19. Run `npm run coach:worker:check` to bundle without deploying. Configure the internal APK with the HTTPS URL in `EXPO_PUBLIC_SPOTTER_API_BASE_URL` and the separate short-lived cohort credential in `EXPO_PUBLIC_SPOTTER_COACH_ACCESS_TOKEN`. The Worker accepts at most 16 KiB, validates each request and model result, applies the configured 30-request-per-minute cohort limit, returns sanitized failures, and does not log request bodies. The cohort credential is extractable from an APK; rotate it when this installed test build is retired and replace it with install enrollment or user authentication before wider distribution. The provider key remains only in Worker secrets.

The mobile app does not select or bundle the coaching model. `SPOTTER_COACH_MODEL` is a Worker deployment variable and accepts an OpenRouter model ID; change it in the target environment and redeploy the Worker without rebuilding the APK. `GET /health` reports the active model ID so a switch can be verified before a workout. Keep the response-schema and held-out coaching gates when evaluating a newer model; availability on OpenRouter does not make a model a product default.

For the SPT-2 Android speech diagnostic, run `powershell -ExecutionPolicy Bypass -File scripts/prepare-speech-spike.ps1` before building. It downloads and SHA-256 checks the pinned Sherpa ONNX runtime, Zipformer and SenseVoice int8 STT candidates, and Kokoro int8 TTS into ignored `.build-tools/speech/`. The model files are not tracked in Git. Build with `scripts/build-android.ps1`, connect Metro over USB, and open **Speech diagnostics** from the chest-day screen. This diagnostic records four seconds of local microphone audio and plays a local cue; it is not wired into workout actions.

For a phone-only SPT-2 field run, build and install with `powershell -ExecutionPolicy Bypass -File scripts/build-android.ps1 -FieldTest -Install -Launch`. This internal release APK bundles JavaScript and the local speech models, so Metro and USB are unnecessary after installation. Open **Speech field test** on the chest-day screen and prepare Zipformer, SenseVoice, Android's forced on-device service, or Android's default speech service (which may use the network). Zipformer and SenseVoice offer fixed four-second or Silero VAD endpoint capture; Android controls its own endpoint. Record prompted or self-written phrases. Each saved trial carries its recognizer and capture mode; earlier rows are retained through schema migration. Trials persist locally and can be shared as JSON from the phone. The field APK is signed with the generated debug key for internal testing and is not a store release. The helper suppresses `.env.local` loading for this build.

The field screen can also prepare one fixed Kokoro cue before playback and measure five plays from memory. This only accelerates a known cue; new coaching sentences still require generation. The measured scope and remaining voice-quality work are in [docs/VERIFICATION.md](VERIFICATION.md).

On the CMF Phone 1, Zipformer transcribed one spoken “start my set” correctly, then failed the later field run. Kokoro's cue was initially reported clear and natural, but the user later described the voice as computerized. Five warm dynamic generations reached playback setup at about 5.9 seconds p95, above the provisional 500 ms local TTS gate; that legacy timer ran immediately before the first audio write. SPT-2 remains an evaluation, and this model pairing is not the voice default. See [docs/VERIFICATION.md](VERIFICATION.md) for the measured scope and limitations.

After running the standalone field APK in a gym and a quiet room, the user reported repeated wrong transcripts and stopped the test early. The 12 saved trials extracted from the phone showed 0/9 exact spoken matches and nonempty transcripts in 2/3 silent windows, rejecting Zipformer as a default candidate. The later SenseVoice plus VAD summary showed 2/9 exact matches in the gym versus 7/7 in the selected quiet-room rows, also rejecting it as the gym default. Android's default speech service then matched 2/3 quiet-room requests; “How many sets left” became `how many states left` after 2.61 seconds to endpoint. No recognizer is the gym default yet. Connected voice is acceptable if it proves substantially better; local logging and on-screen workout controls remain available offline. The user also described the voice as computerized, so speech-output quality needs its own comparison.

SPT-4 adds a development-only **Music coexistence test** screen. It prepares Android's system voice, requests temporary ducking focus for a short cue, releases focus on completion or interruption, and saves device timing plus the listener's duck/restore observations locally. This isolates the Android focus lifecycle from the SPT-2 speech model. The physical check with Spotify and a second music player is still required; no music-player behavior is claimed from repository tests.

### Windows Android build

On Windows, start Metro with `npm start` in one terminal, then run `powershell -ExecutionPolicy Bypass -File scripts/build-android.ps1 -Install -Launch` from another. For an offline speech diagnostic, set `EXPO_NO_DOTENV=1` to keep local provider credentials out of Expo's development logs. For `npx expo start --dev-client --localhost`, also set `NODE_OPTIONS=--dns-result-order=ipv4first` so Metro listens on `127.0.0.1`; the default IPv6-only localhost listener does not work with the USB reverse path on this host. The helper downloads the [official Ninja 1.13.2 archive](https://github.com/ninja-build/ninja/releases/tag/v1.13.2), verifies SHA-256 `07FC8261B42B20E71D1720B39068C2E14FFCEE6396B76FB7A795FB460B78DC65`, and applies `CMAKE_MAKE_PROGRAM` and `CMAKE_OBJECT_PATH_MAX=1024` to Android CMake projects through a repository-owned Gradle init script. It caches Ninja under ignored `.build-tools/`; it does not edit `node_modules` or generated Android configuration. Before launching, it checks Metro at `127.0.0.1:8081`.

## Verification gate

`npm run verify` covers deterministic repository checks. The first slice is not complete until the physical-device protocol in [docs/VERIFICATION.md](VERIFICATION.md) also passes.

The SPT-3 coaching-model comparison runs only on the development host: `OPENROUTER_API_KEY` must be supplied to `npm run model:bakeoff -- 1 0.05`. The runner applies strict response schemas to separate fixed, contextual, and proactive speak/silence suites and writes sanitized metrics under ignored `.tmp/`; it does not bundle a provider credential in the mobile app. See [docs/MODEL_BAKEOFF.md](MODEL_BAKEOFF.md) before choosing a default.

The independent `heldout review` option tests broader workout guidance with synthetic cases and saves cue text only in an ignored local report for human review. It does not select a coach model or establish phone latency on its own.

## Project documentation

- [Product scope](PRODUCT.md)
- [Roadmap](ROADMAP.md)
- [Verification](VERIFICATION.md)
- [Visual asset source decisions](ASSET_LICENSES.md)
- [Model bake-off](MODEL_BAKEOFF.md)
- [Open problems](OPEN_PROBLEMS.md)
- [Domain glossary](../CONTEXT.md)
- [Agent operating guide](../AGENTS.md)
- [Architecture decisions](adr/)

## Safety boundary

SpotterAI is not a medical device. In the controlled cohort, a pain report stops the current set and directs the user to the available gym trainer. The app does not diagnose injuries.


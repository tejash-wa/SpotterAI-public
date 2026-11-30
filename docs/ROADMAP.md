# Roadmap

## Hackathon demonstration track

SPT-34 packages a voice-first browser workout slice with Docker Compose and local persistence while Android Milestone A continues on its own validation path. Tap capture routes codemix speech through a Node proxy; local commands and pain are handled before a coach request; validated SPT-28 cue decisions and explicit feedback feed SPT-26 memory. Provider and physical-device timing gates remain open. Imported body-map art can follow once its regions and rights are checked. This track does not promote `validation-framework` to `main` or waive the physical-device gate.

## Milestone A — Verified Android slice

1. Repository, contracts, tests, documentation, and development-build configuration.
2. Local SQLite migrations and chest-day seed data.
3. Deterministic cadence estimator and workout state machine.
4. Android audio duck/release proof with two external music players.
5. VAD/STT command proof on the target phone, comparing available device recognition, a stronger offline model, and connected streaming recognition.
6. On-device Kokoro TTS proof and cached cue playback.
7. Configurable coaching client with strict schema validation.
8. Minimal kickoff, active workout, and ledger screens.
9. CMF Phone 1 evaluation and recorded results.

Independent Milestone B prototypes may proceed while the Android verification gates remain open. Integration into the full local MVP and promotion to `main` still require the Milestone A physical-device gate in [VERIFICATION.md](VERIFICATION.md); no redesign phase is inserted.

## Milestone B — Full local MVP

- Seed at least 30 exercises and cues.
- Complete all four coaching modes.
- Add exercise SVG movement frames and a tappable front/back muscle map. Tapping a muscle opens relevant exercises and available machines; movement diagrams explain setup and motion with minimal typing. A form concern follows the selected exercise through felt-region input, one cue at a time, retry, and explicit resolution; save each cue and reported outcome locally for later personalization. Add reviewed joint overlays within the biomechanics safety boundary.
- Join the selected exercise to the active set and use only relevant, real set-linked outcomes to choose the next cue. Verify one full touch/voice → cue/visual → try → feedback → next-set adjustment loop before widening the catalog; tracked in SPT-19.
- SPT-16 tests a three-keyframe seated-pec-fly movement storyboard with accessible touch/drag input and optional phase vibration before reviewed setup guidance or numeric joint ranges are added.
- Grow a versioned exercise and SVG library with reviewed guidance; generated or imported diagrams enter as drafts until their content and redistribution rights are checked.
- Add machine-photo recognition.
- Add challenge-mode holds and tempo cues.
- Add detailed telemetry and deterministic end-to-end scenarios.
- Resolve or explicitly defer the earbud trigger research.

## Milestone C — Cloud and multi-device

- Introduce user identity.
- Design conflict resolution and deletion propagation.
- Add a Cloudflare Worker API.
- Add D1 synchronization and R2 machine-photo storage.
- Add server-side provider secrets, rate limiting, and observability.

## Milestone D — iOS parity and cohort hardening

- Validate audio lifecycle, local models, and background behavior on physical iPhones.
- Expand safety and consent behavior for a wider cohort.
- Introduce hosted CI and release automation when collaboration requires it.


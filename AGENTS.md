# SpotterAI agent guide

Read this file, `CONTEXT.md`, `docs/PRODUCT.md`, `docs/ROADMAP.md`, and the relevant ADRs before changing code.

## Mission

Ship a working Android-first voice gym companion. Prefer measured behavior on the CMF Phone 1 over speculative architecture or unverified latency claims.

## Workflow

1. Linear is the source of truth for work once the SpotterAI team is connected.
2. Branch from `validation-framework` using `feat/SPT-<number>-<description>`.
3. Keep each branch limited to one ticket.
4. Merge ticket work into `validation-framework` after local verification.
5. Promote `validation-framework` to `main` only through a milestone pull request after the physical-device gate passes.
6. Hosted CI is optional for the solo phase; `npm run verify` is mandatory before every PR.

## Architecture rules

- Keep domain logic independent from React Native, Expo, databases, and providers.
- Access STT, TTS, LLM, vision, music, and sync through typed adapters.
- Never place provider secrets in Expo public environment variables or the mobile bundle.
- Persist workouts locally first. Do not introduce cloud identity or sync before the local slice is verified.
- Treat model identifiers, prices, and latency claims as configuration and measured telemetry, not constants in product copy.
- Use wall-clock timestamps for workout timers so backgrounding cannot cause drift.
- Voice and visual responses must validate against shared runtime schemas.
- A pain report stops the set and suggests consulting the on-site trainer; do not diagnose.

## Documentation definition of done

Every ticket must update documentation when it changes vocabulary, behavior, architecture, configuration, verification, or known limitations:

- Update `CONTEXT.md` immediately when a domain term changes.
- Add an ADR only for a hard-to-reverse, surprising trade-off with genuine alternatives.
- Update `docs/VERIFICATION.md` when acceptance or performance gates change.
- Update `docs/OPEN_PROBLEMS.md` when a risk is discovered, narrowed, or resolved.
- Update `README.md` when setup or project status changes.
- Add a one-line entry to the Linear resolution and link the relevant PR.

An implementation that leaves these documents stale is incomplete.

## Verification expectations

- Run `npm run verify` before handing off work.
- Add deterministic tests for domain logic.
- Never claim microphone, Bluetooth, media-button, ducking, or ONNX performance from an emulator.
- Record device, OS, build SHA, model file, and percentile measurements for physical-device tests.

## Current decisions

- Android first; iOS follows after the verified slice.
- Expo SDK 57 custom development build.
- Local `expo-sqlite`; D1/R2 sync remains planned, not discarded.
- Qwen/Kokoro are initial candidates, not unchangeable dependencies.
- OS audio ducking is the music-player-neutral baseline.
- Earbud interception is an open research problem and does not block the first slice.


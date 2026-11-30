# Product definition

## Hackathon web slice

SPT-34 adds a parallel voice-first browser demonstration of the seated-pec-fly workout. A tap records a short turn; Sarvam codemix STT feeds local workout and pain commands before a bounded SPT-28 coach request. The spoken cue and explicit helpful/still-off feedback use SPT-26 memory. The deterministic workout state machine owns set, rest, and pain-stop behavior; IndexedDB stores workout and cue outcomes. The UI opens without provider keys, with manual controls and browser speech for the default cue. Earbud control, body-map artwork, and live gym voice quality remain open. This does not change the Android-first verified-slice goal or the CMF Phone 1 acceptance gate.


## Vision

SpotterAI helps beginner lifters maintain workout rhythm through brief voice exchanges and a pictorial, touch-first interface. A user should be able to point to a muscle, exercise, or movement on an SVG diagram to express intent and understand a cue with little typing. The coach gives short, actionable form and cadence guidance, coexists with the user's music, and performs speech work locally where practical.

The coach's value is timely help during a set. A reported difficulty, the cue offered, and the user's result become local session history so later guidance can favor what helped this person. A single sensation report does not establish a mechanical cause; personalization must follow repeated outcomes and reviewed guidance.

The first adaptive loop should work well for a few movements: touch or voice identifies the exercise and concern, the coach offers one brief cue with a matching visual, and the user's explicit result changes the next suggestion. A large catalog is secondary to this loop.

Cues are voice-first and built as a cue chain so they are actionable for a beginner rather than technical. The coach reasons from the movement (what to do and where to feel it), to a focus (a mental model that makes the movement happen), to an analogy (an everyday action to copy, such as hugging a barrel). Only the focus and analogy are spoken. Movement and focus are reviewed content that stays mostly fixed per exercise; the analogy is generated and adapts to what this user reports as helpful.

## Controlled-cohort first release

The initial product is an Android application for a controlled cohort. It supports:

1. A fast session kickoff with body-part and time-budget input.
2. A local workout plan and set ledger.
3. Adaptive set-duration prediction and rest timing.
4. Guided, quiet, troubleshoot, and challenge coaching modes.
5. Short voice commands and local speech playback.
6. Music-player-neutral audio ducking.
7. A validated structured coaching response.
8. Exercise frames, muscle highlighting, and later joint overlays.

The first movement storyboard is a deliberately small seated-pec-fly prototype. It tests whether a touch-controlled picture communicates the handle path; it does not diagnose form or replace reviewed setup guidance.

## First verified slice

The slice covers one chest-day flow centered on seated pec fly:

- Start a 45-minute chest session.
- Complete and persist warm-up and working sets.
- Predict later-set duration from the first set.
- Mark completion through voice or the screen.
- Ask a form question and receive a validated short response.
- Speak the response locally and restore background music afterward.
- Stop the set and recommend the available gym trainer when pain is reported.

The user must still be able to view and log the workout when offline. Voice recognition may require a connection if a measured quality and cost comparison favors a connected provider; offline recognition remains an evaluated option.

## Product constraints

- Target device: CMF Phone 1 on Android 16.
- No cloud account or cross-device synchronization in the verified slice.
- No medical diagnosis.
- Earbud media-button interception is experimental.
- API secrets never ship inside the mobile bundle.
- Model and cost claims require measured evidence and are not permanent product assumptions.

## Deferred but preserved

- iOS parity.
- Cloudflare Workers, D1, R2, authentication, and synchronization.
- Gym-machine vision recognition.
- Provider-specific Spotify, Apple Music, or YouTube Music controls.
- Full exercise taxonomy and advanced biomechanics overlays. The eventual form-check loop retains a user's selected exercise and felt-region report until they confirm a cue helped or explicitly end the check.

The full front/back muscle explorer, machine and exercise drawer, and interactive movement diagrams belong to Milestone B. The first Android slice remains the seated-pec-fly flow; its text field is a diagnostic and accessibility path alongside voice and manual controls.


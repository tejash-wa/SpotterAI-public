# Domain glossary

This file defines product language only. It intentionally excludes implementation details.

## Coach

The SpotterAI persona that gives concise workout guidance, asks targeted check-ins, and records user responses.

## Workout session

A time-bounded gym visit containing an ordered plan of exercises and sets. Its local set ledger survives app restarts.

## Exercise

A canonical movement such as seated pec fly. An exercise may be performed on different physical machines.

## Gym machine

A user-observed piece of equipment associated with a canonical exercise and optional personal setup notes.

## Body map

A tappable front/back figure whose regions let the user identify a muscle for exercise discovery or describe where work was felt. A region selection is a report of intent or sensation, not a diagnosis.

On the web app the body map is the **anatomy home** (SPT-45): tapping a body area (the brain's `bodyAreas`) opens its sub-regions (`bodyRegions`), a sub-region lists its exercises, and an exercise opens a page with the movement demo, the three hows (movement, position, mental cue) and a **Start {area} day** button. A sub-region with no exercise pack yet shows "Coming soon".

## Exercise option

A canonical exercise shown for a selected muscle, with its equipment requirement. An option does not assert that the equipment is present or free at the user's gym.

## Set

One uninterrupted attempt at an exercise. A set is classified as warm-up, working, or challenge.

## Saved workout plan

The exercise and ordered set targets captured when a workout starts. Selecting an exercise on the body map alone does not change a running set; an explicit start action saves its plan with the session. Older chest-day sessions without a plan snapshot replay using their original chest-day plan.

## Set outcome

The result of one set attempt: completed with recorded repetitions, or stopped because pain was reported.

## Rest interval

The planned time between sets. It ends at a wall-clock deadline, even when the app is in the background.

## Cadence sample

A completed set's measured duration and repetitions, used to adjust predictions for later sets of the same exercise.

## Coaching mode

The selected interaction style for the session: guided, quiet, troubleshoot, or challenge.

## Workout phase

The current stage of the session: idle, briefing, active set, post-set check-in, resting, or troubleshooting.

## Cadence prediction

An estimate of when the current set will finish, derived from the user's measured set history, target repetitions, and scheduled holds.

## Manual completion

An explicit indication that a set ended, supplied through the reliable input available in the current build, such as voice or an on-screen action.

## Form concern

A user report that work is felt away from the current exercise's intended region, without a pain signal. The current exercise supplies the intended region; the user may identify multiple felt regions by left/right side and front/back view through touch, natural speech, or both. Recognized words are supporting context; the regions the user reviews and corrects are authoritative. The report does not infer a cause.

## Form check

An open loop tied to a selected exercise and its target region: the user identifies where effort was felt, tries one coach cue, and explicitly reports whether it helped. A suggested check is a possibility, not an identified cause. The concern remains unresolved until the user confirms the adjustment helped or explicitly clears the draft. Starting a check from another active exercise parks the older open draft so it can be resumed.

## Form check history

A local sequence of the user's felt-region reports, cues presented, and feedback for one form check. It records what was tried and what the user reported helped; it does not label a biomechanical cause. An event links to a set only when the selected exercise matches the active workout exercise. Feedback describes a prior cue's outcome only when both events belong to the same session and set.

## Coach memory

A view of real, set-linked workout and form-check history relevant to the current exercise, equipment/setup context, target and felt region. It retains the action family, mental model, exact cue, outcome and provenance; unknown or incompatible context does not steer a later workout.

## Pain report

A report of pain, injury, or unsafe discomfort. It ends the active set and routes the user to the available gym trainer; it is not treated as a form concern.

## Coaching cue

A short spoken instruction intended to change one actionable aspect of setup, motion, tempo, or attention.

## Cue chain

The three layers the coach reasons through, in order, before speaking. **Movement** (layer 1) is what to do and where the work should come from; it is fixed per coaching action, comes from the reviewed source, and is never spoken. **Focus** (layer 2) is the mental model that makes the movement happen, such as "lead with your elbows"; it is chosen from a few reviewed variants per action. **Analogy** (layer 3) is an everyday action to copy, such as "like hugging a big barrel"; the model writes it, and it is what personalizes. The spoken cue is focus followed by analogy. Coaching is voice-first: the chain shapes what is heard, not a picture shown mid-set.

## Coaching action

The single adjustment a cue asks the user to try. Different wording can express the same action; a reported failure belongs to the action tried as well as the words heard. Because layers 1 and 2 rarely change, one still-off outcome allows the same action again with a new analogy; a second still-off suppresses the action family however it is rephrased.

## Coaching opportunity

A natural point in a workout when the coach may offer one useful action or remain silent, using the current set and relevant user history. Silence is an intentional decision when a cue would add little value.

## Grounded coaching decision

One validated result for the active exercise, set phase, user report and relevant prior outcomes: a content-backed cue, a bounded direct answer, one clarification, intentional silence, or a pain stop. Exercise-specific actions and visual directives carry content-pack and evidence provenance. An exercise without a compatible content pack may receive a bounded answer or clarification, but never an invented joint or muscle-emphasis mapping.

## Mental cue

An imagery-based coaching phrase that helps the user understand a movement without anatomical jargon. In a cue chain this is the analogy (layer 3). An analogy that felt right for the same report is replayed from coach memory without a new model call; one that stayed off is never reused.

## Visual coaching directive

A bounded description of a joint adjustment and predicted qualitative muscle-emphasis overlay shown alongside a coaching cue. It is available only when the exercise has a compatible versioned content pack. It is illustrative, not sensed pressure, a diagnosis, or proof that the pose is correct.

## Movement content pack

A versioned exercise lesson contract containing equipment and setup scope, viewpoint, phase landmarks, editable joints, drag bounds, supported qualitative-emphasis mappings, action families, their compatible visual directives, evidence and reuse rights. Every unmodeled pose or exercise combination resolves to an explicit unknown state.

## Illustrated emphasis

A content-backed, qualitative muscle-region overlay for a supported reference pose. It is distinct from the region a user reports feeling and from a pain report; it is not a sensor reading or a prediction that the user must feel pressure there.

## Movement storyboard

A small set of illustrative exercise positions that a user can scrub by touch. It shows movement direction, not measured joint angles, pressure, a detected fault, or an approved setup correction.

## Exercise lesson

The pictorial explanation opened for one canonical exercise. It keeps the same exercise identity, equipment requirement, movement visual, and explicit session-start action together. A missing lesson is shown as missing rather than substituted with another exercise.

## Grounded guidance asset

A versioned movement fact, action family, pose constraint, joint overlay, or qualitative-emphasis mapping with sources, reuse rights, supported combinations and explicit unknown states. User feedback ranks supported cues for that user; it does not validate an unsupported anatomical claim. Draft or generated SVG guidance is not presented as measured form assessment.

## Chest check-in

The question "Did you feel it in your chest?", asked when a seated-pec-fly set ends. Yes makes the cue in play the helpful cue, and later sets open with it word for word. No records it as still off: the first time keeps the action with a new analogy, and the second changes the action. Skip closes the check-in without an outcome.

## Cached cue

A deterministic, pre-generated audio instruction that can begin without network or model inference.

## Live coaching turn

One brief workout request and the single context-aware cue or safe session action it yields.

## Coaching service

A stateless network boundary that keeps model-provider credentials off the phone, validates coaching requests and responses, and returns one live coaching result. Workout history remains local unless a request explicitly includes a relevant excerpt.

## Proactive coaching opportunity

A meaningful change in workout state or relevant prior feedback at which the coach decides whether one unsolicited cue would help. Silence is a valid decision; a prior cue without new feedback does not create another opportunity.

## Verified slice

The smallest end-to-end Android experience that proves local persistence, cadence, real voice input/output, music ducking, and validated coaching responses on the target phone.

## Coach brain

The deterministic decision-maker behind every coach turn. It combines exercise knowledge packs with the user's coach memory to choose what to say, without a model call. A language model is consulted only for open questions or speech the brain cannot parse confidently.

## Likely fault

A technique cause that a knowledge pack links to where the user feels an exercise, such as "opening too far back" for a pec fly felt in the shoulder. Faults are ranked by the pack's base likelihood and the user's own history. A fault is a possibility to check, not a diagnosis.

## Probe

One yes/no question that checks a likely fault mid-set. "Yes" confirms the fault and earns its fix; "no" rules it out for that report and moves to the next fault. A fault the user confirmed before is fixed directly, without asking again.

## Feel check

The question after a set about whether the user felt the exercise in its target muscle. The answer marks the set on target or off and decides whether the fix just tried is remembered as helpful.

## Session briefing

What the coach says when a workout day starts: where the last session of that day went off, the fix to open with, and a lighter first set.

## Session plan

The sets, rep range and weight proposed for each exercise next time, derived from the last loads. An off-target set lowers the weight or adds a light activation set; clean sets at the top of the rep range add one machine step.

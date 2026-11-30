# SpotterAI demo video: script (3:00)

Linear: SPT-41 (parent SPT-36). Submission due 2026-12-02.

**Legend**
- **N** = narrator (you).
- **U** = what you say to the phone.
- **A** = what the app says.
  - **[EXACT]** means the line is a fixed string in the code or the product brief. Check it against the real build.
  - **[GENERATED]** means the coach model writes it, so real wording will differ. Replace it here and in `captions.srt` with what the app actually says.
  - **[SFX]** is a sound, not speech.
- Times are targets at about 150 words per minute. Retime the captions after your edit.
- Make no claims about accuracy or speed. Don't say "instant" or "accurate", and quote no milliseconds.

**Placeholders to fill before recording:** `[WEB_APP_URL]`, `[APK_URL]`, `[REPO_URL]`.

**Check against the build.** The cue lines below follow the product brief. The code strings differ in places:
- Opening cue at set start: the web code currently says "Move with control. You can end the set at any time."
- Pain stop: the web code currently says "Stop this set and speak with the on-site trainer." The brief says "Put the weight down and check with the trainer on the floor." Use whichever the build says.
- "Yes" reply: "Got it. I will remember that cue for a matching set." (web build).
- "Did you feel it in your chest?" was not found in the code I read. Confirm it exists in the build.

---

## 0:00-0:20: The problem

| Time | Who | Line |
|---|---|---|
| 0:00 | N | You're a beginner in an Indian gym. No trainer. Just a machine, and a guess. |
| 0:06 | N | You feel it in your shoulder, not your chest, and you can't tell why. And with sweaty hands, typing is no help. |
| 0:15 | N | So talk to it. This is SpotterAI. |

## 0:20-2:00: The live loop (seated pec fly)

| Time | Who | Line |
|---|---|---|
| 0:20 | N | Seated pec fly. I tap, and talk. |
| 0:23 | U | "Start set." |
| 0:25 | A [EXACT, verify] | "Move with control. You can end the set at any time." |
| 0:30 | N | Mid-set, my shoulder is doing the work. |
| 0:34 | U | "I feel it in my shoulder, not chest." |
| 0:37 | A [SFX] | Short tick. |
| 0:38 | A [GENERATED] | "Guide both handles through the same smooth arc, like closing two big doors." |
| 0:44 | N | That tick means it heard me. Then one cue: where to feel it, one thing to focus on, and a picture to hold. Hinglish works too. |
| 0:55 | U | "Done." |
| 0:57 | A [EXACT, verify] | "Did you feel it in your chest?" |
| 1:01 | U | "No." |
| 1:03 | A [GENERATED, placeholder] | "Picture hugging a big tree. Keep your elbows softly bent, and bring the handles together in front of your chest." |
| 1:12 | N | No repeat. New picture, new action. |
| 1:18 | N | A few reps. I feel it. |
| 1:21 | U | "Yes." |
| 1:23 | A [EXACT, verify] | "Got it. I will remember that cue for a matching set." |
| 1:28 | N | Saved on this phone. No account. Next set. |
| 1:32 | U | "Start set." |
| 1:34 | A [GENERATED: the saved cue, word for word] | Same text as the 1:03 line. |
| 1:43 | N | Same words that worked. |
| 1:46 | N | Now, something hurts. |
| 1:50 | U | "Dard ho raha hai." (or "pain") |
| 1:52 | A [EXACT, verify] | "Put the weight down and check with the trainer on the floor." |
| 1:57 | N | It stops. No diagnosis. |

Notes:
- The 1:03 and 1:34 lines must be the same text. Copy the real 1:03 output into both the script and the captions.
- If the app needs a second "Done" before "Yes", say it and trim the gap in the edit.
- If the real No reply is two spoken parts (analogy, then action), caption both.

## 2:00-2:40: How it works

Show the app, then a plain slide: Tap to talk, Coach (server proxy), Three-layer cue, Local memory. No latency or accuracy numbers.

| Time | Who | Line |
|---|---|---|
| 2:00 | N | Here's what's under the hood. The mic opens only when I tap. |
| 2:06 | N | Each cue is a three-layer chain. Movement stays internal. Only the focus and the analogy are spoken, so it stays short. |
| 2:16 | N | The coach is a fast language model behind a server proxy, so no provider keys ship in the app. |
| 2:25 | N | Each reply is checked against a shared schema before it's spoken. |
| 2:31 | N | And your workout memory stays on this phone. |

## 2:40-3:00: What's next and links

| Time | Who | Line |
|---|---|---|
| 2:40 | N | What's next: more exercises, iPhone after Android, and earbud control, which we're still researching. |
| 2:49 | N | Try it: web app, APK and code, all linked below. SpotterAI. Say what you feel, and lift better. |

On-screen text from 2:49: `[WEB_APP_URL]` · `[APK_URL]` · `[REPO_URL]`

About 330 spoken words including app lines, so it fits 3:00 with pauses. If a take runs long, cut the 0:44 line first.

---

## Shot list

| # | Time | Shot | Source |
|---|---|---|---|
| 1 | 0:00-0:20 | Gym floor, machines, an empty seat. Narrator over it. No strangers' faces. | Phone camera, steady |
| 2 | 0:20-0:30 | App home, tap mic, say "start set". Cue text appears. | Screen recording |
| 3 | 0:30-0:45 | Shoulder line, tick, cue card shows the spoken cue. | Screen recording |
| 4 | 0:30-0:45 | Cutaway: you at the seated pec fly, hands on handles, phone propped in view. | Second phone or tripod |
| 5 | 0:55-1:15 | "Done", question, "No", new cue. Status text visible. | Screen recording |
| 6 | 1:18-1:30 | Cutaway of reps, then "Yes" and the memory confirmation. | Camera + screen |
| 7 | 1:32-1:46 | Next set opens with the saved cue. Hold on the cue card; quick flash back to the earlier cue so viewers can compare. | Screen recording |
| 8 | 1:46-2:00 | Say "dard ho raha hai". Set stops. Hold on the stop message. | Screen recording |
| 9 | 2:00-2:40 | App screen, then the plain slide described above. | Screen + slide |
| 10 | 2:40-3:00 | End card: SpotterAI plus the three links. | Slide |

## Recording checklist

**Before**
- [ ] Final build installed on the CMF Phone 1. Note the build SHA and web app URL.
- [ ] Fill in `[WEB_APP_URL]`, `[APK_URL]`, `[REPO_URL]` here and on the end card.
- [ ] Clear the app's saved memory so the first run starts clean. Do a dry run to confirm the saved cue repeats on the next set.
- [ ] Network on and the coach proxy reachable.
- [ ] Battery above 50%, free storage, screen timeout long, auto-brightness off.
- [ ] Microphone permission granted.

**Phone settings**
- [ ] Do Not Disturb on. No pings, banners or calls.
- [ ] Media volume about 70%: loud enough to capture, not clipping. Record a test clip and listen.
- [ ] Close background apps.

**Recorder**
- [ ] Use the Android screen recorder (Quick Settings, Screen record). Choose **Device audio** (internal audio) so the app's voice is captured.
- [ ] Choose "Device audio and microphone" only if you want your voice on the same file. If it can't capture internal audio while the mic is open, record your voice separately and sync it in the edit.
- [ ] Record in portrait. Show touches if offered.

**Takes**
- [ ] **Quiet take:** quiet room or gym corner. Run the whole loop start to end.
- [ ] **Gym-noise take:** at the machine with normal gym background. Same loop. Use it only if what the app heard matches what you said.
- [ ] **Backup typed-input take:** if speech fails or mishears, type the same lines into the app's text input or manual controls and record that. Don't present typed input as speech.
- [ ] Record the pain stop in its own take.
- [ ] Record the narration separately in a quiet room, reading from this script.

**After**
- [ ] Replace every [GENERATED] line here and in `captions.srt` with what the app said. Retime the captions to your cut.
- [ ] Check every [EXACT] line against the build.
- [ ] Watch the full cut for banned claims: no accuracy or speed numbers.
- [ ] Total length under 3:00. Export 1080p.

# SpotterAI demo video: script (3:00)

Linear: SPT-41 and SPT-48 (parent SPT-42). Submission due 2026-12-02. Rewritten on 2026-11-30 for the coach-brain build at `/`.

**Legend**
- **N** = narrator (you, voice-over).
- **U** = what you say to the phone.
- **A** = what the app says. Every **A** line is the exact output of the brain for this script (traced on 2026-11-30 with demo history loaded). If you say something different, the app's answer may differ; the captions must follow what it actually says.
- **[SCREEN]** = what the screen recording should show.
- Times are targets at about 150 words per minute. Retime the captions after your edit.
- Make no claims about accuracy. You may say "no waiting for an AI to think", but quote no numbers unless you measured them on the phone.

**Links:** web app https://spotterai-1068305280706.asia-south1.run.app · APK https://github.com/tejash-wa/SpotterAI-public/releases/tag/v0.1.0 · repo https://github.com/tejash-wa/SpotterAI-public

---

## 0:00–0:15 · The problem

| Time | Who | Line |
|---|---|---|
| 0:00 | N | You're new to the gym. No trainer. You do the pec fly, and you feel it in your shoulder, not your chest. |
| 0:08 | N | You don't know why, and mid-set you can't type. SpotterAI is a coach you talk to. |

[SCREEN] Gym shot: you on the pec deck with earbuds in, or the app's first screen.

## 0:15–0:35 · Pick the exercise by touch

| Time | Who | Line |
|---|---|---|
| 0:15 | N | It opens on your body. Chest, then middle chest, then the pec fly. |
| 0:22 | N | Here's where you should feel it. And here's what happens when your shoulders roll forward: the work slides into the shoulder. |

[SCREEN] Tap **Chest** → **Middle chest** → **Seated pec fly**. Let the arms move once. Tap **Shoulders roll forward** and hold for two seconds on the red glow, then turn it off.

## 0:35–0:55 · It remembers last time

| Time | Who | Line |
|---|---|---|
| 0:35 | N | I start chest day. It already knows how my last one went. |
| 0:39 | A | "Last chest day, you felt the seated pec fly in the back of the shoulder. Open with this fix from the first rep. Keep your shoulder blades pinned to the pad and stop when your hands meet. Like closing two big doors without leaning in. Go lighter on the first set: 25 kilos." |

[SCREEN] Before recording, tap **Load demo history** (cut it out). Tap **Start chest day**.

## 0:55–1:40 · Mid-set, it asks before it fixes

| Time | Who | Line |
|---|---|---|
| 0:55 | U | Tap **Start set**. |
| 0:56 | A | "Set started. Tap me if anything feels off." |
| 1:00 | N | Mid-set, I tap and just say it. |
| 1:03 | U | "Chest mein nahi, shoulder mein lag raha hai." |
| 1:06 | A | "Do your shoulders lift off the pad when the handles meet?" |
| 1:09 | U | "No." |
| 1:10 | A | "On the way back, do your elbows go behind your body?" |
| 1:13 | U | "Haan." |
| 1:14 | A | "Open only until your elbows line up with your shoulders. Like opening your arms for a hug, not for a stretch." |
| 1:21 | N | Like a spotter, it asks, narrows down the cause, and gives one fix I can use on the next rep. |
| 1:27 | U | "Done, 30 kilo, 10 reps." |
| 1:30 | A | "Did you feel it in your middle chest?" |
| 1:32 | U | "Haan, chest mein." |
| 1:34 | A | "Got it." |
| 1:35 | N | Now it knows which fix works for me. |

[SCREEN] Talk button, the transcript under **You**, the cue under **Coach**. The mic reopens by itself after each question, so you only tap once.

## 1:40–1:52 · Pain stops everything

| Time | Who | Line |
|---|---|---|
| 1:40 | U | Tap **Start set**, then tap Talk: "Dard ho raha hai." |
| 1:44 | A | "Stop the set. Put the weight down and check with the trainer on the floor." |
| 1:49 | N | Pain always stops the set. It never diagnoses. |

## 1:52–2:15 · It plans the next session

| Time | Who | Line |
|---|---|---|
| 1:52 | U | Tap **End workout**. |
| 1:53 | A | "Here's your plan for next time. Seated pec fly: 3 sets of 10 to 12 reps at 30 kilos." |
| 1:59 | N | And next chest day, it opens with what worked. |
| 2:02 | U | Tap **Start chest day**. |
| 2:03 | A | "This fix worked for you last time. Open only until your elbows line up with your shoulders. Like opening your arms for a hug, not for a stretch." |

[SCREEN] The plan card, then the new briefing.

## 2:15–2:45 · How it works

| Time | Who | Line |
|---|---|---|
| 2:15 | N | Under the hood, the coach isn't a chatbot guessing every turn. It's a small brain: what each exercise should feel like, what usually goes wrong, and how to check. |
| 2:25 | N | It combines that with your own history, so it answers right away, and every line is pre-recorded in a natural Indian voice. |
| 2:33 | N | A language model only steps in for open questions, like "the machine's taken, what else?" Any model can plug in. The coaching, the memory and the safety rules stay ours. |

[SCREEN] Optional: the architecture diagram from the README, or the `?debug` latency panel if your phone numbers are good.

## 2:45–3:00 · Close

| Time | Who | Line |
|---|---|---|
| 2:45 | N | Today it's chest, back pulls and a few machines. Next: more exercises, earbud taps over your music, and a trainer reviewing every cue. |
| 2:54 | N | SpotterAI. Tap, say it, get one fix. Try it on the web or the APK. |

[SCREEN] End card with the web URL, APK and repo links.

---

## Shot list

1. **Gym or room shot (0:00–0:15):** you on a pec deck (or any chair, miming the fly), earbuds in, phone on the seat.
2. **Phone screen recording (0:15–2:15):** one continuous take is easiest. Use Android's screen recorder with **Media and microphone** so both your voice and the app's voice are captured.
3. **Architecture (2:15–2:45):** README diagram, or a slow scroll of the body figure.
4. **End card (2:45–3:00):** three links on a cream background.

## Recording checklist

- [ ] Open `https://spotterai-1068305280706.asia-south1.run.app/` in Chrome (or the APK) on the CMF Phone 1. Allow the mic once before you start.
- [ ] Tap **Load demo history** before the take, so the briefing mentions last time. Do it again before each retake.
- [ ] Turn on Do Not Disturb. Media volume at about 70%.
- [ ] Record a quiet take first. Then, if you can, a take in the gym or with music in the background.
- [ ] Speak each **U** line clearly, then pause. If it mishears, it says "Didn't catch that, say it again"; repeat yourself, then cut the miss in editing.
- [ ] Don't play Spotify during the take: earbud taps go to the music app while it's playing.
- [ ] Keep each take under four minutes so you can trim to 3:00.
- [ ] Update `captions.srt` to the final timing, and check every **A** caption against what the app actually said.

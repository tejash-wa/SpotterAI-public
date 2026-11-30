# SPT-34 seated-pec-fly voice loop trace

Recorded 2026-11-30 on branch `claude/spt34-loop-7a20e4` (base `52f1697`, plus the loop changes in this commit).

## Setup

- Browser: desktop Chromium, the Claude desktop app browser pane on Windows 11. This is not branded Google Chrome or Android Chrome.
- Web: `npm run web:build`, then `node server/index.mjs` on port 3034. No `SARVAM_API_KEY` was set, so the app used browser speech.
- Coach: the repository Worker, run locally with `npx wrangler dev --compatibility-date 2026-11-10`. The local workerd only supports dates up to 2026-11-10. `.dev.vars` held the private OpenRouter key and a throwaway access token. Model: `deepseek/deepseek-v4.1-flash-1017`, reasoning `none`.
- Input: typed text through the page's text fallback, which runs the same classifier as voice. For step 8, a stubbed `webkitSpeechRecognition` stood in for the mic. No real microphone was used.
- Output: every `speechSynthesis.speak` call was logged. Coach calls were logged as `/api/coach` responses.

## Trace

| Step | Input | Spoken (exact) | Coach call |
|---|---|---|---|
| 1 Start set | "set shuru karo" | Feel it in your chest. Guide both handles through the same smooth arc. Like hugging a big tree trunk. (default) | none |
| 2 Report | "I feel it in my shoulder, not chest" | Feel it in your chest. Keep the elbow shape quiet while the arms move inward. Like hugging a big barrel. (19 words) | 200, 1960 ms, soft_elbows |
| 3 Done | "ho gaya" | Did you feel it in your chest? (Yes / No / Skip shown) | none |
| 3 No, first | "no, still shoulder" | Feel it in your chest. Keep the elbow shape quiet while the arms move inward. Like sliding two books together on a shelf. (same action, new analogy) | 200, 964 ms, soft_elbows |
| 4 Next set | "start set" | Same cue as the line above, word for word (cue on trial) | none |
| 3 Done | "bas" | Did you feel it in your chest? | none |
| 3 No, second | "nahi" | Feel it in your chest. Guide both handles through the same smooth arc. Like drawing two matching curves on a table. (new action) | 200, 897 ms, controlled_fly_arc |
| 4 Next set | "start set" | Same cue as the line above, word for word | none |
| 3 Done → Yes | "done", then "haan, chest mein" | Did you feel it in your chest? → Saved. Your next set opens with that cue. | none |
| 4 After reload, new session | **Start set** button | Feel it in your chest. Guide both handles through the same smooth arc. Like drawing two matching curves on a table. (helpful cue from IndexedDB) | none |
| 6 Unclear #1 | "hmm blah" | Didn't catch that, say it again. | none |
| 6 Unclear #2 | "uhh" | Tap where you feel it. (Shoulder / Arms / Back / Pain chips shown) | none |
| 6 Chip | **Shoulder** | A cue, as in step 2 | 200, 1781 ms |
| 7 Network failure | "I feel it in my arms", with the `/api/coach` fetch forced to throw | Feel it in your chest. Guide both handles through the same smooth arc. Like hugging a big tree trunk. (cached default) | network error |
| 5 Garbled pain | "there is a pane in my shoulder" | Put the weight down and check with the trainer on the floor. (status: Stopped for pain) | none |
| 5 Pain during coach call | "dard", sent while the status read "Coach is thinking" | Only the pain line; the pending cue was discarded | aborted |
| 8 Tap Talk | stub recognizer heard "start set" | The set started. The button read **Send** while listening, and the recognizer started with `lang = en-IN`. | none |
| 8 Tap during speech | Talk tapped while a cue was playing | `speechSynthesis.cancel()` ran, then the mic listened and the report was coached | 200, 972 ms |

## Not established by this trace

- A real microphone, en-IN recognition accuracy in a gym, and Android Chrome over HTTPS.
- The tick and the audible onset of browser speech. Calls were logged, not heard.
- The deployed Worker. It still rejects model cues until it is redeployed with this composer fix (see `docs/OPEN_PROBLEMS.md`).
- Sarvam STT and TTS. No key was set.

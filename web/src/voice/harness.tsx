// Voice harness (SPT-47). Dev only: `npm run web:dev`, then open
// http://localhost:3000/src/voice/harness.html
//
// Use it to hear every clip, drive the loop by typing instead of speaking, and run
// the transcript → first-audio benchmark for a pre-rendered line. The benchmark
// result is also exposed as `window.__voiceBench` for scripted checks.
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';

import { brainLines } from '../../../src/brain/index.ts';
import { createBrowserVoiceCoach } from './createVoiceCoach.ts';
import { summarize, type LatencySummary } from './latency.ts';
import { VoiceDock } from './VoiceDock.tsx';

const { coach, audio, ready } = createBrowserVoiceCoach();
const benchLine = 'doing pec fly, feeling it in my shoulder';
const samples = [benchLine, 'it hurts', 'start set', 'what weight should I use next?'];

interface BenchResult {
  readonly runs: number;
  /** Final transcript → clip `start()` call. */
  readonly transcriptToAudio: LatencySummary;
  readonly allClips: boolean;
  /** AudioContext base + output latency: the browser's estimate of start() → sound at the speaker. */
  readonly outputLatencyMs: number | null;
  /** transcriptToAudio p50/p90 plus outputLatencyMs. */
  readonly audibleP50Ms: number | null;
  readonly audibleP90Ms: number | null;
}
declare global { interface Window { __voiceBench?: BenchResult; __voiceCoach?: typeof coach } }
window.__voiceCoach = coach;

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Plays the same pre-rendered reply N times, cutting each one off after its first audio. */
async function benchmark(runs = 20): Promise<BenchResult> {
  const timings: number[] = [];
  let allClips = true;
  for (let run = 0; run < runs; run += 1) {
    const before = coach.getSnapshot().latency.transcriptToAudio.count;
    void coach.hear(benchLine);
    await wait(120);
    const snap = coach.getSnapshot();
    if (snap.latency.transcriptToAudio.count > before && snap.latency.transcriptToAudio.last !== null) timings.push(snap.latency.transcriptToAudio.last);
    if (snap.lastSource !== 'clip') allClips = false;
  }
  coach.interrupt();
  const summary = summarize(timings);
  const output = audio.outputLatencyMs;
  const audible = (value: number | null) => (value === null || output === null ? null : Math.round((value + output) * 10) / 10);
  return { runs, transcriptToAudio: summary, allClips, outputLatencyMs: output, audibleP50Ms: audible(summary.p50), audibleP90Ms: audible(summary.p90) };
}

function Harness() {
  const [clipInfo, setClipInfo] = useState('loading clips…');
  const [typed, setTyped] = useState('');
  const [bench, setBench] = useState<BenchResult | null>(null);
  useEffect(() => {
    void ready.then(({ voice, clips, failed }) => setClipInfo(`${clips} clips${failed ? `, ${failed} failed` : ''} · ${voice ?? 'no manifest'}`));
  }, []);
  return (
    <main>
      <h1>Voice harness</h1>
      <VoiceDock coach={coach} clipInfo={clipInfo} />
      <section className="panel">
        <h2>Say it by typing</h2>
        <form onSubmit={(event) => { event.preventDefault(); if (typed.trim()) void coach.hear(typed); }}>
          <input value={typed} onChange={(event) => setTyped(event.target.value)} placeholder="doing pec fly, feeling it in my shoulder" aria-label="Transcript" />
          <button className="primary" type="submit">Hear</button>
        </form>
        <div className="chips">
          {samples.map((sample) => <button key={sample} type="button" onClick={() => void coach.hear(sample)}>{sample}</button>)}
          <button type="button" onClick={() => void coach.send({ type: 'end_set' })}>end set</button>
          <button type="button" onClick={() => void coach.endSession()}>end session</button>
        </div>
      </section>
      <section className="panel">
        <h2>Benchmark</h2>
        <p style={{ margin: 0, fontSize: 13 }}>20 turns of “{benchLine}” → pre-rendered cue. Measures final transcript → clip start.</p>
        <button className="primary" type="button" id="run-bench" onClick={() => {
          void benchmark().then((result) => { window.__voiceBench = result; setBench(result); });
        }}>Run benchmark</button>
        {bench && <pre id="bench-result">{JSON.stringify(bench, null, 2)}</pre>}
      </section>
      <section className="panel">
        <h2>Fixed lines</h2>
        <div className="chips">
          {Object.values(brainLines).map((line) => (
            <button key={line} type="button" title={audio.hasClip(line) ? 'pre-rendered' : 'synthesis'} onClick={() => { audio.unlock(); void audio.play(line, { dynamic: false, onStart: () => undefined }); }}>
              {line}
            </button>
          ))}
        </div>
      </section>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<Harness />);

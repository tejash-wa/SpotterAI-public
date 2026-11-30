// <VoiceDock> (SPT-47): one big Talk button, a status pill, what was heard, what the
// coach said, and a debug panel with latency percentiles.
import { useSyncExternalStore } from 'react';

import type { LatencySummary } from './latency.ts';
import type { VoiceCoach, VoiceStatus } from './VoiceCoach.ts';
import './voiceDock.css';

const statusLabel: Record<VoiceStatus, string> = {
  idle: 'Ready', listening: 'Listening', thinking: 'Thinking', speaking: 'Speaking', offline: 'Offline',
};
const buttonLabel: Record<VoiceStatus, string> = {
  idle: 'Talk', listening: 'Done', thinking: 'Talk', speaking: 'Talk', offline: 'Retry',
};

function ms(value: number | null): string {
  if (value === null) return '–';
  return value < 10 ? `${value.toFixed(1)} ms` : `${Math.round(value)} ms`;
}

function LatencyRow({ label, summary }: { label: string; summary: LatencySummary }) {
  return (
    <tr>
      <th scope="row">{label}</th>
      <td>{ms(summary.p50)}</td><td>{ms(summary.p90)}</td><td>{ms(summary.last)}</td><td>{summary.count}</td>
    </tr>
  );
}

export interface VoiceDockProps {
  readonly coach: VoiceCoach;
  /** Shown in the debug panel: the clip voice and how many clips decoded. */
  readonly clipInfo?: string;
  readonly showDebug?: boolean;
}

export function VoiceDock({ coach, clipInfo, showDebug = true }: VoiceDockProps) {
  const snap = useSyncExternalStore(coach.subscribe, coach.getSnapshot);
  const heard = snap.status === 'listening' ? snap.interim : snap.transcript;
  return (
    <section className={`voice-dock voice-dock--${snap.status}`} aria-label="Voice coach">
      <div className="voice-dock__row">
        <span className="voice-dock__pill" role="status" aria-live="polite">
          <span className="voice-dock__dot" aria-hidden="true" />{statusLabel[snap.status]}
        </span>
        {snap.sessionActive && <span className="voice-dock__session">Earbud tap works while this session is on</span>}
      </div>
      <button type="button" className="voice-dock__talk" onClick={() => coach.tap()} aria-label={`${buttonLabel[snap.status]}: tap to talk to the coach`}>
        <span className="voice-dock__mic" aria-hidden="true">●</span>
        {buttonLabel[snap.status]}
      </button>
      <dl className="voice-dock__lines">
        <div><dt>You</dt><dd data-testid="transcript">{heard || <span className="voice-dock__muted">Tap and say what you feel</span>}</dd></div>
        <div><dt>Coach</dt><dd data-testid="last-cue">{snap.lastCue ?? <span className="voice-dock__muted">–</span>}</dd></div>
      </dl>
      {snap.error && <p className="voice-dock__error" role="alert">{snap.error}</p>}
      {showDebug && (
        <details className="voice-dock__debug" open>
          <summary>Latency</summary>
          <table>
            <thead><tr><th /><th>p50</th><th>p90</th><th>last</th><th>n</th></tr></thead>
            <tbody>
              <LatencyRow label="Speech end → first audio" summary={snap.latency.speechEndToAudio} />
              <LatencyRow label="Transcript → first audio" summary={snap.latency.transcriptToAudio} />
            </tbody>
          </table>
          <p>
            Last action <code>{snap.lastAction ?? '–'}</code> · source <code>{snap.lastSource ?? '–'}</code> · phase <code>{snap.coach.phase}</code>
            {clipInfo ? <> · {clipInfo}</> : null}
          </p>
        </details>
      )}
    </section>
  );
}

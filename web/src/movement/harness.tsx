import { useState } from 'react';
import { createRoot } from 'react-dom/client';

import { exercisePacks } from '../../../src/brain/index.ts';
import { movementFaults } from './glow.ts';
import { MovementView } from './MovementView.tsx';

// Standalone harness for the movement view (SPT-46).
// Run `npm run web:dev`, then open http://localhost:3000/src/movement/harness.html
// Query params: ?exercise=<pack id>&fault=<fault id> pre-select the view.

const params = new URLSearchParams(window.location.search);

function Harness() {
  const [exerciseId, setExerciseId] = useState(params.get('exercise') ?? 'seated-pec-fly');
  const [faultId, setFaultId] = useState(params.get('fault') ?? '');
  const pack = exercisePacks.find((candidate) => candidate.id === exerciseId);
  const faults = pack ? movementFaults(pack) : [];
  return (
    <main style={{ fontFamily: 'DM Sans, system-ui, sans-serif', color: '#38271d', padding: 16, maxWidth: 560, margin: '0 auto' }}>
      <h1 style={{ fontFamily: 'Outfit, system-ui, sans-serif', fontSize: 22, margin: '0 0 12px' }}>Movement harness</h1>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
        <label>
          Exercise{' '}
          <select value={exerciseId} onChange={(event) => { setExerciseId(event.currentTarget.value); setFaultId(''); }}>
            {exercisePacks.map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name}{candidate.movementSvg ? '' : ' (no SVG)'}</option>)}
            <option value="unknown-exercise">Unknown id (renders nothing)</option>
          </select>
        </label>
        <label>
          highlightFaultId{' '}
          <select value={faultId} onChange={(event) => setFaultId(event.currentTarget.value)}>
            <option value="">none</option>
            {faults.map((fault) => <option key={fault.id} value={fault.id}>{fault.id}</option>)}
          </select>
        </label>
      </div>
      <MovementView exerciseId={exerciseId} highlightFaultId={faultId || undefined} />
      {(!pack || pack.movementSvg === null) && <p style={{ color: '#6e5848' }}>MovementView rendered nothing for this exercise.</p>}
    </main>
  );
}

document.body.style.margin = '0';
document.body.style.background = '#f8f1e5';
createRoot(document.getElementById('root')!).render(<Harness />);

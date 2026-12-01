import { useState } from 'react';
import { createRoot } from 'react-dom/client';

import { movementFaults } from '../glow.ts';
import { lowerFixtures } from './fixtures.ts';
import { lowerMovements } from './index.ts';
import { lowerSvgIds, type LowerSvgId } from './rig.ts';

// Standalone harness for the lower-body movement views (SPT-52), on fixture packs.
// Run `npm run web:dev`, then open http://localhost:3000/src/movement/lower/harness.html
// Query params: ?svg=<leg_press|leg_extension|leg_curl|squat|hip_thrust>&fault=<fault id>

const params = new URLSearchParams(window.location.search);
const initialSvg = lowerSvgIds.find((id) => id === params.get('svg')) ?? 'squat';

function Harness() {
  const [svg, setSvg] = useState<LowerSvgId>(initialSvg);
  const [faultId, setFaultId] = useState(params.get('fault') ?? '');
  const pack = lowerFixtures[svg];
  const View = lowerMovements[svg]!;
  return (
    <main style={{ fontFamily: 'DM Sans, system-ui, sans-serif', color: '#38271d', padding: 16, maxWidth: 560, margin: '0 auto' }}>
      <h1 style={{ fontFamily: 'Outfit, system-ui, sans-serif', fontSize: 22, margin: '0 0 12px' }}>Lower-body movement harness</h1>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
        <label>
          SVG{' '}
          <select value={svg} onChange={(event) => { setSvg(event.currentTarget.value as LowerSvgId); setFaultId(''); }}>
            {lowerSvgIds.map((id) => <option key={id} value={id}>{id}</option>)}
          </select>
        </label>
        <label>
          highlightFaultId{' '}
          <select value={faultId} onChange={(event) => setFaultId(event.currentTarget.value)}>
            <option value="">none</option>
            {movementFaults(pack).map((fault) => <option key={fault.id} value={fault.id}>{fault.id}</option>)}
          </select>
        </label>
      </div>
      <View key={svg} pack={pack} highlightFaultId={faultId || undefined} />
    </main>
  );
}

document.body.style.margin = '0';
document.body.style.background = '#f8f1e5';
createRoot(document.getElementById('root')!).render(<Harness />);

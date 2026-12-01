import { useState } from 'react';
import { createRoot } from 'react-dom/client';

import { exercisePacks } from '../../../../src/brain/index.ts';
import { movementFaults } from '../glow.ts';
import { upperSvgIds, type UpperSvgId } from './exercises.ts';
import { upperFixtures } from './fixtures.ts';
import { upperMovements } from './index.ts';

// Standalone harness for the upper-body movement views (SPT-51).
// Run `npm run web:dev`, then open http://localhost:3000/src/movement/upper/harness.html
// Query params: ?svg=<movement svg id>&fault=<fault id> pre-select the view.
// Uses the real pack for an SVG when one exists, otherwise the fixture pack.

const params = new URLSearchParams(window.location.search);
const initialSvg = (upperSvgIds as readonly string[]).includes(params.get('svg') ?? '') ? (params.get('svg') as UpperSvgId) : 'lat_pulldown';

const packFor = (svg: UpperSvgId) => exercisePacks.find((pack) => pack.movementSvg === svg) ?? upperFixtures[svg];

function Harness() {
  const [svg, setSvg] = useState<UpperSvgId>(initialSvg);
  const [faultId, setFaultId] = useState(params.get('fault') ?? '');
  const pack = packFor(svg);
  const Figure = upperMovements[svg];
  return (
    <main style={{ fontFamily: 'DM Sans, system-ui, sans-serif', color: '#38271d', padding: 16, maxWidth: 560, margin: '0 auto' }}>
      <h1 style={{ fontFamily: 'Outfit, system-ui, sans-serif', fontSize: 22, margin: '0 0 12px' }}>Upper-body movement harness</h1>
      <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 16 }}>
        <label>
          Exercise{' '}
          <select value={svg} onChange={(event) => { setSvg(event.currentTarget.value as UpperSvgId); setFaultId(''); }}>
            {upperSvgIds.map((id) => <option key={id} value={id}>{id}</option>)}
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
      <p style={{ fontSize: 13, color: '#6e5848', margin: '0 0 12px' }}>
        Pack: {pack.name} ({pack.id.startsWith('fixture-') ? 'fixture' : 'real pack'})
      </p>
      {Figure && <Figure key={svg} pack={pack} highlightFaultId={faultId || undefined} />}
    </main>
  );
}

document.body.style.margin = '0';
document.body.style.background = '#f8f1e5';
createRoot(document.getElementById('root')!).render(<Harness />);

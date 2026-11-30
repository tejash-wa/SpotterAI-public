import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { AnatomyHome } from './AnatomyHome';
import './anatomy.css';

// Dev-only harness (SPT-45): `npm run web:dev`, then open /anatomy.html.
// Speech uses the browser voice directly; the real app passes its voice layer instead.
function Harness() {
  const [log, setLog] = useState<string[]>([]);
  const note = (line: string) => setLog((lines) => [line, ...lines].slice(0, 4));
  return (
    <>
      <AnatomyHome
        onSpeak={(text) => {
          note(`speak: ${text}`);
          if ('speechSynthesis' in window) {
            window.speechSynthesis.cancel();
            window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
          }
        }}
        onStartSession={(area) => note(`start session: ${area}`)}
        onSelectExercise={(id) => note(`select exercise: ${id}`)}
      />
      {log.length > 0 ? (
        <output style={{ position: 'fixed', top: 8, right: 8, maxWidth: 260, font: '11px monospace', background: '#392a22e6', color: '#fff', padding: 8, borderRadius: 8, zIndex: 20 }}>
          {log.map((line, index) => <div key={index}>{line}</div>)}
        </output>
      ) : null}
    </>
  );
}

createRoot(document.getElementById('root')!).render(<Harness />);

import { createRoot } from 'react-dom/client';

// `/` is the coach (body figure + voice), `/about` the landing page, `/app` the earlier loop.
// Each route loads only its own code and styles.
const root = createRoot(document.getElementById('root')!);
const route = window.location.pathname.replace(/\/+$/, '') || '/';

// SPT-39: the service worker makes the app installable and keeps the shell and default cue offline.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => { void navigator.serviceWorker.register('/sw.js').catch(() => undefined); });
}

if (route === '/app') {
  // The earlier single-exercise voice loop, kept as a fallback.
  void Promise.all([
    import('./VoiceWorkoutApp'),
    import('./style.css'),
    import('./regions.css'),
    import('./voice.css'),
  ]).then(([{ VoiceWorkoutApp }]) => {
    document.title = 'SpotterAI · Workout';
    root.render(<VoiceWorkoutApp />);
  });
} else if (route === '/about') {
  void Promise.all([import('./landing/LandingPage'), import('./landing/landing.css')]).then(([{ LandingPage }]) => {
    document.title = 'SpotterAI · About';
    root.render(<LandingPage />);
  });
} else {
  // SPT-48: the body figure is the first screen; the deterministic coach runs underneath.
  void import('./app/CoachApp').then(({ CoachApp }) => {
    document.title = 'SpotterAI';
    root.render(<CoachApp />);
  });
}

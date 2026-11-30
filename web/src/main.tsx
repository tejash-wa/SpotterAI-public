import { createRoot } from 'react-dom/client';

// `/app` is the voice workout; every other path is the landing page.
// Each route loads only its own code and styles.
const root = createRoot(document.getElementById('root')!);
const route = window.location.pathname.replace(/\/+$/, '') || '/';

if (route === '/app') {
  void Promise.all([
    import('./VoiceWorkoutApp'),
    import('./style.css'),
    import('./regions.css'),
    import('./voice.css'),
  ]).then(([{ VoiceWorkoutApp }]) => {
    document.title = 'SpotterAI · Workout';
    root.render(<VoiceWorkoutApp />);
  });
} else {
  void Promise.all([import('./landing/LandingPage'), import('./landing/landing.css')]).then(([{ LandingPage }]) => {
    document.title = 'SpotterAI · Voice gym coach';
    root.render(<LandingPage />);
  });
}

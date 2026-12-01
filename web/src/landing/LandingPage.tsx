import { appPath, landingLinks } from './links';

const steps = [
  {
    title: 'Tap',
    body: 'Mid-set, tap the big button once. The mic opens only then.',
  },
  {
    title: 'Say it',
    body: 'Say what feels wrong, in English or Hinglish.',
    quote: '“Kandhe mein lag raha hai.”',
  },
  {
    title: 'Hear one fix',
    body: 'You hear one short cue you can use on the very next rep.',
  },
];

export function LandingPage() {
  return (
    <div className="lp">
      <a className="lp-skip" href="#main">Skip to content</a>

      <header className="lp-top">
        <a className="lp-brand" href="/" aria-label="SpotterAI home">
          <span className="lp-brand-mark" aria-hidden="true">S</span>
          <span>Spotter<span className="lp-accent">AI</span></span>
        </a>
        <a className="lp-button lp-button-small" href={appPath}>Try it</a>
      </header>

      <main id="main" className="lp-main">
        {/* 1. Hero */}
        <section className="lp-hero" aria-labelledby="hero-title">
          <div className="lp-hero-copy">
            <p className="lp-eyebrow">Voice gym coach for beginners</p>
            <h1 id="hero-title">Say what feels wrong. Hear one fix.</h1>
            <p className="lp-lead">
              SpotterAI listens when you tap, mid-set, and answers with one short cue.
              Built for first-timers in Indian gyms.
            </p>
            <div className="lp-cta">
              <a className="lp-button" href={appPath}>Try it</a>
              <a className="lp-link" href="#how">See how it works</a>
            </div>
            <p className="lp-note">Opens in your browser. No sign-up.</p>
          </div>

          <figure className="lp-chat" aria-label="Example exchange during a seated pec fly set">
            <p className="lp-chat-label">Seated pec fly · Set 2</p>
            <p className="lp-bubble lp-bubble-you">
              <span className="lp-who">You</span>
              “Chest mein feel nahi ho raha, arms mein ho raha hai.”
            </p>
            <p className="lp-bubble lp-bubble-coach">
              <span className="lp-who">Coach</span>
              “Bring your biceps toward each other, like hugging a big barrel.”
            </p>
          </figure>
        </section>

        {/* 2. The loop */}
        <section id="how" className="lp-section" aria-labelledby="how-title">
          <h2 id="how-title">Tap, say it, hear one fix</h2>
          <ol className="lp-steps">
            {steps.map((step, index) => (
              <li key={step.title} className="lp-step">
                <span className="lp-step-number" aria-hidden="true">{index + 1}</span>
                <h3>{step.title}</h3>
                <p>{step.body}</p>
                {step.quote ? <p className="lp-step-quote" lang="hi-Latn">{step.quote}</p> : null}
              </li>
            ))}
          </ol>
        </section>

        {/* 3. Three-layer cue */}
        <section className="lp-section" aria-labelledby="cue-title">
          <h2 id="cue-title">One cue, three layers</h2>
          <p className="lp-section-lead">
            The coach thinks in three steps before it speaks. You only hear the last two, so the cue
            is something you can feel, not a lecture.
          </p>
          <ol className="lp-layers">
            <li className="lp-layer lp-layer-quiet">
              <p className="lp-layer-tag">1 · Movement <span>(not spoken)</span></p>
              <p>Squeeze the handles together with your chest, not by pulling with your hands.</p>
            </li>
            <li className="lp-layer">
              <p className="lp-layer-tag">2 · Focus <span>(spoken)</span></p>
              <p className="lp-layer-spoken">“Bring your biceps toward each other,”</p>
            </li>
            <li className="lp-layer">
              <p className="lp-layer-tag">3 · Analogy <span>(spoken)</span></p>
              <p className="lp-layer-spoken">“like hugging a big barrel.”</p>
            </li>
          </ol>
        </section>

        {/* 4. Memory */}
        <section className="lp-section lp-split" aria-labelledby="memory-title">
          <div>
            <h2 id="memory-title">The next set starts with what helped</h2>
            <p className="lp-section-lead">
              After a cue, tell the coach if it helped or still feels off. The next set opens with the
              cue that worked for you. If it did not help, the coach tries a different one.
            </p>
            <p className="lp-note">Your workout and cue history stay on your device.</p>
          </div>
          <figure className="lp-memory" aria-label="Example: the start of the next set">
            <p className="lp-chat-label">Set 3 · before you start</p>
            <p className="lp-memory-line">Last set, this helped:</p>
            <p className="lp-memory-cue">“Hug a big barrel.”</p>
            <p className="lp-memory-tags">
              <span className="lp-tag lp-tag-good">Helped</span>
              <span className="lp-tag">Still off</span>
            </p>
          </figure>
        </section>

        {/* 5. Safety */}
        <section className="lp-section" aria-labelledby="safety-title">
          <h2 id="safety-title">Safe by design</h2>
          <ul className="lp-safety">
            <li>
              <h3>Mic only when you tap</h3>
              <p>It never listens in the background. One tap, one short turn.</p>
            </li>
            <li>
              <h3>Pain stops the set</h3>
              <p>Say it hurts and the set stops right away. The coach points you to the trainer on the floor.</p>
            </li>
            <li>
              <h3>No diagnosis</h3>
              <p>SpotterAI coaches form. It does not guess what is wrong with your body.</p>
            </li>
          </ul>
        </section>

        {/* 6. Get it */}
        <section className="lp-section" aria-labelledby="get-title">
          <h2 id="get-title">Watch it, get it</h2>
          <div className="lp-video">
            {landingLinks.video ? (
              <a className="lp-video-link" href={landingLinks.video.url} target="_blank" rel="noopener noreferrer"
                aria-label="Watch the SpotterAI demo video on YouTube (opens in a new tab)">
                <img src={landingLinks.video.thumbnail} alt="SpotterAI demo video thumbnail" loading="lazy" />
                <span className="lp-video-play" aria-hidden="true" />
              </a>
            ) : (
              <p className="lp-video-placeholder">Demo video coming soon</p>
            )}
          </div>
          <ul className="lp-get">
            <li>
              <a className="lp-button" href={appPath}>Try it in the browser</a>
            </li>
            <li><OutLink href={landingLinks.apk} label="Android APK" /></li>
            <li><OutLink href={landingLinks.github} label="Code on GitHub" /></li>
          </ul>
        </section>
      </main>

      <footer className="lp-footer">
        <p>SpotterAI is a coaching aid, not medical advice. If something hurts, stop and ask the trainer.</p>
      </footer>
    </div>
  );
}

function OutLink({ href, label }: { href: string | null; label: string }) {
  if (!href) {
    return (
      <span className="lp-button lp-button-ghost lp-button-disabled" aria-disabled="true">
        {label} <span className="lp-soon">Coming soon</span>
      </span>
    );
  }
  return (
    <a className="lp-button lp-button-ghost" href={href} rel="noopener noreferrer" target="_blank">
      {label}
      <span className="lp-visually-hidden"> (opens in a new tab)</span>
    </a>
  );
}

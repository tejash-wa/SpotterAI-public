import { useCallback, useEffect, useReducer, useRef, type ReactNode, type RefObject } from 'react';
import { bodyAreas, bodyRegions, exercisesForRegion, packById, type AreaId, type RegionId } from '../../../src/brain/index.ts';
import { BodyFigure } from './BodyFigure';
import {
  anatomyReducer, exerciseCountLabel, initialAnatomyState, screenDepth, spokenHows, startDayLabel,
  type AnatomyAction, type AnatomyScreen,
} from './model';

export interface AnatomyHomeProps {
  /** Read a line aloud. The host decides how (pre-rendered clip, TTS, browser speech). */
  readonly onSpeak: (text: string) => void;
  /** The user chose to train this area today. */
  readonly onStartSession: (area: AreaId) => void;
  /** The interactive movement SVG for an exercise (SPT-46); a placeholder shows when absent. */
  readonly renderMovement?: (exerciseId: string) => ReactNode;
  /** Called when the user opens an exercise page. */
  readonly onSelectExercise?: (exerciseId: string) => void;
}

const forwardActions = new Set<AnatomyAction['type']>(['open_area', 'open_region', 'open_exercise']);

/**
 * The app's first screen (SPT-45): a body figure → sub-regions → exercises → exercise page.
 * Each step pushes a browser history entry, so the Android back button steps back one level.
 */
export function AnatomyHome({ onSpeak, onStartSession, renderMovement, onSelectExercise }: AnatomyHomeProps) {
  const [state, dispatch] = useReducer(anatomyReducer, initialAnatomyState);
  const { screen, view } = state;
  const pushed = useRef(0);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const lastArea = useRef<AreaId | null>(null);

  const act = useCallback((action: AnatomyAction) => {
    dispatch(action);
    if (forwardActions.has(action.type)) {
      window.history.pushState({ spotterAnatomy: true }, '');
      pushed.current += 1;
    }
  }, []);

  const back = useCallback(() => {
    if (pushed.current > 0) window.history.back();
    else dispatch({ type: 'back' });
  }, []);

  useEffect(() => {
    const onPop = () => {
      if (pushed.current === 0) return;
      pushed.current -= 1;
      dispatch({ type: 'back' });
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const depth = screenDepth(screen);
  useEffect(() => {
    if (depth === 0) return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') back();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [depth, back]);

  // Move focus to the new screen's heading; returning to the figure refocuses the area that was open.
  const focusKey = screen.kind === 'figure' ? 'figure' : `${screen.kind}:${screen.area}`;
  useEffect(() => {
    if (screen.kind === 'figure') {
      const area = lastArea.current;
      if (area) rootRef.current?.querySelector<SVGGElement | HTMLElement>(`[data-area-target="${area}"]`)?.focus();
      return;
    }
    lastArea.current = screen.area;
    headingRef.current?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- refocus only when the screen changes
  }, [focusKey]);

  const openArea = (area: AreaId) => act({ type: 'open_area', area });
  const openExercise = (exerciseId: string) => {
    act({ type: 'open_exercise', exerciseId });
    onSelectExercise?.(exerciseId);
  };

  if (screen.kind === 'exercise') {
    return (
      <div className="anatomy" ref={rootRef}>
        <ExercisePage
          screen={screen}
          headingRef={headingRef}
          onBack={back}
          onSpeak={onSpeak}
          onStart={() => onStartSession(screen.area)}
          movement={renderMovement?.(screen.exerciseId)}
        />
      </div>
    );
  }

  const sheetOpen = screen.kind !== 'figure';
  return (
    <div className={`anatomy${sheetOpen ? ' sheet-open' : ''}`} ref={rootRef}>
      <main className="anatomy-home" inert={sheetOpen}>
        <header className="anatomy-header">
          <p className="anatomy-brand">Spotter<span>AI</span></p>
          <h1>What are you training?</h1>
          <p className="anatomy-hint">Tap a muscle to see exercises.</p>
        </header>
        <div className="anatomy-flip" role="group" aria-label="Body side">
          {(['front', 'back'] as const).map((side) => (
            <button key={side} type="button" aria-label={`${side === 'front' ? 'Front' : 'Back'} view`} aria-pressed={view === side} onClick={() => view !== side && dispatch({ type: 'flip' })}>
              {side === 'front' ? 'Front' : 'Back'}
            </button>
          ))}
        </div>
        <div className="anatomy-figure" data-view={view}>
          <BodyFigure view={view} screen={screen} onSelectArea={openArea} />
        </div>
        <nav className="anatomy-chips" aria-label="Muscle groups">
          {Object.values(bodyAreas).map((area) => (
            <button key={area.id} type="button" data-area-target={area.id} onClick={() => openArea(area.id)}>
              {area.name}
            </button>
          ))}
        </nav>
      </main>
      {sheetOpen ? (
        <>
          <div className="anatomy-scrim" aria-hidden="true" onClick={back} />
          <section className="anatomy-sheet" role="dialog" aria-modal="true" aria-labelledby="anatomy-sheet-title">
            {screen.kind === 'regions'
              ? <RegionList area={screen.area} headingRef={headingRef} onBack={back} onPick={(region) => act({ type: 'open_region', region })} />
              : <ExerciseList area={screen.area} region={screen.region} headingRef={headingRef} onBack={back} onPick={openExercise} />}
          </section>
        </>
      ) : null}
    </div>
  );
}

type HeadingRef = RefObject<HTMLHeadingElement | null>;

function SheetTop({ backLabel, onBack }: { backLabel: string; onBack: () => void }) {
  return (
    <div className="anatomy-sheet-top">
      <span className="anatomy-grabber" aria-hidden="true" />
      <button type="button" className="anatomy-back" onClick={onBack}>
        <span aria-hidden="true">←</span> {backLabel}
      </button>
    </div>
  );
}

function RegionList({ area, headingRef, onBack, onPick }: { area: AreaId; headingRef: HeadingRef; onBack: () => void; onPick: (region: RegionId) => void }) {
  const { name, regions } = bodyAreas[area];
  return (
    <>
      <SheetTop backLabel="Body" onBack={onBack} />
      <h2 id="anatomy-sheet-title" ref={headingRef} tabIndex={-1}>{name}</h2>
      <p className="anatomy-sheet-hint">Which part do you want to work?</p>
      <ul className="anatomy-list">
        {regions.map((region) => {
          const count = exercisesForRegion(region).length;
          return (
            <li key={region}>
              <button type="button" onClick={() => onPick(region)}>
                <span className="anatomy-list-name">{bodyRegions[region].name}</span>
                <span className={`anatomy-list-meta${count === 0 ? ' is-soon' : ''}`}>{exerciseCountLabel(count)}</span>
                <span className="anatomy-chevron" aria-hidden="true">›</span>
              </button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function ExerciseList({ area, region, headingRef, onBack, onPick }: { area: AreaId; region: RegionId; headingRef: HeadingRef; onBack: () => void; onPick: (id: string) => void }) {
  const exercises = exercisesForRegion(region);
  const regionName = bodyRegions[region].name;
  return (
    <>
      <SheetTop backLabel={bodyAreas[area].name} onBack={onBack} />
      <h2 id="anatomy-sheet-title" ref={headingRef} tabIndex={-1}>{regionName}</h2>
      {exercises.length === 0 ? (
        <div className="anatomy-empty">
          <strong>Coming soon</strong>
          <p>We are still writing exercises for the {regionName.toLowerCase()}. Pick another part for now.</p>
        </div>
      ) : (
        <>
          <p className="anatomy-sheet-hint">Pick an exercise.</p>
          <ul className="anatomy-list">
            {exercises.map((pack) => (
              <li key={pack.id}>
                <button type="button" onClick={() => onPick(pack.id)}>
                  <span className="anatomy-list-name">{pack.name}</span>
                  <span className="anatomy-list-meta">{pack.machine}</span>
                  <span className="anatomy-chevron" aria-hidden="true">›</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

interface ExercisePageProps {
  readonly screen: Extract<AnatomyScreen, { kind: 'exercise' }>;
  readonly headingRef: HeadingRef;
  readonly onBack: () => void;
  readonly onSpeak: (text: string) => void;
  readonly onStart: () => void;
  readonly movement: ReactNode;
}

function ExercisePage({ screen, headingRef, onBack, onSpeak, onStart, movement }: ExercisePageProps) {
  const pack = packById(screen.exerciseId);
  const regionName = bodyRegions[screen.region].name;
  if (!pack) {
    return (
      <main className="anatomy-exercise">
        <button type="button" className="anatomy-back" onClick={onBack}><span aria-hidden="true">←</span> {regionName}</button>
        <h1 ref={headingRef} tabIndex={-1}>Exercise not found</h1>
      </main>
    );
  }
  const spoken = spokenHows(pack);
  return (
    <main className="anatomy-exercise">
      <button type="button" className="anatomy-back" onClick={onBack}><span aria-hidden="true">←</span> {regionName}</button>
      <header className="anatomy-exercise-head">
        <h1 ref={headingRef} tabIndex={-1}>{pack.name}</h1>
        <p>{pack.machine}</p>
      </header>

      <section className="anatomy-movement" aria-label="Movement demo">
        {movement ?? <p className="anatomy-movement-empty">Movement demo coming soon.</p>}
      </section>

      <section className="anatomy-hows" aria-label="How to do it">
        <HowCard title="Movement" onHear={() => onSpeak(spoken.movement)}>
          <p>{pack.how.movement}</p>
        </HowCard>
        <HowCard title="Position" onHear={() => onSpeak(spoken.position)}>
          <ol>{pack.how.position.map((line) => <li key={line}>{line}</li>)}</ol>
        </HowCard>
        <HowCard title="Mental cue" onHear={() => onSpeak(spoken.mentalCue)}>
          <p>{pack.how.mentalCue}</p>
        </HowCard>
      </section>

      {pack.status === 'prototype' ? <p className="anatomy-note">Prototype guidance, not yet reviewed by a trainer. If anything hurts, stop and ask the trainer on the floor.</p> : null}

      <div className="anatomy-start">
        <button type="button" className="anatomy-primary" onClick={onStart}>{startDayLabel(screen.area)}</button>
      </div>
    </main>
  );
}

function HowCard({ title, onHear, children }: { title: string; onHear: () => void; children: ReactNode }) {
  return (
    <article className="anatomy-how">
      <div className="anatomy-how-top">
        <h2>{title}</h2>
        <button type="button" className="anatomy-hear" onClick={onHear} aria-label={`Hear the ${title.toLowerCase()}`}>
          <span aria-hidden="true">🔊</span> Hear it
        </button>
      </div>
      {children}
    </article>
  );
}

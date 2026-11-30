import type { KeyboardEvent } from 'react';
import { bodyAreas, areaOfRegion, type AreaId, type BodyView } from '../../../src/brain/index.ts';
import { figureViewBox, mirrorTransform, shapesOn, silhouette, type FigureShape } from './figureShapes';
import { areasOnView, regionTone, type AnatomyScreen } from './model';

interface BodyFigureProps {
  readonly view: BodyView;
  readonly screen: AnatomyScreen;
  readonly onSelectArea: (area: AreaId) => void;
}

/** The tappable front/back figure. Each area is one large, keyboard-focusable button. */
export function BodyFigure({ view, screen, onSelectArea }: BodyFigureProps) {
  const shapes = shapesOn(view);
  const activeArea = screen.kind === 'figure' ? null : screen.area;

  const onKey = (area: AreaId) => (event: KeyboardEvent<SVGGElement>) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      onSelectArea(area);
    }
  };

  return (
    <svg
      className="anatomy-figure-svg"
      viewBox={`0 0 ${figureViewBox.width} ${figureViewBox.height}`}
      role="group"
      aria-label={`Body, ${view} view. Tap a muscle group.`}
    >
      <g className="anatomy-silhouette" aria-hidden="true">
        {silhouette[view].map((part, index) => <Mirrored key={index} d={part.d} mirror={part.mirror} />)}
      </g>
      {areasOnView(view).map((area) => {
        const areaShapes = shapes.filter((shape) => areaOfRegion(shape.region) === area);
        return (
          <g
            key={area}
            data-area-target={area}
            className={`anatomy-area${activeArea === area ? ' is-active' : ''}`}
            role="button"
            tabIndex={0}
            aria-label={bodyAreas[area].name}
            onClick={() => onSelectArea(area)}
            onKeyDown={onKey(area)}
          >
            <g className="anatomy-hit" aria-hidden="true">
              {areaShapes.map((shape) => <Mirrored key={shape.region} d={shape.d} mirror={shape.mirror} />)}
            </g>
            {areaShapes.map((shape) => <RegionShape key={shape.region} shape={shape} tone={regionTone(screen, shape.region)} />)}
          </g>
        );
      })}
    </svg>
  );
}

function RegionShape({ shape, tone }: { shape: FigureShape; tone: string }) {
  return (
    <g className={`anatomy-region tone-${tone}`} data-region={shape.region}>
      <Mirrored d={shape.d} mirror={shape.mirror} />
    </g>
  );
}

function Mirrored({ d, mirror }: { d: string; mirror: boolean }) {
  return (
    <>
      <path d={d} />
      {mirror ? <path d={d} transform={mirrorTransform} /> : null}
    </>
  );
}

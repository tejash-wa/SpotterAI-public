import type { BodyView, RegionId } from '../../../src/brain/index.ts';

// Original artwork for the SPT-45 anatomy figure: a simple, friendly front/back
// figure drawn from rounded shapes on a 240 × 480 grid. Left-side shapes marked
// `mirror` are drawn again reflected across the centre line (x = 120).

export const figureViewBox = { width: 240, height: 480 } as const;

export interface FigureShape {
  readonly region: RegionId;
  readonly view: BodyView;
  readonly d: string;
  readonly mirror: boolean;
}

/** An SVG path for an ellipse, so every shape can be a single `d` string. */
export function ellipsePath(cx: number, cy: number, rx: number, ry: number): string {
  return `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${rx * 2} 0a${rx} ${ry} 0 1 0 ${-rx * 2} 0Z`;
}

/** Non-interactive body outline behind the muscles. */
export const silhouette: Readonly<Record<BodyView, readonly { d: string; mirror: boolean }[]>> = {
  front: outline(),
  back: outline(),
};

function outline(): { d: string; mirror: boolean }[] {
  return [
    { d: ellipsePath(120, 40, 21, 26), mirror: false },
    { d: 'M110 60h20v24h-20Z', mirror: false },
    { d: 'M84 84Q120 74 156 84L160 120Q152 170 150 226L156 264H84L90 226Q88 170 80 120Z', mirror: false },
    { d: ellipsePath(76, 100, 18, 19), mirror: true },
    { d: 'M60 106Q54 150 56 190Q52 230 54 266L72 266Q78 230 80 192Q84 150 82 112Z', mirror: true },
    { d: ellipsePath(62, 280, 9, 13), mirror: true },
    { d: 'M86 258Q80 320 90 362Q86 420 94 458L114 458Q120 420 116 364Q122 310 120 262Z', mirror: true },
    { d: ellipsePath(102, 466, 13, 8), mirror: true },
  ];
}

export const figureShapes: readonly FigureShape[] = [
  // Front
  { region: 'chest.upper', view: 'front', d: 'M95 89Q108 85 117 87V104H93Q92 94 95 89Z', mirror: true },
  { region: 'chest.middle', view: 'front', d: 'M93 107H117V125H96Q91 116 93 107Z', mirror: true },
  { region: 'chest.lower', view: 'front', d: 'M96 128H117V139Q106 144 99 137Q96 133 96 128Z', mirror: true },
  { region: 'shoulders.front', view: 'front', d: 'M92 86Q84 84 80 90Q79 100 84 112Q90 104 92 96Z', mirror: true },
  { region: 'shoulders.side', view: 'front', d: 'M78 86Q64 88 60 104Q62 112 66 116Q76 112 80 102Q78 94 78 86Z', mirror: true },
  { region: 'biceps', view: 'front', d: 'M64 120Q59 150 61 184H77Q80 152 80 118Q72 114 64 120Z', mirror: true },
  { region: 'forearms', view: 'front', d: 'M60 194Q55 228 57 260H70Q76 228 78 194Z', mirror: true },
  { region: 'abs', view: 'front', d: 'M104 146H136Q140 186 136 222H104Q100 186 104 146Z', mirror: false },
  { region: 'quads', view: 'front', d: 'M89 270Q84 316 93 354H115Q121 312 118 270Z', mirror: true },
  // Back
  { region: 'shoulders.rear', view: 'back', d: ellipsePath(77, 98, 13, 14), mirror: true },
  { region: 'upper_back', view: 'back', d: 'M106 78H134L150 92L134 138H106L90 92Z', mirror: false },
  { region: 'lats', view: 'back', d: 'M90 106L104 142L106 196Q94 188 90 164Q87 134 90 106Z', mirror: true },
  { region: 'lower_back', view: 'back', d: 'M109 160H131Q136 190 134 222H106Q104 190 109 160Z', mirror: false },
  { region: 'triceps', view: 'back', d: 'M64 120Q59 150 61 184H77Q80 152 80 118Q72 114 64 120Z', mirror: true },
  { region: 'glutes', view: 'back', d: ellipsePath(105, 248, 16, 17), mirror: true },
  { region: 'hamstrings', view: 'back', d: 'M89 272Q85 316 93 354H115Q120 312 118 272Z', mirror: true },
  { region: 'calves', view: 'back', d: 'M92 374Q86 404 95 432H113Q119 404 114 374Z', mirror: true },
];

export function shapesOn(view: BodyView): readonly FigureShape[] {
  return figureShapes.filter((shape) => shape.view === view);
}

/** Reflects a left-side shape onto the right side of the figure. */
export const mirrorTransform = `translate(${figureViewBox.width} 0) scale(-1 1)`;

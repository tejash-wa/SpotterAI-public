import { sameFeltRegion, type BodyLateralSide, type BodyView, type FeltRegion } from './bodyRegionConcern';
import type { MuscleId } from './exerciseDiscovery';

export interface InterpretedFormConcernInput {
  readonly kind: 'report' | 'pain';
  readonly words: string;
  readonly regions: readonly FeltRegion[];
  readonly needsReview: boolean;
}

interface RegionVocabulary {
  readonly muscle: MuscleId;
  readonly aliases: readonly RegExp[];
  readonly defaultView: BodyView;
  readonly viewNeedsConfirmation?: boolean;
}

const regionVocabulary: readonly RegionVocabulary[] = [
  { muscle: 'chest', aliases: [/\bchest\b/i, /\bpecs?\b/i], defaultView: 'front' },
  { muscle: 'shoulders', aliases: [/\bshoulders?\b/i, /\bdelts?\b/i], defaultView: 'front', viewNeedsConfirmation: true },
  { muscle: 'biceps', aliases: [/\bbiceps?\b/i], defaultView: 'front' },
  { muscle: 'triceps', aliases: [/\btriceps?\b/i], defaultView: 'back' },
  { muscle: 'lats', aliases: [/\blats?\b/i, /\bupper back\b/i], defaultView: 'back' },
  { muscle: 'lower_back', aliases: [/\blower back\b/i], defaultView: 'back' },
  { muscle: 'quads', aliases: [/\bquads?\b/i, /\bfront (?:of (?:my )?)?thighs?\b/i], defaultView: 'front' },
  { muscle: 'hamstrings', aliases: [/\bhamstrings?\b/i, /\bback (?:of (?:my )?)?thighs?\b/i], defaultView: 'back' },
  { muscle: 'glutes', aliases: [/\bglutes?\b/i, /\bbutt(?:ocks)?\b/i], defaultView: 'back' },
  { muscle: 'calves', aliases: [/\bcalves?\b/i, /\bcalf\b/i], defaultView: 'back', viewNeedsConfirmation: true },
];

const painPattern = /\b(pain|painful|injur(?:y|ed)|unsafe|sharp|burning pain)\b/i;

function firstAliasMatch(words: string, aliases: readonly RegExp[]): RegExpMatchArray | null {
  return aliases.map((alias) => words.match(alias)).find((match) => match !== null) ?? null;
}

function nearestToken(words: string, index: number, pattern: RegExp): string | null {
  const matches = [...words.matchAll(pattern)];
  const nearest = matches.sort((a, b) => Math.abs((a.index ?? 0) - index) - Math.abs((b.index ?? 0) - index))[0];
  return nearest && Math.abs((nearest.index ?? 0) - index) <= 32 ? nearest[0].toLowerCase() : null;
}

function lateralSide(words: string, index: number): BodyLateralSide {
  return nearestToken(words, index, /\b(left|right)\b/gi) as BodyLateralSide | null ?? 'center';
}

function bodyView(words: string, index: number, fallback: BodyView): { view: BodyView; explicit: boolean } {
  const token = nearestToken(words, index, /\b(back|rear|behind|front|forward)\b/gi);
  if (token && ['back', 'rear', 'behind'].includes(token)) return { view: 'back', explicit: true };
  if (token) return { view: 'front', explicit: true };
  return { view: fallback, explicit: false };
}

export function mergeFeltRegions(existing: readonly FeltRegion[], additions: readonly FeltRegion[]): FeltRegion[] {
  return additions.reduce<FeltRegion[]>((regions, region) =>
    regions.some((item) => sameFeltRegion(item, region)) ? regions : [...regions, region], [...existing]);
}

export function interpretFormConcernWords(words: string): InterpretedFormConcernInput {
  const normalized = words.trim().replace(/\s+/g, ' ');
  if (painPattern.test(normalized)) return { kind: 'pain', words: normalized, regions: [], needsReview: false };

  let needsReview = false;
  const regions = regionVocabulary.flatMap<FeltRegion>((entry) => {
    const match = firstAliasMatch(normalized, entry.aliases);
    if (!match) return [];
    const index = match.index ?? 0;
    const side = lateralSide(normalized, index);
    const { view, explicit } = bodyView(normalized, index, entry.defaultView);
    if (entry.viewNeedsConfirmation && !explicit) needsReview = true;
    return [{ muscle: entry.muscle, side, view }];
  });
  return { kind: 'report', words: normalized, regions, needsReview: needsReview || regions.length === 0 };
}

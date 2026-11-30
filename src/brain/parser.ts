import type { CoachPhase, ExercisePack, Intent, ParsedUtterance, RegionId } from './contract.ts';
import { bodyRegions } from './regions.ts';

// Deterministic English + Hinglish utterance parser (SPT-43). No model, no I/O.
// Region words come from `bodyRegions[].spoken`, exercise words from `pack.spoken`.

/** Parser output plus the yes/no polarity the engine needs for feel checks. */
export interface ParsedDetail extends ParsedUtterance {
  readonly polarity: 'yes' | 'no' | null;
}

export type Parse = (text: string, phase?: CoachPhase) => ParsedDetail;

// Any possible pain, including common speech-recognition garbles, stops the set.
const painPattern = new RegExp(
  '\\b(' + [
    'pain\\w*', 'pane', 'pein', 'payn', 'paen', 'hurt\\w*', 'hurd', 'dard\\w*', 'darad', 'dukh\\w*',
    'injur\\w*', 'pinch\\w*', 'sharp', 'aches?', 'aching', 'achy', 'sprain\\w*', 'strain\\w*', 'tweak\\w*',
    'pulled', 'chot', 'moch', 'chubh\\w*', 'cramp\\w*', 'ouch', 'ow', 'numb\\w*', 'tingl\\w*',
  ].join('|') + ')\\b',
);

const fillers = new Set(['my', 'the', 'a', 'your', 'mere', 'meri', 'mera', 'mujhe', 'apne']);
const yesWords = new Set(['yes', 'yeah', 'yea', 'yep', 'yup', 'ya', 'haan', 'han', 'haa', 'ha', 'haanji', 'hanji', 'ji', 'sure', 'correct', 'right', 'true', 'definitely', 'exactly', 'bilkul', 'sahi']);
const noWords = new Set(['no', 'nope', 'nah', 'nahi', 'nahin', 'nai', 'na', 'never', 'not', 'dont', 'didnt', 'doesnt']);
const doneWords = new Set(['done', 'finished', 'finish', 'complete', 'completed', 'khatam', 'bas', 'over', 'hogaya', 'hogya']);
const donePhrases = ['ho gaya', 'ho gya', 'ho gay', 'thats it'];
const startWords = new Set(['start', 'starting', 'shuru', 'begin', 'beginning', 'chalo']);
const feelWords = new Set(['feel', 'feeling', 'felt', 'feels', 'lag', 'lagta', 'lagra', 'laga', 'lagi', 'going', 'hitting']);
const questionStarts = new Set(['what', 'why', 'how', 'when', 'where', 'which', 'who', 'should', 'can', 'could', 'is', 'are', 'does', 'will', 'would']);
const questionAnywhere = new Set(['kya', 'kaise', 'kyun', 'kyu', 'kitna', 'kitne', 'kitni', 'kab', 'kaun', 'kahan']);

const weightUnits = new Set(['kg', 'kgs', 'kilo', 'kilos', 'kilogram', 'kilograms', 'kila']);
const repUnits = new Set(['rep', 'reps', 'repetition', 'repetitions', 'times', 'baar']);

const englishOnes: Record<string, number> = {
  zero: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
};
const englishTens: Record<string, number> = { twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90, hundred: 100 };
const hindiNumbers: Record<string, number> = {
  ek: 1, do: 2, teen: 3, char: 4, chaar: 4, paanch: 5, panch: 5, chhe: 6, chhah: 6, che: 6, saat: 7, aath: 8, ath: 8, nau: 9, das: 10,
  gyarah: 11, barah: 12, baarah: 12, terah: 13, chaudah: 14, pandrah: 15, solah: 16, satrah: 17, atharah: 18, unnis: 19,
  bees: 20, bis: 20, ikkis: 21, baais: 22, bais: 22, teis: 23, chaubis: 24, pachchis: 25, pachis: 25, chhabbis: 26,
  sattais: 27, atthais: 28, untis: 29, tees: 30, iktees: 31, battis: 32, taintis: 33, chautis: 34, paintis: 35,
  chhattis: 36, saintis: 37, adtis: 38, untalis: 39, chalis: 40, chaalis: 40, paintalis: 45, pachas: 50, pachaas: 50,
  saath: 60, sattar: 70, assi: 80, nabbe: 90, sau: 100,
};

interface Phrase<T> { readonly tokens: readonly string[]; readonly id: T }

/** Light stemming so "shoulders" matches "shoulder" and "lats" matches "lat". */
const stem = (token: string): string => (token.length > 3 && token.endsWith('s') && !token.endsWith('ss') ? token.slice(0, -1) : token);

const matchTokens = (text: string): string[] => text.split(' ').filter((t) => t && !fillers.has(t)).map(stem);

function phrasesFrom<T>(entries: readonly (readonly [T, readonly string[]])[]): Phrase<T>[] {
  const phrases: Phrase<T>[] = [];
  for (const [id, words] of entries) {
    for (const word of words) {
      const tokens = matchTokens(normalize(word));
      if (tokens.length > 0) phrases.push({ tokens, id });
    }
  }
  // Longest phrase first so "back of my shoulder" wins over "back" and "shoulder".
  return phrases.sort((a, b) => b.tokens.length - a.tokens.length);
}

const regionPhrases = phrasesFrom(Object.values(bodyRegions).map((region) => [region.id, region.spoken] as const));

function normalize(text: string): string {
  return text
    .toLowerCase()
    .replace(/['’]/g, '')
    .replace(/(\d)\s*(kgs?|kilos?)\b/g, '$1 $2')
    .replace(/[^a-z0-9.]+/g, ' ')
    .replace(/(^|[^0-9])\.|\.(?![0-9])/g, '$1 ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Consumes the longest phrases first; returns ids in order of first mention. */
function matchPhrases<T>(tokens: readonly string[], phrases: readonly Phrase<T>[], used: boolean[]): T[] {
  const found: { id: T; at: number }[] = [];
  for (const phrase of phrases) {
    const n = phrase.tokens.length;
    for (let i = 0; i + n <= tokens.length; i += 1) {
      let ok = true;
      for (let j = 0; j < n; j += 1) {
        if (used[i + j] || tokens[i + j] !== phrase.tokens[j]) { ok = false; break; }
      }
      if (!ok) continue;
      for (let j = 0; j < n; j += 1) used[i + j] = true;
      found.push({ id: phrase.id, at: i });
    }
  }
  const ids: T[] = [];
  for (const { id } of found.sort((a, b) => a.at - b.at)) if (!ids.includes(id)) ids.push(id);
  return ids;
}

function numberBefore(tokens: readonly string[], index: number): number | null {
  const last = tokens[index - 1];
  if (last === undefined) return null;
  if (/^\d+(\.\d+)?$/.test(last)) return Number(last);
  const hindi = hindiNumbers[last];
  if (hindi !== undefined) return hindi;
  const ones = englishOnes[last];
  const tens = englishTens[last];
  if (tens !== undefined) return tens;
  if (ones !== undefined) {
    const before = englishTens[tokens[index - 2] ?? ''];
    return before !== undefined && ones < 10 ? before + ones : ones;
  }
  return null;
}

function parseLoad(tokens: readonly string[]): { weightKg: number | null; reps: number | null } {
  let weightKg: number | null = null;
  let reps: number | null = null;
  tokens.forEach((token, i) => {
    if (weightKg === null && weightUnits.has(token)) {
      weightKg = numberBefore(tokens, i);
      // "30 kilo 10" → the bare number after the weight is the rep count.
      const next = tokens[i + 1];
      if (weightKg !== null && reps === null && next !== undefined && /^\d+$/.test(next) && !weightUnits.has(tokens[i + 2] ?? '')) {
        reps = Number(next);
      }
    } else if (reps === null && repUnits.has(token)) {
      const value = numberBefore(tokens, i);
      if (value !== null && Number.isInteger(value)) reps = value;
    }
  });
  return { weightKg, reps };
}

export function createParser(packs: readonly ExercisePack[]): Parse {
  const exercisePhrases = phrasesFrom(packs.map((pack) => [pack.id, pack.spoken] as const));

  return (text, phase) => {
    const raw = text.trim();
    const clean = normalize(raw);
    const rawTokens = clean ? clean.split(' ') : [];
    const base = { exerciseId: null, feltRegions: [] as RegionId[], weightKg: null, reps: null, polarity: null };

    if (rawTokens.length === 0) return { ...base, intent: 'unclear', confidence: 0 };
    if (painPattern.test(clean)) return { ...base, intent: 'pain', confidence: 1 };

    const tokens = matchTokens(clean);
    const used = tokens.map(() => false);
    const exerciseId = matchPhrases(tokens, exercisePhrases, used)[0] ?? null;
    const feltRegions = matchPhrases(tokens, regionPhrases, used);
    const { weightKg, reps } = parseLoad(rawTokens);

    const hasYes = rawTokens.some((t) => yesWords.has(t));
    const hasNo = rawTokens.some((t) => noWords.has(t));
    const polarity = hasYes && !hasNo ? 'yes' : hasNo && !hasYes ? 'no' : null;
    const short = rawTokens.length <= 5;
    const isQuestion = raw.includes('?') || questionStarts.has(rawTokens[0] ?? '') || rawTokens.some((t) => questionAnywhere.has(t));
    const isDone = rawTokens.some((t) => doneWords.has(t)) || donePhrases.some((p) => ` ${clean} `.includes(` ${p} `));
    const isStart = rawTokens.some((t) => startWords.has(t));
    const feels = rawTokens.some((t) => feelWords.has(t));

    const result = (intent: Intent, confidence: number): ParsedDetail =>
      ({ intent, exerciseId, feltRegions, weightKg, reps, polarity, confidence });

    if (isQuestion) return result('question', 0.8);
    // While a probe waits, a yes/no answers it even if a body part is mentioned.
    if (phase === 'awaiting_probe' && polarity) return result(polarity, short ? 0.95 : 0.8);
    if (feltRegions.length > 0) return result('report', feels || exerciseId ? 0.9 : 0.75);
    if (isDone) return result('done', 0.95);
    if (isStart) return result('start_set', 0.9);
    if (polarity) return result(polarity, short ? 0.95 : 0.7);
    if (hasYes && hasNo) return result('unclear', 0.3);
    if (weightKg !== null || reps !== null) return result('log_load', 0.9);
    if (exerciseId) return result('select_exercise', 0.85);
    return result('unclear', 0.2);
  };
}

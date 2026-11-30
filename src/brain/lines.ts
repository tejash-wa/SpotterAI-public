import { brainTemplates, type BrainTemplateId, type RegionId, type SpokenLine } from './contract.ts';
import { bodyRegions } from './regions.ts';

// Spoken-line builders (SPT-43). Every line is a pack string, a `brainLines` entry,
// or a `brainTemplates` shape with slots filled. Only numeric slots make a line dynamic.

export const line = (text: string): SpokenLine => ({ text, dynamic: false });

export function fill(id: BrainTemplateId, slots: Readonly<Record<string, string | number>>): SpokenLine {
  let dynamic = false;
  const text = brainTemplates[id].replace(/\{(\w+)\}/g, (_, key: string) => {
    const value = slots[key];
    if (value === undefined) throw new Error(`Template ${id} is missing slot ${key}.`);
    if (typeof value === 'number') dynamic = true;
    return typeof value === 'number' ? formatNumber(value) : value;
  });
  return { text, dynamic };
}

const formatNumber = (value: number): string => (Number.isInteger(value) ? String(value) : value.toFixed(1).replace(/\.0$/, ''));

/** "Back of shoulder" → "back of the shoulder"; "Middle chest" → "middle chest". */
export function regionPhrase(region: RegionId): string {
  return bodyRegions[region].name.toLowerCase().replace(/^(front|side|back) of /, '$1 of the ');
}

// Public surface of the coach brain. Screens and the voice runtime import from here only.
export * from './contract.ts';
export { bodyAreas, bodyRegions, areaOfRegion } from './regions.ts';
export { exercisePacks, packById, exercisesForArea, exercisesForRegion } from './packs/index.ts';
export { demoMemory } from './demoMemory.ts';
export { createDecide, decide } from './engine.ts';
export { createParser, type Parse, type ParsedDetail } from './parser.ts';
export { rankFaults, type RankedFault } from './ranking.ts';

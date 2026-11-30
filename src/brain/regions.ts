import type { AreaId, BodyArea, BodyRegion, RegionId } from './contract.ts';

// The anatomy the figure, parser and packs share. Spoken words are lower case and
// include common Hinglish; the parser may add fuzzy matching on top.
export const bodyRegions: Record<RegionId, BodyRegion> = {
  'chest.upper': { id: 'chest.upper', name: 'Upper chest', view: 'front', spoken: ['upper chest', 'upper pec', 'collarbone', 'upar chhati'] },
  'chest.middle': { id: 'chest.middle', name: 'Middle chest', view: 'front', spoken: ['chest', 'middle chest', 'pecs', 'pec', 'chhati', 'chati', 'seena'] },
  'chest.lower': { id: 'chest.lower', name: 'Lower chest', view: 'front', spoken: ['lower chest', 'lower pec', 'neeche chhati'] },
  'shoulders.front': { id: 'shoulders.front', name: 'Front of shoulder', view: 'front', spoken: ['front of my shoulder', 'front shoulder', 'front delt', 'shoulder', 'kandha', 'kandhe', 'kandhon'] },
  'shoulders.side': { id: 'shoulders.side', name: 'Side of shoulder', view: 'front', spoken: ['side of my shoulder', 'side delt', 'side shoulder'] },
  'shoulders.rear': { id: 'shoulders.rear', name: 'Back of shoulder', view: 'back', spoken: ['back of my shoulder', 'rear delt', 'back shoulder', 'peeche kandha'] },
  biceps: { id: 'biceps', name: 'Biceps', view: 'front', spoken: ['biceps', 'bicep', 'arm', 'arms', 'baazu', 'bazu'] },
  triceps: { id: 'triceps', name: 'Triceps', view: 'back', spoken: ['triceps', 'tricep', 'back of my arm'] },
  forearms: { id: 'forearms', name: 'Forearms and grip', view: 'front', spoken: ['forearm', 'forearms', 'grip', 'wrist', 'wrists', 'kalai', 'hands'] },
  lats: { id: 'lats', name: 'Lats', view: 'back', spoken: ['lats', 'lat', 'sides of my back', 'wings'] },
  upper_back: { id: 'upper_back', name: 'Upper back', view: 'back', spoken: ['upper back', 'between my shoulder blades', 'shoulder blades', 'traps', 'peeth'] },
  lower_back: { id: 'lower_back', name: 'Lower back', view: 'back', spoken: ['lower back', 'kamar', 'back'] },
  abs: { id: 'abs', name: 'Abs', view: 'front', spoken: ['abs', 'stomach', 'core', 'pet'] },
  quads: { id: 'quads', name: 'Quads', view: 'front', spoken: ['quads', 'front of my thigh', 'thigh', 'jaangh'] },
  hamstrings: { id: 'hamstrings', name: 'Hamstrings', view: 'back', spoken: ['hamstrings', 'hamstring', 'back of my thigh'] },
  glutes: { id: 'glutes', name: 'Glutes', view: 'back', spoken: ['glutes', 'glute', 'butt', 'hips'] },
  calves: { id: 'calves', name: 'Calves', view: 'back', spoken: ['calves', 'calf', 'pindli'] },
};

export const bodyAreas: Record<AreaId, BodyArea> = {
  chest: { id: 'chest', name: 'Chest', views: ['front'], regions: ['chest.upper', 'chest.middle', 'chest.lower'] },
  shoulders: { id: 'shoulders', name: 'Shoulders', views: ['front', 'back'], regions: ['shoulders.front', 'shoulders.side', 'shoulders.rear'] },
  arms: { id: 'arms', name: 'Arms', views: ['front', 'back'], regions: ['biceps', 'triceps', 'forearms'] },
  back: { id: 'back', name: 'Back', views: ['back'], regions: ['lats', 'upper_back', 'lower_back'] },
  core: { id: 'core', name: 'Core', views: ['front'], regions: ['abs'] },
  legs: { id: 'legs', name: 'Legs', views: ['front', 'back'], regions: ['quads', 'hamstrings', 'glutes', 'calves'] },
};

export function areaOfRegion(region: RegionId): AreaId {
  const area = Object.values(bodyAreas).find(({ regions }) => regions.includes(region));
  if (!area) throw new Error(`Region ${region} has no area.`);
  return area.id;
}

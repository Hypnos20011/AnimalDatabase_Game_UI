import { GameAnimal } from './game.models';
import { NotebookSceneId } from './notebook.service';

export type HabitatZone =
  | 'canopy'
  | 'trunk'
  | 'understory'
  | 'water'
  | 'ground'
  | 'sky'
  | 'open-water'
  | 'coral'
  | 'sea-fan'
  | 'sand'
  | 'crevice'
  | 'bush'
  | 'rock'
  | 'burrow'
  | 'dune';

export interface HidingSpot {
  id: string;
  zone: HabitatZone;
  label: string;
  x: number;
  y: number;
}

export interface SceneDefinition {
  id: NotebookSceneId;
  name: string;
  spots: HidingSpot[];
  primaryHabitats: string[];
  fallbackHabitats: string[];
}

export interface WalkAnimal {
  animal: GameAnimal;
  spot: HidingSpot;
}

const normalized = (value: string): string => value.trim().toLocaleLowerCase('en');

export const NOTEBOOK_SCENES: SceneDefinition[] = [
  {
    id: 'rainforest',
    name: 'Rainforest',
    primaryHabitats: ['tropical rainforest'],
    fallbackHabitats: ['forest'],
    spots: [
      { id: 'rf-sky', zone: 'sky', label: 'sky', x: 78, y: 14 },
      { id: 'rf-canopy', zone: 'canopy', label: 'canopy', x: 30, y: 24 },
      { id: 'rf-trunk', zone: 'trunk', label: 'trunk and vines', x: 46, y: 42 },
      { id: 'rf-understory', zone: 'understory', label: 'understory', x: 22, y: 58 },
      { id: 'rf-ground', zone: 'ground', label: 'ground', x: 62, y: 70 },
      { id: 'rf-water', zone: 'water', label: 'riverbank', x: 38, y: 86 },
    ],
  },
  {
    id: 'coral-reef',
    name: 'Coral reef',
    primaryHabitats: ['coral reef'],
    fallbackHabitats: [],
    spots: [
      { id: 'cr-water', zone: 'open-water', label: 'open water', x: 72, y: 22 },
      { id: 'cr-coral', zone: 'coral', label: 'coral head', x: 28, y: 48 },
      { id: 'cr-fan', zone: 'sea-fan', label: 'sea fan', x: 58, y: 42 },
      { id: 'cr-sand', zone: 'sand', label: 'sandy bottom', x: 40, y: 78 },
      { id: 'cr-crevice', zone: 'crevice', label: 'rock crevice', x: 78, y: 62 },
      { id: 'cr-water-2', zone: 'open-water', label: 'open water', x: 46, y: 28 },
    ],
  },
  {
    id: 'desert-scrub',
    name: 'Desert and scrub',
    primaryHabitats: ['desert', 'scrubland'],
    fallbackHabitats: ['savanna', 'grassland'],
    spots: [
      { id: 'ds-sky', zone: 'sky', label: 'sky', x: 74, y: 16 },
      { id: 'ds-bush', zone: 'bush', label: 'tree and bush', x: 24, y: 48 },
      { id: 'ds-rock', zone: 'rock', label: 'rock', x: 62, y: 50 },
      { id: 'ds-burrow', zone: 'burrow', label: 'burrow', x: 38, y: 72 },
      { id: 'ds-dune', zone: 'dune', label: 'dune', x: 78, y: 74 },
      { id: 'ds-ground', zone: 'ground', label: 'ground', x: 50, y: 64 },
    ],
  },
];

export function sceneById(id: NotebookSceneId): SceneDefinition {
  return NOTEBOOK_SCENES.find((scene) => scene.id === id) ?? NOTEBOOK_SCENES[0];
}

const habitatsOf = (animal: GameAnimal): string[] => animal.habitatTypes.map(normalized);

const matchesHabitats = (animal: GameAnimal, habitats: string[]): boolean => {
  const wanted = new Set(habitats.map(normalized));
  return habitatsOf(animal).some((habitat) => wanted.has(habitat));
};

export function animalsForScene(animals: readonly GameAnimal[], scene: SceneDefinition): { animals: GameAnimal[]; usedFallback: boolean } {
  const primary = animals.filter((animal) => matchesHabitats(animal, scene.primaryHabitats));
  if (primary.length >= scene.spots.length || scene.fallbackHabitats.length === 0) {
    return { animals: primary, usedFallback: false };
  }
  const extra = animals.filter((animal) => (
    !primary.includes(animal) && matchesHabitats(animal, scene.fallbackHabitats)
  ));
  return { animals: [...primary, ...extra], usedFallback: extra.length > 0 };
}

export function animalKind(animal: GameAnimal): string {
  const kind = normalized(animal.kind ?? '');
  if (kind === 'mammal' || kind === 'mammalia') return 'mammal';
  if (kind === 'bird' || kind === 'aves') return 'bird';
  if (kind === 'amphibian' || kind === 'amphibia') return 'amphibian';
  if (kind === 'fish' || kind.includes('fish')) return 'fish';
  if (kind === 'reptile' || kind === 'reptilia') return 'reptile';
  if (kind === 'invertebrate' || kind === 'insect' || kind === 'insecta') return 'invertebrate';
  return kind || 'generic';
}

const zoneScore = (kind: string, zone: HabitatZone, sceneId: NotebookSceneId): number => {
  const preferred: Record<string, HabitatZone[]> = sceneId === 'coral-reef'
    ? {
      bird: ['open-water', 'sky'],
      fish: ['open-water', 'coral', 'crevice'],
      invertebrate: ['coral', 'sea-fan', 'sand', 'crevice'],
      mammal: ['open-water', 'sand'],
      reptile: ['sand', 'crevice', 'coral'],
      amphibian: ['sand', 'open-water'],
    }
    : sceneId === 'desert-scrub'
      ? {
        bird: ['sky', 'bush'],
        mammal: ['ground', 'burrow', 'bush', 'dune'],
        reptile: ['rock', 'ground', 'dune', 'burrow'],
        amphibian: ['burrow', 'ground'],
        invertebrate: ['bush', 'rock', 'ground'],
        fish: ['ground'],
      }
      : {
        bird: ['canopy', 'sky', 'trunk'],
        mammal: ['ground', 'trunk', 'canopy', 'understory'],
        reptile: ['trunk', 'ground', 'understory', 'rock'],
        amphibian: ['water', 'understory', 'ground'],
        fish: ['water'],
        invertebrate: ['understory', 'canopy', 'ground', 'trunk'],
      };
  const order = preferred[kind] ?? [];
  const index = order.indexOf(zone);
  return index === -1 ? 20 : index;
};

const shuffle = <T>(items: T[]): T[] => {
  const copy = [...items];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[swap]] = [copy[swap], copy[index]];
  }
  return copy;
};

export function drawWalk(
  animals: readonly GameAnimal[],
  scene: SceneDefinition,
  observedIds: ReadonlySet<number>,
): WalkAnimal[] {
  const pool = animalsForScene(animals, scene).animals;
  const walkSize = pool.length >= 6 ? 6 : pool.length >= 5 ? 5 : pool.length;
  const unseen = shuffle(pool.filter((animal) => !observedIds.has(animal.id)));
  const seen = shuffle(pool.filter((animal) => observedIds.has(animal.id)));
  const chosen = [...unseen, ...seen].slice(0, walkSize);
  const freeSpots = [...scene.spots];
  return chosen.map((animal) => {
    const kind = animalKind(animal);
    freeSpots.sort((left, right) => zoneScore(kind, left.zone, scene.id) - zoneScore(kind, right.zone, scene.id));
    const spot = freeSpots.shift() ?? scene.spots[0];
    return { animal, spot };
  });
}

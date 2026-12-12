import { Destination, GameAnimal, DangerLevel, ActivityPattern, Skittishness } from './game.models';

export const GAME_FACT_DEFAULTS = {
  rangeAreas: [] as string[],
  dangerLevel: 'Mild' as DangerLevel,
  activityPattern: 'Cathemeral' as ActivityPattern,
  skittishness: 'Medium' as Skittishness,
  handlingOk: false,
  isEndemic: false,
  endemicTo: [] as string[],
};

const dangerLevels: DangerLevel[] = ['Harmless', 'Mild', 'Venomous', 'Dangerous'];
const activityPatterns: ActivityPattern[] = ['Diurnal', 'Nocturnal', 'Crepuscular', 'Cathemeral'];
const skittishnessLevels: Skittishness[] = ['Low', 'Medium', 'High'];

const readString = (value: unknown): string | null =>
  typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;

const readStringList = (value: unknown): string[] | null => {
  if (value === null || value === undefined || (!Array.isArray(value) && typeof value !== 'string')) {
    return null;
  }

  const values = Array.isArray(value) ? value : [value];
  return values.filter((item): item is string => typeof item === 'string').map((item) => item.trim()).filter(Boolean);
};

const readEnum = <T extends string>(value: unknown, values: T[], fallback: T): T =>
  typeof value === 'string' && values.includes(value as T) ? (value as T) : fallback;

export function normalizeGameAnimal(value: unknown): GameAnimal | null {
  if (typeof value !== 'object' || value === null || !('id' in value)) {
    return null;
  }

  const animal = value as Record<string, unknown>;
  if (typeof animal['id'] !== 'number' || !Number.isSafeInteger(animal['id'])) {
    return null;
  }

  return {
    id: animal['id'],
    commonName: readString(animal['commonName']) ?? 'Unknown animal',
    scientificName: readString(animal['scientificName']),
    kind: readString(animal['taxonomicClass']) ?? readString(animal['kind']),
    habitat: readString(animal['habitat']),
    habitatTypes: readStringList(animal['habitatTypes']) ?? [],
    rangeRegion: readString(animal['rangeRegion']),
    rangeAreas: readStringList(animal['rangeAreas']) ?? [...GAME_FACT_DEFAULTS.rangeAreas],
    dangerLevel: readEnum(animal['dangerLevel'], dangerLevels, GAME_FACT_DEFAULTS.dangerLevel),
    activityPattern: readEnum(animal['activityPattern'], activityPatterns, GAME_FACT_DEFAULTS.activityPattern),
    skittishness: readEnum(animal['skittishness'], skittishnessLevels, GAME_FACT_DEFAULTS.skittishness),
    handlingOk: typeof animal['handlingOk'] === 'boolean' ? animal['handlingOk'] : GAME_FACT_DEFAULTS.handlingOk,
    isEndemic: typeof animal['isEndemic'] === 'boolean' ? animal['isEndemic'] : GAME_FACT_DEFAULTS.isEndemic,
    endemicTo: readStringList(animal['endemicTo']) ?? [...GAME_FACT_DEFAULTS.endemicTo],
  };
}

const normalized = (value: string): string => value.trim().toLocaleLowerCase('en');

export function animalsForDestination(animals: GameAnimal[], destination: Destination): GameAnimal[] {
  const area = normalized(destination.area);
  const habitats = new Set(destination.habitatTypes.map(normalized));

  return animals.filter((animal) => {
    const areaMatches = animal.rangeAreas.some((candidate) => {
      const normalizedArea = normalized(candidate);
      return normalizedArea === area || normalizedArea === 'worldwide';
    });
    const habitatMatches = animal.habitatTypes.some((habitat) => habitats.has(normalized(habitat)));
    return areaMatches && habitatMatches;
  });
}

export const DESTINATIONS: Destination[] = [
  {
    id: 'amazon',
    name: 'Amazon Rainforest',
    area: 'south america',
    areaType: 'continent',
    mapX: 328,
    mapY: 261,
    habitatTypes: ['tropical rainforest', 'forest', 'freshwater'],
    travelCost: 640,
    travelDays: 17,
  },
  {
    id: 'madagascar',
    name: 'Madagascar',
    area: 'africa',
    areaType: 'continent',
    mapX: 630,
    mapY: 303,
    habitatTypes: ['forest', 'tropical rainforest', 'grassland'],
    travelCost: 780,
    travelDays: 20,
    endemicAliases: ['Madagascar'],
  },
  {
    id: 'borneo',
    name: 'Borneo',
    area: 'asia',
    areaType: 'continent',
    mapX: 817,
    mapY: 247,
    habitatTypes: ['tropical rainforest', 'forest', 'wetland', 'freshwater'],
    travelCost: 590,
    travelDays: 15,
    endemicAliases: ['Borneo'],
  },
  {
    id: 'great-barrier-reef',
    name: 'Great Barrier Reef',
    area: 'oceania',
    areaType: 'continent',
    mapX: 906,
    mapY: 300,
    habitatTypes: ['ocean'],
    travelCost: 520,
    travelDays: 14,
  },
  {
    id: 'galapagos',
    name: 'Galápagos Islands',
    area: 'south america',
    areaType: 'continent',
    mapX: 250,
    mapY: 253,
    habitatTypes: ['ocean'],
    travelCost: 700,
    travelDays: 19,
    endemicAliases: ['Galápagos', 'Galapagos'],
  },
  {
    id: 'australian-outback',
    name: 'Australian Outback',
    area: 'oceania',
    areaType: 'continent',
    mapX: 869,
    mapY: 317,
    habitatTypes: ['desert', 'grassland'],
    travelCost: 620,
    travelDays: 16,
  },
  {
    id: 'scottish-highlands',
    name: 'Scottish Highlands',
    area: 'europe',
    areaType: 'continent',
    mapX: 489,
    mapY: 92,
    habitatTypes: ['mountains', 'forest', 'freshwater'],
    travelCost: 210,
    travelDays: 3,
  },
  {
    id: 'east-african-savanna',
    name: 'East African Savanna',
    area: 'africa',
    areaType: 'continent',
    mapX: 597,
    mapY: 258,
    habitatTypes: ['savanna', 'grassland', 'freshwater'],
    travelCost: 540,
    travelDays: 14,
  },
];
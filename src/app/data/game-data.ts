import { Destination, GameAnimal, DangerLevel, ActivityPattern, Skittishness } from './game.models';

export const GAME_FACT_DEFAULTS = {
  rangeAreas: [] as string[],
  dangerLevel: 'Mild' as DangerLevel,
  activityPattern: 'Cathemeral' as ActivityPattern,
  skittishness: 'Medium' as Skittishness,
  handlingOk: false,
  isEndemic: false,
  endemicTo: null as string | null,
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

const readNumber = (value: unknown): number | null =>
  typeof value === 'number' && Number.isFinite(value) ? value : null;

const readKnownEnum = <T extends string>(value: unknown, values: T[]): T | null =>
  typeof value === 'string' && values.includes(value as T) ? (value as T) : null;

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
    iucnStatus: readString(animal['iucnStatus']),
    lengthMmMax: readNumber(animal['lengthMmMax']),
    thumbnailUrl: readString(animal['thumbnailUrl']),
    isEndemic: typeof animal['isEndemic'] === 'boolean' ? animal['isEndemic'] : GAME_FACT_DEFAULTS.isEndemic,
    endemicTo: readString(animal['endemicTo']) ?? GAME_FACT_DEFAULTS.endemicTo,
    family: readString(animal['family']),
    profile: readString(animal['profile']),
    lengthMmMin: readNumber(animal['lengthMmMin']),
    weightGramsMin: readNumber(animal['weightGramsMin']),
    weightGramsMax: readNumber(animal['weightGramsMax']),
    lifespanMonthsMin: readNumber(animal['lifespanMonthsMin']),
    lifespanMonthsMax: readNumber(animal['lifespanMonthsMax']),
    heightMmMin: readNumber(animal['heightMmMin']),
    heightMmMax: readNumber(animal['heightMmMax']),
    wingspanMmMin: readNumber(animal['wingspanMmMin']),
    wingspanMmMax: readNumber(animal['wingspanMmMax']),
    activityPatternKnown: 'activityPatternKnown' in animal
      ? readKnownEnum(animal['activityPatternKnown'], activityPatterns)
      : readKnownEnum(animal['activityPattern'], activityPatterns),
  };
}

const normalized = (value: string): string => value.trim().normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('en');

const oceanHabitats = new Set(['ocean', 'deep sea']);
const oceanAreas = new Set(['Atlantic Ocean', 'Pacific Ocean', 'Indian Ocean', 'Arctic Ocean', 'Southern Ocean'].map(normalized));
export const isOceanArea = (area: string): boolean => oceanAreas.has(normalized(area));

export function animalsForDestination(animals: GameAnimal[], destination: Destination): GameAnimal[] {
  const areas = new Set(destination.areas.map(normalized));
  const habitats = new Set(destination.habitatTypes.map(normalized));
  const oceanPathRequiresAnyHabitat = new Set((destination.oceanPathRequiresAnyHabitat ?? []).map(normalized));
  const destinationHasOceanArea = destination.areas.some(isOceanArea);
  const destinationHasOceanHabitat = destination.habitatTypes.some((habitat) => oceanHabitats.has(normalized(habitat)));
  const endemicNames = [destination.name, ...(destination.endemicAliases ?? [])].map(normalized);

  return animals.filter((animal) => {
    const animalHasOceanHabitat = animal.habitatTypes.some((habitat) => oceanHabitats.has(normalized(habitat)));
    const endemicMatch = animal.isEndemic && animal.endemicTo !== null && endemicNames.includes(normalized(animal.endemicTo));
    return animal.habitatTypes.some((habitat) => {
      const habitatName = normalized(habitat);
      const oceanHabitat = oceanHabitats.has(habitatName);
      if (destination.isIsland && !oceanHabitat && !endemicMatch) {
        return false;
      }
      if (!oceanHabitat && animalHasOceanHabitat) {
        return false;
      }
      const habitatSupported = oceanHabitat
        ? destinationHasOceanArea && destinationHasOceanHabitat
          && (oceanPathRequiresAnyHabitat.size === 0
            || animal.habitatTypes.some((candidate) => oceanPathRequiresAnyHabitat.has(normalized(candidate))))
        : habitats.has(habitatName);
      if (!habitatSupported) {
        return false;
      }
      return animal.rangeAreas.some((candidate) => {
        const areaName = normalized(candidate);
        if (areaName === 'worldwide') {
          return !oceanHabitat;
        }
        return areas.has(areaName) && isOceanArea(candidate) === oceanHabitat;
      });
    });
  });
}

export const DESTINATIONS: Destination[] = [
  {
    id: 'amazon',
    name: 'Amazon Rainforest',
    areas: ['South America'],
    areaType: 'continent',
    mapX: 328,
    mapY: 261,
    habitatTypes: ['tropical rainforest', 'forest', 'freshwater'],
    travelCost: 640,
    isIsland: false,
    returnCost: 220,
    transitHubs: ['Quito', 'Manaus'],
    transportTypes: ['flight', 'flight', 'river crossing'],
  },
  {
    id: 'madagascar',
    name: 'Madagascar',
    areas: ['Africa', 'Indian Ocean'],
    areaType: 'continent',
    mapX: 630,
    mapY: 303,
    habitatTypes: ['forest', 'tropical rainforest', 'grassland', 'ocean'],
    travelCost: 780,
    endemicAliases: ['Madagascar'],
    isIsland: true,
    returnCost: 270,
    transitHubs: ['Addis Ababa'],
    arrivalHub: 'Antananarivo',
    transportTypes: ['flight'],
  },
  {
    id: 'borneo',
    name: 'Borneo',
    areas: ['Southeast Asia'],
    areaType: 'continent',
    mapX: 817,
    mapY: 247,
    habitatTypes: ['tropical rainforest', 'forest', 'wetland', 'freshwater'],
    travelCost: 590,
    endemicAliases: ['Borneo'],
    isIsland: false,
    returnCost: 210,
    transitHubs: ['Kuala Lumpur'],
    arrivalHub: 'Kota Kinabalu',
    transportTypes: ['flight', 'flight'],
  },
  {
    id: 'great-barrier-reef',
    name: 'Great Barrier Reef',
    areas: ['Australia', 'Pacific Ocean'],
    areaType: 'continent',
    mapX: 906,
    mapY: 300,
    habitatTypes: ['ocean'],
    oceanPathRequiresAnyHabitat: ['coral reef', 'coast'],
    travelCost: 520,
    permitPrice: 180,
    isIsland: false,
    returnCost: 190,
    transitHubs: ['Singapore', 'Cairns'],
    transportTypes: ['flight', 'flight', 'boat crossing'],
  },
  {
    id: 'galapagos',
    name: 'Galápagos Islands',
    areas: ['South America', 'Pacific Ocean'],
    areaType: 'continent',
    mapX: 250,
    mapY: 253,
    habitatTypes: ['ocean', 'forest', 'grassland', 'desert'],
    travelCost: 700,
    endemicAliases: ['Galápagos', 'Galapagos'],
    isIsland: true,
    permitPrice: 250,
    returnCost: 240,
    transitHubs: ['Madrid', 'Quito'],
    arrivalHub: 'Puerto Ayora',
    transportTypes: ['flight', 'flight', 'flight + ferry'],
  },
  {
    id: 'australian-outback',
    name: 'Australian Outback',
    areas: ['Australia'],
    areaType: 'continent',
    mapX: 869,
    mapY: 317,
    habitatTypes: ['desert', 'grassland', 'scrubland'],
    travelCost: 620,
    isIsland: false,
    returnCost: 215,
    transitHubs: ['Singapore', 'Alice Springs'],
    transportTypes: ['flight', 'flight', 'road transfer'],
  },
  {
    id: 'scottish-highlands',
    name: 'Scottish Highlands',
    areas: ['Europe'],
    areaType: 'continent',
    mapX: 489,
    mapY: 92,
    habitatTypes: ['mountains', 'forest', 'freshwater'],
    travelCost: 210,
    isIsland: false,
    returnCost: 75,
    transitHubs: ['London'],
    transportTypes: ['flight', 'train'],
  },
  {
    id: 'east-african-savanna',
    name: 'East African Savanna',
    areas: ['Africa'],
    areaType: 'continent',
    mapX: 597,
    mapY: 258,
    habitatTypes: ['savanna', 'grassland', 'freshwater'],
    travelCost: 540,
    isIsland: false,
    returnCost: 185,
    transitHubs: ['Doha', 'Arusha'],
    transportTypes: ['flight', 'flight', 'road transfer'],
  },
];
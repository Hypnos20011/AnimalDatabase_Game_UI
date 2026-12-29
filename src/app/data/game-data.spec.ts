import { describe, expect, it } from 'vitest';
import { animalsForDestination, DESTINATIONS, isOceanArea, normalizeGameAnimal } from './game-data';

describe('game data', () => {
  it('uses safe defaults for missing game facts and maps the API class to kind', () => {
    const animal = normalizeGameAnimal({
      id: 12,
      commonName: 'Forest glider',
      taxonomicClass: 'Mammalia',
      habitatTypes: ['forest'],
    });

    expect(animal).toMatchObject({
      kind: 'Mammalia',
      rangeAreas: [],
      dangerLevel: 'Mild',
      activityPattern: 'Cathemeral',
      skittishness: 'Medium',
      handlingOk: false,
      iucnStatus: null,
      lengthMmMax: null,
      thumbnailUrl: null,
      isEndemic: false,
      endemicTo: null,
    });
    expect(normalizeGameAnimal({ id: 13, endemicTo: 'Madagascar' })?.endemicTo).toBe('Madagascar');
  });

  it('keeps optional notebook facts from the animal list without changing game defaults', () => {
    expect(normalizeGameAnimal({
      id: 41,
      family: 'Accipitridae',
      profile: 'A canopy hunter.',
      lengthMmMin: 860,
      weightGramsMax: 9000,
      activityPattern: 'Diurnal',
    })).toMatchObject({
      family: 'Accipitridae',
      profile: 'A canopy hunter.',
      lengthMmMin: 860,
      weightGramsMax: 9000,
      activityPattern: 'Diurnal',
      activityPatternKnown: 'Diurnal',
    });
    expect(normalizeGameAnimal({ id: 42 })?.activityPatternKnown).toBeNull();
    expect(normalizeGameAnimal({ id: 42 })?.activityPattern).toBe('Cathemeral');
    const cached = normalizeGameAnimal({ id: 42 });
    expect(normalizeGameAnimal(cached)?.activityPattern).toBe('Cathemeral');
    expect(normalizeGameAnimal(cached)?.activityPatternKnown).toBeNull();
    expect(normalizeGameAnimal({
      id: 43,
      activityPattern: 'Nocturnal',
      activityPatternKnown: 'Always',
    })).toMatchObject({
      activityPattern: 'Nocturnal',
      activityPatternKnown: null,
    });
  });

  it('preserves API conservation status, maximum length and lazy thumbnail metadata', () => {
    expect(normalizeGameAnimal({
      id: 28,
      dangerLevel: 'Venomous',
      activityPattern: 'Nocturnal',
      skittishness: 'High',
      handlingOk: false,
      iucnStatus: 'Endangered',
      lengthMmMax: 24,
      thumbnailUrl: 'https://example.test/animal.webp',
    })).toMatchObject({
      dangerLevel: 'Venomous',
      activityPattern: 'Nocturnal',
      skittishness: 'High',
      handlingOk: false,
      iucnStatus: 'Endangered',
      lengthMmMax: 24,
      thumbnailUrl: 'https://example.test/animal.webp',
    });
  });

  it('matches island land species only when endemic and ocean species only through a matching ocean area', () => {
    const animals = [
      normalizeGameAnimal({ id: 1, rangeAreas: ['South America'], habitatTypes: ['OCEAN'] }),
      normalizeGameAnimal({ id: 2, rangeAreas: ['PACIFIC OCEAN'], habitatTypes: ['ocean'] }),
      normalizeGameAnimal({ id: 3, rangeAreas: ['worldwide'], habitatTypes: ['OCEAN'] }),
      normalizeGameAnimal({ id: 4, rangeAreas: ['Africa'], habitatTypes: ['ocean'] }),
      normalizeGameAnimal({ id: 5, rangeAreas: ['Pacific Ocean'], habitatTypes: ['savanna'] }),
      normalizeGameAnimal({ id: 6, rangeAreas: ['South America'], habitatTypes: ['forest'] }),
      normalizeGameAnimal({ id: 7, rangeAreas: ['South America'], habitatTypes: ['forest'], isEndemic: true, endemicTo: 'Galapagos' }),
      normalizeGameAnimal({ id: 8, rangeAreas: ['South America'], habitatTypes: ['grassland'], isEndemic: true, endemicTo: 'gALÁPAGOS' }),
      normalizeGameAnimal({ id: 9, rangeAreas: ['South America'], habitatTypes: ['deep sea'] }),
      normalizeGameAnimal({ id: 10, rangeAreas: ['Pacific Ocean'], habitatTypes: ['deep sea'] }),
    ].filter((animal) => animal !== null);

    expect(animalsForDestination(animals, DESTINATIONS[4]).map((animal) => animal.id)).toEqual([2, 7, 8, 10]);
  });

  it('classifies only the five explicit ocean names as ocean areas', () => {
    expect(['Atlantic Ocean', 'Pacific Ocean', 'Indian Ocean', 'Arctic Ocean', 'Southern Ocean'].every(isOceanArea)).toBe(true);
    expect(['Africa', 'Antarctica', 'Asia', 'Europe', 'North America', 'South America', 'Oceania', 'worldwide'].some(isOceanArea)).toBe(false);
  });

  it('does not match legacy Oceania range areas in the Outback or at the Reef', () => {
    const animal = normalizeGameAnimal({ id: 1, rangeAreas: ['oceania'], habitatTypes: ['desert', 'ocean'] });
    const outback = DESTINATIONS.find((destination) => destination.id === 'australian-outback');
    const reef = DESTINATIONS.find((destination) => destination.id === 'great-barrier-reef');

    expect(animal).not.toBeNull();
    expect(outback).toBeDefined();
    expect(reef).toBeDefined();
    if (!animal || !outback || !reef) return;
    expect(animalsForDestination([animal], outback)).toEqual([]);
    expect(animalsForDestination([animal], reef)).toEqual([]);
  });

  it('matches lowercase Australian, Pacific Ocean and Southeast Asian ranges to their destinations', () => {
    const animals = [
      normalizeGameAnimal({ id: 101, rangeAreas: ['new zealand'], habitatTypes: ['grassland'] }),
      normalizeGameAnimal({ id: 102, rangeAreas: ['australia'], habitatTypes: ['desert'] }),
      normalizeGameAnimal({ id: 103, rangeAreas: ['australia'], habitatTypes: ['scrubland'] }),
      normalizeGameAnimal({ id: 104, rangeAreas: ['australia', 'pacific ocean'], habitatTypes: ['ocean', 'coral reef'] }),
      normalizeGameAnimal({ id: 105, rangeAreas: ['atlantic ocean'], habitatTypes: ['ocean'] }),
      normalizeGameAnimal({ id: 106, rangeAreas: ['asia'], habitatTypes: ['forest', 'wetland'] }),
      normalizeGameAnimal({ id: 107, rangeAreas: ['southeast asia'], habitatTypes: ['forest'] }),
    ].filter((animal) => animal !== null);
    const outback = DESTINATIONS.find((destination) => destination.id === 'australian-outback');
    const reef = DESTINATIONS.find((destination) => destination.id === 'great-barrier-reef');
    const borneo = DESTINATIONS.find((destination) => destination.id === 'borneo');

    expect(outback).toBeDefined();
    expect(reef).toBeDefined();
    expect(borneo).toBeDefined();
    if (!outback || !reef || !borneo) return;
    expect(animalsForDestination(animals.filter((animal) => animal.id === 101), outback)).toEqual([]);
    expect(animalsForDestination(animals, outback).map((animal) => animal.id)).toEqual([102, 103]);
    expect(animalsForDestination(animals, reef).map((animal) => animal.id)).toEqual([104]);
    expect(animalsForDestination(animals, borneo).map((animal) => animal.id)).toEqual([107]);
  });

  it('keeps ocean-habitat animals off land paths and requires coastal habitat at the Reef', () => {
    const animals = [
      normalizeGameAnimal({ id: 417, commonName: 'Providence petrel', rangeAreas: ['australia'], habitatTypes: ['ocean', 'forest', 'grassland'] }),
      normalizeGameAnimal({ id: 200, commonName: 'Australian grassland animal', rangeAreas: ['australia'], habitatTypes: ['grassland'] }),
      normalizeGameAnimal({ id: 201, commonName: 'Freshwater ocean animal', rangeAreas: ['australia'], habitatTypes: ['ocean', 'freshwater'] }),
      normalizeGameAnimal({ id: 202, commonName: 'Reef animal', rangeAreas: ['pacific ocean'], habitatTypes: ['ocean', 'coral reef'] }),
      normalizeGameAnimal({ id: 203, commonName: 'Coastal animal', rangeAreas: ['pacific ocean'], habitatTypes: ['ocean', 'coast'] }),
      normalizeGameAnimal({ id: 204, commonName: 'Open-ocean animal', rangeAreas: ['pacific ocean'], habitatTypes: ['ocean'] }),
      normalizeGameAnimal({ id: 205, commonName: 'Island ocean animal', rangeAreas: ['pacific ocean'], habitatTypes: ['ocean', 'islands'] }),
      normalizeGameAnimal({ id: 206, commonName: 'Deep-sea animal', rangeAreas: ['pacific ocean'], habitatTypes: ['deep sea'] }),
      normalizeGameAnimal({ id: 207, commonName: 'Galápagos ocean animal', rangeAreas: ['pacific ocean'], habitatTypes: ['ocean'] }),
      normalizeGameAnimal({ id: 208, commonName: 'Madagascar ocean animal', rangeAreas: ['indian ocean'], habitatTypes: ['ocean'] }),
      normalizeGameAnimal({ id: 209, commonName: 'Endemic mixed-habitat animal', rangeAreas: ['south america'], habitatTypes: ['ocean', 'grassland'], isEndemic: true, endemicTo: 'Galápagos' }),
    ].filter((animal) => animal !== null);
    const outback = DESTINATIONS.find((destination) => destination.id === 'australian-outback');
    const reef = DESTINATIONS.find((destination) => destination.id === 'great-barrier-reef');
    const galapagos = DESTINATIONS.find((destination) => destination.id === 'galapagos');
    const madagascar = DESTINATIONS.find((destination) => destination.id === 'madagascar');

    expect(outback).toBeDefined();
    expect(reef).toBeDefined();
    expect(galapagos).toBeDefined();
    expect(madagascar).toBeDefined();
    if (!outback || !reef || !galapagos || !madagascar) return;
    expect(reef.oceanPathRequiresAnyHabitat).toEqual(['coral reef', 'coast']);
    expect(galapagos.oceanPathRequiresAnyHabitat).toBeUndefined();
    expect(madagascar.oceanPathRequiresAnyHabitat).toBeUndefined();
    expect(animalsForDestination(animals, outback).map((animal) => animal.id)).toEqual([200]);
    expect(animalsForDestination(animals, reef).map((animal) => animal.id)).toEqual([202, 203]);
    expect(animalsForDestination(animals, galapagos).map((animal) => animal.id)).toEqual([202, 203, 204, 205, 206, 207]);
    expect(animalsForDestination(animals, madagascar).map((animal) => animal.id)).toEqual([208]);
  });

  it('keeps worldwide matching for land destinations but not the ocean path', () => {
    const landAnimal = normalizeGameAnimal({ id: 1, rangeAreas: ['worldwide'], habitatTypes: ['forest'] });
    const oceanAnimal = normalizeGameAnimal({ id: 2, rangeAreas: ['worldwide'], habitatTypes: ['ocean'] });
    const borneo = DESTINATIONS.find((destination) => destination.id === 'borneo');
    const reef = DESTINATIONS.find((destination) => destination.id === 'great-barrier-reef');

    expect(landAnimal).not.toBeNull();
    expect(oceanAnimal).not.toBeNull();
    expect(borneo).toBeDefined();
    expect(reef).toBeDefined();
    if (!landAnimal || !oceanAnimal || !borneo || !reef) return;
    expect(animalsForDestination([landAnimal], borneo)).toEqual([landAnimal]);
    expect(animalsForDestination([oceanAnimal], reef)).toEqual([]);
  });

  it('matches the live handleable blotched blue-tongued skink in the Australian Outback', () => {
    const skink = normalizeGameAnimal({
      id: 367,
      commonName: 'Blotched blue-tongued skink',
      scientificName: 'Tiliqua nigrolutea',
      rangeAreas: ['australia'],
      habitatTypes: ['scrubland'],
      dangerLevel: 'Harmless',
      activityPattern: 'Diurnal',
      handlingOk: true,
    });
    const outback = DESTINATIONS.find((destination) => destination.id === 'australian-outback');

    expect(skink).not.toBeNull();
    expect(outback).toBeDefined();
    if (!skink || !outback) return;
    expect(animalsForDestination([skink], outback)).toEqual([skink]);
  });

  it('matches a Pacific Ocean whale only at destinations with ocean habitats', () => {
    const whale = normalizeGameAnimal({ id: 1, commonName: 'Pacific whale', rangeAreas: ['Pacific Ocean'], habitatTypes: ['ocean', 'coral reef'] });
    expect(whale).not.toBeNull();
    if (!whale) {
      return;
    }

    expect(animalsForDestination([whale], DESTINATIONS[2])).toEqual([]);
    expect(animalsForDestination([whale], DESTINATIONS[3])).toEqual([whale]);
    expect(animalsForDestination([whale], DESTINATIONS[4])).toEqual([whale]);
  });

  it('keeps an Africa ocean-only African penguin out of the East African Savanna pool', () => {
    const penguin = normalizeGameAnimal({
      id: 341,
      commonName: 'African penguin',
      scientificName: 'Spheniscus demersus',
      rangeAreas: ['africa'],
      habitatTypes: ['ocean'],
    });

    expect(penguin).not.toBeNull();
    expect(animalsForDestination(penguin ? [penguin] : [], DESTINATIONS[7])).toEqual([]);
  });

  it('keeps the screenshot species in the East African Savanna pool only through matching ranges and habitats', () => {
    const animals = [
      normalizeGameAnimal({ id: 90, commonName: 'Aardvark', rangeAreas: ['africa'], habitatTypes: ['savanna'] }),
      normalizeGameAnimal({ id: 422, commonName: 'Pink-backed pelican', rangeAreas: ['africa', 'asia'], habitatTypes: ['wetland', 'freshwater'] }),
      normalizeGameAnimal({ id: 289, commonName: 'Transvaal grass lizard', rangeAreas: ['africa'], habitatTypes: ['grassland', 'mountains'] }),
    ].filter((animal) => animal !== null);

    expect(animalsForDestination(animals, DESTINATIONS[7]).map((animal) => animal.id)).toEqual([90, 422, 289]);
  });

  it('matches Madagascar endemic names and pairs continents with land habitats', () => {
    const animals = [
      normalizeGameAnimal({ id: 1, rangeAreas: ['Africa'], habitatTypes: ['grassland'], isEndemic: true, endemicTo: 'MADAGASCAR' }),
      normalizeGameAnimal({ id: 2, rangeAreas: ['Africa'], habitatTypes: ['forest'], endemicTo: 'Madagascar' }),
      normalizeGameAnimal({ id: 3, rangeAreas: ['Africa'], habitatTypes: ['forest'], isEndemic: true }),
      normalizeGameAnimal({ id: 4, rangeAreas: ['Africa'], habitatTypes: ['ocean'] }),
      normalizeGameAnimal({ id: 5, rangeAreas: ['Indian Ocean'], habitatTypes: ['deep sea'] }),
      normalizeGameAnimal({ id: 6, rangeAreas: ['Indian Ocean'], habitatTypes: ['ocean'] }),
      normalizeGameAnimal({ id: 7, rangeAreas: ['Europe'], habitatTypes: ['forest'], isEndemic: true, endemicTo: 'Madagascar' }),
    ].filter((animal) => animal !== null);

    expect(animalsForDestination(animals, DESTINATIONS[1]).map((animal) => animal.id)).toEqual([1, 5, 6]);
    expect(animalsForDestination(animals, DESTINATIONS[0]).map((animal) => animal.id)).toEqual([]);
  });

  it('uses the real area names, island flags, transport hubs and Galápagos habitats', () => {
    expect(DESTINATIONS.map((destination) => [destination.id, destination.areas])).toEqual([
      ['amazon', ['South America']],
      ['madagascar', ['Africa', 'Indian Ocean']],
      ['borneo', ['Southeast Asia']],
      ['great-barrier-reef', ['Australia', 'Pacific Ocean']],
      ['galapagos', ['South America', 'Pacific Ocean']],
      ['australian-outback', ['Australia']],
      ['scottish-highlands', ['Europe']],
      ['east-african-savanna', ['Africa']],
    ]);
    expect(DESTINATIONS.map((destination) => [destination.id, destination.habitatTypes])).toEqual([
      ['amazon', ['tropical rainforest', 'forest', 'freshwater']],
      ['madagascar', ['forest', 'tropical rainforest', 'grassland', 'ocean']],
      ['borneo', ['tropical rainforest', 'forest', 'wetland', 'freshwater']],
      ['great-barrier-reef', ['ocean']],
      ['galapagos', ['ocean', 'forest', 'grassland', 'desert']],
      ['australian-outback', ['desert', 'grassland', 'scrubland']],
      ['scottish-highlands', ['mountains', 'forest', 'freshwater']],
      ['east-african-savanna', ['savanna', 'grassland', 'freshwater']],
    ]);
    expect(DESTINATIONS.filter((destination) => destination.isIsland).map((destination) => destination.id)).toEqual(['madagascar', 'galapagos']);
    expect(DESTINATIONS.every((destination) => destination.transitHubs.length === 1 || destination.transitHubs.length === 2)).toBe(true);
    expect(DESTINATIONS).toHaveLength(8);
  });

  it('rejects records without a valid numeric ID', () => {
    expect(normalizeGameAnimal({ id: '12' })).toBeNull();
    expect(normalizeGameAnimal(null)).toBeNull();
    expect(normalizeGameAnimal({ id: 1.5 })).toBeNull();
    expect(normalizeGameAnimal({ id: Number.NaN })).toBeNull();
    expect(normalizeGameAnimal({ id: Number.MAX_SAFE_INTEGER + 1 })).toBeNull();
  });

  it('falls back to safe defaults for unknown traits, blank names, and non-finite lengths', () => {
    expect(normalizeGameAnimal({
      id: 41,
      commonName: '   ',
      kind: 'Aves',
      habitatTypes: 'forest',
      rangeAreas: 'Europe',
      dangerLevel: 'Extreme',
      activityPattern: 'Always',
      skittishness: 'Skittish',
      lengthMmMax: Number.POSITIVE_INFINITY,
    })).toMatchObject({
      commonName: 'Unknown animal',
      kind: 'Aves',
      habitatTypes: ['forest'],
      rangeAreas: ['Europe'],
      dangerLevel: 'Mild',
      activityPattern: 'Cathemeral',
      skittishness: 'Medium',
      lengthMmMax: null,
    });
  });

  it('matches Scottish Highlands animals by European range and mountain, forest, or freshwater habitat', () => {
    const animals = [
      normalizeGameAnimal({ id: 35, commonName: 'Chamois', rangeAreas: ['Europe'], habitatTypes: ['mountains'] }),
      normalizeGameAnimal({ id: 42, commonName: 'Highland forest animal', rangeAreas: ['europe'], habitatTypes: ['forest'] }),
      normalizeGameAnimal({ id: 43, commonName: 'Amazon forest animal', rangeAreas: ['South America'], habitatTypes: ['forest'] }),
      normalizeGameAnimal({ id: 44, commonName: 'European ocean animal', rangeAreas: ['Europe'], habitatTypes: ['ocean'] }),
    ].filter((animal) => animal !== null);
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands');

    expect(highlands).toBeDefined();
    if (!highlands) return;
    expect(animalsForDestination(animals, highlands).map((animal) => animal.id)).toEqual([35, 42]);
  });

  it('matches Amazon animals by South American range and rainforest, forest, or freshwater habitat', () => {
    const animals = [
      normalizeGameAnimal({ id: 51, commonName: 'Amazon forest animal', rangeAreas: ['South America'], habitatTypes: ['forest'] }),
      normalizeGameAnimal({ id: 52, commonName: 'Amazon rainforest animal', rangeAreas: ['south america'], habitatTypes: ['tropical rainforest'] }),
      normalizeGameAnimal({ id: 53, commonName: 'Amazon river animal', rangeAreas: ['South America'], habitatTypes: ['freshwater'] }),
      normalizeGameAnimal({ id: 54, commonName: 'Worldwide forest animal', rangeAreas: ['worldwide'], habitatTypes: ['forest'] }),
      normalizeGameAnimal({ id: 55, commonName: 'European forest animal', rangeAreas: ['Europe'], habitatTypes: ['forest'] }),
      normalizeGameAnimal({ id: 56, commonName: 'Unranged forest animal', rangeAreas: [], habitatTypes: ['forest'] }),
      normalizeGameAnimal({ id: 57, commonName: 'Amazon ocean animal', rangeAreas: ['South America'], habitatTypes: ['ocean'] }),
    ].filter((animal) => animal !== null);
    const amazon = DESTINATIONS.find((destination) => destination.id === 'amazon');

    expect(amazon).toBeDefined();
    if (!amazon) return;
    expect(animalsForDestination(animals, amazon).map((animal) => animal.id)).toEqual([51, 52, 53, 54]);
  });

  it('does not count animals without a range area at any destination', () => {
    const unranged = normalizeGameAnimal({ id: 58, commonName: 'Unranged animal', rangeAreas: [], habitatTypes: ['forest', 'mountains', 'grassland'] });

    expect(unranged).not.toBeNull();
    if (!unranged) return;
    expect(DESTINATIONS.every((destination) => animalsForDestination([unranged], destination).length === 0)).toBe(true);
  });

  it('matches Galápagos desert animals only when they are endemic', () => {
    const animals = [
      normalizeGameAnimal({ id: 71, commonName: 'Galápagos desert endemic', rangeAreas: ['South America'], habitatTypes: ['desert'], isEndemic: true, endemicTo: 'Galápagos' }),
      normalizeGameAnimal({ id: 72, commonName: 'South American desert animal', rangeAreas: ['South America'], habitatTypes: ['desert'] }),
      normalizeGameAnimal({ id: 73, commonName: 'Galápagos forest endemic', rangeAreas: ['South America'], habitatTypes: ['forest'], isEndemic: true, endemicTo: 'Galapagos' }),
    ].filter((animal) => animal !== null);
    const galapagos = DESTINATIONS.find((destination) => destination.id === 'galapagos');

    expect(galapagos).toBeDefined();
    if (!galapagos) return;
    expect(animalsForDestination(animals, galapagos).map((animal) => animal.id)).toEqual([71, 73]);
  });

  it('matches Borneo animals by Southeast Asian range and rainforest, forest, wetland, or freshwater habitat', () => {
    const animals = [
      normalizeGameAnimal({ id: 61, commonName: 'Borneo wetland animal', rangeAreas: ['Southeast Asia'], habitatTypes: ['wetland'] }),
      normalizeGameAnimal({ id: 62, commonName: 'Borneo river animal', rangeAreas: ['southeast asia'], habitatTypes: ['freshwater'] }),
      normalizeGameAnimal({ id: 63, commonName: 'Borneo rainforest animal', rangeAreas: ['Southeast Asia'], habitatTypes: ['tropical rainforest'] }),
      normalizeGameAnimal({ id: 64, commonName: 'Worldwide wetland animal', rangeAreas: ['worldwide'], habitatTypes: ['wetland'] }),
      normalizeGameAnimal({ id: 65, commonName: 'Asian wetland animal', rangeAreas: ['Asia'], habitatTypes: ['wetland'] }),
      normalizeGameAnimal({ id: 66, commonName: 'Borneo ocean animal', rangeAreas: ['Southeast Asia'], habitatTypes: ['ocean'] }),
    ].filter((animal) => animal !== null);
    const borneo = DESTINATIONS.find((destination) => destination.id === 'borneo');

    expect(borneo).toBeDefined();
    if (!borneo) return;
    expect(animalsForDestination(animals, borneo).map((animal) => animal.id)).toEqual([61, 62, 63, 64]);
  });

  it('matches remaining land habitats and drops non-string range or habitat list items', () => {
    const animals = [
      normalizeGameAnimal({ id: 81, commonName: 'Outback grassland animal', rangeAreas: ['Australia'], habitatTypes: ['grassland'] }),
      normalizeGameAnimal({ id: 82, commonName: 'African grassland animal', rangeAreas: ['Africa'], habitatTypes: ['grassland'] }),
      normalizeGameAnimal({ id: 83, commonName: 'Highland river animal', rangeAreas: ['Europe'], habitatTypes: ['freshwater'] }),
      normalizeGameAnimal({ id: 84, commonName: 'Amazon river animal', rangeAreas: ['South America'], habitatTypes: ['freshwater'] }),
      normalizeGameAnimal({ id: 85, commonName: 'Madagascar rainforest endemic', rangeAreas: ['Africa'], habitatTypes: ['tropical rainforest'], isEndemic: true, endemicTo: 'Madagascar' }),
      normalizeGameAnimal({ id: 86, commonName: 'African rainforest animal', rangeAreas: ['Africa'], habitatTypes: ['tropical rainforest'] }),
    ].filter((animal) => animal !== null);
    const outback = DESTINATIONS.find((destination) => destination.id === 'australian-outback');
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands');
    const madagascar = DESTINATIONS.find((destination) => destination.id === 'madagascar');
    const cleaned = normalizeGameAnimal({
      id: 87,
      commonName: 'Cleaned record',
      habitatTypes: ['forest', 12, '  ', 'mountains'],
      rangeAreas: ['Europe', null, '  '],
    });

    expect(outback).toBeDefined();
    expect(highlands).toBeDefined();
    expect(madagascar).toBeDefined();
    if (!outback || !highlands || !madagascar) return;
    expect(animalsForDestination(animals, outback).map((animal) => animal.id)).toEqual([81]);
    expect(animalsForDestination(animals, highlands).map((animal) => animal.id)).toEqual([83]);
    expect(animalsForDestination(animals, madagascar).map((animal) => animal.id)).toEqual([85]);
    expect(cleaned).toMatchObject({
      habitatTypes: ['forest', 'mountains'],
      rangeAreas: ['Europe'],
    });
  });

  it('keeps worldwide and non-endemic land animals off island destinations', () => {
    const animals = [
      normalizeGameAnimal({ id: 91, commonName: 'Worldwide forest animal', rangeAreas: ['worldwide'], habitatTypes: ['forest'] }),
      normalizeGameAnimal({ id: 92, commonName: 'Madagascar forest endemic', rangeAreas: ['Africa'], habitatTypes: ['forest'], isEndemic: true, endemicTo: 'Madagascar' }),
      normalizeGameAnimal({ id: 93, commonName: 'African forest animal', rangeAreas: ['Africa'], habitatTypes: ['forest'] }),
      normalizeGameAnimal({ id: 94, commonName: 'Galápagos grassland endemic', rangeAreas: ['South America'], habitatTypes: ['grassland'], isEndemic: true, endemicTo: 'Galápagos' }),
      normalizeGameAnimal({ id: 95, commonName: 'South American forest animal', rangeAreas: ['South America'], habitatTypes: ['forest'] }),
    ].filter((animal) => animal !== null);
    const madagascar = DESTINATIONS.find((destination) => destination.id === 'madagascar');
    const galapagos = DESTINATIONS.find((destination) => destination.id === 'galapagos');
    const amazon = DESTINATIONS.find((destination) => destination.id === 'amazon');

    expect(madagascar).toBeDefined();
    expect(galapagos).toBeDefined();
    expect(amazon).toBeDefined();
    if (!madagascar || !galapagos || !amazon) return;
    expect(animalsForDestination(animals, madagascar).map((animal) => animal.id)).toEqual([92]);
    expect(animalsForDestination(animals, galapagos).map((animal) => animal.id)).toEqual([94]);
    expect(animalsForDestination(animals, amazon).map((animal) => animal.id)).toEqual([91, 95]);
  });

  it('matches Madagascar grassland endemics and keeps worldwide ocean animals off the island', () => {
    const animals = [
      normalizeGameAnimal({ id: 96, commonName: 'Worldwide ocean animal', rangeAreas: ['worldwide'], habitatTypes: ['ocean'] }),
      normalizeGameAnimal({ id: 97, commonName: 'Madagascar grassland endemic', rangeAreas: ['Africa'], habitatTypes: ['grassland'], isEndemic: true, endemicTo: 'Madagascar' }),
      normalizeGameAnimal({ id: 98, commonName: 'African grassland animal', rangeAreas: ['Africa'], habitatTypes: ['grassland'] }),
      normalizeGameAnimal({ id: 99, commonName: 'Indian Ocean animal', rangeAreas: ['Indian Ocean'], habitatTypes: ['ocean'] }),
    ].filter((animal) => animal !== null);
    const madagascar = DESTINATIONS.find((destination) => destination.id === 'madagascar');

    expect(madagascar).toBeDefined();
    if (!madagascar) return;
    expect(animalsForDestination(animals, madagascar).map((animal) => animal.id)).toEqual([97, 99]);
  });

  it('keeps unmatched habitats, worldwide ocean animals, and the wrong island endemics out of destination pools', () => {
    const animals = [
      normalizeGameAnimal({ id: 110, commonName: 'Amazon grassland animal', rangeAreas: ['South America'], habitatTypes: ['grassland'] }),
      normalizeGameAnimal({ id: 111, commonName: 'Savanna river animal', rangeAreas: ['Africa'], habitatTypes: ['freshwater'] }),
      normalizeGameAnimal({ id: 112, commonName: 'Worldwide ocean animal', rangeAreas: ['worldwide'], habitatTypes: ['ocean'] }),
      normalizeGameAnimal({ id: 113, commonName: 'Pacific Ocean animal', rangeAreas: ['Pacific Ocean'], habitatTypes: ['ocean'] }),
      normalizeGameAnimal({ id: 114, commonName: 'Madagascar forest endemic', rangeAreas: ['Africa'], habitatTypes: ['forest'], isEndemic: true, endemicTo: 'Madagascar' }),
      normalizeGameAnimal({ id: 115, commonName: 'Galápagos forest endemic', rangeAreas: ['South America'], habitatTypes: ['forest'], isEndemic: true, endemicTo: 'Galápagos' }),
    ].filter((animal) => animal !== null);
    const amazon = DESTINATIONS.find((destination) => destination.id === 'amazon');
    const savanna = DESTINATIONS.find((destination) => destination.id === 'east-african-savanna');
    const galapagos = DESTINATIONS.find((destination) => destination.id === 'galapagos');
    const madagascar = DESTINATIONS.find((destination) => destination.id === 'madagascar');

    expect(amazon).toBeDefined();
    expect(savanna).toBeDefined();
    expect(galapagos).toBeDefined();
    expect(madagascar).toBeDefined();
    if (!amazon || !savanna || !galapagos || !madagascar) return;
    expect(animalsForDestination(animals.filter((animal) => animal.id === 110), amazon)).toEqual([]);
    expect(animalsForDestination(animals, savanna).map((animal) => animal.id)).toEqual([111]);
    expect(animalsForDestination(animals, galapagos).map((animal) => animal.id)).toEqual([113, 115]);
    expect(animalsForDestination(animals, madagascar).map((animal) => animal.id)).toEqual([114]);
  });

  it('keeps mixed ocean and land animals off land paths and requires an ocean range at Galápagos', () => {
    const animals = [
      normalizeGameAnimal({ id: 201, commonName: 'Amazon mixed animal', rangeAreas: ['South America'], habitatTypes: ['ocean', 'forest'] }),
      normalizeGameAnimal({ id: 202, commonName: 'Highland mixed animal', rangeAreas: ['Europe'], habitatTypes: ['ocean', 'mountains'] }),
      normalizeGameAnimal({ id: 203, commonName: 'South American ocean animal', rangeAreas: ['South America'], habitatTypes: ['ocean'] }),
      normalizeGameAnimal({ id: 204, commonName: 'Pacific Ocean animal', rangeAreas: ['Pacific Ocean'], habitatTypes: ['ocean'] }),
    ].filter((animal) => animal !== null);
    const amazon = DESTINATIONS.find((destination) => destination.id === 'amazon');
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands');
    const galapagos = DESTINATIONS.find((destination) => destination.id === 'galapagos');

    expect(amazon).toBeDefined();
    expect(highlands).toBeDefined();
    expect(galapagos).toBeDefined();
    if (!amazon || !highlands || !galapagos) return;
    expect(animalsForDestination(animals, amazon)).toEqual([]);
    expect(animalsForDestination(animals, highlands)).toEqual([]);
    expect(animalsForDestination(animals, galapagos).map((animal) => animal.id)).toEqual([204]);
  });

  it('keeps Arctic and Southern Ocean animals off destinations that do not include those oceans', () => {
    const animals = [
      normalizeGameAnimal({ id: 301, commonName: 'Arctic ocean animal', rangeAreas: ['Arctic Ocean'], habitatTypes: ['ocean'] }),
      normalizeGameAnimal({ id: 302, commonName: 'Southern ocean animal', rangeAreas: ['Southern Ocean'], habitatTypes: ['ocean', 'coral reef'] }),
      normalizeGameAnimal({ id: 303, commonName: 'Atlantic ocean animal', rangeAreas: ['Atlantic Ocean'], habitatTypes: ['ocean'] }),
    ].filter((animal) => animal !== null);
    const reef = DESTINATIONS.find((destination) => destination.id === 'great-barrier-reef');
    const galapagos = DESTINATIONS.find((destination) => destination.id === 'galapagos');
    const madagascar = DESTINATIONS.find((destination) => destination.id === 'madagascar');

    expect(reef).toBeDefined();
    expect(galapagos).toBeDefined();
    expect(madagascar).toBeDefined();
    if (!reef || !galapagos || !madagascar) return;
    expect(animalsForDestination(animals, reef)).toEqual([]);
    expect(animalsForDestination(animals, galapagos)).toEqual([]);
    expect(animalsForDestination(animals, madagascar)).toEqual([]);
  });

  it('keeps Indian Ocean animals off Pacific destinations', () => {
    const animals = [
      normalizeGameAnimal({ id: 305, commonName: 'Indian Ocean animal', rangeAreas: ['Indian Ocean'], habitatTypes: ['ocean', 'coral reef'] }),
      normalizeGameAnimal({ id: 306, commonName: 'Pacific Ocean animal', rangeAreas: ['Pacific Ocean'], habitatTypes: ['ocean', 'coral reef'] }),
    ].filter((animal) => animal !== null);
    const reef = DESTINATIONS.find((destination) => destination.id === 'great-barrier-reef');
    const galapagos = DESTINATIONS.find((destination) => destination.id === 'galapagos');
    const madagascar = DESTINATIONS.find((destination) => destination.id === 'madagascar');

    expect(reef).toBeDefined();
    expect(galapagos).toBeDefined();
    expect(madagascar).toBeDefined();
    if (!reef || !galapagos || !madagascar) return;
    expect(animalsForDestination(animals, reef).map((animal) => animal.id)).toEqual([306]);
    expect(animalsForDestination(animals, galapagos).map((animal) => animal.id)).toEqual([306]);
    expect(animalsForDestination(animals, madagascar).map((animal) => animal.id)).toEqual([305]);
  });

  it('keeps animals with no habitats or unmatched continents out of every destination pool', () => {
    const animals = [
      normalizeGameAnimal({ id: 401, commonName: 'Habitatless highland animal', rangeAreas: ['Europe'], habitatTypes: [] }),
      normalizeGameAnimal({ id: 402, commonName: 'North American forest animal', rangeAreas: ['North America'], habitatTypes: ['forest'] }),
      normalizeGameAnimal({ id: 403, commonName: 'Antarctic grassland animal', rangeAreas: ['Antarctica'], habitatTypes: ['grassland'] }),
      normalizeGameAnimal({ id: 404, commonName: 'Worldwide highland forest animal', rangeAreas: ['worldwide'], habitatTypes: ['forest'] }),
      normalizeGameAnimal({ id: 405, commonName: 'Galápagos wetland endemic', rangeAreas: ['South America'], habitatTypes: ['wetland'], isEndemic: true, endemicTo: 'Galápagos' }),
    ].filter((animal) => animal !== null);
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands');
    const amazon = DESTINATIONS.find((destination) => destination.id === 'amazon');
    const galapagos = DESTINATIONS.find((destination) => destination.id === 'galapagos');

    expect(highlands).toBeDefined();
    expect(amazon).toBeDefined();
    expect(galapagos).toBeDefined();
    if (!highlands || !amazon || !galapagos) return;
    expect(animalsForDestination(animals, highlands).map((animal) => animal.id)).toEqual([404]);
    expect(animalsForDestination(animals, amazon).map((animal) => animal.id)).toEqual([404]);
    expect(animalsForDestination(animals, galapagos)).toEqual([]);
    expect(DESTINATIONS.every((destination) => animalsForDestination(animals.filter((animal) => animal.id !== 404), destination).length === 0)).toBe(true);
  });

  it('matches padded range and habitat names after trimming and case folding', () => {
    const animal = normalizeGameAnimal({
      id: 304,
      commonName: 'Padded highland animal',
      rangeAreas: [' Europe '],
      habitatTypes: [' Mountains '],
    });
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands');

    expect(animal).toMatchObject({ rangeAreas: ['Europe'], habitatTypes: ['Mountains'] });
    expect(highlands).toBeDefined();
    if (!animal || !highlands) return;
    expect(animalsForDestination([animal], highlands)).toEqual([animal]);
  });

  it('matches worldwide freshwater animals at freshwater land sites and keeps ocean-range island endemics off the land path', () => {
    const worldwideRiver = normalizeGameAnimal({
      id: 501,
      commonName: 'Worldwide river animal',
      rangeAreas: ['worldwide'],
      habitatTypes: ['freshwater'],
    });
    const galapagosOceanRangeEndemic = normalizeGameAnimal({
      id: 502,
      commonName: 'Galápagos forest endemic with an ocean range',
      rangeAreas: ['Pacific Ocean'],
      habitatTypes: ['forest'],
      isEndemic: true,
      endemicTo: 'Galápagos',
    });
    const amazon = DESTINATIONS.find((destination) => destination.id === 'amazon');
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands');
    const outback = DESTINATIONS.find((destination) => destination.id === 'australian-outback');
    const galapagos = DESTINATIONS.find((destination) => destination.id === 'galapagos');
    const reef = DESTINATIONS.find((destination) => destination.id === 'great-barrier-reef');

    expect(worldwideRiver).not.toBeNull();
    expect(galapagosOceanRangeEndemic).not.toBeNull();
    expect(amazon).toBeDefined();
    expect(highlands).toBeDefined();
    expect(outback).toBeDefined();
    expect(galapagos).toBeDefined();
    expect(reef).toBeDefined();
    if (!worldwideRiver || !galapagosOceanRangeEndemic || !amazon || !highlands || !outback || !galapagos || !reef) return;
    expect(animalsForDestination([worldwideRiver], amazon)).toEqual([worldwideRiver]);
    expect(animalsForDestination([worldwideRiver], highlands)).toEqual([worldwideRiver]);
    expect(animalsForDestination([worldwideRiver], outback)).toEqual([]);
    expect(animalsForDestination([worldwideRiver], reef)).toEqual([]);
    expect(animalsForDestination([galapagosOceanRangeEndemic], galapagos)).toEqual([]);
  });

  it('keeps unmatched African mountain and wetland animals out of the East African Savanna pool', () => {
    const animals = [
      normalizeGameAnimal({ id: 601, commonName: 'African mountain animal', rangeAreas: ['Africa'], habitatTypes: ['mountains'] }),
      normalizeGameAnimal({ id: 602, commonName: 'African wetland animal', rangeAreas: ['Africa'], habitatTypes: ['wetland'] }),
      normalizeGameAnimal({ id: 603, commonName: 'African savanna animal', rangeAreas: ['Africa'], habitatTypes: ['savanna'] }),
    ].filter((animal) => animal !== null);
    const savanna = DESTINATIONS.find((destination) => destination.id === 'east-african-savanna');

    expect(savanna).toBeDefined();
    if (!savanna) return;
    expect(animalsForDestination(animals, savanna).map((animal) => animal.id)).toEqual([603]);
  });
});
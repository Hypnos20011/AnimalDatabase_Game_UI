import { describe, expect, it } from 'vitest';
import { animalsForDestination, DESTINATIONS, normalizeGameAnimal } from './game-data';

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
      isEndemic: false,
      endemicTo: null,
    });
    expect(normalizeGameAnimal({ id: 13, endemicTo: 'Madagascar' })?.endemicTo).toBe('Madagascar');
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

  it('matches Madagascar endemic names and pairs continents with land habitats', () => {
    const animals = [
      normalizeGameAnimal({ id: 1, rangeAreas: ['Africa'], habitatTypes: ['grassland'], isEndemic: true, endemicTo: 'MADAGASCAR' }),
      normalizeGameAnimal({ id: 2, rangeAreas: ['Africa'], habitatTypes: ['forest'], endemicTo: 'Madagascar' }),
      normalizeGameAnimal({ id: 3, rangeAreas: ['Africa'], habitatTypes: ['ocean'] }),
      normalizeGameAnimal({ id: 4, rangeAreas: ['Indian Ocean'], habitatTypes: ['deep sea'] }),
      normalizeGameAnimal({ id: 5, rangeAreas: ['Europe'], habitatTypes: ['forest'], isEndemic: true, endemicTo: 'Madagascar' }),
    ].filter((animal) => animal !== null);

    expect(animalsForDestination(animals, DESTINATIONS[1]).map((animal) => animal.id)).toEqual([1, 4]);
    expect(animalsForDestination(animals, DESTINATIONS[0]).map((animal) => animal.id)).toEqual([]);
  });

  it('uses the real area names, island flags, transport hubs and Galápagos habitats', () => {
    expect(DESTINATIONS.map((destination) => [destination.id, destination.areas])).toEqual([
      ['amazon', ['South America']],
      ['madagascar', ['Africa', 'Indian Ocean']],
      ['borneo', ['Asia', 'Pacific Ocean']],
      ['great-barrier-reef', ['Oceania', 'Pacific Ocean']],
      ['galapagos', ['South America', 'Pacific Ocean']],
      ['australian-outback', ['Oceania']],
      ['scottish-highlands', ['Europe']],
      ['east-african-savanna', ['Africa']],
    ]);
    expect(DESTINATIONS[4].habitatTypes).toEqual(['ocean', 'forest', 'grassland', 'desert']);
    expect(DESTINATIONS.filter((destination) => destination.isIsland).map((destination) => destination.id)).toEqual(['madagascar', 'galapagos']);
    expect(DESTINATIONS.every((destination) => destination.transitHubs.length === 1 || destination.transitHubs.length === 2)).toBe(true);
    expect(DESTINATIONS).toHaveLength(8);
  });

  it('rejects records without a valid numeric ID', () => {
    expect(normalizeGameAnimal({ id: '12' })).toBeNull();
    expect(normalizeGameAnimal(null)).toBeNull();
  });
});
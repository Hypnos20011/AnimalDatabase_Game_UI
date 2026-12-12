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

  it('matches any destination area and at least one habitat case-insensitively', () => {
    const destination = DESTINATIONS[4];
    const animals = [
      normalizeGameAnimal({ id: 1, rangeAreas: ['South America'], habitatTypes: ['OCEAN'] }),
      normalizeGameAnimal({ id: 2, rangeAreas: ['PACIFIC OCEAN'], habitatTypes: ['ocean'] }),
      normalizeGameAnimal({ id: 3, rangeAreas: ['worldwide'], habitatTypes: ['OCEAN'] }),
      normalizeGameAnimal({ id: 4, rangeAreas: ['Africa'], habitatTypes: ['ocean'] }),
      normalizeGameAnimal({ id: 5, rangeAreas: ['Pacific Ocean'], habitatTypes: ['savanna'] }),
      normalizeGameAnimal({ id: 6, rangeAreas: ['South America'], habitatTypes: [] }),
    ].filter((animal) => animal !== null);

    expect(animalsForDestination(animals, destination).map((animal) => animal.id)).toEqual([1, 2, 3]);
    expect(DESTINATIONS).toHaveLength(8);
  });

  it('uses the real area names and gives the Galápagos island habitats', () => {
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
  });

  it('rejects records without a valid numeric ID', () => {
    expect(normalizeGameAnimal({ id: '12' })).toBeNull();
    expect(normalizeGameAnimal(null)).toBeNull();
  });
});
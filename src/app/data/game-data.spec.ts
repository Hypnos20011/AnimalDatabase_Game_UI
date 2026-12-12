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
      endemicTo: [],
    });
  });

  it('requires a matching range area and habitat, accepting worldwide ranges', () => {
    const destination = DESTINATIONS[0];
    const animals = [
      normalizeGameAnimal({ id: 1, rangeAreas: ['South America'], habitatTypes: ['TROPICAL RAINFOREST'] }),
      normalizeGameAnimal({ id: 2, rangeAreas: ['worldwide'], habitatTypes: ['forest'] }),
      normalizeGameAnimal({ id: 3, rangeAreas: ['Africa'], habitatTypes: ['tropical rainforest'] }),
      normalizeGameAnimal({ id: 4, rangeAreas: ['South America'], habitatTypes: ['desert'] }),
      normalizeGameAnimal({ id: 5, rangeAreas: [], habitatTypes: ['forest'] }),
    ].filter((animal) => animal !== null);

    expect(animalsForDestination(animals, destination).map((animal) => animal.id)).toEqual([1, 2]);
    expect(DESTINATIONS).toHaveLength(8);
  });

  it('rejects records without a valid numeric ID', () => {
    expect(normalizeGameAnimal({ id: '12' })).toBeNull();
    expect(normalizeGameAnimal(null)).toBeNull();
  });
});
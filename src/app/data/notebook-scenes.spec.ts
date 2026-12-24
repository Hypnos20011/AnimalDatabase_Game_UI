import { describe, expect, it } from 'vitest';
import { normalizeGameAnimal } from './game-data';
import { GameAnimal } from './game.models';
import { animalsForScene, drawWalk, NOTEBOOK_SCENES } from './notebook-scenes';

const animal = (id: number, habitatTypes: string[], taxonomicClass: string): GameAnimal =>
  normalizeGameAnimal({ id, commonName: `Animal ${id}`, habitatTypes, taxonomicClass }) as GameAnimal;

describe('notebook scenes', () => {
  const rainforest = NOTEBOOK_SCENES[0];
  const reef = NOTEBOOK_SCENES[1];
  const desert = NOTEBOOK_SCENES[2];

  it('matches each scene by lowercase habitatTypes and uses fallbacks only when needed', () => {
    const records = [
      animal(1, ['Tropical Rainforest'], 'bird'),
      animal(2, ['forest'], 'mammal'),
      animal(3, ['coral reef'], 'fish'),
      animal(4, ['desert'], 'reptile'),
      animal(5, ['scrubland'], 'mammal'),
      animal(6, ['savanna'], 'bird'),
      animal(7, ['ocean'], 'fish'),
    ];

    expect(animalsForScene(records, rainforest).animals.map((item) => item.id)).toEqual([1, 2]);
    expect(animalsForScene(records, rainforest).usedFallback).toBe(true);
    expect(animalsForScene(records, reef)).toEqual({ animals: [records[2]], usedFallback: false });
    expect(animalsForScene(records, desert).animals.map((item) => item.id)).toEqual([4, 5, 6]);
    expect(animalsForScene(records, desert).usedFallback).toBe(true);
  });

  it('draws five or six matching animals onto scene hiding spots', () => {
    const records = Array.from({ length: 8 }, (_, index) => animal(index + 1, ['tropical rainforest'], index % 2 === 0 ? 'bird' : 'mammal'));
    const walk = drawWalk(records, rainforest, new Set());
    expect(walk.length).toBe(6);
    expect(walk.every((entry) => entry.animal.habitatTypes.includes('tropical rainforest'))).toBe(true);
    expect(new Set(walk.map((entry) => entry.spot.id)).size).toBe(6);
  });

  it('draws every animal when the matching pool has exactly five records', () => {
    const records = Array.from({ length: 5 }, (_, index) => animal(index + 1, ['tropical rainforest'], 'bird'));
    const walk = drawWalk(records, rainforest, new Set());
    expect(walk).toHaveLength(5);
    expect(walk.map((entry) => entry.animal.id).sort((left, right) => left - right)).toEqual([1, 2, 3, 4, 5]);
    expect(new Set(walk.map((entry) => entry.spot.id)).size).toBe(5);
  });

  it('uses desert fallback habitats only when fewer than six primary matches exist', () => {
    const desertPrimary = Array.from({ length: 6 }, (_, index) => animal(index + 1, ['desert'], 'reptile'));
    const grassland = animal(20, ['grassland'], 'mammal');
    const shortPrimary = desertPrimary.slice(0, 5);

    expect(animalsForScene([...desertPrimary, grassland], desert)).toEqual({
      animals: desertPrimary,
      usedFallback: false,
    });
    expect(animalsForScene([...shortPrimary, grassland], desert)).toEqual({
      animals: [...shortPrimary, grassland],
      usedFallback: true,
    });
  });
});

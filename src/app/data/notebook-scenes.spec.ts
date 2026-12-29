import { describe, expect, it } from 'vitest';
import { normalizeGameAnimal } from './game-data';
import { GameAnimal } from './game.models';
import { animalKind, animalsForScene, drawWalk, NOTEBOOK_SCENES, sceneById } from './notebook-scenes';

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

  it('uses fallback habitats only when the primary pool is smaller than the scene spots', () => {
    const rainforestPrimary = Array.from({ length: 6 }, (_, index) => animal(index + 1, ['tropical rainforest'], 'bird'));
    const forestOnly = animal(20, ['forest'], 'mammal');
    const paddedForest = animal(21, ['  Forest  '], 'mammal');
    const reef = animal(30, ['coral reef'], 'fish');
    const ocean = animal(31, ['ocean'], 'fish');

    expect(animalsForScene([...rainforestPrimary, forestOnly], rainforest)).toEqual({
      animals: rainforestPrimary,
      usedFallback: false,
    });
    expect(animalsForScene([forestOnly, paddedForest], rainforest)).toEqual({
      animals: [forestOnly, paddedForest],
      usedFallback: true,
    });
    expect(animalsForScene([ocean, reef], NOTEBOOK_SCENES[1])).toEqual({
      animals: [reef],
      usedFallback: false,
    });
    expect(animalsForScene([ocean], NOTEBOOK_SCENES[1])).toEqual({
      animals: [],
      usedFallback: false,
    });
  });

  it('prefers unseen animals and draws every match when the pool is smaller than five', () => {
    const records = Array.from({ length: 8 }, (_, index) => animal(index + 1, ['tropical rainforest'], 'bird'));
    const walk = drawWalk(records, rainforest, new Set([1, 2, 3, 4, 5, 6, 7]));
    expect(walk).toHaveLength(6);
    expect(walk.map((entry) => entry.animal.id)).toContain(8);

    const smallPool = records.slice(0, 4);
    const smallWalk = drawWalk(smallPool, rainforest, new Set());
    expect(smallWalk).toHaveLength(4);
    expect(smallWalk.map((entry) => entry.animal.id).sort((left, right) => left - right)).toEqual([1, 2, 3, 4]);
  });

  it('maps taxonomic class aliases onto silhouette kinds', () => {
    expect(animalKind(animal(1, ['forest'], 'Mammalia'))).toBe('mammal');
    expect(animalKind(animal(2, ['forest'], 'Aves'))).toBe('bird');
    expect(animalKind(animal(3, ['forest'], 'Amphibia'))).toBe('amphibian');
    expect(animalKind(animal(4, ['coral reef'], 'fish'))).toBe('fish');
    expect(animalKind(animal(5, ['desert'], 'Reptilia'))).toBe('reptile');
    expect(animalKind(animal(6, ['forest'], 'Insecta'))).toBe('invertebrate');
    expect(animalKind(animal(7, ['forest'], ''))).toBe('generic');
  });

  it('places a lone animal on its preferred hiding spot', () => {
    const fish = animal(1, ['tropical rainforest'], 'fish');
    const bird = animal(2, ['tropical rainforest'], 'bird');
    const amphibian = animal(3, ['tropical rainforest'], 'amphibian');

    expect(drawWalk([fish], rainforest, new Set())[0]?.spot.zone).toBe('water');
    expect(drawWalk([bird], rainforest, new Set())[0]?.spot.zone).toBe('canopy');
    expect(drawWalk([amphibian], rainforest, new Set())[0]?.spot.zone).toBe('water');
  });

  it('maps remaining fish and insect class names onto silhouette kinds', () => {
    expect(animalKind(animal(1, ['coral reef'], 'ray-finned fish'))).toBe('fish');
    expect(animalKind(animal(2, ['forest'], 'insect'))).toBe('invertebrate');
    expect(animalKind(animal(3, ['forest'], 'unknown class'))).toBe('unknown class');
    expect(animalKind(animal(4, ['forest'], 'invertebrate'))).toBe('invertebrate');
  });

  it('fills remaining walk slots with already observed animals', () => {
    const records = Array.from({ length: 8 }, (_, index) => animal(index + 1, ['tropical rainforest'], 'bird'));
    const walk = drawWalk(records, rainforest, new Set([1, 2, 3, 4, 5]));
    const ids = walk.map((entry) => entry.animal.id);

    expect(walk).toHaveLength(6);
    expect(ids).toEqual(expect.arrayContaining([6, 7, 8]));
    expect(ids.filter((id) => id <= 5)).toHaveLength(3);
  });

  it('still draws a walk when every matching animal is already observed', () => {
    const records = Array.from({ length: 5 }, (_, index) => animal(index + 1, ['tropical rainforest'], 'bird'));
    const walk = drawWalk(records, rainforest, new Set([1, 2, 3, 4, 5]));

    expect(walk).toHaveLength(5);
    expect(walk.map((entry) => entry.animal.id).sort((left, right) => left - right)).toEqual([1, 2, 3, 4, 5]);
  });

  it('does not duplicate an animal that matches both primary and fallback habitats', () => {
    const dual = animal(1, ['tropical rainforest', 'forest'], 'mammal');
    const forestOnly = animal(2, ['forest'], 'bird');

    expect(animalsForScene([dual, forestOnly], rainforest)).toEqual({
      animals: [dual, forestOnly],
      usedFallback: true,
    });
  });

  it('does not mark fallback used when a short primary pool has no fallback matches', () => {
    const records = [
      ...Array.from({ length: 5 }, (_, index) => animal(index + 1, ['tropical rainforest'], 'bird')),
      animal(20, ['mountains'], 'mammal'),
    ];

    expect(animalsForScene(records, rainforest)).toEqual({
      animals: records.slice(0, 5),
      usedFallback: false,
    });
  });

  it('places a lone coral-reef fish on open water and a lone desert mammal on the ground', () => {
    const fish = animal(1, ['coral reef'], 'fish');
    const mammal = animal(2, ['desert'], 'mammal');

    expect(drawWalk([fish], reef, new Set())[0]?.spot.zone).toBe('open-water');
    expect(drawWalk([mammal], desert, new Set())[0]?.spot.zone).toBe('ground');
  });

  it('falls back to the rainforest scene when the requested scene is unknown', () => {
    expect(sceneById('rainforest').id).toBe('rainforest');
    expect(sceneById('tundra' as typeof rainforest.id).id).toBe('rainforest');
  });

  it('places remaining lone animals on their preferred hiding spots', () => {
    expect(drawWalk([animal(1, ['tropical rainforest'], 'mammal')], rainforest, new Set())[0]?.spot.zone).toBe('ground');
    expect(drawWalk([animal(2, ['tropical rainforest'], 'reptile')], rainforest, new Set())[0]?.spot.zone).toBe('trunk');
    expect(drawWalk([animal(3, ['tropical rainforest'], 'invertebrate')], rainforest, new Set())[0]?.spot.zone).toBe('understory');
    expect(drawWalk([animal(4, ['coral reef'], 'invertebrate')], reef, new Set())[0]?.spot.zone).toBe('coral');
    expect(drawWalk([animal(5, ['desert'], 'bird')], desert, new Set())[0]?.spot.zone).toBe('sky');
    expect(drawWalk([animal(6, ['desert'], 'reptile')], desert, new Set())[0]?.spot.zone).toBe('rock');
  });

  it('places remaining coral-reef and desert animals on their preferred hiding spots', () => {
    expect(drawWalk([animal(1, ['coral reef'], 'bird')], reef, new Set())[0]?.spot.zone).toBe('open-water');
    expect(drawWalk([animal(2, ['coral reef'], 'mammal')], reef, new Set())[0]?.spot.zone).toBe('open-water');
    expect(drawWalk([animal(3, ['coral reef'], 'reptile')], reef, new Set())[0]?.spot.zone).toBe('sand');
    expect(drawWalk([animal(4, ['coral reef'], 'amphibian')], reef, new Set())[0]?.spot.zone).toBe('sand');
    expect(drawWalk([animal(5, ['desert'], 'amphibian')], desert, new Set())[0]?.spot.zone).toBe('burrow');
    expect(drawWalk([animal(6, ['desert'], 'invertebrate')], desert, new Set())[0]?.spot.zone).toBe('bush');
    expect(drawWalk([animal(7, ['desert'], 'fish')], desert, new Set())[0]?.spot.zone).toBe('ground');
  });
});

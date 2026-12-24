import { describe, expect, it } from 'vitest';
import { DESTINATIONS, normalizeGameAnimal } from './game-data';
import { EXPEDITION_CONFIG } from './expedition-data';
import { JourneyState } from './game.models';
import {
  createFieldDay,
  currentDayPart,
  finishFieldDay,
  generateTrail,
  getAnimalHint,
  getAnimalSelectionWeight,
  getEncounterChoices,
  getEncounterSuccessChance,
  getWeatherChoices,
  addFieldNote,
  enterTrailNode,
  nextTrailNodes,
  researchLevel,
  resolveEncounterChoice,
  resolveFieldEncounter,
  resolveWeatherChoice,
  selectEncounterAnimal,
} from './expedition-system';
import { createOutboundJourney } from './trip-system';

const animal = (id: number, overrides: Record<string, unknown> = {}) => normalizeGameAnimal({
  id,
  commonName: `Field animal ${id}`,
  scientificName: `Animalia testus ${id}`,
  habitatTypes: ['forest'],
  rangeAreas: ['South America'],
  ...overrides,
});

const context = {
  dayPart: 'morning' as const,
  hoursRemaining: 12,
  energy: 100,
  batteries: 2,
  reputation: 0,
  gearIds: [] as string[],
};

describe('expedition configuration', () => {
  it('keeps every node weight, description, hours and direct effect with its typed definition', () => {
    expect(Object.values(EXPEDITION_CONFIG.nodes).map((node) => node.weight)).toEqual([42, 12, 12, 12, 12, 10]);
    expect(EXPEDITION_CONFIG.nodes.rest).toMatchObject({ hours: 1, effects: { energy: 35 } });
    expect(EXPEDITION_CONFIG.nodes['field-sign']).toMatchObject({ hours: 1, effects: { research: 1 } });
    expect(EXPEDITION_CONFIG.nodes['quiet-spot'].effects.quietSpotBonus).toBe(true);
    expect(EXPEDITION_CONFIG.nodes.mishap.effects.energy).toBe(-18);
    expect(Object.values(EXPEDITION_CONFIG.nodes).every((node) => node.description.length > 0)).toBe(true);
  });
});

describe('expedition trail generation', () => {
  it('is deterministic, connected from the trailhead to camp, and limits each node to one or two links', () => {
    const first = generateTrail(8321, ['headlamp']);
    const second = generateTrail(8321, ['headlamp']);
    expect(first).toEqual(second);
    expect(first.rows).toHaveLength(6);
    expect(first.rows.every((row) => row.length >= 2 && row.length <= 3)).toBe(true);

    const nodes = [...first.rows.flat(), first.startNode, first.backToCamp];
    const byId = new Map(nodes.map((node) => [node.id, node]));
    const reachable = new Set<string>();
    const visit = (id: string): void => {
      if (reachable.has(id)) return;
      reachable.add(id);
      byId.get(id)?.connectsTo.forEach(visit);
    };
    visit(first.startNode.id);

    expect([...first.rows.flat(), first.backToCamp].every((node) => reachable.has(node.id))).toBe(true);
    expect(first.rows.flat().every((node) => node.connectsTo.length >= 1 && node.connectsTo.length <= 2)).toBe(true);
    expect(first.rows.flat().every((node) => byId.get(node.connectsTo[0]!) !== undefined)).toBe(true);
    expect(first.rows.at(-1)?.every((node) => node.connectsTo.includes(first.backToCamp.id))).toBe(true);
  });

  it('does not generate night nodes without a headlamp', () => {
    const unlit = generateTrail(15, []);
    const lit = generateTrail(15, ['headlamp']);

    expect(unlit.rows).toHaveLength(5);
    expect(lit.rows).toHaveLength(6);
    expect([...unlit.rows.flat(), unlit.startNode].some((node) => node.phase === 'night')).toBe(false);
    expect([...lit.rows.flat(), lit.startNode].some((node) => node.phase === 'night')).toBe(true);
    expect(unlit.backToCamp.label).toBe('Back to camp');
  });

  it('uses habitat-specific trail flavour names and a generic fallback for unknown habitats', () => {
    const cases = [
      { habitats: ['savanna'], labels: ['Acacia shade', 'Termite mounds', 'Dry riverbed', 'Lone baobab'] },
      { habitats: ['grassland'], labels: ['Open grassland', 'Wildflower meadow', 'Tallgrass ridge', 'Grazing plain'] },
      { habitats: ['ocean'], labels: ['Coral shelf', 'Lagoon edge', 'Kelp forest', 'Tide pools'] },
      { habitats: ['tropical rainforest'], labels: ['Canopy crossing', 'Forest clearing', 'River bend', 'Liana thicket'] },
      { habitats: ['forest'], labels: ['Forest edge', 'Shaded path', 'Mossy hollow', 'Fallen timber'] },
      { habitats: ['mountains'], labels: ['Heather slope', 'Rocky scree', 'Alpine meadow', 'Misty ridge'] },
      { habitats: ['freshwater'], labels: ['Riverbank', 'Reed beds', 'Gravel bar', 'Backwater pool'] },
      { habitats: ['wetland'], labels: ['Marsh edge', 'Reed beds', 'Mudflat', 'Willow swamp'] },
      { habitats: ['desert'], labels: ['Red dunes', 'Dry wash', 'Salt flat', 'Rocky wadi', 'Spinifex flats', 'Claypan edge', 'Mulga ridge', 'Gibber plain', 'Rust-red escarpment'] },
    ];

    for (const { habitats, labels } of cases) {
      const trail = generateTrail(15, ['headlamp'], habitats);
      expect(trail.rows.flat().every((node) => labels.includes(node.label))).toBe(true);
      const trailLabels = trail.rows.flat().map((node) => node.label);
      expect(trailLabels.every((label, index) => index === 0 || trailLabels[index - 1] !== label)).toBe(true);
      expect(trail.rows.every((row) => new Set(row.map((node) => node.label)).size === row.length)).toBe(true);
    }

    const fallbackTrail = generateTrail(15, ['headlamp'], ['unmapped habitat']);
    const fallbackLabels: readonly string[] = EXPEDITION_CONFIG.trail.genericNodeNames;
    expect(fallbackTrail.rows.flat().every((node) => fallbackLabels.includes(node.label))).toBe(true);
    expect(fallbackTrail.rows.flat().every((node, index, nodes) => index === 0 || nodes[index - 1]?.label !== node.label)).toBe(true);
  });

  it('combines Outback habitat names and avoids repeats along every generated route', () => {
    const outback = DESTINATIONS.find((destination) => destination.id === 'australian-outback')!;
    const namesByHabitat = EXPEDITION_CONFIG.trail.nodeNamesByHabitat as Record<string, readonly string[]>;
    const outbackNames = outback.habitatTypes.flatMap((habitat) => namesByHabitat[habitat] ?? []);
    expect(namesByHabitat['desert'].length).toBeGreaterThanOrEqual(8);
    expect(namesByHabitat['scrubland'].length).toBeGreaterThanOrEqual(8);

    for (let seed = 1; seed <= 100; seed += 1) {
      const trail = generateTrail(seed, ['headlamp'], outback.habitatTypes);
      const nodes = [...trail.rows.flat(), trail.startNode, trail.backToCamp];
      const byId = new Map(nodes.map((node) => [node.id, node]));
      const routes: string[][] = [];
      const visit = (nodeId: string, labels: string[]): void => {
        if (nodeId === trail.backToCamp.id) {
          routes.push(labels);
          return;
        }
        const node = byId.get(nodeId)!;
        const nextLabels = node.type === 'trailhead' ? labels : [...labels, node.label];
        node.connectsTo.forEach((nextId) => visit(nextId, nextLabels));
      };
      visit(trail.startNode.id, []);

      expect(trail.rows.flat().every((node) => outbackNames.includes(node.label))).toBe(true);
      expect(trail.rows.every((row) => new Set(row.map((node) => node.label)).size === row.length)).toBe(true);
      expect(routes.every((route) => new Set(route).size === route.length)).toBe(true);
    }
  });
});

describe('destination animal selection', () => {
  it('weights rarer IUCN statuses lower than common statuses', () => {
    const common = animal(1, { iucnStatus: 'Least Concern' });
    const rare = animal(2, { iucnStatus: 'Critically Endangered' });
    const lowercaseRare = animal(3, { iucnStatus: 'critically endangered' });
    expect(getAnimalSelectionWeight(common!, false)).toBeGreaterThan(getAnimalSelectionWeight(rare!, false));
    expect(getAnimalSelectionWeight(rare!, false)).toBe(10);
    expect(getAnimalSelectionWeight(lowercaseRare!, false)).toBe(10);
    expect(getAnimalSelectionWeight(animal(4, { iucnStatus: 'CR' })!, false)).toBe(10);
    expect(getAnimalSelectionWeight(animal(7, { iucnStatus: 'EN' })!, false)).toBe(25);
    expect(getAnimalSelectionWeight(animal(8, { iucnStatus: 'VU' })!, false)).toBe(50);
    expect(getAnimalSelectionWeight(animal(9, { iucnStatus: 'LC' })!, false)).toBe(100);
    expect(getAnimalSelectionWeight(animal(10, { iucnStatus: 'NT' })!, false)).toBe(70);
    expect(getAnimalSelectionWeight(animal(11, { iucnStatus: 'NE' })!, false)).toBe(100);
    expect(getAnimalSelectionWeight(animal(12, { iucnStatus: 'DD' })!, false)).toBe(100);
    expect(getAnimalSelectionWeight(animal(13, { iucnStatus: null })!, false)).toBe(EXPEDITION_CONFIG.selection.defaultIucnWeight);
    expect(getAnimalSelectionWeight(animal(14, { iucnStatus: 'Least Concernish' })!, false)).toBe(EXPEDITION_CONFIG.selection.defaultIucnWeight);
    expect(getAnimalSelectionWeight(animal(15, { iucnStatus: ' Endangered ' })!, false)).toBe(25);
    expect(getAnimalSelectionWeight(animal(16, { iucnStatus: ' cr ' })!, false)).toBe(10);

    const counts = new Map<number, number>();
    for (let seed = 1; seed <= 400; seed += 1) {
      const selected = selectEncounterAnimal([common!, rare!], 'morning', [], [], false, seed).animal;
      if (selected) counts.set(selected.id, (counts.get(selected.id) ?? 0) + 1);
    }
    expect(counts.get(1)).toBeGreaterThan(counts.get(2) ?? 0);
  });

  it('matches activity time, snorkel requirements, and avoids repeats when alternatives remain', () => {
    const diurnal = animal(1, { activityPattern: 'Diurnal' })!;
    const nocturnal = animal(2, { activityPattern: 'Nocturnal' })!;
    const waterOnly = animal(3, { habitatTypes: ['ocean'] })!;
    const oceanOnly = animal(5, { habitatTypes: ['Ocean'] })!;
    const landAnimal = animal(6, { habitatTypes: ['forest'] })!;

    expect(selectEncounterAnimal([diurnal], 'night', ['headlamp'], [], false, 1).fallback).toBe('field-sign');
    expect(selectEncounterAnimal([nocturnal], 'morning', [], [], false, 1).fallback).toBe('field-sign');
    expect(selectEncounterAnimal([waterOnly, landAnimal], 'morning', [], [], false, 1).fallback).toBe('field-sign');
    expect(selectEncounterAnimal([oceanOnly, landAnimal], 'morning', [], [], false, 1).fallback).toBe('field-sign');
    const snorkelEncounter = selectEncounterAnimal([waterOnly, oceanOnly], 'morning', ['snorkel'], [], false, 1).animal;
    expect([3, 5]).toContain(snorkelEncounter?.id);

    const mixedA = animal(10, { habitatTypes: ['ocean', 'forest'], activityPattern: 'Diurnal' })!;
    const mixedB = animal(11, { habitatTypes: ['freshwater', 'forest'], activityPattern: 'Diurnal' })!;
    const mixedEncounter = selectEncounterAnimal([mixedA, mixedB, waterOnly], 'morning', [], [], false, 1).animal;
    expect([10, 11]).toContain(mixedEncounter?.id);

    const secondDiurnal = animal(4, { activityPattern: 'Diurnal' })!;
    const first = selectEncounterAnimal([diurnal, secondDiurnal], 'morning', [], [], false, 1).animal;
    const next = selectEncounterAnimal([diurnal, secondDiurnal], 'morning', [], [first!.id], false, 1).animal;
    expect(next?.id).not.toBe(first?.id);
    expect(selectEncounterAnimal([diurnal], 'morning', [], [], false, 1).fallback).toBe('field-sign');
    expect([1, 4]).toContain(selectEncounterAnimal([diurnal, secondDiurnal], 'morning', [], [1, 4], false, 1).animal?.id);
  });

  it('keeps diurnal and cathemeral animals in morning and midday and excludes dusk or night specialists', () => {
    const diurnalA = animal(31, { activityPattern: 'Diurnal' })!;
    const diurnalB = animal(32, { activityPattern: 'Diurnal' })!;
    const cathemeralA = animal(33, { activityPattern: 'Cathemeral' })!;
    const cathemeralB = animal(34, { activityPattern: 'Cathemeral' })!;
    const crepuscularA = animal(35, { activityPattern: 'Crepuscular' })!;
    const crepuscularB = animal(36, { activityPattern: 'Crepuscular' })!;
    const nocturnalA = animal(37, { activityPattern: 'Nocturnal' })!;
    const nocturnalB = animal(38, { activityPattern: 'Nocturnal' })!;

    expect([31, 32]).toContain(selectEncounterAnimal([diurnalA, diurnalB], 'midday', [], [], false, 1).animal?.id);
    expect([33, 34]).toContain(selectEncounterAnimal([cathemeralA, cathemeralB], 'morning', [], [], false, 1).animal?.id);
    expect(selectEncounterAnimal([crepuscularA, crepuscularB], 'morning', [], [], false, 1).fallback).toBe('field-sign');
    expect(selectEncounterAnimal([crepuscularA, crepuscularB], 'midday', [], [], false, 1).fallback).toBe('field-sign');
    expect(selectEncounterAnimal([nocturnalA, nocturnalB], 'midday', [], [], false, 1).fallback).toBe('field-sign');
    expect(selectEncounterAnimal([nocturnalA, nocturnalB], 'dusk', [], [], false, 1).fallback).toBe('field-sign');
    expect(selectEncounterAnimal([crepuscularA, crepuscularB], 'night', ['headlamp'], [], false, 1).fallback).toBe('field-sign');
  });

  it('matches dusk and night activity and keeps freshwater or deep-sea animals behind a snorkel', () => {
    const crepuscularA = animal(20, { activityPattern: 'Crepuscular' })!;
    const crepuscularB = animal(21, { activityPattern: 'Crepuscular' })!;
    const cathemeralA = animal(22, { activityPattern: 'Cathemeral' })!;
    const cathemeralB = animal(23, { activityPattern: 'Cathemeral' })!;
    const diurnalA = animal(24, { activityPattern: 'Diurnal' })!;
    const diurnalB = animal(25, { activityPattern: 'Diurnal' })!;
    const freshwaterA = animal(26, { habitatTypes: ['freshwater'] })!;
    const freshwaterB = animal(27, { habitatTypes: ['Freshwater'] })!;
    const deepSeaA = animal(28, { habitatTypes: ['deep sea'] })!;
    const deepSeaB = animal(29, { habitatTypes: ['Deep Sea'] })!;

    expect([20, 21]).toContain(selectEncounterAnimal([crepuscularA, crepuscularB, diurnalA], 'dusk', [], [], false, 1).animal?.id);
    expect(selectEncounterAnimal([diurnalA, diurnalB], 'dusk', [], [], false, 1).fallback).toBe('field-sign');
    expect([22, 23]).toContain(selectEncounterAnimal([cathemeralA, cathemeralB], 'night', ['headlamp'], [], false, 1).animal?.id);
    expect(selectEncounterAnimal([freshwaterA, freshwaterB], 'morning', [], [], false, 1).fallback).toBe('field-sign');
    expect([26, 27]).toContain(selectEncounterAnimal([freshwaterA, freshwaterB], 'morning', ['snorkel'], [], false, 1).animal?.id);
    expect(selectEncounterAnimal([deepSeaA, deepSeaB], 'morning', [], [], false, 1).fallback).toBe('field-sign');
    expect([28, 29]).toContain(selectEncounterAnimal([deepSeaA, deepSeaB], 'morning', ['snorkel'], [], false, 1).animal?.id);
  });

  it('falls back safely when the pool is empty and favors shy or rare animals at quiet spots', () => {
    expect(selectEncounterAnimal([], 'morning', [], [], false, 3).fallback).toBe('quiet-spot');
    const shyRare = animal(1, { skittishness: 'High', iucnStatus: 'Endangered' })!;
    const calmCommon = animal(2, { skittishness: 'Low', iucnStatus: 'Least Concern' })!;
    expect(getAnimalSelectionWeight(shyRare, true)).toBeGreaterThan(getAnimalSelectionWeight(shyRare, false));
    expect(getAnimalSelectionWeight(calmCommon, true)).toBe(getAnimalSelectionWeight(calmCommon, false));
  });

  it('applies quiet-spot bonuses separately for rare status and high skittishness', () => {
    const calmRare = animal(1, { skittishness: 'Low', iucnStatus: 'Endangered' })!;
    const shyCommon = animal(2, { skittishness: 'High', iucnStatus: 'Least Concern' })!;
    const shyRare = animal(3, { skittishness: 'High', iucnStatus: 'Critically Endangered' })!;
    const calmVulnerable = animal(4, { skittishness: 'Low', iucnStatus: 'Vulnerable' })!;

    expect(getAnimalSelectionWeight(calmRare, true)).toBe(25 * EXPEDITION_CONFIG.selection.quietRareAnimalMultiplier);
    expect(getAnimalSelectionWeight(shyCommon, true)).toBe(100 * EXPEDITION_CONFIG.selection.quietHighSkittishnessMultiplier);
    expect(getAnimalSelectionWeight(shyRare, true)).toBe(
      10 * EXPEDITION_CONFIG.selection.quietRareAnimalMultiplier * EXPEDITION_CONFIG.selection.quietHighSkittishnessMultiplier,
    );
    expect(getAnimalSelectionWeight(calmVulnerable, true)).toBe(getAnimalSelectionWeight(calmVulnerable, false));
  });

  it('falls back to a field sign when fewer than two animals are active at the current time', () => {
    const diurnal = animal(1, { activityPattern: 'Diurnal' })!;
    const nocturnal = animal(2, { activityPattern: 'Nocturnal' })!;
    const secondNocturnal = animal(3, { activityPattern: 'Nocturnal' })!;

    expect(selectEncounterAnimal([diurnal, nocturnal], 'morning', [], [], false, 1).fallback).toBe('field-sign');
    expect(selectEncounterAnimal([diurnal, nocturnal], 'night', ['headlamp'], [], false, 1).fallback).toBe('field-sign');
    expect([2, 3]).toContain(selectEncounterAnimal([nocturnal, secondNocturnal], 'night', ['headlamp'], [], false, 1).animal?.id);
  });
});

describe('encounter choice rules', () => {
  it('shows trait, battery, time, and gear reasons for unavailable choices', () => {
    const dangerous = animal(1, { dangerLevel: 'Dangerous', handlingOk: true })!;
    const choices = getEncounterChoices(dangerous, { ...context, batteries: 0, hoursRemaining: 1 });
    expect(choices.find((choice) => choice.id === 'approach')).toMatchObject({ enabled: false, reason: 'Too risky to get close' });
    expect(choices.find((choice) => choice.id === 'photo')).toMatchObject({ enabled: false, reason: 'No camera batteries left' });
    expect(choices.find((choice) => choice.id === 'wait')).toMatchObject({ enabled: false, reason: 'Not enough daylight remains' });
    expect(choices.find((choice) => choice.id === 'handle')).toMatchObject({ enabled: false, reason: 'Not safe to handle' });
    expect(choices.find((choice) => choice.id === 'leave')?.enabled).toBe(true);

    const nightChoices = getEncounterChoices(animal(2)!, { ...context, dayPart: 'night', gearIds: [] });
    expect(nightChoices.find((choice) => choice.id === 'wait')).toMatchObject({ enabled: false, reason: 'A headlamp is needed after dark' });
    expect(getEncounterChoices(animal(3)!, { ...context, gearIds: ['headlamp', 'first-aid-kit'] }).find((choice) => choice.id === 'wait')?.enabled).toBe(true);
    const nightWithLamp = getEncounterChoices(animal(6)!, { ...context, dayPart: 'night', hoursRemaining: 2, gearIds: ['headlamp'] });
    expect(nightWithLamp.find((choice) => choice.id === 'wait')?.enabled).toBe(true);
    expect(nightWithLamp.find((choice) => choice.id === 'approach')?.enabled).toBe(true);
    expect(getEncounterChoices(animal(4, { dangerLevel: 'Venomous' })!, context).find((choice) => choice.id === 'approach')?.enabled).toBe(true);

    const lateDuskChoices = getEncounterChoices(animal(5)!, { ...context, dayPart: 'dusk', hoursRemaining: 3 });
    expect(lateDuskChoices.find((choice) => choice.id === 'approach')).toMatchObject({ enabled: false, reason: 'Not enough daylight remains' });
    expect(lateDuskChoices.find((choice) => choice.id === 'wait')?.enabled).toBe(false);

    const fiveHoursWithoutLamp = getEncounterChoices(animal(7)!, { ...context, hoursRemaining: 5, gearIds: [] });
    expect(fiveHoursWithoutLamp.find((choice) => choice.id === 'approach')?.enabled).toBe(true);
    expect(fiveHoursWithoutLamp.find((choice) => choice.id === 'wait')).toMatchObject({
      enabled: false,
      reason: 'Not enough daylight remains',
    });
    expect(getEncounterChoices(animal(7)!, { ...context, hoursRemaining: 5, gearIds: ['headlamp'] }).find((choice) => choice.id === 'wait')?.enabled).toBe(true);
  });

  it('covers safe and unsafe handling for every danger category', () => {
    const expectations = [
      { dangerLevel: 'Harmless', handlingOk: true, approach: true, handle: true },
      { dangerLevel: 'Harmless', handlingOk: false, approach: true, handle: false },
      { dangerLevel: 'Mild', handlingOk: true, approach: true, handle: true },
      { dangerLevel: 'Mild', handlingOk: false, approach: true, handle: false },
      { dangerLevel: 'Venomous', handlingOk: true, approach: true, handle: false },
      { dangerLevel: 'Dangerous', handlingOk: true, approach: false, handle: false },
    ];
    expectations.forEach((traits, index) => {
      const choices = getEncounterChoices(animal(index + 10, traits)!, context);
      expect(choices.find((choice) => choice.id === 'approach')?.enabled).toBe(traits.approach);
      expect(choices.find((choice) => choice.id === 'handle')?.enabled).toBe(traits.handle);
    });
  });

  it('applies choice chances, resource costs, gear bonuses, and a field-guide data bonus', () => {
    const tiny = animal(1, { lengthMmMax: 20, skittishness: 'Low' })!;
    expect(getEncounterSuccessChance(tiny, 'approach', ['macro-lens'])).toBeGreaterThan(getEncounterSuccessChance(tiny, 'approach', []));
    expect(getEncounterSuccessChance(tiny, 'photo', ['binoculars'])).toBeGreaterThan(getEncounterSuccessChance(tiny, 'photo', []));
    expect(getEncounterSuccessChance(tiny, 'photo', ['macro-lens'])).toBeGreaterThan(getEncounterSuccessChance(tiny, 'photo', []));
    expect(getEncounterSuccessChance(tiny, 'photo', ['binoculars', 'macro-lens'])).toBe(EXPEDITION_CONFIG.encounter.chanceCeiling);
    expect(getEncounterSuccessChance(tiny, 'approach', ['macro-lens'])).toBe(EXPEDITION_CONFIG.encounter.chanceCeiling);

    const result = resolveEncounterChoice(tiny, 'approach', { ...context, gearIds: ['macro-lens', 'field-guide'] }, 1);
    expect(result.effects.hours).toBe(-1);
    expect(result.effects.energy).toBeLessThan(0);
    expect(result.points).toBeGreaterThanOrEqual(4);
    expect(resolveEncounterChoice(tiny, 'approach', { ...context, gearIds: ['macro-lens', 'field-guide'] }, 1)).toEqual(result);

    const photo = resolveEncounterChoice(animal(2)!, 'photo', { ...context, batteries: 1 }, 1);
    expect(photo.effects.batteries).toBe(-1);
    const patient = resolveEncounterChoice(animal(6, { skittishness: 'High' })!, 'wait', context, 1);
    expect(patient.points).toBe(5);
    let longWaitState: number | null = null;
    for (let randomState = 1; randomState <= 40 && longWaitState === null; randomState += 1) {
      const fullWait = resolveEncounterChoice(animal(6)!, 'wait', { ...context, gearIds: ['headlamp'] }, randomState);
      if (fullWait.effects.hours === -EXPEDITION_CONFIG.encounter.waitHours[1]) {
        longWaitState = randomState;
      }
    }
    expect(longWaitState).not.toBeNull();
    const clampedWait = resolveEncounterChoice(animal(6)!, 'wait', {
      ...context,
      dayPart: 'night',
      hoursRemaining: 2,
      gearIds: ['headlamp'],
    }, longWaitState!);
    expect(clampedWait.effects.hours).toBe(-2);
    expect(clampedWait.hoursRemaining).toBe(0);
    const leave = resolveEncounterChoice(animal(3)!, 'leave', context, 1);
    expect(leave).toMatchObject({ success: false, points: 0, effects: { reputation: 1 } });
    expect(Object.keys(leave.effects)).toEqual(['reputation']);
    const wait = resolveEncounterChoice(animal(6)!, 'wait', context, 1);
    expect(wait.effects.hours).toBeGreaterThanOrEqual(-3);
    expect(wait.effects.hours).toBeLessThanOrEqual(-2);
    expect(wait.effects.energy).toBe(-EXPEDITION_CONFIG.energy.waitCost);
    expect(() => resolveEncounterChoice(animal(8, { dangerLevel: 'Dangerous' })!, 'approach', context, 1))
      .toThrow('Too risky to get close');
  });

  it('uses the most specific animal hint for danger, skittishness, and size', () => {
    expect(getAnimalHint(animal(1, { dangerLevel: 'Dangerous', skittishness: 'High' })!))
      .toBe(EXPEDITION_CONFIG.text.hints.dangerous);
    expect(getAnimalHint(animal(2, { dangerLevel: 'Venomous' })!)).toBe(EXPEDITION_CONFIG.text.hints.venomous);
    expect(getAnimalHint(animal(3, { skittishness: 'High' })!)).toBe(EXPEDITION_CONFIG.text.hints.skittish);
    expect(getAnimalHint(animal(4, { lengthMmMax: 20 })!)).toBe(EXPEDITION_CONFIG.text.hints.tiny);
    expect(getAnimalHint(animal(5)!)).toBe(EXPEDITION_CONFIG.text.hints.default);
  });

  it('uses the distant photo label for the encounter choice, saved method, and day-summary choice', () => {
    const target = animal(7)!;
    const baseCamp = { ...createOutboundJourney(DESTINATIONS[0], ['headlamp'], 2, 1, 21), stage: 'basecamp' as const, pendingEventId: null };
    const fieldDay = createFieldDay(baseCamp, 8, 1);
    const journey = {
      ...fieldDay,
      expedition: { ...fieldDay.expedition!, pendingEncounter: target },
    };
    const choices = getEncounterChoices(target, context);
    const result = resolveFieldEncounter(journey, target, 'photo', 8);

    expect(choices.find((choice) => choice.id === 'photo')?.label).toBe('Distant photo');
    expect(result.transition.award?.method).toBe('Distant photo');
    expect(result.transition.journey.expedition?.choicesMade).toContain('Distant photo');
  });

  it('applies first aid to venomous failures and enforces safe resource floors', () => {
    const venomous = animal(1, { dangerLevel: 'Venomous', skittishness: 'High' })!;
    const withoutKit = resolveEncounterChoice(venomous, 'approach', context, 4294967295);
    const withKit = resolveEncounterChoice(venomous, 'approach', { ...context, gearIds: ['first-aid-kit'] }, 4294967295);
    expect(withoutKit.success).toBe(false);
    expect(withKit.effects.energy ?? 0).toBeGreaterThan(withoutKit.effects.energy ?? 0);
    expect(withKit.energyRemaining).toBeGreaterThanOrEqual(0);
    const exhausted = resolveEncounterChoice(venomous, 'approach', { ...context, energy: 2 }, 4294967295);
    expect(exhausted.energyRemaining).toBe(0);

    expect(researchLevel(1)).toBe('sighted');
    expect(researchLevel(3)).toBe('sighted');
    expect(researchLevel(4)).toBe('studied');
    expect(researchLevel(7)).toBe('studied');
    expect(researchLevel(8)).toBe('fully documented');
  });

  it('spends handling energy and awards handling points on a successful careful examination', () => {
    const harmless = animal(9, { handlingOk: true, dangerLevel: 'Harmless', skittishness: 'Low' })!;
    let successState: number | null = null;
    for (let randomState = 1; randomState <= 40 && successState === null; randomState += 1) {
      if (resolveEncounterChoice(harmless, 'handle', context, randomState).success) {
        successState = randomState;
      }
    }

    expect(successState).not.toBeNull();
    const handled = resolveEncounterChoice(harmless, 'handle', context, successState!);
    expect(handled.success).toBe(true);
    expect(handled.points).toBe(EXPEDITION_CONFIG.encounter.choicePoints.handle);
    expect(handled.effects.energy).toBe(-EXPEDITION_CONFIG.energy.handlingCost);
    expect(handled.energyRemaining).toBe(context.energy - EXPEDITION_CONFIG.energy.handlingCost);
  });

  it('awards macro and field-guide bonuses together and still spends handling energy after a failed examination', () => {
    const tiny = animal(1, { lengthMmMax: 20, skittishness: 'Low' })!;
    let approachState: number | null = null;
    for (let randomState = 1; randomState <= 40 && approachState === null; randomState += 1) {
      if (resolveEncounterChoice(tiny, 'approach', { ...context, gearIds: ['macro-lens', 'field-guide'] }, randomState).success) {
        approachState = randomState;
      }
    }
    expect(approachState).not.toBeNull();
    const approached = resolveEncounterChoice(tiny, 'approach', { ...context, gearIds: ['macro-lens', 'field-guide'] }, approachState!);
    expect(approached.points).toBe(
      EXPEDITION_CONFIG.encounter.choicePoints.approach
        + EXPEDITION_CONFIG.encounter.macroResearchBonus
        + EXPEDITION_CONFIG.encounter.fieldGuideResearchBonus,
    );

    const harmless = animal(9, { handlingOk: true, dangerLevel: 'Harmless', skittishness: 'High' })!;
    let failureState: number | null = null;
    for (let randomState = 1; randomState <= 80 && failureState === null; randomState += 1) {
      if (!resolveEncounterChoice(harmless, 'handle', context, randomState).success) {
        failureState = randomState;
      }
    }
    expect(failureState).not.toBeNull();
    const failed = resolveEncounterChoice(harmless, 'handle', context, failureState!);
    expect(failed.success).toBe(false);
    expect(failed.points).toBe(0);
    expect(failed.hoursRemaining).toBe(context.hoursRemaining);
    expect(failed.effects.energy).toBe(-EXPEDITION_CONFIG.energy.handlingCost);
  });

  it('awards field-guide and tiny-animal photo bonuses and still spends approach costs after a failed approach', () => {
    const tiny = animal(1, { lengthMmMax: 20, skittishness: 'Low' })!;
    const large = animal(2, { lengthMmMax: 40, skittishness: 'Low' })!;
    const findState = (
      subject: NonNullable<ReturnType<typeof animal>>,
      choice: 'approach' | 'photo' | 'wait' | 'handle',
      gearIds: string[],
      success: boolean,
    ) => {
      for (let randomState = 1; randomState <= 80; randomState += 1) {
        if (resolveEncounterChoice(subject, choice, { ...context, gearIds }, randomState).success === success) {
          return randomState;
        }
      }
      return null;
    };

    const photoState = findState(tiny, 'photo', ['macro-lens', 'field-guide'], true);
    const waitState = findState(tiny, 'wait', ['field-guide'], true);
    const handleSubject = animal(9, { handlingOk: true, dangerLevel: 'Harmless', skittishness: 'Low' })!;
    const handleState = findState(handleSubject, 'handle', ['field-guide'], true);
    const largeApproachState = findState(large, 'approach', ['macro-lens', 'field-guide'], true);
    const failedApproachState = findState(animal(3, { skittishness: 'High' })!, 'approach', [], false);

    expect(photoState).not.toBeNull();
    expect(waitState).not.toBeNull();
    expect(handleState).not.toBeNull();
    expect(largeApproachState).not.toBeNull();
    expect(failedApproachState).not.toBeNull();

    expect(resolveEncounterChoice(tiny, 'photo', { ...context, gearIds: ['macro-lens', 'field-guide'] }, photoState!).points).toBe(
      EXPEDITION_CONFIG.encounter.choicePoints.photo
        + EXPEDITION_CONFIG.encounter.macroResearchBonus
        + EXPEDITION_CONFIG.encounter.fieldGuideResearchBonus,
    );
    expect(resolveEncounterChoice(tiny, 'wait', { ...context, gearIds: ['field-guide'] }, waitState!).points).toBe(
      EXPEDITION_CONFIG.encounter.choicePoints.wait + EXPEDITION_CONFIG.encounter.fieldGuideResearchBonus,
    );
    expect(resolveEncounterChoice(handleSubject, 'handle', { ...context, gearIds: ['field-guide'] }, handleState!).points).toBe(
      EXPEDITION_CONFIG.encounter.choicePoints.handle + EXPEDITION_CONFIG.encounter.fieldGuideResearchBonus,
    );
    expect(resolveEncounterChoice(large, 'approach', { ...context, gearIds: ['macro-lens', 'field-guide'] }, largeApproachState!).points).toBe(
      EXPEDITION_CONFIG.encounter.choicePoints.approach + EXPEDITION_CONFIG.encounter.fieldGuideResearchBonus,
    );

    const failedApproach = resolveEncounterChoice(animal(3, { skittishness: 'High' })!, 'approach', context, failedApproachState!);
    expect(failedApproach.success).toBe(false);
    expect(failedApproach.points).toBe(0);
    expect(failedApproach.hoursRemaining).toBe(context.hoursRemaining - EXPEDITION_CONFIG.encounter.approachHours);
    expect(failedApproach.effects.energy).toBe(-EXPEDITION_CONFIG.energy.approachCost);
  });
});

describe('field-day resources', () => {
  it('consumes food on start, persists its trail and state, and restores energy while advancing the day at camp', () => {
    const journey = { ...createOutboundJourney(DESTINATIONS[0], ['headlamp'], 2, 1, 21), stage: 'basecamp' as const, pendingEventId: null } as JourneyState;
    const fieldDay = createFieldDay(journey, 8, 999);
    expect(fieldDay.food).toBe(1);
    expect(fieldDay.expedition?.status).toBe('active');
    expect(fieldDay.expedition?.seed).toBe(999);

    const result = finishFieldDay(fieldDay, 8);
    expect(result.journey.expedition?.status).toBe('summary');
    expect(result.journey.energy).toBe(100);
    expect(result.day).toBe(9);
    expect(result.journey.food).toBe(1);
    expect(result.journey.expedition?.summary?.returnMessage).toContain('return to camp');
  });

  it('returns to camp at zero energy and refuses a field day without food', () => {
    const noFood = { ...createOutboundJourney(DESTINATIONS[0], [], 0, 1, 21), stage: 'basecamp' as const, pendingEventId: null } as JourneyState;
    expect(() => createFieldDay(noFood, 8, 999)).toThrow('Pack food');

    const baseCamp = { ...noFood, food: 1, energy: 4 };
    const fieldDay = createFieldDay(baseCamp, 8, 999);
    const firstNode = fieldDay.expedition!.trail.rows[0][0];
    const exhausted = {
      ...fieldDay,
      energy: 4,
      expedition: { ...fieldDay.expedition!, energy: 4 },
    };
    const result = enterTrailNode(exhausted, firstNode.id, [], 8);
    expect(result.journey.expedition?.status).toBe('summary');
    expect(result.journey.energy).toBe(60);
    expect(result.day).toBe(9);
  });

  it('records a named field sign in animals met and the day summary', () => {
    const subject = animal(35, { commonName: 'Chamois' })!;
    const baseCamp = { ...createOutboundJourney(DESTINATIONS[0], [], 2, 1, 21), stage: 'basecamp' as const, pendingEventId: null } as JourneyState;
    const fieldDay = createFieldDay(baseCamp, 8, 999);
    const expedition = fieldDay.expedition!;
    const firstNode = expedition.trail.rows[0][0];
    const signDay = {
      ...fieldDay,
      expedition: {
        ...expedition,
        trail: {
          ...expedition.trail,
          rows: expedition.trail.rows.map((row) => row.map((node) => node.id === firstNode.id ? { ...node, type: 'field-sign' as const } : node)),
        },
      },
    };

    const entered = enterTrailNode(signDay, firstNode.id, [subject], 8);
    expect(entered.award).toMatchObject({ animal: subject, points: 1, method: 'field sign' });
    expect(entered.journey.expedition?.animalsMet).toEqual([35]);
    expect(entered.journey.expedition?.researchPointsGained).toBe(1);
    expect(entered.journey.expedition?.lastOutcome?.text).toBe('The Chamois sign is recent, though the maker is nowhere in sight.');

    const repeated = enterTrailNode({
      ...entered.journey,
      expedition: {
        ...entered.journey.expedition!,
        currentNodeId: expedition.trail.startNode.id,
        currentRow: -1,
        trail: {
          ...entered.journey.expedition!.trail,
          startNode: { ...expedition.trail.startNode, connectsTo: [firstNode.id] },
        },
      },
    }, firstNode.id, [subject], 8);
    expect(repeated.journey.expedition?.animalsMet).toEqual([35]);

    const finished = finishFieldDay(entered.journey, 8);
    expect(finished.journey.expedition?.summary?.animalsMet).toEqual([35]);
  });

  it('uses the empty field-sign fallback when no animal can leave a sign', () => {
    const baseCamp = { ...createOutboundJourney(DESTINATIONS[0], [], 2, 1, 21), stage: 'basecamp' as const, pendingEventId: null } as JourneyState;
    const fieldDay = createFieldDay(baseCamp, 8, 999);
    const expedition = fieldDay.expedition!;
    const firstNode = expedition.trail.rows[0][0];
    const signDay = {
      ...fieldDay,
      expedition: {
        ...expedition,
        trail: {
          ...expedition.trail,
          rows: expedition.trail.rows.map((row) => row.map((node) => node.id === firstNode.id ? { ...node, type: 'field-sign' as const } : node)),
        },
      },
    };

    const entered = enterTrailNode(signDay, firstNode.id, [], 8);
    expect(entered.award).toBeNull();
    expect(entered.journey.expedition?.animalsMet).toEqual([]);
    expect(entered.journey.expedition?.lastOutcome?.text).toBe(EXPEDITION_CONFIG.text.outcomes.nodes.emptyFallback);
  });

  it('softens mishap energy loss with a first-aid kit and names a sting without one', () => {
    const mishapTexts = EXPEDITION_CONFIG.text.outcomes.nodes.mishaps;
    const forceMishap = (gearIds: string[], randomState: number) => {
      const baseCamp = { ...createOutboundJourney(DESTINATIONS[0], gearIds, 2, 1, 21), stage: 'basecamp' as const, pendingEventId: null } as JourneyState;
      const fieldDay = createFieldDay(baseCamp, 8, 999);
      const expedition = fieldDay.expedition!;
      const firstNode = expedition.trail.rows[0][0];
      return {
        nodeId: firstNode.id,
        journey: {
          ...fieldDay,
          expedition: {
            ...expedition,
            randomState,
            trail: {
              ...expedition.trail,
              rows: expedition.trail.rows.map((row) => row.map((node) => node.id === firstNode.id ? { ...node, type: 'mishap' as const } : node)),
            },
          },
        },
      };
    };

    let stingState: number | null = null;
    let slipState: number | null = null;
    for (let randomState = 1; randomState <= 40 && (stingState === null || slipState === null); randomState += 1) {
      const { journey, nodeId } = forceMishap([], randomState);
      const text = enterTrailNode(journey, nodeId, [], 8).journey.expedition?.lastOutcome?.text;
      if (text === mishapTexts.stingWithoutKit) stingState = randomState;
      if (text === mishapTexts.slip) slipState = randomState;
    }
    expect(stingState).not.toBeNull();
    expect(slipState).not.toBeNull();

    const stingWithoutKit = enterTrailNode(forceMishap([], stingState!).journey, forceMishap([], stingState!).nodeId, [], 8);
    expect(stingWithoutKit.journey.expedition?.lastOutcome).toEqual({
      text: mishapTexts.stingWithoutKit,
      effects: { energy: -18 },
    });
    expect(stingWithoutKit.journey.energy).toBe(78);

    const stingWithKit = enterTrailNode(forceMishap(['first-aid-kit'], stingState!).journey, forceMishap(['first-aid-kit'], stingState!).nodeId, [], 8);
    expect(stingWithKit.journey.expedition?.lastOutcome).toEqual({
      text: mishapTexts.sting,
      effects: { energy: -9 },
    });
    expect(stingWithKit.journey.energy).toBe(87);

    const slipWithKit = enterTrailNode(forceMishap(['first-aid-kit'], slipState!).journey, forceMishap(['first-aid-kit'], slipState!).nodeId, [], 8);
    expect(slipWithKit.journey.expedition?.lastOutcome?.text).toBe(mishapTexts.slip);
    expect(slipWithKit.journey.energy).toBe(87);
  });

  it('only enters connected nodes and converts an empty-pool encounter into a quiet spot', () => {
    const baseCamp = { ...createOutboundJourney(DESTINATIONS[0], [], 2, 1, 21), stage: 'basecamp' as const, pendingEventId: null } as JourneyState;
    const fieldDay = createFieldDay(baseCamp, 8, 999);
    const expedition = fieldDay.expedition!;
    const firstNode = expedition.trail.rows[0][0];
    const disconnectedNode = expedition.trail.rows[1][0];
    expect(() => enterTrailNode(fieldDay, disconnectedNode.id, [], 8)).toThrow(RangeError);

    const forcedEncounter = {
      ...fieldDay,
      expedition: {
        ...expedition,
        trail: {
          ...expedition.trail,
          rows: expedition.trail.rows.map((row) => row.map((node) => node.id === firstNode.id ? { ...node, type: 'encounter' as const } : node)),
        },
      },
    };
    const entered = enterTrailNode(forcedEncounter, firstNode.id, [], 8);
    expect(entered.journey.expedition).toMatchObject({
      currentNodeId: firstNode.id,
      currentRow: 0,
      hoursRemaining: 11,
      energy: 96,
      quietSpotBonus: true,
    });
    expect(entered.journey.expedition?.trail.rows[0][0].type).toBe('quiet-spot');
  });

  it('protects remaining dusk without a headlamp and softens rain damage with rain gear', () => {
    expect(getWeatherChoices('rain', 3, false).find((choice) => choice.id === 'shelter')).toMatchObject({
      enabled: false,
      reason: 'Not enough daylight remains',
    });
    expect(getWeatherChoices('rain', 3, true).find((choice) => choice.id === 'shelter')?.enabled).toBe(true);

    const baseCamp = { ...createOutboundJourney(DESTINATIONS[0], ['rain-gear'], 2, 1, 21), stage: 'basecamp' as const, pendingEventId: null } as JourneyState;
    const fieldDay = createFieldDay(baseCamp, 8, 999);
    const withRain = {
      ...fieldDay,
      expedition: { ...fieldDay.expedition!, pendingWeather: 'rain' },
    };
    const result = resolveWeatherChoice(withRain, 'press-on', 8);
    expect(result.journey.energy).toBe(95);
    expect(result.journey.expedition?.lastOutcome?.effects.energy).toBe(-5);

    const heatCamp = { ...createOutboundJourney(DESTINATIONS[0], ['rain-gear'], 2, 1, 21), stage: 'basecamp' as const, pendingEventId: null } as JourneyState;
    const heatDay = createFieldDay(heatCamp, 8, 999);
    const heatResult = resolveWeatherChoice({
      ...heatDay,
      expedition: { ...heatDay.expedition!, pendingWeather: 'heat' },
    }, 'steady-pace', 8);
    expect(heatResult.journey.energy).toBe(91);
    expect(heatResult.journey.expedition?.lastOutcome?.effects.energy).toBe(-9);
    expect(getWeatherChoices('heat', 12, false).every((choice) => choice.enabled)).toBe(true);
    expect(getWeatherChoices('wind', 12, false).every((choice) => choice.enabled)).toBe(true);

    const windCamp = { ...createOutboundJourney(DESTINATIONS[0], ['rain-gear'], 2, 1, 21), stage: 'basecamp' as const, pendingEventId: null } as JourneyState;
    const windDay = createFieldDay(windCamp, 8, 999);
    const windResult = resolveWeatherChoice({
      ...windDay,
      expedition: { ...windDay.expedition!, pendingWeather: 'wind' },
    }, 'sheltered-route', 8);
    expect(windResult.journey.energy).toBe(94);
    expect(windResult.journey.expedition?.lastOutcome?.effects.energy).toBe(-6);
  });

  it('restores energy from weather pauses without exceeding the field maximum', () => {
    const baseCamp = { ...createOutboundJourney(DESTINATIONS[0], ['headlamp'], 2, 1, 21), stage: 'basecamp' as const, pendingEventId: null } as JourneyState;
    const fieldDay = createFieldDay(baseCamp, 8, 999);
    const recover = (weather: string, choiceId: string) => resolveWeatherChoice({
      ...fieldDay,
      energy: 99,
      expedition: { ...fieldDay.expedition!, energy: 99, pendingWeather: weather },
    }, choiceId, 8);

    expect(recover('rain', 'shelter').journey.energy).toBe(EXPEDITION_CONFIG.energy.maximum);
    expect(recover('heat', 'shade').journey.energy).toBe(EXPEDITION_CONFIG.energy.maximum);
    expect(recover('wind', 'wait-gusts').journey.energy).toBe(EXPEDITION_CONFIG.energy.maximum);
    expect(recover('rain', 'shelter').journey.expedition?.lastOutcome?.effects).toMatchObject({ energy: 1, hours: -1 });
  });

  it('adds research into persistent field notes and upgrades the documentation level', () => {
    const subject = animal(43)!;
    const award = { animal: subject, points: 3, method: 'Wait and observe' };
    const firstNote = addFieldNote(undefined, award, 8, 'amazon');
    const nextNote = addFieldNote(firstNote, { ...award, points: 5, method: 'Field sign' }, 9, 'andes');
    expect(firstNote).toMatchObject({ points: 3, level: 'sighted', firstDayMet: 8, destinationId: 'amazon' });
    expect(nextNote).toMatchObject({ points: 8, level: 'fully documented', firstDayMet: 8, lastResearchedDay: 9, destinationId: 'amazon', publishedLevel: null });
    expect(nextNote.methods).toEqual(['Wait and observe', 'Field sign']);
  });

  it('refuses a field day away from base camp or while one is already active', () => {
    const outbound = createOutboundJourney(DESTINATIONS[0], [], 2, 1, 21);
    const baseCamp = { ...outbound, stage: 'basecamp' as const, pendingEventId: null };
    const fieldDay = createFieldDay(baseCamp, 8, 999);

    expect(() => createFieldDay(outbound, 8, 999)).toThrow('A field day cannot start right now.');
    expect(() => createFieldDay(fieldDay, 8, 1)).toThrow('A field day cannot start right now.');
  });

  it('keeps trail movement locked during an encounter and does not advance a finished day twice', () => {
    const subject = animal(33)!;
    const baseCamp = { ...createOutboundJourney(DESTINATIONS[0], [], 2, 1, 21), stage: 'basecamp' as const, pendingEventId: null };
    const fieldDay = createFieldDay(baseCamp, 8, 999);
    const firstNode = fieldDay.expedition!.trail.rows[0][0];
    const blocked = {
      ...fieldDay,
      expedition: { ...fieldDay.expedition!, pendingEncounter: subject },
    };

    expect(() => enterTrailNode(blocked, firstNode.id, [subject], 8)).toThrow('The next trail node is not available.');
    expect(() => resolveFieldEncounter(fieldDay, subject, 'wait', 8)).toThrow('There is no matching animal encounter to resolve.');

    const finished = finishFieldDay(fieldDay, 8);
    expect(finishFieldDay(finished.journey, finished.day)).toEqual(finished);
  });

  it('keeps the first destination and unique methods when later research repeats a method', () => {
    const subject = animal(43)!;
    const firstNote = addFieldNote(undefined, { animal: subject, points: 3, method: 'Wait and observe' }, 8, 'amazon');
    const nextNote = addFieldNote(firstNote, { animal: subject, points: 1, method: 'Wait and observe' }, 9, 'andes');

    expect(nextNote.destinationId).toBe('amazon');
    expect(nextNote.methods).toEqual(['Wait and observe']);
    expect(nextNote.lastResearchedDay).toBe(9);
  });

  it('keeps the published research level when later fieldwork adds more notes', () => {
    const subject = animal(43)!;
    const published = {
      ...addFieldNote(undefined, { animal: subject, points: 3, method: 'Wait and observe' }, 8, 'amazon'),
      publishedLevel: 'sighted' as const,
    };
    const nextNote = addFieldNote(published, { animal: subject, points: 3, method: 'Distant photo' }, 9, 'amazon');

    expect(nextNote).toMatchObject({ points: 6, level: 'studied', publishedLevel: 'sighted' });
  });

  it('keeps trail movement locked during weather and rejects a missing or unavailable weather choice', () => {
    const baseCamp = { ...createOutboundJourney(DESTINATIONS[0], [], 2, 1, 21), stage: 'basecamp' as const, pendingEventId: null } as JourneyState;
    const fieldDay = createFieldDay(baseCamp, 8, 999);
    const firstNode = fieldDay.expedition!.trail.rows[0][0];
    const withRain = {
      ...fieldDay,
      expedition: { ...fieldDay.expedition!, pendingWeather: 'rain' },
    };

    expect(() => enterTrailNode(withRain, firstNode.id, [], 8)).toThrow('The next trail node is not available.');
    expect(() => resolveWeatherChoice(fieldDay, 'press-on', 8)).toThrow('There is no weather choice to resolve.');
    expect(() => resolveWeatherChoice({
      ...withRain,
      expedition: { ...withRain.expedition!, hoursRemaining: 0 },
    }, 'shelter', 8)).toThrow('This weather choice is unavailable.');
    expect(() => resolveWeatherChoice({
      ...withRain,
      expedition: { ...withRain.expedition!, hoursRemaining: 3 },
    }, 'shelter', 8)).toThrow('This weather choice is unavailable.');
    expect(resolveWeatherChoice({
      ...withRain,
      expedition: { ...withRain.expedition!, hoursRemaining: 3 },
    }, 'press-on', 8).journey.expedition?.pendingWeather).toBeNull();
    expect(getWeatherChoices('storm', 12)).toEqual([]);
    expect(() => resolveWeatherChoice({
      ...fieldDay,
      expedition: { ...fieldDay.expedition!, pendingWeather: 'storm' },
    }, 'shelter', 8)).toThrow('This weather choice is unavailable.');
  });

  it('ends the field day when a weather choice uses the last remaining hour', () => {
    const baseCamp = { ...createOutboundJourney(DESTINATIONS[0], ['headlamp'], 2, 1, 21), stage: 'basecamp' as const, pendingEventId: null } as JourneyState;
    const fieldDay = createFieldDay(baseCamp, 8, 999);
    const lastHour = {
      ...fieldDay,
      expedition: { ...fieldDay.expedition!, pendingWeather: 'rain', hoursRemaining: 1 },
    };

    const result = resolveWeatherChoice(lastHour, 'shelter', 8);
    expect(result.day).toBe(9);
    expect(result.journey.expedition?.status).toBe('summary');
    expect(result.journey.expedition?.pendingWeather).toBeNull();
  });

  it('does not let leaving an animal push reputation above 100', () => {
    const leave = resolveEncounterChoice(animal(3)!, 'leave', { ...context, reputation: 100 }, 1);

    expect(leave.reputationRemaining).toBe(100);
    expect(leave.effects.reputation).toBeUndefined();
  });

  it('refuses to finish a journey that has no field day', () => {
    const outbound = createOutboundJourney(DESTINATIONS[0], ['headlamp'], 2, 1, 21);
    expect(() => finishFieldDay(outbound, 8)).toThrow('There is no field day to finish.');
  });

  it('starts another field day after the previous day is summarized', () => {
    const baseCamp = { ...createOutboundJourney(DESTINATIONS[0], ['headlamp'], 2, 1, 21), stage: 'basecamp' as const, pendingEventId: null };
    const firstDay = createFieldDay(baseCamp, 8, 999);
    const finished = finishFieldDay(firstDay, 8);
    const secondDay = createFieldDay(finished.journey, finished.day, 1001);

    expect(secondDay.food).toBe(0);
    expect(secondDay.expedition?.status).toBe('active');
    expect(secondDay.expedition?.dayStarted).toBe(9);
    expect(secondDay.expedition?.seed).toBe(1001);
  });

  it('caps field-day energy at the maximum when camp energy is already above it', () => {
    const overcharged = {
      ...createOutboundJourney(DESTINATIONS[0], ['headlamp'], 2, 1, 21),
      stage: 'basecamp' as const,
      pendingEventId: null,
      energy: 140,
    };
    const fieldDay = createFieldDay(overcharged, 8, 999);

    expect(fieldDay.energy).toBe(EXPEDITION_CONFIG.energy.maximum);
    expect(fieldDay.expedition?.energy).toBe(EXPEDITION_CONFIG.energy.maximum);
  });

  it('clamps negative field-day batteries to zero when a day starts', () => {
    const overdrawn = {
      ...createOutboundJourney(DESTINATIONS[0], ['headlamp'], 2, 1, 21),
      stage: 'basecamp' as const,
      pendingEventId: null,
      batteries: -3,
    };
    const fieldDay = createFieldDay(overdrawn, 8, 999);

    expect(fieldDay.batteries).toBe(0);
    expect(fieldDay.expedition?.batteries).toBe(0);
  });

  it('applies rest, quiet-spot, weather, encounter, and return-node outcomes on the trail', () => {
    const first = animal(1, { activityPattern: 'Diurnal' })!;
    const second = animal(2, { activityPattern: 'Diurnal' })!;
    const baseCamp = {
      ...createOutboundJourney(DESTINATIONS[0], ['headlamp'], 2, 1, 21),
      stage: 'basecamp' as const,
      pendingEventId: null,
      energy: 50,
    };
    const fieldDay = createFieldDay(baseCamp, 8, 999);
    const expedition = fieldDay.expedition!;
    const firstNode = expedition.trail.rows[0][0];
    const withNodeType = (type: 'rest' | 'quiet-spot' | 'weather' | 'encounter') => ({
      ...fieldDay,
      energy: 50,
      expedition: {
        ...expedition,
        energy: 50,
        trail: {
          ...expedition.trail,
          rows: expedition.trail.rows.map((row) => row.map((node) => node.id === firstNode.id ? { ...node, type } : node)),
        },
      },
    });

    const rested = enterTrailNode(withNodeType('rest'), firstNode.id, [], 8);
    expect(rested.journey.energy).toBe(81);
    expect(rested.journey.expedition?.lastOutcome?.text).toBe(EXPEDITION_CONFIG.text.outcomes.nodes.rest);

    const quiet = enterTrailNode(withNodeType('quiet-spot'), firstNode.id, [], 8);
    expect(quiet.journey.expedition?.quietSpotBonus).toBe(true);
    expect(quiet.journey.expedition?.lastOutcome?.text).toBe(EXPEDITION_CONFIG.text.outcomes.nodes.quiet);

    const weather = enterTrailNode(withNodeType('weather'), firstNode.id, [], 8);
    expect(EXPEDITION_CONFIG.weather.types).toContain(weather.journey.expedition?.pendingWeather);
    expect(() => enterTrailNode(weather.journey, expedition.trail.rows[1][0].id, [], 8))
      .toThrow('The next trail node is not available.');

    const encounter = enterTrailNode(withNodeType('encounter'), firstNode.id, [first, second], 8);
    expect(encounter.journey.expedition?.pendingEncounter?.id).toBeGreaterThan(0);
    expect(encounter.journey.expedition?.seenAnimalIds).toEqual([encounter.journey.expedition?.pendingEncounter?.id]);
    expect(encounter.journey.expedition?.animalsMet).toEqual([encounter.journey.expedition?.pendingEncounter?.id]);

    const lastRowNode = expedition.trail.rows.at(-1)![0];
    const atCampApproach = {
      ...fieldDay,
      expedition: {
        ...expedition,
        currentNodeId: lastRowNode.id,
        currentRow: lastRowNode.row,
        visitedNodeIds: [...expedition.visitedNodeIds, lastRowNode.id],
      },
    };
    const returned = enterTrailNode(atCampApproach, expedition.trail.backToCamp.id, [], 8);
    expect(returned.journey.expedition?.status).toBe('summary');
    expect(returned.day).toBe(9);
  });

  it('ends the field day when hours run out or dusk arrives without a headlamp', () => {
    const unlitCamp = { ...createOutboundJourney(DESTINATIONS[0], [], 2, 1, 21), stage: 'basecamp' as const, pendingEventId: null };
    const litCamp = { ...unlitCamp, gearIds: ['headlamp'] };
    const unlitDay = createFieldDay(unlitCamp, 8, 999);
    const litDay = createFieldDay(litCamp, 8, 999);
    const unlitNode = unlitDay.expedition!.trail.rows[0][0];
    const litNode = litDay.expedition!.trail.rows[0][0];

    const duskWithoutLamp = enterTrailNode({
      ...unlitDay,
      expedition: { ...unlitDay.expedition!, hoursRemaining: 3 },
    }, unlitNode.id, [], 8);
    expect(duskWithoutLamp.journey.expedition?.status).toBe('summary');
    expect(duskWithoutLamp.day).toBe(9);

    const lastHour = enterTrailNode({
      ...litDay,
      expedition: { ...litDay.expedition!, hoursRemaining: 1 },
    }, litNode.id, [], 8);
    expect(lastHour.journey.expedition?.status).toBe('summary');
    expect(lastHour.day).toBe(9);
  });

  it('ends the field day when a mishap or encounter uses the last energy', () => {
    const subject = animal(33)!;
    const baseCamp = { ...createOutboundJourney(DESTINATIONS[0], ['headlamp'], 2, 1, 21), stage: 'basecamp' as const, pendingEventId: null };
    const fieldDay = createFieldDay(baseCamp, 8, 999);
    const expedition = fieldDay.expedition!;
    const firstNode = expedition.trail.rows[0][0];
    const mishapDay = {
      ...fieldDay,
      energy: 10,
      expedition: {
        ...expedition,
        energy: 10,
        trail: {
          ...expedition.trail,
          rows: expedition.trail.rows.map((row) => row.map((node) => node.id === firstNode.id ? { ...node, type: 'mishap' as const } : node)),
        },
      },
    };
    const mishap = enterTrailNode(mishapDay, firstNode.id, [], 8);
    expect(mishap.journey.expedition?.status).toBe('summary');
    expect(mishap.day).toBe(9);

    const exhaustedEncounter = resolveFieldEncounter({
      ...fieldDay,
      energy: 0,
      expedition: { ...expedition, energy: 0, pendingEncounter: subject },
    }, subject, 'leave', 8);
    expect(exhaustedEncounter.transition.journey.expedition?.status).toBe('summary');
    expect(exhaustedEncounter.transition.day).toBe(9);
  });

  it('maps remaining field hours onto morning, midday, dusk, and night', () => {
    expect(currentDayPart(12)).toBe('morning');
    expect(currentDayPart(9)).toBe('midday');
    expect(currentDayPart(5)).toBe('dusk');
    expect(currentDayPart(2)).toBe('night');
  });

  it('returns no next trail nodes when the current node is missing', () => {
    const baseCamp = { ...createOutboundJourney(DESTINATIONS[0], [], 2, 1, 21), stage: 'basecamp' as const, pendingEventId: null } as JourneyState;
    const fieldDay = createFieldDay(baseCamp, 8, 999);

    expect(nextTrailNodes({ ...fieldDay.expedition!, currentNodeId: 'missing-node' })).toEqual([]);
  });

  it('lets a headlamp keep the field day open after dusk movement', () => {
    const litCamp = { ...createOutboundJourney(DESTINATIONS[0], ['headlamp'], 2, 1, 21), stage: 'basecamp' as const, pendingEventId: null } as JourneyState;
    const litDay = createFieldDay(litCamp, 8, 999);
    const firstLit = litDay.expedition!.trail.rows[0][0];

    const duskWithLamp = enterTrailNode({
      ...litDay,
      expedition: { ...litDay.expedition!, hoursRemaining: 3 },
    }, firstLit.id, [], 8);
    expect(duskWithLamp.day).toBe(8);
    expect(duskWithLamp.journey.expedition?.status).toBe('active');
    expect(duskWithLamp.journey.expedition?.hoursRemaining).toBe(2);
  });

  it('keeps a successful encounter award when that choice ends the field day', () => {
    const target = animal(7, { skittishness: 'Low', dangerLevel: 'Harmless' })!;
    const baseCamp = { ...createOutboundJourney(DESTINATIONS[0], ['headlamp'], 2, 1, 21), stage: 'basecamp' as const, pendingEventId: null };
    const fieldDay = createFieldDay(baseCamp, 8, 1);
    let successState: number | null = null;
    for (let randomState = 1; randomState <= 40 && successState === null; randomState += 1) {
      const journey = {
        ...fieldDay,
        expedition: { ...fieldDay.expedition!, pendingEncounter: target, hoursRemaining: 1, randomState },
      };
      if (resolveFieldEncounter(journey, target, 'approach', 8).outcome.success) {
        successState = randomState;
      }
    }
    expect(successState).not.toBeNull();

    const result = resolveFieldEncounter({
      ...fieldDay,
      expedition: { ...fieldDay.expedition!, pendingEncounter: target, hoursRemaining: 1, randomState: successState! },
    }, target, 'approach', 8);

    expect(result.outcome.success).toBe(true);
    expect(result.transition.award).toMatchObject({ animal: target, method: 'Approach slowly' });
    expect(result.transition.award?.points).toBeGreaterThan(0);
    expect(result.transition.day).toBe(9);
    expect(result.transition.journey.expedition?.status).toBe('summary');
    expect(result.transition.journey.expedition?.pendingEncounter).toBeNull();
  });

  it('turns a thin encounter pool into a field sign and awards the named animal', () => {
    const subject = animal(35, { commonName: 'Chamois', activityPattern: 'Diurnal' })!;
    const baseCamp = { ...createOutboundJourney(DESTINATIONS[0], ['headlamp'], 2, 1, 21), stage: 'basecamp' as const, pendingEventId: null };
    const fieldDay = createFieldDay(baseCamp, 8, 999);
    const firstNode = fieldDay.expedition!.trail.rows[0][0];
    const encounterDay = {
      ...fieldDay,
      expedition: {
        ...fieldDay.expedition!,
        trail: {
          ...fieldDay.expedition!.trail,
          rows: fieldDay.expedition!.trail.rows.map((row) => row.map((node) => node.id === firstNode.id ? { ...node, type: 'encounter' as const } : node)),
        },
      },
    };

    const entered = enterTrailNode(encounterDay, firstNode.id, [subject], 8);
    expect(entered.award).toMatchObject({ animal: subject, points: 1, method: 'field sign' });
    expect(entered.journey.expedition?.trail.rows[0][0].type).toBe('field-sign');
    expect(entered.journey.expedition?.animalsMet).toEqual([35]);
    expect(entered.journey.expedition?.pendingEncounter).toBeNull();
  });

  it('clears the quiet-spot bonus after the next encounter starts', () => {
    const first = animal(1, { activityPattern: 'Diurnal' })!;
    const second = animal(2, { activityPattern: 'Diurnal' })!;
    const baseCamp = { ...createOutboundJourney(DESTINATIONS[0], ['headlamp'], 2, 1, 21), stage: 'basecamp' as const, pendingEventId: null };
    const fieldDay = createFieldDay(baseCamp, 8, 999);
    const firstNode = fieldDay.expedition!.trail.rows[0][0];
    const quietDay = {
      ...fieldDay,
      expedition: {
        ...fieldDay.expedition!,
        trail: {
          ...fieldDay.expedition!.trail,
          rows: fieldDay.expedition!.trail.rows.map((row) => row.map((node) => node.id === firstNode.id ? { ...node, type: 'quiet-spot' as const } : node)),
        },
      },
    };

    const quiet = enterTrailNode(quietDay, firstNode.id, [first, second], 8);
    const nextNode = quiet.journey.expedition!.trail.rows[0][0].connectsTo[0]!;
    const encounterReady = {
      ...quiet.journey,
      expedition: {
        ...quiet.journey.expedition!,
        trail: {
          ...quiet.journey.expedition!.trail,
          rows: quiet.journey.expedition!.trail.rows.map((row) => row.map((node) => node.id === nextNode ? { ...node, type: 'encounter' as const } : node)),
        },
      },
    };
    const encounter = enterTrailNode(encounterReady, nextNode, [first, second], 8);

    expect(quiet.journey.expedition?.quietSpotBonus).toBe(true);
    expect(encounter.journey.expedition?.pendingEncounter?.id).toBeGreaterThan(0);
    expect(encounter.journey.expedition?.quietSpotBonus).toBe(false);
  });

  it('uses the quiet-spot bonus when choosing the next encounter animal', () => {
    const shyRare = animal(51, { activityPattern: 'Diurnal', skittishness: 'High', iucnStatus: 'Endangered' })!;
    const calmCommon = animal(52, { activityPattern: 'Diurnal', skittishness: 'Low', iucnStatus: 'Least Concern' })!;
    const pool = [shyRare, calmCommon];
    const baseCamp = { ...createOutboundJourney(DESTINATIONS[0], ['headlamp'], 2, 1, 21), stage: 'basecamp' as const, pendingEventId: null };
    const fieldDay = createFieldDay(baseCamp, 8, 999);
    const firstNode = fieldDay.expedition!.trail.rows[0][0];
    let changedSeed: number | null = null;
    for (let randomState = 1; randomState <= 80 && changedSeed === null; randomState += 1) {
      const withoutBonus = selectEncounterAnimal(pool, 'morning', ['headlamp'], [], false, randomState).animal?.id;
      const withBonus = selectEncounterAnimal(pool, 'morning', ['headlamp'], [], true, randomState).animal?.id;
      if (withoutBonus && withBonus && withoutBonus !== withBonus) {
        changedSeed = randomState;
      }
    }
    expect(changedSeed).not.toBeNull();

    const encounterDay = {
      ...fieldDay,
      expedition: {
        ...fieldDay.expedition!,
        randomState: changedSeed!,
        quietSpotBonus: true,
        trail: {
          ...fieldDay.expedition!.trail,
          rows: fieldDay.expedition!.trail.rows.map((row) => row.map((node) => node.id === firstNode.id ? { ...node, type: 'encounter' as const } : node)),
        },
      },
    };
    const entered = enterTrailNode(encounterDay, firstNode.id, pool, 8);
    const expected = selectEncounterAnimal(pool, 'morning', ['headlamp'], [], true, changedSeed!).animal;

    expect(entered.journey.expedition?.pendingEncounter?.id).toBe(expected?.id);
    expect(entered.journey.expedition?.pendingEncounter?.id).not.toBe(
      selectEncounterAnimal(pool, 'morning', ['headlamp'], [], false, changedSeed!).animal?.id,
    );
    expect(entered.journey.expedition?.quietSpotBonus).toBe(false);
  });

  it('caps restored rest energy at the field maximum', () => {
    const baseCamp = {
      ...createOutboundJourney(DESTINATIONS[0], ['headlamp'], 2, 1, 21),
      stage: 'basecamp' as const,
      pendingEventId: null,
      energy: 90,
    };
    const fieldDay = createFieldDay(baseCamp, 8, 999);
    const firstNode = fieldDay.expedition!.trail.rows[0][0];
    const restDay = {
      ...fieldDay,
      energy: 90,
      expedition: {
        ...fieldDay.expedition!,
        energy: 90,
        trail: {
          ...fieldDay.expedition!.trail,
          rows: fieldDay.expedition!.trail.rows.map((row) => row.map((node) => node.id === firstNode.id ? { ...node, type: 'rest' as const } : node)),
        },
      },
    };

    const rested = enterTrailNode(restDay, firstNode.id, [], 8);
    expect(rested.journey.energy).toBe(EXPEDITION_CONFIG.energy.maximum);
    expect(rested.journey.expedition?.lastOutcome?.effects.energy).toBe(14);
  });

  it('ends the field day when a weather choice uses the last energy', () => {
    const baseCamp = { ...createOutboundJourney(DESTINATIONS[0], ['headlamp'], 2, 1, 21), stage: 'basecamp' as const, pendingEventId: null };
    const fieldDay = createFieldDay(baseCamp, 8, 999);
    const exhausted = {
      ...fieldDay,
      energy: 5,
      expedition: { ...fieldDay.expedition!, energy: 5, pendingWeather: 'rain' },
    };

    const result = resolveWeatherChoice(exhausted, 'press-on', 8);
    expect(result.day).toBe(9);
    expect(result.journey.expedition?.status).toBe('summary');
    expect(result.journey.expedition?.pendingWeather).toBeNull();
  });

  it('restores overnight energy without exceeding the field maximum', () => {
    const baseCamp = { ...createOutboundJourney(DESTINATIONS[0], ['headlamp'], 2, 1, 21), stage: 'basecamp' as const, pendingEventId: null };
    const fieldDay = createFieldDay(baseCamp, 8, 999);
    const tired = {
      ...fieldDay,
      energy: 20,
      expedition: { ...fieldDay.expedition!, energy: 20 },
    };
    const spent = {
      ...fieldDay,
      energy: 50,
      expedition: { ...fieldDay.expedition!, energy: 50 },
    };

    expect(finishFieldDay(tired, 8).journey.energy).toBe(20 + EXPEDITION_CONFIG.energy.nightRecovery);
    expect(finishFieldDay(spent, 8).journey.energy).toBe(EXPEDITION_CONFIG.energy.maximum);
    expect(finishFieldDay(spent, 8).journey.expedition?.energy).toBe(EXPEDITION_CONFIG.energy.maximum);
  });
});

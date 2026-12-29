import { describe, expect, it } from 'vitest';
import { normalizeGameAnimal } from './game-data';
import { iucnTitle, kindLabel, notebookFacts, splitProfile } from './notebook-facts';

describe('notebook facts', () => {
  it('formats real measurements, skips missing fields and splits a fun fact', () => {
    const animal = normalizeGameAnimal({
      id: 9,
      commonName: 'Forest deer',
      habitat: 'Rainforest edge',
      habitatTypes: ['tropical rainforest'],
      rangeRegion: 'South America',
      isEndemic: true,
      endemicTo: 'Brazil',
      lengthMmMin: 800,
      lengthMmMax: 1200,
      weightGramsMin: 12000,
      weightGramsMax: 18000,
      lifespanMonthsMin: 96,
      lifespanMonthsMax: 144,
      activityPattern: 'Diurnal',
      iucnStatus: 'least concern',
      profile: 'A quiet browser of understory leaves. Fun fact: It can freeze when startled.',
    });

    expect(animal).not.toBeNull();
    if (!animal) return;
    expect(iucnTitle(animal.iucnStatus)).toBe('Least Concern');
    expect(notebookFacts(animal).map((fact) => fact.label)).toEqual([
      'Habitat',
      'Habitat types',
      'Range',
      'Endemic',
      'Length',
      'Weight',
      'Lifespan',
      'Activity',
    ]);
    expect(notebookFacts(animal).find((fact) => fact.label === 'Length')?.value).toBe('80 cm to 1.2 m');
    expect(splitProfile(animal.profile)).toEqual({
      main: 'A quiet browser of understory leaves.',
      funFact: 'It can freeze when startled.',
    });
  });

  it('does not invent activity when the list record omitted it', () => {
    const animal = normalizeGameAnimal({ id: 10, commonName: 'Unknown pattern' });
    expect(animal?.activityPattern).toBe('Cathemeral');
    expect(animal?.activityPatternKnown).toBeNull();
    expect(notebookFacts(animal!).some((fact) => fact.label === 'Activity')).toBe(false);
  });

  it('omits an endemic fact without a place and formats kind and IUCN labels', () => {
    const animal = normalizeGameAnimal({
      id: 12,
      commonName: 'Island bird',
      taxonomicClass: 'aves',
      isEndemic: true,
      endemicTo: null,
      iucnStatus: 'near threatened',
    });

    expect(animal).not.toBeNull();
    if (!animal) return;
    expect(notebookFacts(animal).some((fact) => fact.label === 'Endemic')).toBe(false);
    expect(kindLabel(animal.kind)).toBe('Aves');
    expect(kindLabel(null)).toBeNull();
    expect(iucnTitle(animal.iucnStatus)).toBe('Near Threatened');
    expect(iucnTitle(null)).toBeNull();
  });

  it('formats remaining measurements and falls back to range areas', () => {
    const animal = normalizeGameAnimal({
      id: 11,
      commonName: 'Reef crab',
      habitatTypes: ['coral reef'],
      rangeAreas: ['Pacific Ocean', 'Indian Ocean'],
      isEndemic: true,
      lengthMmMax: 24,
      weightGramsMin: 450,
      weightGramsMax: 450,
      lifespanMonthsMin: 1,
      lifespanMonthsMax: 30,
      wingspanMmMin: 1000,
      heightMmMax: 1800,
      activityPattern: 'Nocturnal',
    });

    expect(animal).not.toBeNull();
    if (!animal) return;
    expect(notebookFacts(animal)).toEqual([
      { label: 'Habitat types', value: 'coral reef' },
      { label: 'Range', value: 'Pacific Ocean, Indian Ocean' },
      { label: 'Length', value: '2.4 cm' },
      { label: 'Weight', value: '450 g' },
      { label: 'Lifespan', value: '1 month to 2.5 years' },
      { label: 'Wingspan', value: '1 m' },
      { label: 'Height', value: '1.8 m' },
      { label: 'Activity', value: 'Nocturnal' },
    ]);
  });

  it('keeps a profile without a fun fact and splits a fun-fact-only profile', () => {
    expect(splitProfile('A quiet browser of understory leaves.')).toEqual({
      main: 'A quiet browser of understory leaves.',
      funFact: null,
    });
    expect(splitProfile('Fun fact: It can freeze when startled.')).toEqual({
      main: null,
      funFact: 'It can freeze when startled.',
    });
    expect(splitProfile(null)).toEqual({ main: null, funFact: null });
  });

  it('formats whole years, kilograms, and prefers a range region over range areas', () => {
    const animal = normalizeGameAnimal({
      id: 13,
      commonName: 'Coastal seal',
      rangeRegion: 'North Atlantic',
      rangeAreas: ['Atlantic Ocean'],
      weightGramsMin: 1000,
      weightGramsMax: 1500,
      lifespanMonthsMin: 1,
      lifespanMonthsMax: 12,
    });

    expect(animal).not.toBeNull();
    if (!animal) return;
    expect(notebookFacts(animal)).toEqual([
      { label: 'Range', value: 'North Atlantic' },
      { label: 'Weight', value: '1 kg to 1.5 kg' },
      { label: 'Lifespan', value: '1 month to 1 year' },
    ]);
  });

  it('formats a single-sided measurement and a lifespan that is not a whole year', () => {
    const animal = normalizeGameAnimal({
      id: 14,
      commonName: 'Short-lived moth',
      lengthMmMin: 18,
      lifespanMonthsMin: 18,
      lifespanMonthsMax: 18,
    });

    expect(animal).not.toBeNull();
    if (!animal) return;
    expect(notebookFacts(animal)).toEqual([
      { label: 'Length', value: '1.8 cm' },
      { label: 'Lifespan', value: '18 months' },
    ]);
  });

  it('formats equal measurement bounds as a single value', () => {
    const animal = normalizeGameAnimal({
      id: 15,
      commonName: 'Even measure',
      lengthMmMin: 1000,
      lengthMmMax: 1000,
      weightGramsMin: 250,
      weightGramsMax: 250,
      lifespanMonthsMin: 24,
      lifespanMonthsMax: 24,
    });

    expect(animal).not.toBeNull();
    if (!animal) return;
    expect(notebookFacts(animal)).toEqual([
      { label: 'Length', value: '1 m' },
      { label: 'Weight', value: '250 g' },
      { label: 'Lifespan', value: '2 years' },
    ]);
  });

  it('splits a case-insensitive fun fact and drops an empty fun fact', () => {
    expect(splitProfile('A quiet browser of understory leaves. FUN FACT: It can freeze when startled.')).toEqual({
      main: 'A quiet browser of understory leaves.',
      funFact: 'It can freeze when startled.',
    });
    expect(splitProfile('A quiet browser of understory leaves. Fun fact:   ')).toEqual({
      main: 'A quiet browser of understory leaves.',
      funFact: null,
    });
  });

  it('formats a one-centimetre length and a one-and-a-half-metre length', () => {
    const animal = normalizeGameAnimal({
      id: 16,
      commonName: 'Tiny then long',
      lengthMmMin: 10,
      lengthMmMax: 1500,
    });

    expect(animal).not.toBeNull();
    if (!animal) return;
    expect(notebookFacts(animal)).toEqual([
      { label: 'Length', value: '1 cm to 1.5 m' },
    ]);
  });

  it('keeps a 23-month lifespan in months and formats a 99.9 cm length', () => {
    const animal = normalizeGameAnimal({
      id: 17,
      commonName: 'Almost two years',
      lengthMmMin: 999,
      lifespanMonthsMin: 23,
      lifespanMonthsMax: 23,
    });

    expect(animal).not.toBeNull();
    if (!animal) return;
    expect(notebookFacts(animal)).toEqual([
      { label: 'Length', value: '99.9 cm' },
      { label: 'Lifespan', value: '23 months' },
    ]);
  });

  it('formats a half-centimetre length and a 25-month lifespan', () => {
    const animal = normalizeGameAnimal({
      id: 18,
      commonName: 'Tiny then older',
      lengthMmMin: 5,
      lifespanMonthsMin: 25,
      lifespanMonthsMax: 25,
    });

    expect(animal).not.toBeNull();
    if (!animal) return;
    expect(notebookFacts(animal)).toEqual([
      { label: 'Length', value: '0.5 cm' },
      { label: 'Lifespan', value: '2.1 years' },
    ]);
  });

  it('keeps a 999 g weight in grams and formats 1 kg from 1000 g', () => {
    const animal = normalizeGameAnimal({
      id: 19,
      commonName: 'Near kilogram',
      weightGramsMin: 999,
      weightGramsMax: 1000,
    });

    expect(animal).not.toBeNull();
    if (!animal) return;
    expect(notebookFacts(animal)).toEqual([
      { label: 'Weight', value: '999 g to 1 kg' },
    ]);
  });

  it('formats a 1.1 m length, a 1.1 kg weight, and an 11-month lifespan', () => {
    const animal = normalizeGameAnimal({
      id: 20,
      commonName: 'Just over a metre',
      lengthMmMin: 1100,
      weightGramsMin: 1100,
      lifespanMonthsMin: 11,
      lifespanMonthsMax: 11,
    });

    expect(animal).not.toBeNull();
    if (!animal) return;
    expect(notebookFacts(animal)).toEqual([
      { label: 'Length', value: '1.1 m' },
      { label: 'Weight', value: '1.1 kg' },
      { label: 'Lifespan', value: '11 months' },
    ]);
  });

  it('formats a 1.0 m length from 1001 mm and keeps a 13-month lifespan in months', () => {
    const animal = normalizeGameAnimal({
      id: 21,
      commonName: 'Just over a metre',
      lengthMmMin: 1001,
      lifespanMonthsMin: 13,
      lifespanMonthsMax: 13,
    });

    expect(animal).not.toBeNull();
    if (!animal) return;
    expect(notebookFacts(animal)).toEqual([
      { label: 'Length', value: '1.0 m' },
      { label: 'Lifespan', value: '13 months' },
    ]);
  });

  it('formats a 1.0 kg weight from 1001 g and a 3-year lifespan from 36 months', () => {
    const animal = normalizeGameAnimal({
      id: 22,
      commonName: 'Just over a kilogram',
      weightGramsMin: 1001,
      lifespanMonthsMin: 36,
      lifespanMonthsMax: 36,
    });

    expect(animal).not.toBeNull();
    if (!animal) return;
    expect(notebookFacts(animal)).toEqual([
      { label: 'Weight', value: '1.0 kg' },
      { label: 'Lifespan', value: '3 years' },
    ]);
  });
});

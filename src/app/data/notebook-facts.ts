import { GameAnimal } from './game.models';

export interface NotebookFact {
  label: string;
  value: string;
}

const titleCase = (value: string): string =>
  value
    .split(/\s+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');

const formatLengthMm = (millimetres: number): string => {
  if (millimetres >= 1000) {
    const metres = millimetres / 1000;
    return `${Number.isInteger(metres) ? metres : metres.toFixed(1)} m`;
  }
  const centimetres = millimetres / 10;
  return `${Number.isInteger(centimetres) ? centimetres : centimetres.toFixed(1)} cm`;
};

const formatWeightG = (grams: number): string => {
  if (grams >= 1000) {
    const kilograms = grams / 1000;
    return `${Number.isInteger(kilograms) ? kilograms : kilograms.toFixed(1)} kg`;
  }
  return `${grams} g`;
};

const formatLifespanMonths = (months: number): string => {
  if (months >= 12 && months % 12 === 0) {
    const years = months / 12;
    return `${years} ${years === 1 ? 'year' : 'years'}`;
  }
  if (months >= 24) {
    const years = months / 12;
    return `${years.toFixed(1)} years`;
  }
  return `${months} ${months === 1 ? 'month' : 'months'}`;
};

const formatRange = (
  min: number | null | undefined,
  max: number | null | undefined,
  format: (value: number) => string,
): string | null => {
  const low = typeof min === 'number' ? min : null;
  const high = typeof max === 'number' ? max : null;
  if (low === null && high === null) return null;
  if (low !== null && high !== null && low !== high) return `${format(low)} to ${format(high)}`;
  return format((low ?? high) as number);
};

export function iucnTitle(status: string | null): string | null {
  return status ? titleCase(status) : null;
}

export function kindLabel(kind: string | null): string | null {
  return kind ? titleCase(kind) : null;
}

export function splitProfile(profile: string | null | undefined): { main: string | null; funFact: string | null } {
  if (!profile) return { main: null, funFact: null };
  const match = profile.match(/fun fact:\s*/i);
  if (!match || match.index === undefined) return { main: profile, funFact: null };
  const main = profile.slice(0, match.index).trim();
  const funFact = profile.slice(match.index + match[0].length).trim();
  return { main: main || null, funFact: funFact || null };
}

export function notebookFacts(animal: GameAnimal): NotebookFact[] {
  const facts: NotebookFact[] = [];
  if (animal.habitat) facts.push({ label: 'Habitat', value: animal.habitat });
  if (animal.habitatTypes.length > 0) facts.push({ label: 'Habitat types', value: animal.habitatTypes.join(', ') });
  const range = animal.rangeRegion || (animal.rangeAreas.length > 0 ? animal.rangeAreas.join(', ') : null);
  if (range) facts.push({ label: 'Range', value: range });
  if (animal.isEndemic && animal.endemicTo) facts.push({ label: 'Endemic', value: `Endemic to ${animal.endemicTo}` });
  const length = formatRange(animal.lengthMmMin, animal.lengthMmMax, formatLengthMm);
  if (length) facts.push({ label: 'Length', value: length });
  const weight = formatRange(animal.weightGramsMin, animal.weightGramsMax, formatWeightG);
  if (weight) facts.push({ label: 'Weight', value: weight });
  const lifespan = formatRange(animal.lifespanMonthsMin, animal.lifespanMonthsMax, formatLifespanMonths);
  if (lifespan) facts.push({ label: 'Lifespan', value: lifespan });
  const wingspan = formatRange(animal.wingspanMmMin, animal.wingspanMmMax, formatLengthMm);
  if (wingspan) facts.push({ label: 'Wingspan', value: wingspan });
  const height = formatRange(animal.heightMmMin, animal.heightMmMax, formatLengthMm);
  if (height) facts.push({ label: 'Height', value: height });
  if (animal.activityPatternKnown) facts.push({ label: 'Activity', value: animal.activityPatternKnown });
  return facts;
}

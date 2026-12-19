import { ResearchLevel } from './game.models';

export const INTRO_CARD_ONE = 'Welcome to the Vienna institute. You plan expeditions here and publish what you learn.';
export const INTRO_CARD_TWO = 'Every expedition: pack, travel, walk the trail, observe animals, come home, publish a paper. Papers earn the funds for your next trip.';
export const INTRO_SKIP = 'Skip';
export const INTRO_NEXT = 'Next';
export const INTRO_START = 'Start';

export const SETTINGS_LABEL = 'Settings';
export const SETTINGS_SHOW_INTRO = 'Show the intro again';
export const SETTINGS_FEWER_HINTS = 'Fewer hints';
export const SETTINGS_RESET = 'New game / Reset';

export const TRIP_KICKER = 'Trip complete';
export const TRIP_TITLE = 'Back in Vienna';
export const TRIP_NO_ANIMALS = 'No animals were observed on this trip.';
export const TRIP_FINDINGS = 'Your new findings are ready for a paper.';
export const TRIP_WRITE_PAPER = 'Write a paper';
export const TRIP_EXPLORE = 'Explore the world';
export const TRIP_NO_FINDINGS = 'No new findings this time. Plan another trip when you are ready.';
export const TRIP_PLAN = 'Plan another trip';
export const TRIP_CLOSE = 'Close';

export const OBSERVE_AGAIN = 'Observe again to learn more';

export function introFinalCard(destinationName: string): string {
  return `The bar at the top always shows your next step. Start with the ${destinationName}.`;
}

export function researchLevelWords(level: ResearchLevel): string {
  if (level === 'fully documented') return 'Fully documented';
  if (level === 'studied') return 'Studied';
  return 'Sighted';
}

export function researchProgressLine(commonName: string, previous: ResearchLevel | null, next: ResearchLevel): string {
  if (previous !== next) return `${commonName}: now ${researchLevelWords(next)}.`;
  if (next === 'fully documented') return `${commonName}: fully documented.`;
  const upcoming = next === 'studied' ? 'Fully documented' : 'Studied';
  return `${commonName}: closer to ${upcoming}.`;
}

export function tripDayLine(destinationName: string, startDay: number, endDay: number): string {
  return `${destinationName} · Day ${startDay} to Day ${endDay}`;
}

export function daysAwayLine(daysAway: number): string {
  return `Days away: ${daysAway}`;
}

export function fundsSpentLine(amount: number): string {
  return `Funds spent: EUR ${amount}`;
}

export const ONBOARDING_COPY = [
  INTRO_CARD_ONE,
  INTRO_CARD_TWO,
  introFinalCard('Scottish Highlands'),
  INTRO_SKIP,
  INTRO_NEXT,
  INTRO_START,
  SETTINGS_LABEL,
  SETTINGS_SHOW_INTRO,
  SETTINGS_FEWER_HINTS,
  SETTINGS_RESET,
  TRIP_KICKER,
  TRIP_TITLE,
  TRIP_NO_ANIMALS,
  TRIP_FINDINGS,
  TRIP_WRITE_PAPER,
  TRIP_EXPLORE,
  TRIP_NO_FINDINGS,
  TRIP_PLAN,
  TRIP_CLOSE,
  OBSERVE_AGAIN,
  researchProgressLine('Chamois', null, 'sighted'),
  researchProgressLine('Chamois', 'sighted', 'studied'),
  researchProgressLine('Chamois', 'sighted', 'sighted'),
  researchProgressLine('Chamois', 'studied', 'studied'),
  researchProgressLine('Chamois', 'fully documented', 'fully documented'),
  tripDayLine('Scottish Highlands', 1, 6),
  daysAwayLine(5),
  fundsSpentLine(288),
];

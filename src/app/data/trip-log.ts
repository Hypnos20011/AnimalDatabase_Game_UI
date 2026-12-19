import { GameSave } from './game-save.service';
import { JourneyState } from './game.models';

export interface TripLog {
  destinationId: string;
  startDay: number | null;
  budgetAtDeparture: number | null;
  animalIds: number[];
  shown: boolean;
}

const LONG_FIELD_SPAN = 3;

export function animalsFromUnloggedReturn(save: GameSave, journey: JourneyState, endDay: number): number[] {
  const lastFieldDay = journey.expedition?.summary?.dayStarted ?? journey.expedition?.dayStarted ?? null;
  const returnDays = journey.legs.reduce((total, part) => total + part.days, 0);
  const windowStart = lastFieldDay !== null
    ? Math.max(1, lastFieldDay - LONG_FIELD_SPAN)
    : Math.max(1, endDay - returnDays - LONG_FIELD_SPAN);
  const fromNotes = Object.values(save.fieldNotes)
    .filter((note) => note.destinationId === journey.destinationId
      && note.lastResearchedDay >= windowStart
      && note.lastResearchedDay <= endDay)
    .map((note) => note.animalId);
  const met = journey.expedition?.summary?.animalsMet ?? journey.expedition?.animalsMet ?? [];
  return [...new Set([...fromNotes, ...met])];
}

export function fallbackTripLog(save: GameSave, journey: JourneyState, endDay: number): TripLog {
  return {
    destinationId: journey.destinationId,
    startDay: null,
    budgetAtDeparture: null,
    animalIds: animalsFromUnloggedReturn(save, journey, endDay),
    shown: false,
  };
}

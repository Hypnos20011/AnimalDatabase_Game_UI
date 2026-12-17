import { FieldNote, JourneyState } from './game.models';
import { DESTINATIONS } from './game-data';
import { hasNewFindings } from './publishing-system';
import { SUPPLIES } from './trip-data';
import { journeyLegCountForDestination } from './trip-system';

export const BASE_STIPEND_CONFIG = { targetBudget: 600, days: 3 } as const;

const foodRationCost = SUPPLIES.find((supply) => supply.id === 'food')?.unitPrice ?? 0;

export const CHEAPEST_USEFUL_TRIP_COST = Math.min(...DESTINATIONS.map((destination) => (
  destination.travelCost + (journeyLegCountForDestination(destination) + 1) * foodRationCost + (destination.permitPrice ?? 0)
)));

export interface StipendSaveState {
  budget: number;
  day: number;
  journey: JourneyState | null;
  fieldNotes: Record<string, FieldNote>;
}

export function canReceiveBaseStipend(save: StipendSaveState): boolean {
  return save.journey === null
    && save.budget < CHEAPEST_USEFUL_TRIP_COST
    && !Object.values(save.fieldNotes).some(hasNewFindings);
}

export function receiveBaseStipend<T extends StipendSaveState>(save: T): T {
  if (!canReceiveBaseStipend(save)) return save;
  return {
    ...save,
    budget: BASE_STIPEND_CONFIG.targetBudget,
    day: save.day + BASE_STIPEND_CONFIG.days,
  };
}
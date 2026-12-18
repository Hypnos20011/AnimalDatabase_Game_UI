import { FieldNote, JourneyState } from './game.models';
import { hasNewFindings } from './publishing-system';
import { cheapestLightPresetPrice } from './packing-presets';

export const BASE_STIPEND_CONFIG = { targetBudget: 600, days: 3 } as const;

export const CHEAPEST_LIGHT_PRESET_PRICE = cheapestLightPresetPrice();

export interface StipendSaveState {
  budget: number;
  day: number;
  journey: JourneyState | null;
  fieldNotes: Record<string, FieldNote>;
}

export function canReceiveBaseStipend(save: StipendSaveState): boolean {
  return save.journey === null
    && save.budget < CHEAPEST_LIGHT_PRESET_PRICE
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
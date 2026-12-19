import { Destination } from './game.models';
import { DESTINATIONS } from './game-data';
import { TripPlan, calculateTripTotal } from './trip-system';

export const PACKING_PRESETS = [
  { id: 'light', name: 'Light', fieldDays: 1 },
  { id: 'standard', name: 'Standard', fieldDays: 2 },
  { id: 'long', name: 'Long', fieldDays: 4 },
] as const;

export type PackingPresetId = typeof PACKING_PRESETS[number]['id'];

export function outboundTravelStepCount(destination: Destination): number {
  return destination.transitHubs.length + 1;
}

export function createPresetTripPlan(
  destination: Destination,
  presetId: PackingPresetId,
  gearIds: readonly string[] = [],
  ownedGearIds: readonly string[] = [],
): TripPlan {
  const preset = PACKING_PRESETS.find((item) => item.id === presetId)!;
  return {
    gearIds: [...gearIds],
    ownedGearIds: [...ownedGearIds],
    food: outboundTravelStepCount(destination) + preset.fieldDays,
    batteries: 2,
    permitSelected: Boolean(destination.permitPrice),
  };
}

export function packingPresetPrice(
  destination: Destination,
  presetId: PackingPresetId,
  gearIds: readonly string[] = [],
  ownedGearIds: readonly string[] = [],
): number {
  return calculateTripTotal(destination, createPresetTripPlan(destination, presetId, gearIds, ownedGearIds));
}

export function presetForFreshSuggestedCard(budget: number, destination: Destination): PackingPresetId | null {
  if (packingPresetPrice(destination, 'standard') <= budget) return 'standard';
  if (packingPresetPrice(destination, 'light') <= budget) return 'light';
  return null;
}

export function cheapestLightPresetPrice(destinations: readonly Destination[] = DESTINATIONS): number {
  return Math.min(...destinations.map((destination) => packingPresetPrice(destination, 'light')));
}
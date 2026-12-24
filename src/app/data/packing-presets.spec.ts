import { describe, expect, it } from 'vitest';
import { DESTINATIONS } from './game-data';
import { GEAR, SUPPLIES } from './trip-data';
import { journeyLegCountForDestination } from './trip-system';
import {
  cheapestLightPresetPrice,
  createPresetTripPlan,
  presetForFreshSuggestedCard,
  outboundTravelStepCount,
  packingPresetPrice,
  PACKING_PRESETS,
} from './packing-presets';

const expectedPrices: Record<string, [number, number, number]> = {
  'scottish-highlands': [288, 306, 342],
  'east-african-savanna': [636, 654, 690],
  borneo: [668, 686, 722],
  'australian-outback': [716, 734, 770],
  amazon: [736, 754, 790],
  'great-barrier-reef': [796, 814, 850],
  madagascar: [858, 876, 912],
  galapagos: [1046, 1064, 1100],
};

describe('expedition packing presets', () => {
  it('derives each outbound travel step count from the hub route', () => {
    expect(DESTINATIONS.map((destination) => outboundTravelStepCount(destination))).toEqual([3, 2, 2, 3, 3, 3, 2, 3]);
    for (const destination of DESTINATIONS) {
      expect(outboundTravelStepCount(destination)).toBe(journeyLegCountForDestination(destination));
    }
  });

  it('computes every preset price from destination, route, supply, and permit data', () => {
    for (const destination of DESTINATIONS) {
      expect(PACKING_PRESETS.map((preset) => packingPresetPrice(destination, preset.id)))
        .toEqual(expectedPrices[destination.id]);
    }
    expect(SUPPLIES.find((supply) => supply.id === 'food')?.unitPrice).toBe(18);
    expect(SUPPLIES.find((supply) => supply.id === 'batteries')?.unitPrice).toBe(12);
  });

  it('packs the preset food, two batteries, and any required permit without changing the trip model', () => {
    const reef = DESTINATIONS.find((destination) => destination.id === 'great-barrier-reef')!;
    const plan = createPresetTripPlan(reef, 'standard', ['binoculars'], ['binoculars']);

    expect(plan).toEqual({
      gearIds: ['binoculars'],
      ownedGearIds: ['binoculars'],
      food: outboundTravelStepCount(reef) + 2,
      batteries: 2,
      permitSelected: true,
    });
    expect(createPresetTripPlan(reef, 'long').food).toBe(outboundTravelStepCount(reef) + 4);
  });

  it('charges extras only when they are not already owned', () => {
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    const binocularsPrice = GEAR.find((item) => item.id === 'binoculars')!.price;

    expect(packingPresetPrice(highlands, 'light', ['binoculars'])).toBe(288 + binocularsPrice);
    expect(packingPresetPrice(highlands, 'light', ['binoculars'], ['binoculars'])).toBe(288);
  });

  it('uses the cheapest Light preset as the useful-trip floor', () => {
    expect(cheapestLightPresetPrice()).toBe(288);
  });

  it('preselects Standard, then Light, then nothing as the fresh-game budget shrinks', () => {
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    expect(presetForFreshSuggestedCard(2400, highlands)).toBe('standard');
    expect(presetForFreshSuggestedCard(300, highlands)).toBe('light');
    expect(presetForFreshSuggestedCard(200, highlands)).toBeNull();
  });
});
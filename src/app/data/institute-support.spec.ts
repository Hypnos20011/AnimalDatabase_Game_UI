import { describe, expect, it } from 'vitest';
import { createInitialSave, SAVE_KEY, SAVE_SCHEMA_VERSION } from './game-save.service';
import { DESTINATIONS } from './game-data';
import { FieldNote } from './game.models';
import { BASE_STIPEND_CONFIG, canReceiveBaseStipend, CHEAPEST_LIGHT_PRESET_PRICE, receiveBaseStipend } from './institute-support';
import { createOutboundJourney } from './trip-system';
import { cheapestLightPresetPrice, packingPresetPrice } from './packing-presets';

const fieldNote = (publishedLevel: FieldNote['publishedLevel']): FieldNote => ({
  animalId: 1,
  points: 3,
  level: 'sighted',
  firstDayMet: 1,
  lastResearchedDay: 1,
  destinationId: 'amazon',
  methods: ['Wait and observe'],
  publishedLevel,
});

describe('institute base stipend', () => {
  it('tops eligible funds up to EUR 600 and advances the day by three', () => {
    const save = { ...createInitialSave(), budget: 0, day: 8 };
    const received = receiveBaseStipend(save);

    expect(canReceiveBaseStipend(save)).toBe(true);
    expect(received.budget).toBe(600);
    expect(received.day).toBe(11);
    expect(BASE_STIPEND_CONFIG).toEqual({ targetBudget: 600, days: 3 });
    expect(canReceiveBaseStipend(received)).toBe(false);
    expect(Object.keys(received)).toEqual(Object.keys(save));
  });

  it('derives the stipend threshold from the cheapest Light preset price', () => {
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands');

    expect(highlands).toBeDefined();
    if (!highlands) return;
    expect(packingPresetPrice(highlands, 'light')).toBe(288);
    expect(CHEAPEST_LIGHT_PRESET_PRICE).toBe(cheapestLightPresetPrice());
    expect(CHEAPEST_LIGHT_PRESET_PRICE).toBe(288);
    expect(canReceiveBaseStipend({ ...createInitialSave(), budget: 287 })).toBe(true);
    expect(canReceiveBaseStipend({ ...createInitialSave(), budget: 288 })).toBe(false);
  });

  it('requires all new findings to be published and the player to be at the institute', () => {
    const save = { ...createInitialSave(), budget: 0 };
    const journey = createOutboundJourney(DESTINATIONS[0], [], 1, 0, 357);

    expect(canReceiveBaseStipend({ ...save, fieldNotes: { '1': fieldNote(null) } })).toBe(false);
    expect(canReceiveBaseStipend({ ...save, fieldNotes: { '1': fieldNote('sighted') } })).toBe(true);
    expect(canReceiveBaseStipend({
      ...save,
      fieldNotes: { '1': { ...fieldNote('sighted'), level: 'studied', points: 6 } },
    })).toBe(false);
    expect(canReceiveBaseStipend({ ...save, journey })).toBe(false);
    expect(receiveBaseStipend({ ...save, journey })).toMatchObject({ budget: 0, day: 1 });
  });

  it('keeps the existing save key and schema version without adding stipend state', () => {
    const save = { ...createInitialSave(), budget: 0 };
    const received = receiveBaseStipend(save);

    expect(SAVE_KEY).toBe('rexp.save.v1');
    expect(SAVE_SCHEMA_VERSION).toBe(5);
    expect(received.schemaVersion).toBe(5);
    expect(Object.keys(received)).toEqual(Object.keys(save));
  });
});
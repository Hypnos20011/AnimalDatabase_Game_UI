import { describe, expect, it } from 'vitest';
import { createInitialSave } from './game-save.service';
import { DESTINATIONS } from './game-data';
import { EXPEDITION_CONFIG } from './expedition-data';
import { JOURNEY_EVENTS } from './trip-data';
import { PUBLISHING_CONFIG } from './publishing-data';
import { NextStepInput, nextStep } from './guidance';
import { ONBOARDING_COPY } from './onboarding-copy';

function exportedStrings(value: unknown): string[] {
  if (typeof value === 'string') return [value];
  if (Array.isArray(value)) return value.flatMap(exportedStrings);
  if (value && typeof value === 'object') return Object.values(value).flatMap(exportedStrings);
  return [];
}

describe('player-facing copy', () => {
  it('keeps the whole word leg/legs out of exported copy and map guidance', () => {
    const mapGuidance = DESTINATIONS.map((destination) => nextStep({
      save: createInitialSave(),
      activeView: 'map',
      selectedDestination: destination,
      selectedPreset: null,
      plan: null,
      fieldDayFoodCost: 1,
      hasNewFindings: false,
      baseStipendAvailable: false,
      animalRecords: [],
      knownVisitedDestinationIds: null,
      reachableTrailNodes: [],
    } satisfies NextStepInput));
    const copy = [
      ...mapGuidance.map((step) => step?.text ?? ''),
      ...exportedStrings(EXPEDITION_CONFIG),
      ...exportedStrings(JOURNEY_EVENTS),
      ...exportedStrings(PUBLISHING_CONFIG),
      ...ONBOARDING_COPY,
    ];

    expect(copy.filter((text) => /\blegs?\b/i.test(text))).toEqual([]);
  });
});
import { describe, expect, it } from 'vitest';
import { createInitialSave } from './game-save.service';
import { DESTINATIONS } from './game-data';
import { FieldNote } from './game.models';
import { createFieldDay } from './expedition-system';
import { createOutboundJourney, createReturnJourney } from './trip-system';
import { animalsFromUnloggedReturn, fallbackTripLog } from './trip-log';

const note = (animalId: number, day: number, destinationId: string): FieldNote => ({
  animalId,
  points: 1,
  level: 'sighted',
  firstDayMet: day,
  lastResearchedDay: day,
  destinationId,
  methods: ['Field sign'],
  publishedLevel: null,
});

describe('trip log fallback', () => {
  it('uses notes from the return window and animals met, and omits an unknown departure', () => {
    const destination = DESTINATIONS.find((item) => item.id === 'scottish-highlands')!;
    const camp = {
      ...createOutboundJourney(destination, [], 2, 0, 3),
      stage: 'basecamp' as const,
      pendingEventId: null,
    };
    const fieldDay = createFieldDay(camp, 8, 3, destination.habitatTypes);
    const finished = {
      ...fieldDay,
      expedition: {
        ...fieldDay.expedition!,
        status: 'summary' as const,
        animalsMet: [35],
        summary: {
          dayStarted: 8,
          animalsMet: [35],
          choicesMade: [],
          researchPointsGained: 0,
          resourcesUsed: { food: 1, energy: 0, batteries: 0 },
          lastOutcome: null,
          returnMessage: 'Back at camp.',
        },
      },
    };
    const journey = createReturnJourney(finished, destination);
    const endDay = 12;
    const save = {
      ...createInitialSave(),
      day: endDay,
      fieldNotes: {
        '35': note(35, 8, 'scottish-highlands'),
        '36': note(36, 4, 'scottish-highlands'),
        '33': note(33, 8, 'amazon'),
        '34': note(34, 11, 'scottish-highlands'),
      },
    };

    expect(animalsFromUnloggedReturn(save, journey, endDay).slice().sort((left, right) => left - right)).toEqual([34, 35]);
    expect(fallbackTripLog(save, journey, endDay)).toEqual({
      destinationId: 'scottish-highlands',
      startDay: null,
      budgetAtDeparture: null,
      animalIds: animalsFromUnloggedReturn(save, journey, endDay),
      shown: false,
    });
  });

  it('uses the return-travel window when no field day was recorded', () => {
    const destination = DESTINATIONS.find((item) => item.id === 'scottish-highlands')!;
    const camp = {
      ...createOutboundJourney(destination, [], 2, 0, 3),
      stage: 'basecamp' as const,
      pendingEventId: null,
    };
    const journey = createReturnJourney(camp, destination);
    const endDay = 12;
    const save = {
      ...createInitialSave(),
      day: endDay,
      fieldNotes: {
        '35': note(35, 7, 'scottish-highlands'),
        '36': note(36, 6, 'scottish-highlands'),
        '33': note(33, 8, 'amazon'),
      },
    };

    expect(animalsFromUnloggedReturn(save, journey, endDay)).toEqual([35]);
  });

  it('uses the return-travel window when no field day was started', () => {
    const destination = DESTINATIONS.find((item) => item.id === 'scottish-highlands')!;
    const camp = {
      ...createOutboundJourney(destination, [], 2, 0, 3),
      stage: 'basecamp' as const,
      pendingEventId: null,
    };
    const journey = createReturnJourney(camp, destination);
    const endDay = 12;
    const save = {
      ...createInitialSave(),
      day: endDay,
      fieldNotes: {
        '35': note(35, 7, 'scottish-highlands'),
        '36': note(36, 6, 'scottish-highlands'),
        '34': note(34, 12, 'scottish-highlands'),
        '33': note(33, 8, 'amazon'),
      },
    };

    expect(journey.expedition).toBeNull();
    expect(animalsFromUnloggedReturn(save, journey, endDay).slice().sort((left, right) => left - right)).toEqual([34, 35]);
  });
});


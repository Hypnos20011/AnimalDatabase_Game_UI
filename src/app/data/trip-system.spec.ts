import { describe, expect, it } from 'vitest';
import { DESTINATIONS } from './game-data';
import { EventEffect, JourneyEvent } from './game.models';
import { JOURNEY_EVENTS } from './trip-data';
import {
  applyJourneyChoice,
  calculateTripTotal,
  continueJourney,
  createOutboundJourney,
  createReturnJourney,
  validateTripPlan,
} from './trip-system';

const calmEvent: JourneyEvent = {
  id: 'calm',
  title: 'A quiet connection',
  description: 'The connection is running smoothly.',
  choices: [{ label: 'Continue', effect: {} }],
};

describe('trip planning', () => {
  it('calculates travel, new gear, permits and supply costs without charging owned gear twice', () => {
    expect(calculateTripTotal(DESTINATIONS[0], {
      gearIds: ['headlamp', 'headlamp'],
      ownedGearIds: ['headlamp'],
      food: 2,
      batteries: 1,
      permitSelected: false,
    })).toBe(688);

    expect(calculateTripTotal(DESTINATIONS[4], {
      gearIds: ['headlamp'],
      ownedGearIds: [],
      food: 1,
      batteries: 1,
      permitSelected: true,
    })).toBe(1025);
  });

  it('blocks departure when the pack is overfull, permit or food is missing, or funds are short', () => {
    const result = validateTripPlan(DESTINATIONS[3], {
      gearIds: ['headlamp', 'snorkel', 'macro-lens', 'rain-gear', 'first-aid-kit'],
      ownedGearIds: [],
      food: 0,
      batteries: 0,
      permitSelected: false,
    }, 100);

    expect(result.errors).toEqual([
      'Choose no more than four gear items for your backpack.',
      'This destination requires a permit before departure.',
      'Pack at least one food ration before departure.',
      'Your available funds do not cover this trip.',
    ]);
  });
});

describe('journey system', () => {
  it('selects the same event for the same seed and stores the generator state', () => {
    const first = createOutboundJourney(DESTINATIONS[0], [], 5, 2, 772, JOURNEY_EVENTS);
    const second = createOutboundJourney(DESTINATIONS[0], [], 5, 2, 772, JOURNEY_EVENTS);

    expect(first.pendingEventId).toBe(second.pendingEventId);
    expect(first.randomState).toBe(second.randomState);
    expect(first.legs).toHaveLength(3);
    expect(first.legs.map((leg) => leg.days).reduce((total, days) => total + days, 0)).toBe(DESTINATIONS[0].travelDays);
    expect(DESTINATIONS.map((destination) => createOutboundJourney(destination, [], 5, 2, 772, [calmEvent]).legs.map((leg) => leg.transportType))).toEqual([
      ['flight', 'flight', 'river crossing'],
      ['flight', 'flight'],
      ['flight', 'flight'],
      ['flight', 'flight', 'boat crossing'],
      ['flight', 'flight', 'flight + ferry'],
      ['flight', 'flight', 'road transfer'],
      ['flight', 'train'],
      ['flight', 'flight', 'road transfer'],
    ]);

    const galapagos = createOutboundJourney(DESTINATIONS[4], [], 5, 2, 772, [calmEvent]);
    expect(galapagos.legs.map((leg) => [leg.from, leg.to])).toEqual([
      ['Vienna', 'Madrid'],
      ['Madrid', 'Quito'],
      ['Quito', 'Puerto Ayora'],
    ]);
    const returnJourney = createReturnJourney({ ...galapagos, stage: 'basecamp' }, DESTINATIONS[4], [calmEvent]);
    expect(returnJourney.legs[0]).toMatchObject({ from: 'Puerto Ayora', to: 'Quito', transportType: 'flight + ferry' });
  });

  it('applies event effects and clamps money, day, reputation and supplies at zero', () => {
    const event: JourneyEvent = {
      id: 'resource-test',
      title: 'Resource check',
      description: 'A test event.',
      choices: [{ label: 'Take the option', effect: { money: -50, days: -8, food: -4, energy: -120, batteries: -3, reputation: -20 } }],
    };
    const journey = createOutboundJourney(DESTINATIONS[0], [], 1, 1, 19, [event]);
    const totals = { budget: 20, day: 2, reputation: 5 };
    const result = applyJourneyChoice(journey, event, 0, totals);

    expect(result.journey).toMatchObject({ pendingEventId: null, food: 0, energy: 0, batteries: 0 });
    expect(result.totals).toEqual({ budget: 0, day: 1, reputation: 0 });
  });

  it('advances to base camp, then takes a shorter event-driven return journey to Vienna', () => {
    const destination = DESTINATIONS[0];
    let journey = createOutboundJourney(destination, ['field-guide'], 5, 2, 124, [calmEvent]);
    let outboundDays = 0;
    while (journey.stage === 'outbound') {
      journey = applyJourneyChoice(journey, calmEvent, 0, { budget: 500, day: 1, reputation: 0 }).journey;
      const progress = continueJourney(journey, destination, [calmEvent]);
      journey = progress.journey;
      outboundDays += progress.daysAdvanced;
    }

    expect(journey.stage).toBe('basecamp');
    expect(outboundDays).toBe(destination.travelDays);
    expect(journey.food).toBe(2);

    journey = createReturnJourney(journey, destination, [calmEvent]);
    expect(journey.stage).toBe('returning');
    expect(journey.legs).toHaveLength(2);
    let returnDays = 0;
    while (journey.stage === 'returning') {
      journey = applyJourneyChoice(journey, calmEvent, 0, { budget: 500, day: 1, reputation: 0 }).journey;
      const progress = continueJourney(journey, destination, [calmEvent]);
      journey = progress.journey;
      returnDays += progress.daysAdvanced;
    }

    expect(journey.stage).toBe('complete');
    expect(returnDays).toBeLessThan(outboundDays);
    expect(journey.food).toBe(0);
  });

  it('defines twelve data-driven events with two or three choices each', () => {
    expect(JOURNEY_EVENTS).toHaveLength(12);
    expect(JOURNEY_EVENTS.every((event) => event.choices.length === 2 || event.choices.length === 3)).toBe(true);
    expect(JOURNEY_EVENTS.flatMap((event) => event.choices).every((choice) =>
      Object.values(choice.effect as EventEffect).every((value) => typeof value === 'number'),
    )).toBe(true);
  });
});
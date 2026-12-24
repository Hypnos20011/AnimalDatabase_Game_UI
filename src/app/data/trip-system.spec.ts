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
  effectSummary,
  seedFromString,
  travelDaysForDestination,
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

  it('requires a Galápagos permit and at least one whole food ration', () => {
    const galapagos = DESTINATIONS.find((destination) => destination.id === 'galapagos')!;
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;

    expect(validateTripPlan(galapagos, {
      gearIds: [],
      ownedGearIds: [],
      food: 1,
      batteries: 0,
      permitSelected: false,
    }, 5000).errors).toContain('This destination requires a permit before departure.');
    expect(validateTripPlan(highlands, {
      gearIds: [],
      ownedGearIds: [],
      food: 0.5,
      batteries: 0,
      permitSelected: false,
    }, 2400).errors).toContain('Pack at least one food ration before departure.');
  });

  it('does not charge negative supplies and floors fractional ration counts', () => {
    expect(calculateTripTotal(DESTINATIONS[0], {
      gearIds: [],
      ownedGearIds: [],
      food: -2,
      batteries: -1,
      permitSelected: false,
    })).toBe(DESTINATIONS[0].travelCost);

    expect(calculateTripTotal(DESTINATIONS[0], {
      gearIds: [],
      ownedGearIds: [],
      food: 1.9,
      batteries: 1.2,
      permitSelected: false,
    })).toBe(DESTINATIONS[0].travelCost + 18 + 12);
  });
});

describe('shared effect formatting', () => {
  it('uses singular and plural resource names', () => {
    expect(effectSummary({ batteries: 1, days: 1 })).toBe('+1 day · +1 battery');
    expect(effectSummary({ batteries: 2, days: 2 })).toBe('+2 days · +2 batteries');
    expect(effectSummary({ food: 1, energy: -2, reputation: 1 })).toBe('+1 ration · -2 energy points · +1 reputation point');
  });
});

describe('journey system', () => {
  it('selects the same event for the same seed and stores the generator state', () => {
    const first = createOutboundJourney(DESTINATIONS[0], [], 5, 2, 772, JOURNEY_EVENTS);
    const second = createOutboundJourney(DESTINATIONS[0], [], 5, 2, 772, JOURNEY_EVENTS);

    expect(first.pendingEventId).toBe(second.pendingEventId);
    expect(first.randomState).toBe(second.randomState);
    expect(first.legs).toHaveLength(3);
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

    expect(DESTINATIONS.map((destination) => createOutboundJourney(destination, [], 5, 2, 772, [calmEvent]).legs.map((leg) => leg.days))).toEqual([
      [1, 1, 2],
      [1, 1],
      [1, 1],
      [1, 1, 1],
      [1, 1, 1],
      [1, 1, 1],
      [1, 1],
      [1, 1, 1],
    ]);

    const outboundDays = [4, 2, 2, 3, 3, 3, 2, 3];
    const returnDays = [3, 2, 2, 2, 2, 2, 2, 2];
    expect(DESTINATIONS.map((destination) => travelDaysForDestination(destination))).toEqual(outboundDays);
    expect(DESTINATIONS.map((destination) => travelDaysForDestination(destination, true))).toEqual(returnDays);
    expect(DESTINATIONS.map((destination) => [destination.travelCost, destination.returnCost])).toEqual([
      [640, 220], [780, 270], [590, 210], [520, 190], [700, 240], [620, 215], [210, 75], [540, 185],
    ]);
    expect(DESTINATIONS.map((destination) => createReturnJourney({
      ...createOutboundJourney(destination, [], 5, 2, 772, [calmEvent]),
      stage: 'basecamp',
    }, destination, [calmEvent]).legs.map((leg) => [leg.transportType, leg.days]))).toEqual([
      [['river crossing', 2], ['flight', 1]],
      [['flight', 1], ['flight', 1]],
      [['flight', 1], ['flight', 1]],
      [['boat crossing', 1], ['flight', 1]],
      [['flight + ferry', 1], ['flight', 1]],
      [['road transfer', 1], ['flight', 1]],
      [['train', 1], ['flight', 1]],
      [['road transfer', 1], ['flight', 1]],
    ]);
    expect(travelDaysForDestination(DESTINATIONS[4])).toBe(3);
    expect(travelDaysForDestination(DESTINATIONS[0])).toBe(4);

    const galapagos = createOutboundJourney(DESTINATIONS[4], [], 5, 2, 772, [calmEvent]);
    expect(galapagos.legs.map((leg) => [leg.from, leg.to])).toEqual([
      ['Vienna', 'Madrid'],
      ['Madrid', 'Quito'],
      ['Quito', 'Puerto Ayora'],
    ]);
    const returnJourney = createReturnJourney({ ...galapagos, stage: 'basecamp' }, DESTINATIONS[4], [calmEvent]);
    expect(returnJourney.legs).toEqual([
      { from: 'Puerto Ayora', to: 'Quito', transportType: 'flight + ferry', days: 1 },
      { from: 'Quito', to: 'Vienna', transportType: 'flight', days: 1 },
    ]);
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

  it('advances to base camp, then returns using the same mode-based leg durations', () => {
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
    expect(outboundDays).toBe(travelDaysForDestination(destination));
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
    expect(returnDays).toBe(travelDaysForDestination(destination, true));
    expect(journey.food).toBe(0);
  });

  it('clears the last outbound event when return travel begins', () => {
    const destination = DESTINATIONS[0];
    let journey = createOutboundJourney(destination, [], 5, 2, 124, [calmEvent]);
    journey = applyJourneyChoice(journey, calmEvent, 0, { budget: 500, day: 1, reputation: 0 }).journey;
    expect(journey.lastEventId).toBe('calm');
    while (journey.stage === 'outbound') {
      journey = continueJourney(journey, destination, [calmEvent]).journey;
      if (journey.pendingEventId) {
        journey = applyJourneyChoice(journey, calmEvent, 0, { budget: 500, day: 1, reputation: 0 }).journey;
      }
    }

    const returning = createReturnJourney(journey, destination, [calmEvent]);
    expect(returning.lastEventId).toBeNull();
    expect(returning.pendingEventId).toBe('calm');
  });

  it('rejects an unavailable journey choice and continuing before the event is resolved', () => {
    const destination = DESTINATIONS[0];
    const journey = createOutboundJourney(destination, [], 5, 2, 124, [calmEvent]);

    expect(() => applyJourneyChoice(journey, calmEvent, 4, { budget: 500, day: 1, reputation: 0 }))
      .toThrow('The selected journey event or choice is not available.');
    expect(() => applyJourneyChoice(journey, { ...calmEvent, id: 'other' }, 0, { budget: 500, day: 1, reputation: 0 }))
      .toThrow('The selected journey event or choice is not available.');
    expect(() => continueJourney(journey, destination, [calmEvent]))
      .toThrow('Resolve the current event before continuing the journey.');
  });

  it('starts return travel only from base camp', () => {
    const destination = DESTINATIONS[0];
    const outbound = createOutboundJourney(destination, [], 5, 2, 124, [calmEvent]);

    expect(() => createReturnJourney(outbound, destination, [calmEvent]))
      .toThrow('Return travel can only begin from base camp.');

    const returning = createReturnJourney({ ...outbound, stage: 'basecamp', pendingEventId: null }, destination, [calmEvent]);
    const complete = { ...outbound, stage: 'complete' as const, pendingEventId: null };
    expect(() => createReturnJourney(returning, destination, [calmEvent]))
      .toThrow('Return travel can only begin from base camp.');
    expect(() => createReturnJourney(complete, destination, [calmEvent]))
      .toThrow('Return travel can only begin from base camp.');
  });

  it('clamps journey reputation at 100 so a later save load cannot wipe progress', () => {
    const event: JourneyEvent = {
      id: 'reputation-cap',
      title: 'A useful introduction',
      description: 'A researcher offers a recommendation.',
      choices: [{ label: 'Accept', effect: { reputation: 5 } }],
    };
    const journey = createOutboundJourney(DESTINATIONS[0], [], 5, 2, 19, [event]);

    expect(applyJourneyChoice(journey, event, 0, { budget: 500, day: 1, reputation: 98 }).totals.reputation).toBe(100);
    expect(applyJourneyChoice(journey, event, 0, { budget: 500, day: 1, reputation: 100 }).totals.reputation).toBe(100);
  });

  it('refuses to continue travel from base camp or after the trip is complete', () => {
    const destination = DESTINATIONS[0];
    const outbound = createOutboundJourney(destination, [], 5, 2, 124, [calmEvent]);
    const camp = { ...outbound, stage: 'basecamp' as const, pendingEventId: null };
    const complete = { ...outbound, stage: 'complete' as const, pendingEventId: null };

    expect(() => continueJourney(camp, destination, [calmEvent]))
      .toThrow('Resolve the current event before continuing the journey.');
    expect(() => continueJourney(complete, destination, [calmEvent]))
      .toThrow('Resolve the current event before continuing the journey.');
  });

  it('builds the same departure seed from the same day, destination, and funds', () => {
    expect(seedFromString('1:scottish-highlands:2400')).toBe(seedFromString('1:scottish-highlands:2400'));
    expect(seedFromString('1:scottish-highlands:2400')).not.toBe(seedFromString('2:scottish-highlands:2400'));
  });

  it('defines twelve data-driven events with two or three choices each', () => {
    expect(JOURNEY_EVENTS).toHaveLength(12);
    expect(JOURNEY_EVENTS.every((event) => event.choices.length === 2 || event.choices.length === 3)).toBe(true);
    expect(JOURNEY_EVENTS.flatMap((event) => event.choices).every((choice) =>
      Object.values(choice.effect as EventEffect).every((value) => typeof value === 'number'),
    )).toBe(true);
  });

  it('keeps lost luggage on flights and avoids repeating the previous journey event', () => {
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    const trainEvents = new Set<string>();
    for (let seed = 1; seed <= 40; seed += 1) {
      let journey = createOutboundJourney(highlands, [], 5, 2, seed, JOURNEY_EVENTS);
      while (journey.stage === 'outbound') {
        const leg = journey.legs[journey.currentLegIndex];
        if (leg.transportType === 'train' && journey.pendingEventId) trainEvents.add(journey.pendingEventId);
        const event = JOURNEY_EVENTS.find((item) => item.id === journey.pendingEventId)!;
        journey = applyJourneyChoice(journey, event, 0, { budget: 2400, day: 1, reputation: 0 }).journey;
        journey = continueJourney(journey, highlands, JOURNEY_EVENTS).journey;
      }
    }
    expect(trainEvents.has('lost-luggage')).toBe(false);

    const first: JourneyEvent = { id: 'first', title: 'First', description: 'First event.', choices: [{ label: 'Continue', effect: {} }] };
    const second: JourneyEvent = { id: 'second', title: 'Second', description: 'Second event.', choices: [{ label: 'Continue', effect: {} }] };
    let journey = createOutboundJourney(highlands, [], 5, 2, 3, [first, second]);
    const seen: string[] = [];
    while (journey.stage === 'outbound' && journey.pendingEventId) {
      seen.push(journey.pendingEventId);
      const event = [first, second].find((item) => item.id === journey.pendingEventId)!;
      journey = applyJourneyChoice(journey, event, 0, { budget: 2400, day: 1, reputation: 0 }).journey;
      if (journey.currentLegIndex < journey.legs.length - 1) {
        journey = continueJourney(journey, highlands, [first, second]).journey;
      } else {
        break;
      }
    }
    expect(seen.length).toBeGreaterThan(1);
    expect(seen.every((id, index) => index === 0 || id !== seen[index - 1])).toBe(true);
  });

  it('still offers lost luggage on a flight and records the chosen event for the next leg', () => {
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    const flightEvents = new Set<string>();
    for (let seed = 1; seed <= 80; seed += 1) {
      const journey = createOutboundJourney(highlands, [], 5, 2, seed, JOURNEY_EVENTS);
      expect(journey.legs[0]?.transportType).toBe('flight');
      if (journey.pendingEventId) flightEvents.add(journey.pendingEventId);
    }
    expect(flightEvents.has('lost-luggage')).toBe(true);

    const started = createOutboundJourney(highlands, [], 5, 2, 3, JOURNEY_EVENTS);
    const event = JOURNEY_EVENTS.find((item) => item.id === started.pendingEventId)!;
    const chosen = applyJourneyChoice(started, event, 0, { budget: 2400, day: 1, reputation: 0 }).journey;
    expect(chosen.lastEventId).toBe(event.id);

    const { lastEventId: _lastEventId, ...legacyJourney } = chosen;
    const continued = continueJourney(legacyJourney, highlands, JOURNEY_EVENTS).journey;
    expect(continued.pendingEventId).toBeTruthy();
  });

  it('repeats the only eligible journey event when no alternative remains', () => {
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    let journey = createOutboundJourney(highlands, [], 5, 2, 3, [calmEvent]);
    expect(journey.pendingEventId).toBe('calm');
    journey = applyJourneyChoice(journey, calmEvent, 0, { budget: 2400, day: 1, reputation: 0 }).journey;
    expect(journey.lastEventId).toBe('calm');
    journey = continueJourney(journey, highlands, [calmEvent]).journey;
    expect(journey.pendingEventId).toBe('calm');
  });

  it('keeps destination and transport events on the matching journey legs', () => {
    const amazon = DESTINATIONS.find((destination) => destination.id === 'amazon')!;
    const galapagos = DESTINATIONS.find((destination) => destination.id === 'galapagos')!;
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    const eventsForLeg = (destination: typeof amazon, transportType: string) => {
      const seen = new Set<string>();
      for (let seed = 1; seed <= 80; seed += 1) {
        let journey = createOutboundJourney(destination, [], 8, 2, seed, JOURNEY_EVENTS);
        while (journey.stage === 'outbound') {
          const leg = journey.legs[journey.currentLegIndex];
          if (leg.transportType === transportType && journey.pendingEventId) {
            seen.add(journey.pendingEventId);
          }
          const event = JOURNEY_EVENTS.find((item) => item.id === journey.pendingEventId)!;
          journey = applyJourneyChoice(journey, event, 0, { budget: 2400, day: 1, reputation: 0 }).journey;
          journey = continueJourney(journey, destination, JOURNEY_EVENTS).journey;
        }
      }
      return seen;
    };

    const amazonRiver = eventsForLeg(amazon, 'river crossing');
    const amazonFlight = eventsForLeg(amazon, 'flight');
    const galapagosFerry = eventsForLeg(galapagos, 'flight + ferry');
    const highlandsTrain = eventsForLeg(highlands, 'train');
    const highlandsFlight = eventsForLeg(highlands, 'flight');

    expect(amazonRiver.has('river-weather')).toBe(true);
    expect(amazonRiver.has('seasick')).toBe(true);
    expect(amazonRiver.has('lost-luggage')).toBe(false);
    expect(amazonRiver.has('customs')).toBe(false);
    expect(amazonFlight.has('river-weather')).toBe(false);
    expect(amazonFlight.has('seasick')).toBe(false);
    expect(amazonFlight.has('lost-luggage')).toBe(true);
    expect(galapagosFerry.has('seasick')).toBe(true);
    expect(galapagosFerry.has('customs')).toBe(true);
    expect(galapagosFerry.has('river-weather')).toBe(false);
    expect(highlandsTrain.has('train-platform')).toBe(true);
    expect(highlandsTrain.has('lost-luggage')).toBe(false);
    expect(highlandsFlight.has('train-platform')).toBe(false);
    expect(highlandsFlight.has('customs')).toBe(false);

    const reef = DESTINATIONS.find((destination) => destination.id === 'great-barrier-reef')!;
    const reefEvents = eventsForLeg(reef, 'flight');
    expect(reefEvents.has('customs')).toBe(true);
    expect(amazonFlight.has('customs')).toBe(false);

    const reefBoat = eventsForLeg(reef, 'boat crossing');
    const outback = DESTINATIONS.find((destination) => destination.id === 'australian-outback')!;
    const outbackRoad = eventsForLeg(outback, 'road transfer');
    expect(reefBoat.has('seasick')).toBe(true);
    expect(reefBoat.has('customs')).toBe(true);
    expect(reefBoat.has('lost-luggage')).toBe(false);
    expect(reefBoat.has('river-weather')).toBe(false);
    expect(outbackRoad.has('lost-luggage')).toBe(false);
    expect(outbackRoad.has('seasick')).toBe(false);
    expect(outbackRoad.has('customs')).toBe(false);
  });

  it('keeps destination and transport events on the matching return journey legs', () => {
    const eventsForReturnLeg = (destination: (typeof DESTINATIONS)[number], transportType: string) => {
      const seen = new Set<string>();
      for (let seed = 1; seed <= 80; seed += 1) {
        const outbound = createOutboundJourney(destination, [], 8, 2, seed, JOURNEY_EVENTS);
        let journey = createReturnJourney({
          ...outbound,
          stage: 'basecamp',
          pendingEventId: null,
          randomState: seed,
        }, destination, JOURNEY_EVENTS);
        while (journey.stage === 'returning') {
          const leg = journey.legs[journey.currentLegIndex];
          if (leg.transportType === transportType && journey.pendingEventId) {
            seen.add(journey.pendingEventId);
          }
          const event = JOURNEY_EVENTS.find((item) => item.id === journey.pendingEventId)!;
          journey = applyJourneyChoice(journey, event, 0, { budget: 2400, day: 1, reputation: 0 }).journey;
          journey = continueJourney(journey, destination, JOURNEY_EVENTS).journey;
        }
      }
      return seen;
    };

    const amazon = DESTINATIONS.find((destination) => destination.id === 'amazon')!;
    const reef = DESTINATIONS.find((destination) => destination.id === 'great-barrier-reef')!;
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    const galapagos = DESTINATIONS.find((destination) => destination.id === 'galapagos')!;
    const savanna = DESTINATIONS.find((destination) => destination.id === 'east-african-savanna')!;
    const amazonRiver = eventsForReturnLeg(amazon, 'river crossing');
    const reefBoat = eventsForReturnLeg(reef, 'boat crossing');
    const highlandsTrain = eventsForReturnLeg(highlands, 'train');
    const galapagosFerry = eventsForReturnLeg(galapagos, 'flight + ferry');
    const savannaRoad = eventsForReturnLeg(savanna, 'road transfer');

    expect(amazonRiver.has('river-weather')).toBe(true);
    expect(amazonRiver.has('seasick')).toBe(true);
    expect(amazonRiver.has('lost-luggage')).toBe(false);
    expect(amazonRiver.has('customs')).toBe(false);
    expect(reefBoat.has('seasick')).toBe(true);
    expect(reefBoat.has('customs')).toBe(true);
    expect(reefBoat.has('lost-luggage')).toBe(false);
    expect(highlandsTrain.has('train-platform')).toBe(true);
    expect(highlandsTrain.has('lost-luggage')).toBe(false);
    expect(galapagosFerry.has('seasick')).toBe(true);
    expect(galapagosFerry.has('customs')).toBe(true);
    expect(galapagosFerry.has('river-weather')).toBe(false);
    expect(savannaRoad.has('lost-luggage')).toBe(false);
    expect(savannaRoad.has('seasick')).toBe(false);
    expect(savannaRoad.has('customs')).toBe(false);
  });

  it('clamps negative packed supplies and never spends food below zero while travelling', () => {
    const destination = DESTINATIONS[0];
    const started = createOutboundJourney(destination, [], -3, -2, 19, [calmEvent]);
    expect(started.food).toBe(0);
    expect(started.batteries).toBe(0);

    const chosen = applyJourneyChoice(started, calmEvent, 0, { budget: 500, day: 1, reputation: 0 }).journey;
    const continued = continueJourney(chosen, destination, [calmEvent]).journey;
    expect(continued.food).toBe(0);
  });

  it('keeps every journey reputation award explicit and limited to configured event choices', () => {
    const reputationChoices = JOURNEY_EVENTS.flatMap((event) => event.choices
      .filter((choice) => choice.effect.reputation !== undefined)
      .map((choice) => [event.id, choice.label, choice.effect.reputation]));

    expect(reputationChoices).toEqual([
      ['lost-luggage', 'Continue with your backpack', 1],
      ['local-guide', 'Hire the guide', 2],
      ['local-guide', 'Thank them and continue together briefly', 1],
      ['market', 'Save your funds and move on', 1],
      ['customs', 'Present your permit and explain the visit', 2],
      ['researcher', 'Exchange observations', 2],
      ['researcher', 'Share a meal and compare notes', 3],
      ['train-platform', 'Take the local connection', 1],
      ['river-weather', 'Join the next guided crossing', 1],
    ]);
  });
});
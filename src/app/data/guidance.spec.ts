import { describe, expect, it } from 'vitest';
import { createInitialSave, GameSave } from './game-save.service';
import { DESTINATIONS, normalizeGameAnimal } from './game-data';
import { FieldNote, GameAnimal, JourneyState, TrailNode } from './game.models';
import { daylightHoursRemaining } from './field-time';
import { EXPEDITION_CONFIG } from './expedition-data';
import { NextStepInput, nextStep } from './guidance';
import { createFieldDay } from './expedition-system';
import { createOutboundJourney, createReturnJourney } from './trip-system';
import { createPresetTripPlan, packingPresetPrice } from './packing-presets';

const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
const reef = DESTINATIONS.find((destination) => destination.id === 'great-barrier-reef')!;
const galapagos = DESTINATIONS.find((destination) => destination.id === 'galapagos')!;
const chamois = normalizeGameAnimal({ id: 33, commonName: 'Chamois', scientificName: 'Rupicapra rupicapra' }) as GameAnimal;
const blueWhale = normalizeGameAnimal({ id: 34, commonName: 'Blue whale', scientificName: 'Balaenoptera musculus' }) as GameAnimal;

function note(
  animalId: number,
  destinationId: string,
  level: FieldNote['level'] = 'sighted',
  publishedLevel: FieldNote['publishedLevel'] = null,
  lastResearchedDay = 3,
): FieldNote {
  return {
    animalId,
    points: level === 'sighted' ? 3 : level === 'studied' ? 6 : 9,
    level,
    firstDayMet: 2,
    lastResearchedDay,
    destinationId,
    methods: ['Wait and observe'],
    publishedLevel,
  };
}

function input(overrides: Partial<NextStepInput> = {}): NextStepInput {
  return {
    save: createInitialSave(),
    activeView: 'hub',
    selectedDestination: highlands,
    selectedPreset: null,
    plan: null,
    fieldDayFoodCost: EXPEDITION_CONFIG.fieldDay.foodCost,
    hasNewFindings: false,
    baseStipendAvailable: false,
    animalRecords: [chamois, blueWhale],
    knownVisitedDestinationIds: null,
    reachableTrailNodes: [],
    ...overrides,
  };
}

function saveWithNotes(notes: FieldNote[], changes: Partial<GameSave> = {}): GameSave {
  return {
    ...createInitialSave(),
    ...changes,
    fieldNotes: Object.fromEntries(notes.map((item) => [String(item.animalId), item])),
  };
}

function basecampJourney(food: number): JourneyState {
  return {
    ...createOutboundJourney(highlands, [], food, 0, 61),
    stage: 'basecamp',
    pendingEventId: null,
  };
}

function fieldDay(hoursRemaining = EXPEDITION_CONFIG.daylight.totalHours): JourneyState {
  const started = createFieldDay(basecampJourney(1), 4, 17, highlands.habitatTypes);
  return {
    ...started,
    pendingEventId: null,
    expedition: { ...started.expedition!, hoursRemaining, pendingEncounter: null, pendingWeather: null },
  };
}

const reachableNode: TrailNode = {
  id: 'next-node',
  type: 'encounter',
  label: 'Animal nearby',
  row: 0,
  phase: 'morning',
  connectsTo: [],
};

describe('next-step guidance', () => {
  it('recommends the data-derived first trip on a fresh save', () => {
    const cheapestWithoutPermit = DESTINATIONS
      .filter((destination) => !destination.permitPrice)
      .reduce((lowest, destination) => packingPresetPrice(destination, 'light') < packingPresetPrice(lowest, 'light') ? destination : lowest);
    const result = nextStep(input());

    expect(cheapestWithoutPermit.name).toBe('Scottish Highlands');
    expect(result).toMatchObject({
      id: 'H1',
      label: 'Next step',
      text: 'Choose your first destination. The Scottish Highlands are close and affordable, a good first expedition.',
      actionLabel: 'Open the world map',
      target: { action: 'open-world-map', destinationId: cheapestWithoutPermit.id },
      stuck: false,
    });
  });

  it('does not treat a save with any past-trip signal as a fresh game', () => {
    const progressedSaves = [
      { ...createInitialSave(), budget: 2399 },
      { ...createInitialSave(), reputation: 1 },
      { ...createInitialSave(), documentedAnimalIds: [33] },
      { ...createInitialSave(), ownedGearIds: ['binoculars'] },
      { ...createInitialSave(), grantsEarned: 40 },
    ];

    expect(progressedSaves.every((save) => nextStep(input({ save }))?.id !== 'H1')).toBe(true);
  });

  it('prioritizes publishing over the stipend and uses singular and plural copy', () => {
    const singular = nextStep(input({
      save: saveWithNotes([note(33, highlands.id)]),
      hasNewFindings: true,
      baseStipendAvailable: true,
    }));
    const plural = nextStep(input({
      save: saveWithNotes([note(33, highlands.id), note(34, highlands.id), note(35, highlands.id)]),
      hasNewFindings: true,
      baseStipendAvailable: true,
    }));

    expect(singular).toMatchObject({ id: 'H2', text: 'Publish your findings. One animal has new findings ready for a paper.', actionLabel: 'Write a paper' });
    expect(plural).toMatchObject({ id: 'H2', text: 'Publish your findings. Three animals have new findings ready for a paper.', actionLabel: 'Write a paper' });
  });

  it('uses the stipend-availability flag for H3 without copying its threshold', () => {
    const result = nextStep(input({
      save: { ...createInitialSave(), day: 8, budget: 0 },
      baseStipendAvailable: true,
    }));

    expect(result).toMatchObject({
      id: 'H3',
      text: "Your funds do not cover another useful trip. Accept the institute's base stipend to keep going.",
      actionLabel: 'Accept base stipend',
      target: { action: 'accept-base-stipend' },
      stuck: true,
    });
  });

  it('uses complete visit history, affordable field notes, then the safe fallback for H4', () => {
    const affordableHighlands = DESTINATIONS
      .filter((destination) => packingPresetPrice(destination, 'light') <= packingPresetPrice(highlands, 'light'))
      .map((destination) => destination.id);
    const newDestination = DESTINATIONS.find((destination) => destination.id === 'madagascar')!;
    const newSite = nextStep(input({
      save: saveWithNotes([note(33, 'amazon', 'sighted', 'sighted')], { day: 8, budget: Number.MAX_SAFE_INTEGER }),
      knownVisitedDestinationIds: DESTINATIONS.filter((destination) => destination.id !== newDestination.id).map((destination) => destination.id),
    }));
    const noteSuggestion = nextStep(input({
      save: saveWithNotes([note(33, highlands.id, 'studied', 'studied')], { day: 8, budget: packingPresetPrice(highlands, 'light') }),
      knownVisitedDestinationIds: affordableHighlands,
    }));
    const fallback = nextStep(input({ save: { ...createInitialSave(), day: 8 } }));
    const completeHistoryFallback = nextStep(input({
      save: { ...createInitialSave(), day: 8, budget: Number.MAX_SAFE_INTEGER },
      knownVisitedDestinationIds: DESTINATIONS.map((destination) => destination.id),
    }));

    expect(newSite).toMatchObject({
      id: 'H4',
      text: `Plan your next expedition. ${newDestination.name} is new to you and within your budget.`,
      target: { action: 'open-world-map', destinationId: newDestination.id },
    });
    expect(noteSuggestion).toMatchObject({
      id: 'H4',
      text: 'Plan your next expedition. Chamois in the Scottish Highlands could still be fully documented.',
      target: { action: 'open-world-map', destinationId: highlands.id },
    });
    const rankedNotes = nextStep(input({
      save: saveWithNotes([
        note(33, 'amazon', 'studied', 'studied'),
        note(34, 'amazon', 'sighted', 'sighted'),
        note(35, highlands.id, 'studied', 'studied'),
      ], { day: 8, budget: Number.MAX_SAFE_INTEGER }),
      animalRecords: [chamois, blueWhale, normalizeGameAnimal({ id: 35, commonName: 'Hoatzin' }) as GameAnimal],
      knownVisitedDestinationIds: DESTINATIONS.map((destination) => destination.id),
    }));
    expect(rankedNotes).toMatchObject({
      id: 'H4',
      target: { action: 'open-world-map', destinationId: 'amazon' },
    });
    expect(rankedNotes?.text).toContain('in the Amazon Rainforest could still be fully documented.');
    expect(fallback).toMatchObject({ id: 'H4', text: 'Plan your next expedition. Pick any field site you can afford.' });
    expect(completeHistoryFallback).toMatchObject({ id: 'H4', text: 'Plan your next expedition. Pick any field site you can afford.' });
    const unaffordableNotes = nextStep(input({
      save: saveWithNotes([note(33, galapagos.id, 'studied', 'studied')], { day: 8, budget: packingPresetPrice(highlands, 'light') }),
      knownVisitedDestinationIds: DESTINATIONS.map((destination) => destination.id),
    }));
    expect(unaffordableNotes).toMatchObject({
      id: 'H4',
      text: 'Plan your next expedition. Pick any field site you can afford.',
      target: { action: 'open-world-map', destinationId: null },
    });
  });

  it('falls back when unfinished notes have no matching animal record and uses destination-specific location copy', () => {
    const madagascar = DESTINATIONS.find((destination) => destination.id === 'madagascar')!;
    const borneo = DESTINATIONS.find((destination) => destination.id === 'borneo')!;
    const missingRecord = nextStep(input({
      save: saveWithNotes([note(99, highlands.id, 'studied', 'studied')], { day: 8, budget: packingPresetPrice(highlands, 'light') }),
      knownVisitedDestinationIds: DESTINATIONS.map((destination) => destination.id),
      animalRecords: [chamois],
    }));
    const reefNote = nextStep(input({
      save: saveWithNotes([note(34, reef.id, 'studied', 'studied')], { day: 8, budget: Number.MAX_SAFE_INTEGER }),
      knownVisitedDestinationIds: DESTINATIONS.map((destination) => destination.id),
    }));
    const madagascarNote = nextStep(input({
      save: saveWithNotes([note(33, madagascar.id, 'studied', 'studied')], { day: 8, budget: Number.MAX_SAFE_INTEGER }),
      knownVisitedDestinationIds: DESTINATIONS.map((destination) => destination.id),
    }));
    const borneoNote = nextStep(input({
      save: saveWithNotes([note(33, borneo.id, 'studied', 'studied')], { day: 8, budget: Number.MAX_SAFE_INTEGER }),
      knownVisitedDestinationIds: DESTINATIONS.map((destination) => destination.id),
    }));

    expect(missingRecord).toMatchObject({
      id: 'H4',
      text: 'Plan your next expedition. Pick any field site you can afford.',
      target: { action: 'open-world-map', destinationId: null },
    });
    expect(reefNote?.text).toBe('Plan your next expedition. Blue whale on the Great Barrier Reef could still be fully documented.');
    expect(madagascarNote?.text).toBe('Plan your next expedition. Chamois in Madagascar could still be fully documented.');
    expect(borneoNote?.text).toBe('Plan your next expedition. Chamois in Borneo could still be fully documented.');
  });

  it('uses remaining destination location copy and prefers the most recently researched unfinished animal', () => {
    const outback = DESTINATIONS.find((destination) => destination.id === 'australian-outback')!;
    const savanna = DESTINATIONS.find((destination) => destination.id === 'east-african-savanna')!;
    const galapagosNote = nextStep(input({
      save: saveWithNotes([note(33, galapagos.id, 'studied', 'studied')], { day: 8, budget: Number.MAX_SAFE_INTEGER }),
      knownVisitedDestinationIds: DESTINATIONS.map((destination) => destination.id),
    }));
    const outbackNote = nextStep(input({
      save: saveWithNotes([note(33, outback.id, 'studied', 'studied')], { day: 8, budget: Number.MAX_SAFE_INTEGER }),
      knownVisitedDestinationIds: DESTINATIONS.map((destination) => destination.id),
    }));
    const savannaNote = nextStep(input({
      save: saveWithNotes([note(33, savanna.id, 'studied', 'studied')], { day: 8, budget: Number.MAX_SAFE_INTEGER }),
      knownVisitedDestinationIds: DESTINATIONS.map((destination) => destination.id),
    }));
    const recentAnimal = nextStep(input({
      save: saveWithNotes([
        note(33, highlands.id, 'studied', 'studied', 3),
        note(34, highlands.id, 'sighted', 'sighted', 8),
      ], { day: 8, budget: packingPresetPrice(highlands, 'light') }),
      knownVisitedDestinationIds: DESTINATIONS.map((destination) => destination.id),
    }));

    expect(galapagosNote?.text).toBe('Plan your next expedition. Chamois in the Galápagos Islands could still be fully documented.');
    expect(outbackNote?.text).toBe('Plan your next expedition. Chamois in the Australian Outback could still be fully documented.');
    expect(savannaNote?.text).toBe('Plan your next expedition. Chamois in the East African Savanna could still be fully documented.');
    expect(recentAnimal).toMatchObject({
      id: 'H4',
      text: 'Plan your next expedition. Blue whale in the Scottish Highlands could still be fully documented.',
      target: { action: 'open-world-map', destinationId: highlands.id },
    });
  });

  it('derives map states and Light affordability from destination data', () => {
    const noSite = nextStep(input({ activeView: 'map', selectedDestination: null }));
    const affordable = nextStep(input({
      activeView: 'map',
      save: { ...createInitialSave(), budget: packingPresetPrice(highlands, 'light') },
    }));
    const unaffordable = nextStep(input({
      activeView: 'map',
      selectedDestination: galapagos,
      save: { ...createInitialSave(), budget: packingPresetPrice(galapagos, 'light') - 1 },
    }));

    expect(noSite).toMatchObject({ id: 'M1', text: 'Pick an expedition card.', actionLabel: null, target: null });
    expect(affordable).toMatchObject({
      id: 'M2',
      text: `Scottish Highlands: from EUR ${packingPresetPrice(highlands, 'light')} all-in for a short trip. Choose how long to stay.`,
      actionLabel: 'Choose a preset',
      target: { action: 'choose-preset' },
    });
    expect(unaffordable).toMatchObject({ id: 'M3', text: 'Galápagos Islands costs more than your funds. Try a closer field site.', actionLabel: null, target: null });
  });

  it('uses packing-plan guidance on the map after a preset is chosen', () => {
    const result = nextStep(input({
      activeView: 'map',
      selectedPreset: 'light',
      plan: createPresetTripPlan(highlands, 'light'),
    }));

    expect(result).toMatchObject({ id: 'N2', text: 'Ready to go: food for 1 field day.', actionLabel: 'Depart' });
  });

  it('uses N0 before a preset, N1 when unaffordable, and N2 when ready', () => {
    const noPreset = nextStep(input({
      activeView: 'plan',
      selectedDestination: reef,
    }));
    const lightPlan = createPresetTripPlan(highlands, 'light');
    const standardPlan = createPresetTripPlan(highlands, 'standard');
    const longPlan = createPresetTripPlan(highlands, 'long');
    const tooExpensive = nextStep(input({
      activeView: 'plan',
      selectedPreset: 'long',
      plan: longPlan,
      save: { ...createInitialSave(), budget: packingPresetPrice(highlands, 'long') - 1 },
    }));
    const extrasTooExpensive = nextStep(input({
      activeView: 'plan',
      selectedPreset: 'light',
      plan: createPresetTripPlan(highlands, 'light', ['binoculars']),
      save: { ...createInitialSave(), budget: packingPresetPrice(highlands, 'light') },
    }));
    const oneDay = nextStep(input({
      activeView: 'plan',
      selectedPreset: 'light',
      plan: lightPlan,
    }));
    const twoDays = nextStep(input({
      activeView: 'plan',
      selectedPreset: 'standard',
      plan: standardPlan,
    }));

    expect(noPreset).toMatchObject({ id: 'N0', text: 'Pick a packing preset: Light, Standard or Long.', actionLabel: 'Choose Standard', target: { action: 'choose-standard' }, stuck: false });
    expect(tooExpensive).toMatchObject({ id: 'N1', text: 'This preset costs more than your funds. Pick a lighter preset or another site.', actionLabel: null, target: null, stuck: true });
    expect(extrasTooExpensive?.text).toBe('This preset costs more than your funds. Pick a lighter preset or another site. Or remove an extra.');
    expect(oneDay).toMatchObject({ id: 'N2', text: 'Ready to go: food for 1 field day.', actionLabel: 'Depart', target: { action: 'depart' }, stuck: false });
    expect(twoDays?.text).toBe('Ready to go: food for 2 field days.');
    expect([noPreset?.id, tooExpensive?.id, oneDay?.id, twoDays?.id]).not.toEqual(expect.arrayContaining(['P1', 'P2']));
  });

  it('prioritizes pending journey events and names the next place on both routes', () => {
    const outbound = createOutboundJourney(highlands, [], 5, 0, 9);
    const event = nextStep(input({
      activeView: 'journey',
      save: { ...createInitialSave(), journey: outbound },
    }));
    const outboundClear = nextStep(input({
      activeView: 'journey',
      save: { ...createInitialSave(), journey: { ...outbound, pendingEventId: null } },
    }));
    const returning = createReturnJourney(basecampJourney(1), highlands);
    const returnEvent = nextStep(input({
      activeView: 'journey',
      save: { ...createInitialSave(), journey: returning },
    }));
    const returnClear = nextStep(input({
      activeView: 'journey',
      save: { ...createInitialSave(), journey: { ...returning, pendingEventId: null } },
    }));

    expect(event).toMatchObject({ id: 'J1', text: 'Something has come up on the way. Choose how to handle it.', actionLabel: null, target: null });
    expect(outboundClear).toMatchObject({ id: 'J2', text: 'Continue to London.', actionLabel: 'Continue journey' });
    expect(returnEvent?.id).toBe('J1');
    expect(returnClear).toMatchObject({ id: 'J3', text: 'Head home to Vienna. Your field notes travel safely with you.', actionLabel: 'Continue journey' });
  });

  it('names the last outbound and return stops and hides hub planning guidance during a journey', () => {
    const outbound = createOutboundJourney(highlands, [], 5, 0, 9);
    const lastOutbound = nextStep(input({
      activeView: 'journey',
      save: { ...createInitialSave(), journey: { ...outbound, currentLegIndex: outbound.legs.length - 1, pendingEventId: null } },
    }));
    const returning = createReturnJourney(basecampJourney(1), highlands);
    const lastReturn = nextStep(input({
      activeView: 'journey',
      save: { ...createInitialSave(), journey: { ...returning, currentLegIndex: returning.legs.length - 1, pendingEventId: null } },
    }));
    const journeySave = { ...createInitialSave(), journey: outbound };

    expect(lastOutbound).toMatchObject({ id: 'J2', text: 'Continue to Scottish Highlands.', actionLabel: 'Arrive at base camp' });
    expect(lastReturn).toMatchObject({ id: 'J3', actionLabel: 'Arrive in Vienna' });
    expect(nextStep(input({ activeView: 'hub', save: journeySave }))).toBeNull();
    expect(nextStep(input({ activeView: 'map', save: journeySave }))).toBeNull();
    expect(nextStep(input({ activeView: 'plan', save: journeySave }))).toBeNull();
  });

  it('selects the correct base-camp state with or without new findings', () => {
    const start = nextStep(input({ activeView: 'basecamp', save: { ...createInitialSave(), journey: basecampJourney(1) } }));
    const returnToPublish = nextStep(input({
      activeView: 'basecamp',
      save: saveWithNotes([note(33, highlands.id)], { journey: basecampJourney(0) }),
      hasNewFindings: true,
    }));
    const returnForFood = nextStep(input({ activeView: 'basecamp', save: { ...createInitialSave(), journey: basecampJourney(0) } }));

    expect(start).toMatchObject({ id: 'B1', text: 'Start a field day to walk the trail and observe animals. It uses 1 food ration.', actionLabel: 'Start field day' });
    expect(returnToPublish).toMatchObject({ id: 'B2', text: 'You are out of food. Return to Vienna and publish what you found.', actionLabel: 'Return to Vienna', stuck: true });
    expect(returnForFood).toMatchObject({ id: 'B3', text: 'You are out of food. Return to Vienna, and pack more rations next time.', actionLabel: 'Return to Vienna', stuck: true });
  });

  it('prioritizes encounter and weather states, then low daylight and the trail fallback', () => {
    const base = fieldDay();
    const encounter = nextStep(input({
      activeView: 'expedition',
      save: { ...createInitialSave(), journey: { ...base, expedition: { ...base.expedition!, pendingEncounter: chamois, pendingWeather: 'rain' } } },
    }));
    const weather = nextStep(input({
      activeView: 'expedition',
      save: { ...createInitialSave(), journey: { ...base, expedition: { ...base.expedition!, hoursRemaining: 0, pendingWeather: 'rain' } } },
    }));
    const hoursForDaylight = (hours: number): number => Array.from({ length: 25 }, (_, value) => value)
      .find((value) => daylightHoursRemaining(value) === hours) ?? -1;
    const twoHours = nextStep(input({
      activeView: 'expedition',
      save: { ...createInitialSave(), journey: { ...base, expedition: { ...base.expedition!, hoursRemaining: hoursForDaylight(2) } } },
      reachableTrailNodes: [reachableNode],
    }));
    const oneHour = nextStep(input({
      activeView: 'expedition',
      save: { ...createInitialSave(), journey: { ...base, expedition: { ...base.expedition!, hoursRemaining: hoursForDaylight(1) } } },
      reachableTrailNodes: [reachableNode],
    }));
    const trail = nextStep(input({ activeView: 'expedition', save: { ...createInitialSave(), journey: base }, reachableTrailNodes: [reachableNode] }));
    const onlyReturnNode = nextStep(input({
      activeView: 'expedition',
      save: { ...createInitialSave(), journey: base },
      reachableTrailNodes: [{ ...reachableNode, type: 'return' }],
    }));
    const noNodes = nextStep(input({ activeView: 'expedition', save: { ...createInitialSave(), journey: base }, reachableTrailNodes: [] }));

    expect(encounter).toMatchObject({ id: 'T1', text: 'Choose how to observe the Chamois. Careful methods teach you more.', actionLabel: null, target: null });
    expect(weather).toMatchObject({ id: 'T2', text: 'The weather is changing. Choose how to respond.', actionLabel: null, target: null });
    expect(twoHours?.id).toBe('T3');
    expect(oneHour?.id).toBe('T3');
    expect(trail).toMatchObject({ id: 'T4', text: 'Pick the next point on the trail. The animal-head icon means an animal may be nearby.', actionLabel: null, target: null });
    expect(onlyReturnNode?.id).toBe('T4');
    expect(noNodes).toMatchObject({ id: 'T5', text: 'No further trail points are reachable. Return to base camp.', actionLabel: 'Back to camp', target: { action: 'back-to-camp' } });
  });

  it('shows D1 for a completed field day and null guidance in the catalogue and paper reader', () => {
    const journey = finishSummary(basecampJourney(1));
    const summary = nextStep(input({ activeView: 'field-summary', save: { ...createInitialSave(), journey } }));
    const catalogue = nextStep(input({ activeView: 'catalogue' }));
    const paper = nextStep(input({ activeView: 'paper' }));
    const scenes = nextStep(input({ activeView: 'scenes' }));
    expect(scenes).toBeNull();
    const summaryWithoutSavedJourney = nextStep(input({ activeView: 'field-summary' }));

    expect(summary).toMatchObject({ id: 'D1', text: 'Field day done. Continue to base camp to plan the next day.', actionLabel: 'Continue to base camp' });
    expect(summaryWithoutSavedJourney?.id).toBe('D1');
    expect(catalogue).toBeNull();
    expect(paper).toBeNull();
  });

  it('sets stuck only for H3, N1, B2 and B3', () => {
    const cases = [
      nextStep(input({ save: { ...createInitialSave(), day: 2 }, baseStipendAvailable: true })),
      nextStep(input({ activeView: 'plan', selectedPreset: 'light', plan: createPresetTripPlan(highlands, 'light', ['binoculars']), save: { ...createInitialSave(), budget: packingPresetPrice(highlands, 'light') } })),
      nextStep(input({ activeView: 'basecamp', save: { ...createInitialSave(), journey: basecampJourney(0) }, hasNewFindings: true })),
      nextStep(input({ activeView: 'basecamp', save: { ...createInitialSave(), journey: basecampJourney(0) } })),
    ];
    const unstuck = [
      nextStep(input()),
      nextStep(input({ save: saveWithNotes([note(33, highlands.id)]), hasNewFindings: true })),
      nextStep(input({ activeView: 'map', selectedDestination: null })),
      nextStep(input({ activeView: 'map' })),
      nextStep(input({ activeView: 'plan' })),
      nextStep(input({ activeView: 'journey', save: { ...createInitialSave(), journey: { ...createOutboundJourney(highlands, [], 5, 0, 2), pendingEventId: null } } })),
      nextStep(input({ activeView: 'basecamp', save: { ...createInitialSave(), journey: basecampJourney(1) } })),
      nextStep(input({ activeView: 'expedition', save: { ...createInitialSave(), journey: fieldDay() }, reachableTrailNodes: [reachableNode] })),
      nextStep(input({ activeView: 'expedition', save: { ...createInitialSave(), journey: fieldDay() }, reachableTrailNodes: [] })),
      nextStep(input({ activeView: 'field-summary', save: { ...createInitialSave(), journey: finishSummary(basecampJourney(1)) } })),
    ];

    expect(cases.filter((result) => result?.stuck).map((result) => result?.id).sort())
      .toEqual(['B2', 'B3', 'H3', 'N1']);
    expect(unstuck.every((result) => result?.stuck === false)).toBe(true);
  });
});

function finishSummary(journey: JourneyState): JourneyState {
  return {
    ...journey,
    expedition: {
      ...createFieldDay(journey, 4, 17).expedition!,
      status: 'summary',
      summary: {
        dayStarted: 4,
        animalsMet: [],
        choicesMade: [],
        researchPointsGained: 0,
        resourcesUsed: { food: 1, energy: 0, batteries: 0 },
        lastOutcome: null,
        returnMessage: 'Back to camp.',
      },
    },
  };
}
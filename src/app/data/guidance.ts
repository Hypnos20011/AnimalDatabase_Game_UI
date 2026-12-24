import { daylightHoursRemaining } from './field-time';
import { Destination, FieldNote, GameAnimal, TrailNode } from './game.models';
import { createInitialSave, GameSave } from './game-save.service';
import { hasNewFindings } from './publishing-system';
import { calculateTripTotal, TripPlan } from './trip-system';
import { DESTINATIONS } from './game-data';
import { packingPresetPrice, PackingPresetId, PACKING_PRESETS } from './packing-presets';

export type GuidanceView = 'hub' | 'map' | 'catalogue' | 'plan' | 'journey' | 'basecamp' | 'expedition' | 'field-summary' | 'paper' | 'scenes';

export type NextStepTarget =
  | { action: 'open-world-map'; destinationId: string | null }
  | { action: 'write-paper' }
  | { action: 'accept-base-stipend' }
  | { action: 'choose-preset' }
  | { action: 'choose-standard' }
  | { action: 'depart' }
  | { action: 'continue-journey' }
  | { action: 'start-field-day' }
  | { action: 'return-to-vienna' }
  | { action: 'back-to-camp' }
  | { action: 'continue-to-basecamp' };

export interface NextStep {
  id: string;
  label: 'Next step';
  text: string;
  actionLabel: string | null;
  target: NextStepTarget | null;
  stuck: boolean;
}

export interface NextStepInput {
  save: GameSave;
  activeView: GuidanceView;
  selectedDestination: Destination | null;
  selectedPreset: PackingPresetId | null;
  plan: TripPlan | null;
  fieldDayFoodCost: number;
  hasNewFindings: boolean;
  baseStipendAvailable: boolean;
  animalRecords: readonly GameAnimal[];
  knownVisitedDestinationIds: readonly string[] | null;
  reachableTrailNodes: readonly TrailNode[];
}

const countWords: Record<number, string> = {
  1: 'One',
  2: 'Two',
  3: 'Three',
  4: 'Four',
  5: 'Five',
  6: 'Six',
  7: 'Seven',
  8: 'Eight',
  9: 'Nine',
  10: 'Ten',
};

export function recommendedFirstDestination(): Destination {
  return DESTINATIONS
    .filter((destination) => !destination.permitPrice)
    .reduce((cheapest, destination) => (
      packingPresetPrice(destination, 'light') < packingPresetPrice(cheapest, 'light') ? destination : cheapest
    ));
}

function countPhrase(count: number, singular: string, plural: string): string {
  const amount = countWords[count] ?? String(count);
  return `${amount} ${count === 1 ? singular : plural}`;
}

function animalLocation(destination: Destination): string {
  if (destination.id === 'great-barrier-reef') return `on the ${destination.name}`;
  if (destination.id === 'madagascar' || destination.id === 'borneo') return `in ${destination.name}`;
  return `in the ${destination.name}`;
}

function step(
  id: string,
  text: string,
  actionLabel: string | null = null,
  target: NextStepTarget | null = null,
  stuck = false,
): NextStep {
  return { id, label: 'Next step', text, actionLabel, target, stuck };
}

function noteSuggestion(input: NextStepInput): { text: string; destinationId: string } | null {
  const notesByDestination = new Map<string, FieldNote[]>();
  Object.values(input.save.fieldNotes)
    .filter((note) => note.level !== 'fully documented')
    .forEach((note) => {
      const notes = notesByDestination.get(note.destinationId) ?? [];
      notes.push(note);
      notesByDestination.set(note.destinationId, notes);
    });

  const candidates = DESTINATIONS
    .filter((destination) => packingPresetPrice(destination, 'light') <= input.save.budget)
    .map((destination, order) => ({
      destination,
      order,
      notes: notesByDestination.get(destination.id) ?? [],
    }))
    .filter((candidate) => candidate.notes.length > 0)
    .sort((left, right) => right.notes.length - left.notes.length || left.order - right.order);
  const candidate = candidates[0];
  if (!candidate) return null;

  const note = [...candidate.notes]
    .sort((left, right) => right.lastResearchedDay - left.lastResearchedDay)
    .find((item) => input.animalRecords.some((animal) => animal.id === item.animalId));
  const animal = note && input.animalRecords.find((item) => item.id === note.animalId);
  return animal
    ? { text: `${animal.commonName} ${animalLocation(candidate.destination)} could still be fully documented.`, destinationId: candidate.destination.id }
    : null;
}

function hasNoTripEvidence(save: GameSave): boolean {
  const initialSave = createInitialSave();
  return save.day === initialSave.day
    && save.budget === initialSave.budget
    && save.reputation === initialSave.reputation
    && save.documentedAnimalIds.length === 0
    && save.ownedGearIds.length === 0
    && Object.keys(save.fieldNotes).length === 0
    && save.papers.length === 0
    && save.grantsEarned === initialSave.grantsEarned;
}

function hubStep(input: NextStepInput): NextStep {
  const { save } = input;
  if (hasNoTripEvidence(save)) {
    const destination = recommendedFirstDestination();
    return step(
      'H1',
      `Choose your first destination. The ${destination.name} are close and affordable, a good first expedition.`,
      'Open the world map',
      { action: 'open-world-map', destinationId: destination.id },
    );
  }

  const newFindings = Object.values(save.fieldNotes).filter(hasNewFindings).length;
  if (input.hasNewFindings && newFindings > 0) {
    const animals = countPhrase(newFindings, 'animal', 'animals');
    return step(
      'H2',
      `Publish your findings. ${animals} ${newFindings === 1 ? 'has' : 'have'} new findings ready for a paper.`,
      'Write a paper',
      { action: 'write-paper' },
    );
  }

  if (input.baseStipendAvailable) {
    return step(
      'H3',
      "Your funds do not cover another useful trip. Accept the institute's base stipend to keep going.",
      'Accept base stipend',
      { action: 'accept-base-stipend' },
      true,
    );
  }

  if (input.knownVisitedDestinationIds) {
    const visited = new Set(input.knownVisitedDestinationIds);
    const newDestination = DESTINATIONS.find((destination) => (
      !visited.has(destination.id) && packingPresetPrice(destination, 'light') <= save.budget
    ));
    if (newDestination) {
      return step(
        'H4',
        `Plan your next expedition. ${newDestination.name} is new to you and within your budget.`,
        'Open the world map',
        { action: 'open-world-map', destinationId: newDestination.id },
      );
    }
  }

  const noteBasedSuggestion = noteSuggestion(input);
  const suggestion = noteBasedSuggestion?.text ?? 'Pick any field site you can afford.';
  return step(
    'H4',
    `Plan your next expedition. ${suggestion}`,
    'Open the world map',
    { action: 'open-world-map', destinationId: noteBasedSuggestion?.destinationId ?? null },
  );
}

function mapStep(input: NextStepInput): NextStep | null {
  const destination = input.selectedDestination;
  if (!destination) {
    return step('M1', 'Pick an expedition card.');
  }
  const lightPrice = packingPresetPrice(destination, 'light');
  if (lightPrice > input.save.budget) {
    return step('M3', `${destination.name} costs more than your funds. Try a closer field site.`);
  }
  return step(
    'M2',
    `${destination.name}: from EUR ${lightPrice} all-in for a short trip. Choose how long to stay.`,
    'Choose a preset',
    { action: 'choose-preset' },
  );
}

function planStep(input: NextStepInput): NextStep | null {
  const destination = input.selectedDestination;
  if (!destination) return null;
  if (!input.selectedPreset) {
    return step('N0', 'Pick a packing preset: Light, Standard or Long.', 'Choose Standard', { action: 'choose-standard' });
  }

  const total = input.plan ? calculateTripTotal(destination, input.plan) : packingPresetPrice(destination, input.selectedPreset);
  if (total > input.save.budget) {
    const basePrice = packingPresetPrice(destination, input.selectedPreset);
    const extraMessage = basePrice <= input.save.budget && total > basePrice ? ' Or remove an extra.' : '';
    return step('N1', `This preset costs more than your funds. Pick a lighter preset or another site.${extraMessage}`, null, null, true);
  }

  const fieldDays = PACKING_PRESETS.find((preset) => preset.id === input.selectedPreset)!.fieldDays;
  return step(
    'N2',
    `Ready to go: food for ${fieldDays} ${fieldDays === 1 ? 'field day' : 'field days'}.`,
    'Depart',
    { action: 'depart' },
  );
}

function journeyStep(input: NextStepInput): NextStep | null {
  const journey = input.save.journey;
  if (!journey || (journey.stage !== 'outbound' && journey.stage !== 'returning')) return null;
  if (journey.pendingEventId) {
    return step('J1', 'Something has come up on the way. Choose how to handle it.');
  }

  const lastLeg = journey.currentLegIndex === journey.legs.length - 1;
  const actionLabel = lastLeg
    ? journey.stage === 'returning' ? 'Arrive in Vienna' : 'Arrive at base camp'
    : 'Continue journey';
  if (journey.stage === 'returning') {
    return step(
      'J3',
      'Head home to Vienna. Your field notes travel safely with you.',
      actionLabel,
      { action: 'continue-journey' },
    );
  }
  return step(
    'J2',
    `Continue to ${journey.legs[journey.currentLegIndex]?.to ?? 'your destination'}.`,
    actionLabel,
    { action: 'continue-journey' },
  );
}

function basecampStep(input: NextStepInput): NextStep | null {
  const journey = input.save.journey;
  if (!journey || journey.stage !== 'basecamp') return null;
  if (journey.food >= input.fieldDayFoodCost) {
    return step(
      'B1',
      `Start a field day to walk the trail and observe animals. It uses ${input.fieldDayFoodCost} ${input.fieldDayFoodCost === 1 ? 'food ration' : 'food rations'}.`,
      'Start field day',
      { action: 'start-field-day' },
    );
  }
  if (input.hasNewFindings) {
    return step('B2', 'You are out of food. Return to Vienna and publish what you found.', 'Return to Vienna', { action: 'return-to-vienna' }, true);
  }
  return step('B3', 'You are out of food. Return to Vienna, and pack more rations next time.', 'Return to Vienna', { action: 'return-to-vienna' }, true);
}

function expeditionStep(input: NextStepInput): NextStep | null {
  const expedition = input.save.journey?.expedition;
  if (!expedition || expedition.status !== 'active') return null;
  if (expedition.pendingEncounter) {
    return step(
      'T1',
      `Choose how to observe the ${expedition.pendingEncounter.commonName}. Careful methods teach you more.`,
    );
  }
  if (expedition.pendingWeather) {
    return step('T2', 'The weather is changing. Choose how to respond.');
  }
  if (daylightHoursRemaining(expedition.hoursRemaining) <= 2) {
    return step('T3', 'Daylight is running out. Head back towards camp.');
  }
  if (input.reachableTrailNodes.length === 0) {
    return step('T5', 'No further trail points are reachable. Return to base camp.', 'Back to camp', { action: 'back-to-camp' });
  }
  return step('T4', 'Pick the next point on the trail. The animal-head icon means an animal may be nearby.');
}

export function nextStep(input: NextStepInput): NextStep | null {
  switch (input.activeView) {
    case 'hub':
      return input.save.journey === null ? hubStep(input) : null;
    case 'map':
      return input.save.journey === null
        ? input.selectedPreset ? planStep(input) : mapStep(input)
        : null;
    case 'plan':
      return input.save.journey === null ? planStep(input) : null;
    case 'journey':
      return journeyStep(input);
    case 'basecamp':
      return basecampStep(input);
    case 'expedition':
      return expeditionStep(input);
    case 'field-summary':
      return step('D1', 'Field day done. Continue to base camp to plan the next day.', 'Continue to base camp', { action: 'continue-to-basecamp' });
    case 'catalogue':
    case 'paper':
    case 'scenes':
      return null;
  }
}
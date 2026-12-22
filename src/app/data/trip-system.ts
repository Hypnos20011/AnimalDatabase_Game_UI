import { Destination, EventEffect, JourneyEvent, JourneyLeg, JourneyState } from './game.models';
import { formatEffectSummary } from './effect-format';
import { GEAR, JOURNEY_EVENTS, SUPPLIES } from './trip-data';

export interface TripPlan {
  gearIds: string[];
  ownedGearIds: string[];
  food: number;
  batteries: number;
  permitSelected: boolean;
}

export interface TripPlanValidation {
  total: number;
  errors: string[];
}

export interface JourneyTotals {
  budget: number;
  day: number;
  reputation: number;
}

const travelDaysByMode: Record<string, number> = {
  flight: 1,
  train: 1,
  'road transfer': 1,
  'boat crossing': 1,
  'flight + ferry': 1,
  'river crossing': 2,
};

export function calculateTripTotal(destination: Destination, plan: TripPlan): number {
  const gearCost = [...new Set(plan.gearIds)]
    .filter((id) => !plan.ownedGearIds.includes(id))
    .reduce((total, id) => total + (GEAR.find((item) => item.id === id)?.price ?? 0), 0);
  const permitCost = destination.permitPrice && plan.permitSelected ? destination.permitPrice : 0;
  const foodCost = Math.max(0, Math.floor(plan.food)) * (SUPPLIES.find((item) => item.id === 'food')?.unitPrice ?? 0);
  const batteryCost = Math.max(0, Math.floor(plan.batteries)) * (SUPPLIES.find((item) => item.id === 'batteries')?.unitPrice ?? 0);
  return destination.travelCost + gearCost + permitCost + foodCost + batteryCost;
}

export function validateTripPlan(destination: Destination, plan: TripPlan, budget: number): TripPlanValidation {
  const errors: string[] = [];
  const gearIds = [...new Set(plan.gearIds)];
  const total = calculateTripTotal(destination, { ...plan, gearIds });
  if (gearIds.length > 4) {
    errors.push('Choose no more than four gear items for your backpack.');
  }
  if (destination.permitPrice && !plan.permitSelected) {
    errors.push('This destination requires a permit before departure.');
  }
  if (plan.food < 1) {
    errors.push('Pack at least one food ration before departure.');
  }
  if (total > budget) {
    errors.push('Your available funds do not cover this trip.');
  }
  return { total, errors };
}

export function seedFromString(value: string): number {
  let seed = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    seed = Math.imul(seed ^ value.charCodeAt(index), 16777619);
  }
  return seed >>> 0;
}

function randomIndex(seed: number, length: number): { index: number; state: number } {
  const state = (seed + 0x6d2b79f5) >>> 0;
  let value = state;
  value = Math.imul(value ^ (value >>> 15), value | 1);
  value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
  const random = ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  return { index: Math.floor(random * length), state };
}

function eventForLeg(
  destination: Destination,
  leg: JourneyLeg,
  seed: number,
  events: JourneyEvent[],
  previousEventId: string | null = null,
): { id: string; state: number } {
  const legTransportTypes = new Set(leg.transportType.split('+').map((type) => type.trim()));
  const eligible = events.filter((event) =>
    (!event.destinationIds || event.destinationIds.includes(destination.id))
    && (!event.transportTypes || event.transportTypes.some((type) => legTransportTypes.has(type))),
  );
  const pool = eligible.length > 0 ? eligible : events;
  const withoutRepeat = previousEventId ? pool.filter((event) => event.id !== previousEventId) : pool;
  const choices = withoutRepeat.length > 0 ? withoutRepeat : pool;
  const selection = randomIndex(seed, choices.length);
  return { id: choices[selection.index].id, state: selection.state };
}

function makeLegs(nodes: string[], transportTypes: string[]): JourneyLeg[] {
  const count = nodes.length - 1;
  return Array.from({ length: count }, (_, index) => ({
    from: nodes[index],
    to: nodes[index + 1],
    transportType: transportTypes[Math.min(index, transportTypes.length - 1)] ?? 'flight',
    days: travelDaysByMode[transportTypes[Math.min(index, transportTypes.length - 1)] ?? 'flight'] ?? 1,
  }));
}

function destinationLegs(destination: Destination, returning = false): JourneyLeg[] {
  if (returning) {
    const routeStart = destination.transitHubs[destination.transitHubs.length - 1] ?? destination.name;
    return makeLegs(
      [destination.arrivalHub ?? destination.name, routeStart, 'Vienna'],
      [...destination.transportTypes].reverse(),
    );
  }
  return makeLegs(
    ['Vienna', ...destination.transitHubs, destination.arrivalHub ?? destination.name],
    destination.transportTypes,
  );
}

export function journeyLegCountForDestination(destination: Destination): number {
  return destinationLegs(destination).length;
}

export function travelDaysForDestination(destination: Destination, returning = false): number {
  return destinationLegs(destination, returning).reduce((total, leg) => total + leg.days, 0);
}

function withFirstEvent(destination: Destination, legs: JourneyLeg[], seed: number, events: JourneyEvent[]): Pick<JourneyState, 'pendingEventId' | 'randomState'> {
  const event = eventForLeg(destination, legs[0], seed, events);
  return { pendingEventId: event.id, randomState: event.state };
}

export function createOutboundJourney(
  destination: Destination,
  gearIds: string[],
  food: number,
  batteries: number,
  seed: number,
  events: JourneyEvent[] = JOURNEY_EVENTS,
): JourneyState {
  const legs = destinationLegs(destination);
  return {
    stage: 'outbound',
    destinationId: destination.id,
    legs,
    currentLegIndex: 0,
    ...withFirstEvent(destination, legs, seed, events),
    food: Math.max(0, food),
    energy: 100,
    batteries: Math.max(0, batteries),
    gearIds: [...gearIds],
    selectedEventEffect: null,
    lastEventId: null,
    expedition: null,
  };
}

export function applyJourneyChoice(
  journey: JourneyState,
  event: JourneyEvent,
  choiceIndex: number,
  totals: JourneyTotals,
): { journey: JourneyState; totals: JourneyTotals } {
  const choice = event.choices[choiceIndex];
  if (!choice || journey.pendingEventId !== event.id) {
    throw new RangeError('The selected journey event or choice is not available.');
  }
  const effect = choice.effect;
  return {
    journey: {
      ...journey,
      pendingEventId: null,
      lastEventId: event.id,
      food: Math.max(0, journey.food + (effect.food ?? 0)),
      energy: Math.max(0, journey.energy + (effect.energy ?? 0)),
      batteries: Math.max(0, journey.batteries + (effect.batteries ?? 0)),
      selectedEventEffect: effect,
    },
    totals: {
      budget: Math.max(0, totals.budget + (effect.money ?? 0)),
      day: Math.max(1, totals.day + (effect.days ?? 0)),
      reputation: Math.max(0, Math.min(100, totals.reputation + (effect.reputation ?? 0))),
    },
  };
}

export function continueJourney(
  journey: JourneyState,
  destination: Destination,
  events: JourneyEvent[] = JOURNEY_EVENTS,
): { journey: JourneyState; daysAdvanced: number } {
  if (journey.pendingEventId !== null || journey.stage === 'basecamp' || journey.stage === 'complete') {
    throw new RangeError('Resolve the current event before continuing the journey.');
  }
  const daysAdvanced = journey.legs[journey.currentLegIndex]?.days ?? 0;
  const nextIndex = journey.currentLegIndex + 1;
  if (nextIndex >= journey.legs.length) {
    const stage = journey.stage === 'outbound' ? 'basecamp' : 'complete';
    return { journey: { ...journey, stage, food: Math.max(0, journey.food - 1), selectedEventEffect: null }, daysAdvanced };
  }
  const nextLeg = journey.legs[nextIndex];
  const event = eventForLeg(destination, nextLeg, journey.randomState, events, journey.lastEventId ?? null);
  return {
    journey: {
      ...journey,
      currentLegIndex: nextIndex,
      pendingEventId: event.id,
      randomState: event.state,
      food: Math.max(0, journey.food - 1),
      selectedEventEffect: null,
    },
    daysAdvanced,
  };
}

export function createReturnJourney(
  journey: JourneyState,
  destination: Destination,
  events: JourneyEvent[] = JOURNEY_EVENTS,
): JourneyState {
  if (journey.stage !== 'basecamp') {
    throw new RangeError('Return travel can only begin from base camp.');
  }
  const legs = destinationLegs(destination, true);
  return {
    ...journey,
    stage: 'returning',
    legs,
    currentLegIndex: 0,
    ...withFirstEvent(destination, legs, journey.randomState, events),
    lastEventId: null,
    selectedEventEffect: null,
  };
}

export function effectSummary(effect: EventEffect): string {
  return formatEffectSummary(effect);
}
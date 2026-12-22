import {
  DayPart,
  EventEffect,
  FieldDaySummary,
  FieldExpedition,
  FieldNote,
  FieldNodeType,
  GameAnimal,
  JourneyState,
  TrailNode,
} from './game.models';
import { EXPEDITION_CONFIG } from './expedition-data';

export type EncounterChoiceId = 'approach' | 'photo' | 'wait' | 'handle' | 'leave';

export interface EncounterContext {
  dayPart: DayPart;
  hoursRemaining: number;
  energy: number;
  batteries: number;
  reputation: number;
  gearIds: string[];
}

export interface EncounterChoiceAvailability {
  id: EncounterChoiceId;
  label: string;
  enabled: boolean;
  reason: string | null;
}

export interface EncounterOutcome {
  success: boolean;
  text: string;
  points: number;
  effects: EventEffect;
  energyRemaining: number;
  batteriesRemaining: number;
  hoursRemaining: number;
  reputationRemaining: number;
  randomState: number;
}

export interface GeneratedTrail {
  startNode: TrailNode;
  rows: TrailNode[][];
  backToCamp: TrailNode;
  randomState: number;
}

export interface AnimalSelection {
  animal: GameAnimal | null;
  fallback: 'field-sign' | 'quiet-spot' | null;
  randomState: number;
}

export interface ResearchAward {
  animal: GameAnimal;
  points: number;
  method: string;
}

export interface FieldTransition {
  journey: JourneyState;
  day: number;
  award: ResearchAward | null;
}

export interface WeatherChoiceAvailability {
  id: string;
  label: string;
  text: string;
  enabled: boolean;
  reason: string | null;
}

type WeatherRules = typeof EXPEDITION_CONFIG.weather.choices;
type WeatherRule = WeatherRules[keyof WeatherRules][number];
type NodeConfigType = keyof typeof EXPEDITION_CONFIG.nodes;
type NodeConfig = (typeof EXPEDITION_CONFIG.nodes)[NodeConfigType];

function randomDraw(seed: number): { value: number; state: number } {
  const state = (seed + 0x6d2b79f5) >>> 0;
  let value = state;
  value = Math.imul(value ^ (value >>> 15), value | 1);
  value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
  return { value: ((value ^ (value >>> 14)) >>> 0) / 4294967296, state };
}

function randomIndex(seed: number, length: number): { index: number; state: number } {
  const draw = randomDraw(seed);
  return { index: Math.floor(draw.value * length), state: draw.state };
}

function nodeLabel(type: FieldNodeType, flavourName?: string): string {
  if (type === 'return') return EXPEDITION_CONFIG.trail.returnLabel;
  return flavourName ?? EXPEDITION_CONFIG.nodes[type].label;
}

function trailNodeNames(habitatTypes: readonly string[]): readonly string[] {
  const namesByHabitat = EXPEDITION_CONFIG.trail.nodeNamesByHabitat as Record<string, readonly string[]>;
  const names = [...new Set(habitatTypes.flatMap((habitat) =>
    namesByHabitat[habitat.trim().toLocaleLowerCase('en')] ?? [],
  ))];
  return names.length > 0 ? names : EXPEDITION_CONFIG.trail.genericNodeNames;
}

function assignTrailNodeNames(rows: TrailNode[][], nodeNames: readonly string[]): void {
  const routeLabelsByNode = new Map<string, Set<string>>();
  let nodeNameIndex = 0;
  rows.forEach((row, rowIndex) => {
    const rowLabels = new Set<string>();
    row.forEach((node) => {
      const forbiddenLabels = new Set<string>();
      if (rowIndex > 0) {
        rows[rowIndex - 1]
          .filter((parent) => parent.connectsTo.includes(node.id))
          .forEach((parent) => routeLabelsByNode.get(parent.id)?.forEach((label) => forbiddenLabels.add(label)));
      }
      let selectedName: string | undefined;
      for (let offset = 0; offset < nodeNames.length; offset += 1) {
        const index = (nodeNameIndex + offset) % nodeNames.length;
        const candidate = nodeNames[index];
        if (!forbiddenLabels.has(candidate) && !rowLabels.has(candidate)) {
          selectedName = candidate;
          nodeNameIndex = (index + 1) % nodeNames.length;
          break;
        }
      }
      selectedName ??= nodeNames.find((name) => !rowLabels.has(name)) ?? nodeNames[nodeNameIndex];
      node.label = node.type === 'trailhead' ? node.label : nodeLabel(node.type, selectedName);
      rowLabels.add(node.label);
      forbiddenLabels.add(node.label);
      routeLabelsByNode.set(node.id, forbiddenLabels);
    });
  });
}

function nodePhase(row: number, hasHeadlamp: boolean): DayPart {
  const phase = EXPEDITION_CONFIG.trail.rowPhases[row] ?? 'dusk';
  return phase === 'night' && !hasHeadlamp ? 'dusk' : phase;
}

function weightedNodeType(seed: number): { type: NodeConfigType; state: number } {
  const nodeTypes = Object.entries(EXPEDITION_CONFIG.nodes) as [NodeConfigType, NodeConfig][];
  const totalWeight = nodeTypes.reduce((total, [, node]) => total + node.weight, 0);
  const draw = randomDraw(seed);
  let selection = draw.value * totalWeight;
  for (const [type, node] of nodeTypes) {
    selection -= node.weight;
    if (selection < 0) {
      return { type, state: draw.state };
    }
  }
  return { type: nodeTypes[nodeTypes.length - 1][0], state: draw.state };
}

export function generateTrail(seed: number, gearIds: string[], habitatTypes: readonly string[] = []): GeneratedTrail {
  let randomState = seed >>> 0;
  const hasHeadlamp = gearIds.includes('headlamp');
  const rowCount = hasHeadlamp ? EXPEDITION_CONFIG.trail.rowCount : EXPEDITION_CONFIG.trail.rowCount - 1;
  const nodeNames = trailNodeNames(habitatTypes);
  const rows: TrailNode[][] = [];

  for (let rowIndex = 0; rowIndex < rowCount; rowIndex += 1) {
    const sizeDraw = randomIndex(randomState, EXPEDITION_CONFIG.trail.maxNodesPerRow - EXPEDITION_CONFIG.trail.minNodesPerRow + 1);
    randomState = sizeDraw.state;
    const size = EXPEDITION_CONFIG.trail.minNodesPerRow + sizeDraw.index;
    const row: TrailNode[] = [];
    for (let nodeIndex = 0; nodeIndex < size; nodeIndex += 1) {
      const typeDraw = weightedNodeType(randomState);
      randomState = typeDraw.state;
      row.push({
        id: `row-${rowIndex}-node-${nodeIndex}`,
        type: typeDraw.type,
        label: nodeLabel(typeDraw.type),
        row: rowIndex,
        phase: nodePhase(rowIndex, hasHeadlamp),
        connectsTo: [],
      });
    }
    rows.push(row);
  }

  const backToCamp: TrailNode = {
    id: 'back-to-camp',
    type: 'return',
    label: EXPEDITION_CONFIG.trail.returnLabel,
    row: rowCount,
    phase: 'dusk',
    connectsTo: [],
  };

  for (let rowIndex = 0; rowIndex < rows.length - 1; rowIndex += 1) {
    const current = rows[rowIndex];
    const next = rows[rowIndex + 1];
    for (let nextIndex = 0; nextIndex < next.length; nextIndex += 1) {
      const parent = current[nextIndex % current.length];
      parent.connectsTo.push(next[nextIndex].id);
    }
    for (let currentIndex = 0; currentIndex < current.length; currentIndex += 1) {
      const node = current[currentIndex];
      if (node.connectsTo.length === 0) {
        node.connectsTo.push(next[currentIndex % next.length].id);
      }
    }
  }
  rows[rows.length - 1].forEach((node) => node.connectsTo.push(backToCamp.id));

  const startNode: TrailNode = {
    id: 'trailhead',
    type: 'trailhead',
    label: 'Trailhead',
    row: -1,
    phase: 'morning',
    connectsTo: rows[0].map((node) => node.id),
  };

  assignTrailNodeNames(rows, nodeNames);

  return { startNode, rows, backToCamp, randomState };
}

function normalizedIucnStatus(status: string | null): string | null {
  if (!status) {
    return null;
  }
  const normalized = status.trim();
  const aliases: Record<string, string> = EXPEDITION_CONFIG.selection.iucnAliases;
  const alias = aliases[normalized.toUpperCase()];
  if (alias) {
    return alias;
  }
  return Object.keys(EXPEDITION_CONFIG.selection.iucnWeights)
    .find((candidate) => candidate.toLowerCase() === normalized.toLowerCase()) ?? null;
}

export function getAnimalSelectionWeight(animal: GameAnimal, quietSpotBonus: boolean): number {
  const status = normalizedIucnStatus(animal.iucnStatus);
  const weights: Record<string, number> = EXPEDITION_CONFIG.selection.iucnWeights;
  let weight = status
    ? weights[status] ?? EXPEDITION_CONFIG.selection.defaultIucnWeight
    : EXPEDITION_CONFIG.selection.defaultIucnWeight;
  if (quietSpotBonus && animal.skittishness === 'High') {
    weight *= EXPEDITION_CONFIG.selection.quietHighSkittishnessMultiplier;
  }
  if (quietSpotBonus && status && (EXPEDITION_CONFIG.selection.rareIucnStatuses as readonly string[]).includes(status)) {
    weight *= EXPEDITION_CONFIG.selection.quietRareAnimalMultiplier;
  }
  return weight;
}

function animalIsActive(animal: GameAnimal, dayPart: DayPart): boolean {
  const activePatterns: Readonly<Record<DayPart, readonly string[]>> = EXPEDITION_CONFIG.selection.activePatterns;
  return activePatterns[dayPart].includes(animal.activityPattern);
}

function animalIsWaterOnly(animal: GameAnimal): boolean {
  const waterHabitats = new Set<string>(EXPEDITION_CONFIG.selection.waterHabitats);
  return animal.habitatTypes.length > 0 && animal.habitatTypes.every((habitat) => waterHabitats.has(habitat.trim().toLowerCase()));
}

export function selectEncounterAnimal(
  pool: GameAnimal[],
  dayPart: DayPart,
  gearIds: string[],
  seenAnimalIds: number[],
  quietSpotBonus: boolean,
  seed: number,
): AnimalSelection {
  const candidates = pool.filter((animal) => animalIsActive(animal, dayPart)
    && (!animalIsWaterOnly(animal) || gearIds.includes('snorkel')));
  if (candidates.length < EXPEDITION_CONFIG.selection.minimumEncounterPool) {
    return { animal: null, fallback: pool.length > 0 ? 'field-sign' : 'quiet-spot', randomState: seed >>> 0 };
  }

  const unseen = candidates.filter((animal) => !seenAnimalIds.includes(animal.id));
  const available = unseen.length > 0 ? unseen : candidates;
  const weights = available.map((animal) => getAnimalSelectionWeight(animal, quietSpotBonus));
  const totalWeight = weights.reduce((total, weight) => total + weight, 0);
  const draw = randomDraw(seed);
  let selection = draw.value * totalWeight;
  for (let index = 0; index < available.length; index += 1) {
    selection -= weights[index];
    if (selection < 0) {
      return { animal: available[index], fallback: null, randomState: draw.state };
    }
  }
  return { animal: available[available.length - 1], fallback: null, randomState: draw.state };
}

export function getAnimalHint(animal: GameAnimal): string {
  if (animal.dangerLevel === 'Dangerous') {
    return EXPEDITION_CONFIG.text.hints.dangerous;
  }
  if (animal.dangerLevel === 'Venomous') {
    return EXPEDITION_CONFIG.text.hints.venomous;
  }
  if (animal.skittishness === 'High') {
    return EXPEDITION_CONFIG.text.hints.skittish;
  }
  if (animal.lengthMmMax !== null && animal.lengthMmMax < EXPEDITION_CONFIG.encounter.tinyLengthMm) {
    return EXPEDITION_CONFIG.text.hints.tiny;
  }
  return EXPEDITION_CONFIG.text.hints.default;
}

function isGearPacked(context: EncounterContext, gearId: string): boolean {
  return context.gearIds.includes(gearId);
}

export function getEncounterChoices(animal: GameAnimal, context: EncounterContext): EncounterChoiceAvailability[] {
  const waitRequired = EXPEDITION_CONFIG.encounter.waitHours[0];
  const afterDarkWithoutLamp = context.dayPart === 'night' && !isGearPacked(context, 'headlamp');
  const hasHeadlamp = isGearPacked(context, 'headlamp');
  const noHeadlampCutoff = EXPEDITION_CONFIG.daylight.totalHours - EXPEDITION_CONFIG.daylight.noHeadlampEndsAt;
  const enoughApproachTime = context.hoursRemaining >= EXPEDITION_CONFIG.encounter.approachHours
    && (hasHeadlamp || context.hoursRemaining - EXPEDITION_CONFIG.encounter.approachHours > noHeadlampCutoff);
  const enoughWaitTime = context.hoursRemaining >= waitRequired
    && (hasHeadlamp || context.hoursRemaining - EXPEDITION_CONFIG.encounter.waitHours[1] > noHeadlampCutoff);
  const mayHandle = animal.handlingOk && (animal.dangerLevel === 'Harmless' || animal.dangerLevel === 'Mild');

  return [
    {
      id: 'approach',
      label: EXPEDITION_CONFIG.encounter.choiceLabels.approach,
      enabled: animal.dangerLevel !== 'Dangerous' && enoughApproachTime,
      reason: animal.dangerLevel === 'Dangerous' ? 'Too risky to get close' : enoughApproachTime ? null : 'Not enough daylight remains',
    },
    {
      id: 'photo',
      label: EXPEDITION_CONFIG.encounter.choiceLabels.photo,
      enabled: context.batteries > 0,
      reason: context.batteries > 0 ? null : 'No camera batteries left',
    },
    {
      id: 'wait',
      label: EXPEDITION_CONFIG.encounter.choiceLabels.wait,
      enabled: !afterDarkWithoutLamp && enoughWaitTime,
      reason: afterDarkWithoutLamp ? 'A headlamp is needed after dark' : enoughWaitTime ? null : 'Not enough daylight remains',
    },
    {
      id: 'handle',
      label: EXPEDITION_CONFIG.encounter.choiceLabels.handle,
      enabled: mayHandle,
      reason: mayHandle ? null : 'Not safe to handle',
    },
    {
      id: 'leave',
      label: EXPEDITION_CONFIG.encounter.choiceLabels.leave,
      enabled: true,
      reason: null,
    },
  ];
}

export function getEncounterSuccessChance(animal: GameAnimal, choice: EncounterChoiceId, gearIds: string[]): number {
  const isTiny = animal.lengthMmMax !== null && animal.lengthMmMax < EXPEDITION_CONFIG.encounter.tinyLengthMm;
  const hasMacroBonus = isTiny && gearIds.includes('macro-lens');
  let chance: number;
  switch (choice) {
    case 'approach':
      chance = EXPEDITION_CONFIG.encounter.approachChance[animal.skittishness] + (hasMacroBonus ? EXPEDITION_CONFIG.encounter.macroChanceBonus : 0);
      break;
    case 'photo':
      chance = EXPEDITION_CONFIG.encounter.photoChance
        + (gearIds.includes('binoculars') ? EXPEDITION_CONFIG.encounter.binocularChanceBonus : 0)
        + (hasMacroBonus ? EXPEDITION_CONFIG.encounter.macroChanceBonus : 0);
      break;
    case 'wait':
      chance = EXPEDITION_CONFIG.encounter.waitChance[animal.skittishness];
      break;
    case 'handle':
      chance = EXPEDITION_CONFIG.encounter.handlingChance[animal.skittishness];
      break;
    case 'leave':
      chance = 0;
      break;
  }
  return Math.min(chance, EXPEDITION_CONFIG.encounter.chanceCeiling);
}

function applyEncounterEffects(
  context: EncounterContext,
  energyChange: number,
  batteryChange: number,
  hoursChange: number,
  reputationChange: number,
  researchPoints: number,
): { effects: EventEffect; energy: number; batteries: number; hours: number; reputation: number } {
  const energy = Math.max(0, Math.min(EXPEDITION_CONFIG.energy.maximum, context.energy + energyChange));
  const batteries = Math.max(0, context.batteries + batteryChange);
  const hours = Math.max(0, context.hoursRemaining + hoursChange);
  const reputation = Math.max(0, Math.min(EXPEDITION_CONFIG.reputation.maximum, context.reputation + reputationChange));
  const effects: EventEffect = {};
  if (energy !== context.energy) effects.energy = energy - context.energy;
  if (batteries !== context.batteries) effects.batteries = batteries - context.batteries;
  if (hours !== context.hoursRemaining) effects.hours = hours - context.hoursRemaining;
  if (reputation !== context.reputation) effects.reputation = reputation - context.reputation;
  if (researchPoints > 0) effects.research = researchPoints;
  return { effects, energy, batteries, hours, reputation };
}

export function resolveEncounterChoice(
  animal: GameAnimal,
  choice: EncounterChoiceId,
  context: EncounterContext,
  seed: number,
): EncounterOutcome {
  const availability = getEncounterChoices(animal, context).find((item) => item.id === choice);
  if (!availability?.enabled) {
    throw new RangeError(availability?.reason ?? 'This encounter choice is unavailable.');
  }

  const draw = randomDraw(seed);
  let hoursCost = 0;
  if (choice === 'approach') {
    hoursCost = EXPEDITION_CONFIG.encounter.approachHours;
  } else if (choice === 'wait') {
    const [minimum, maximum] = EXPEDITION_CONFIG.encounter.waitHours;
    hoursCost = Math.min(maximum, minimum + Math.floor(draw.value * (maximum - minimum + 1)), context.hoursRemaining);
  }

  const success = choice !== 'leave' && draw.value < getEncounterSuccessChance(animal, choice, context.gearIds);
  let points = 0;
  if (success) {
    points = EXPEDITION_CONFIG.encounter.choicePoints[choice];
    if (animal.skittishness === 'High' && choice === 'wait') {
      points += EXPEDITION_CONFIG.encounter.highSkittishWaitBonus;
    }
    const tinyAnimal = animal.lengthMmMax !== null && animal.lengthMmMax < EXPEDITION_CONFIG.encounter.tinyLengthMm;
    if (tinyAnimal && context.gearIds.includes('macro-lens') && (choice === 'approach' || choice === 'photo')) {
      points += EXPEDITION_CONFIG.encounter.macroResearchBonus;
    }
    if (context.gearIds.includes('field-guide')) {
      points += EXPEDITION_CONFIG.encounter.fieldGuideResearchBonus;
    }
  }

  let energyChange = 0;
  if (choice === 'approach') {
    energyChange -= EXPEDITION_CONFIG.energy.approachCost;
    if (!success && animal.dangerLevel === 'Venomous') {
      const mishapLoss = context.gearIds.includes('first-aid-kit')
        ? Math.ceil(EXPEDITION_CONFIG.encounter.venomousFailureLoss * EXPEDITION_CONFIG.energy.firstAidRemainder)
        : EXPEDITION_CONFIG.encounter.venomousFailureLoss;
      energyChange -= mishapLoss;
    }
  } else if (choice === 'wait') {
    energyChange -= EXPEDITION_CONFIG.energy.waitCost;
  } else if (choice === 'handle') {
    energyChange -= EXPEDITION_CONFIG.energy.handlingCost;
  }

  const result = applyEncounterEffects(
    context,
    energyChange,
    choice === 'photo' ? -EXPEDITION_CONFIG.encounter.photoBatteryCost : 0,
    -hoursCost,
    choice === 'leave' ? 1 : 0,
    points,
  );
  let text: string;
  if (choice === 'leave') {
    text = EXPEDITION_CONFIG.text.outcomes.leave.respectful;
  } else if (choice === 'approach' && !success && animal.dangerLevel === 'Venomous') {
    text = EXPEDITION_CONFIG.text.outcomes.approach.venomousFailure;
  } else {
    const outcome = success ? 'success' : 'failure';
    text = EXPEDITION_CONFIG.text.outcomes[choice][outcome];
  }

  return {
    success,
    text,
    points,
    effects: result.effects,
    energyRemaining: result.energy,
    batteriesRemaining: result.batteries,
    hoursRemaining: result.hours,
    reputationRemaining: result.reputation,
    randomState: draw.state,
  };
}

export function researchLevel(points: number): FieldNote['level'] {
  const thresholds = EXPEDITION_CONFIG.research.thresholds;
  if (points >= thresholds.fullyDocumented) return 'fully documented';
  if (points >= thresholds.studied) return 'studied';
  return 'sighted';
}

export function addFieldNote(
  current: FieldNote | undefined,
  award: ResearchAward,
  day: number,
  destinationId: string,
): FieldNote {
  const points = (current?.points ?? 0) + award.points;
  return {
    animalId: award.animal.id,
    points,
    level: researchLevel(points),
    firstDayMet: current?.firstDayMet ?? day,
    lastResearchedDay: day,
    destinationId: current?.destinationId ?? destinationId,
    methods: [...new Set([...(current?.methods ?? []), award.method])],
    publishedLevel: current?.publishedLevel ?? null,
  };
}

export function createFieldDay(journey: JourneyState, day: number, seed: number, habitatTypes: readonly string[] = []): JourneyState {
  if (journey.stage !== 'basecamp' || journey.food < EXPEDITION_CONFIG.fieldDay.foodCost || journey.expedition?.status === 'active') {
    throw new RangeError(journey.food < EXPEDITION_CONFIG.fieldDay.foodCost ? 'Pack food before starting a field day.' : 'A field day cannot start right now.');
  }
  const trail = generateTrail(seed, journey.gearIds, habitatTypes);
  const expedition: FieldExpedition = {
    status: 'active',
    seed,
    randomState: trail.randomState,
    dayStarted: day,
    trail: { startNode: trail.startNode, rows: trail.rows, backToCamp: trail.backToCamp },
    currentNodeId: trail.startNode.id,
    currentRow: -1,
    visitedNodeIds: [trail.startNode.id],
    hoursRemaining: EXPEDITION_CONFIG.daylight.totalHours,
    energy: Math.min(EXPEDITION_CONFIG.energy.maximum, journey.energy),
    batteries: Math.max(0, journey.batteries),
    pendingEncounter: null,
    seenAnimalIds: [],
    quietSpotBonus: false,
    pendingWeather: null,
    choicesMade: [],
    animalsMet: [],
    researchPointsGained: 0,
    resourcesUsed: { food: EXPEDITION_CONFIG.fieldDay.foodCost, energy: 0, batteries: 0 },
    lastOutcome: null,
    summary: null,
  };
  return {
    ...journey,
    food: journey.food - EXPEDITION_CONFIG.fieldDay.foodCost,
    energy: expedition.energy,
    batteries: expedition.batteries,
    expedition,
    selectedEventEffect: null,
  };
}

function createFieldDaySummary(expedition: FieldExpedition): FieldDaySummary {
  return {
    dayStarted: expedition.dayStarted,
    animalsMet: [...expedition.animalsMet],
    choicesMade: [...expedition.choicesMade],
    researchPointsGained: expedition.researchPointsGained,
    resourcesUsed: { ...expedition.resourcesUsed },
    lastOutcome: expedition.lastOutcome,
    returnMessage: EXPEDITION_CONFIG.text.outcomes.nodes.camp,
  };
}

export function finishFieldDay(journey: JourneyState, day: number): { journey: JourneyState; day: number } {
  const expedition = journey.expedition;
  if (!expedition) {
    throw new RangeError('There is no field day to finish.');
  }
  if (expedition.status === 'summary') {
    return { journey, day };
  }
  const recoveredEnergy = Math.min(EXPEDITION_CONFIG.energy.maximum, expedition.energy + EXPEDITION_CONFIG.energy.nightRecovery);
  const summary = createFieldDaySummary(expedition);
  return {
    journey: {
      ...journey,
      energy: recoveredEnergy,
      expedition: { ...expedition, status: 'summary', energy: recoveredEnergy, summary },
    },
    day: day + EXPEDITION_CONFIG.fieldDay.dayAdvance,
  };
}

export function currentDayPart(hoursRemaining: number): DayPart {
  const elapsed = EXPEDITION_CONFIG.daylight.totalHours - hoursRemaining;
  if (elapsed < EXPEDITION_CONFIG.daylight.morningEnds) return 'morning';
  if (elapsed < EXPEDITION_CONFIG.daylight.middayEnds) return 'midday';
  if (elapsed < EXPEDITION_CONFIG.daylight.duskEnds) return 'dusk';
  return 'night';
}

export function nextTrailNodes(expedition: FieldExpedition): TrailNode[] {
  const node = expedition.currentNodeId === expedition.trail.startNode.id
    ? expedition.trail.startNode
    : [...expedition.trail.rows.flat(), expedition.trail.backToCamp].find((item) => item.id === expedition.currentNodeId);
  if (!node) {
    return [];
  }
  return node.connectsTo
    .map((id) => [...expedition.trail.rows.flat(), expedition.trail.backToCamp].find((item) => item.id === id))
    .filter((item): item is TrailNode => item !== undefined);
}

function setNodeType(trail: FieldExpedition['trail'], nodeId: string, type: FieldNodeType): FieldExpedition['trail'] {
  return {
    ...trail,
    rows: trail.rows.map((row) => row.map((node) => node.id === nodeId
      ? { ...node, type }
      : node)),
  };
}

function updateExpedition(journey: JourneyState, expedition: FieldExpedition): JourneyState {
  return {
    ...journey,
    energy: expedition.energy,
    batteries: expedition.batteries,
    expedition,
  };
}

function fieldSignAward(pool: GameAnimal[], expedition: FieldExpedition, method: string): { expedition: FieldExpedition; award: ResearchAward | null } {
  if (pool.length === 0) {
    return { expedition, award: null };
  }
  const selected = randomIndex(expedition.randomState, pool.length);
  const animal = pool[selected.index];
  const points = EXPEDITION_CONFIG.nodes['field-sign'].effects.research ?? 0;
  return {
    expedition: {
      ...expedition,
      randomState: selected.state,
      researchPointsGained: expedition.researchPointsGained + points,
      animalsMet: expedition.animalsMet.includes(animal.id) ? expedition.animalsMet : [...expedition.animalsMet, animal.id],
      lastOutcome: {
        text: `The ${animal.commonName} sign is recent, though the maker is nowhere in sight.`,
        effects: { research: points },
      },
    },
    award: { animal, points, method },
  };
}

function finishTransition(journey: JourneyState, day: number, award: ResearchAward | null): FieldTransition {
  const finished = finishFieldDay(journey, day);
  return { journey: finished.journey, day: finished.day, award };
}

export function enterTrailNode(journey: JourneyState, nodeId: string, pool: GameAnimal[], day: number): FieldTransition {
  const expedition = journey.expedition;
  if (!expedition || expedition.status !== 'active' || expedition.pendingEncounter || expedition.pendingWeather) {
    throw new RangeError('The next trail node is not available.');
  }
  const node = nextTrailNodes(expedition).find((item) => item.id === nodeId);
  if (!node) {
    throw new RangeError('Choose a node connected to your current position.');
  }

  const nodeHours = node.type === 'return' || node.type === 'trailhead'
    ? EXPEDITION_CONFIG.daylight.movementHours
    : EXPEDITION_CONFIG.nodes[node.type].hours;
  const hoursRemaining = Math.max(0, expedition.hoursRemaining - nodeHours);
  const energy = Math.max(0, expedition.energy - EXPEDITION_CONFIG.energy.movementCost);
  const moved = {
    ...expedition,
    currentNodeId: node.id,
    currentRow: node.row,
    visitedNodeIds: [...expedition.visitedNodeIds, node.id],
    hoursRemaining,
    energy,
    resourcesUsed: {
      ...expedition.resourcesUsed,
      energy: expedition.resourcesUsed.energy + Math.min(expedition.energy, EXPEDITION_CONFIG.energy.movementCost),
    },
    lastOutcome: null,
  };
  const movedJourney = updateExpedition(journey, moved);
  const hasHeadlamp = journey.gearIds.includes('headlamp');
  if (energy === 0 || hoursRemaining === 0 || (!hasHeadlamp && hoursRemaining <= EXPEDITION_CONFIG.daylight.totalHours - EXPEDITION_CONFIG.daylight.noHeadlampEndsAt)) {
    return finishTransition(movedJourney, day, null);
  }
  if (node.type === 'return') {
    return finishTransition(movedJourney, day, null);
  }

  const dayPart = currentDayPart(hoursRemaining);
  if (node.type === 'encounter') {
    const selection = selectEncounterAnimal(pool, dayPart, journey.gearIds, moved.seenAnimalIds, moved.quietSpotBonus, moved.randomState);
    if (selection.animal) {
      const pending = {
        ...moved,
        randomState: selection.randomState,
        pendingEncounter: selection.animal,
        seenAnimalIds: [...moved.seenAnimalIds, selection.animal.id],
        animalsMet: [...new Set([...moved.animalsMet, selection.animal.id])],
        quietSpotBonus: false,
      };
      return { journey: updateExpedition(movedJourney, pending), day, award: null };
    }
    const fallbackType = selection.fallback === 'field-sign' ? 'field-sign' : 'quiet-spot';
    let fallback: FieldExpedition = { ...moved, randomState: selection.randomState, trail: setNodeType(moved.trail, node.id, fallbackType) };
    let award: ResearchAward | null = null;
    if (fallbackType === 'field-sign') {
      const sign = fieldSignAward(pool, fallback, 'field sign');
      fallback = sign.expedition;
      award = sign.award;
      if (!award) {
        fallback = { ...fallback, quietSpotBonus: EXPEDITION_CONFIG.nodes['quiet-spot'].effects.quietSpotBonus ?? false, lastOutcome: { text: EXPEDITION_CONFIG.text.outcomes.nodes.emptyFallback, effects: {} } };
      }
    } else {
      fallback = { ...fallback, quietSpotBonus: EXPEDITION_CONFIG.nodes['quiet-spot'].effects.quietSpotBonus ?? false, lastOutcome: { text: EXPEDITION_CONFIG.text.outcomes.nodes.emptyFallback, effects: {} } };
    }
    return { journey: updateExpedition(movedJourney, fallback), day, award };
  }

  if (node.type === 'quiet-spot') {
    return {
      journey: updateExpedition(movedJourney, {
        ...moved,
        quietSpotBonus: EXPEDITION_CONFIG.nodes['quiet-spot'].effects.quietSpotBonus ?? false,
        lastOutcome: { text: EXPEDITION_CONFIG.text.outcomes.nodes.quiet, effects: {} },
      }),
      day,
      award: null,
    };
  }
  if (node.type === 'rest') {
    const restGain = EXPEDITION_CONFIG.nodes.rest.effects.energy ?? 0;
    const restedEnergy = Math.min(EXPEDITION_CONFIG.energy.maximum, moved.energy + restGain);
    const energyGain = restedEnergy - moved.energy;
    const rested = {
      ...moved,
      energy: restedEnergy,
      lastOutcome: { text: EXPEDITION_CONFIG.text.outcomes.nodes.rest, effects: energyGain > 0 ? { energy: energyGain } : {} },
    };
    return { journey: updateExpedition(movedJourney, rested), day, award: null };
  }
  if (node.type === 'weather') {
    const weatherDraw = randomIndex(moved.randomState, EXPEDITION_CONFIG.weather.types.length);
    const weather = EXPEDITION_CONFIG.weather.types[weatherDraw.index];
    return {
      journey: updateExpedition(movedJourney, { ...moved, randomState: weatherDraw.state, pendingWeather: weather }),
      day,
      award: null,
    };
  }
  if (node.type === 'field-sign') {
    const sign = fieldSignAward(pool, moved, 'field sign');
    const withText = sign.award
      ? sign.expedition
      : { ...sign.expedition, lastOutcome: { text: EXPEDITION_CONFIG.text.outcomes.nodes.emptyFallback, effects: {} } };
    return { journey: updateExpedition(movedJourney, withText), day, award: sign.award };
  }

  const mishapDraw = randomIndex(moved.randomState, EXPEDITION_CONFIG.mishaps.types.length);
  const mishapType = EXPEDITION_CONFIG.mishaps.types[mishapDraw.index];
  const firstAid = journey.gearIds.includes('first-aid-kit');
  const baseLoss = Math.abs(EXPEDITION_CONFIG.nodes.mishap.effects.energy ?? 0);
  const energyLoss = firstAid ? Math.ceil(baseLoss * EXPEDITION_CONFIG.energy.firstAidRemainder) : baseLoss;
  const mishapEnergy = Math.max(0, moved.energy - energyLoss);
  const actualLoss = moved.energy - mishapEnergy;
  const mishap = {
    ...moved,
    randomState: mishapDraw.state,
    energy: mishapEnergy,
    resourcesUsed: { ...moved.resourcesUsed, energy: moved.resourcesUsed.energy + actualLoss },
    lastOutcome: {
      text: mishapType === 'sting' && !firstAid
        ? EXPEDITION_CONFIG.text.outcomes.nodes.mishaps.stingWithoutKit
        : EXPEDITION_CONFIG.text.outcomes.nodes.mishaps[mishapType],
      effects: actualLoss > 0 ? { energy: -actualLoss } : {},
    },
  };
  const mishapJourney = updateExpedition(movedJourney, mishap);
  return mishapEnergy === 0 ? finishTransition(mishapJourney, day, null) : { journey: mishapJourney, day, award: null };
}

export function getWeatherChoices(weather: string, hoursRemaining: number, hasHeadlamp = true): WeatherChoiceAvailability[] {
  const choices = (EXPEDITION_CONFIG.weather.choices as Record<string, readonly WeatherRule[] | undefined>)[weather] ?? [];
  const noHeadlampCutoff = EXPEDITION_CONFIG.daylight.totalHours - EXPEDITION_CONFIG.daylight.noHeadlampEndsAt;
  return choices.map((choice) => {
    const enabled = hoursRemaining >= choice.hours
      && (hasHeadlamp || hoursRemaining - choice.hours > noHeadlampCutoff);
    return { ...choice, enabled, reason: enabled ? null : 'Not enough daylight remains' };
  });
}

export function resolveWeatherChoice(journey: JourneyState, choiceId: string, day: number): { journey: JourneyState; day: number } {
  const expedition = journey.expedition;
  const weather = expedition?.pendingWeather;
  if (!expedition || expedition.status !== 'active' || !weather) {
    throw new RangeError('There is no weather choice to resolve.');
  }
  const choices = (EXPEDITION_CONFIG.weather.choices as Record<string, readonly WeatherRule[] | undefined>)[weather] ?? [];
  const choice = choices.find((item) => item.id === choiceId);
  const noHeadlampCutoff = EXPEDITION_CONFIG.daylight.totalHours - EXPEDITION_CONFIG.daylight.noHeadlampEndsAt;
  const hasHeadlamp = journey.gearIds.includes('headlamp');
  if (!choice || choice.hours > expedition.hoursRemaining
    || (!hasHeadlamp && expedition.hoursRemaining - choice.hours <= noHeadlampCutoff)) {
    throw new RangeError('This weather choice is unavailable.');
  }
  const energyEffect = choice.energy < 0 && weather === 'rain' && journey.gearIds.includes('rain-gear')
    ? Math.ceil(choice.energy * EXPEDITION_CONFIG.weather.rainGearDamageRemainder)
    : choice.energy;
  const energy = Math.max(0, Math.min(EXPEDITION_CONFIG.energy.maximum, expedition.energy + energyEffect));
  const actualEnergyEffect = energy - expedition.energy;
  const hoursRemaining = expedition.hoursRemaining - choice.hours;
  const effects: EventEffect = {};
  if (actualEnergyEffect !== 0) effects.energy = actualEnergyEffect;
  if (choice.hours > 0) effects.hours = -choice.hours;
  const next = {
    ...expedition,
    energy,
    hoursRemaining,
    pendingWeather: null,
    choicesMade: [...expedition.choicesMade, choice.label],
    resourcesUsed: {
      ...expedition.resourcesUsed,
      energy: expedition.resourcesUsed.energy + Math.max(0, -actualEnergyEffect),
    },
    lastOutcome: { text: choice.text, effects },
  };
  const nextJourney = updateExpedition(journey, next);
  const noHeadlampNight = !journey.gearIds.includes('headlamp')
    && hoursRemaining <= EXPEDITION_CONFIG.daylight.totalHours - EXPEDITION_CONFIG.daylight.noHeadlampEndsAt;
  return energy === 0 || hoursRemaining === 0 || noHeadlampNight ? finishFieldDay(nextJourney, day) : { journey: nextJourney, day };
}

export function resolveFieldEncounter(
  journey: JourneyState,
  animal: GameAnimal,
  choiceId: EncounterChoiceId,
  day: number,
  reputation = 0,
): { transition: FieldTransition; outcome: EncounterOutcome } {
  const expedition = journey.expedition;
  if (!expedition || expedition.status !== 'active' || expedition.pendingEncounter?.id !== animal.id) {
    throw new RangeError('There is no matching animal encounter to resolve.');
  }
  const context: EncounterContext = {
    dayPart: currentDayPart(expedition.hoursRemaining),
    hoursRemaining: expedition.hoursRemaining,
    energy: expedition.energy,
    batteries: expedition.batteries,
    reputation,
    gearIds: journey.gearIds,
  };
  const outcome = resolveEncounterChoice(animal, choiceId, context, expedition.randomState);
  const energyCost = Math.max(0, -(outcome.effects.energy ?? 0));
  const batteryCost = Math.max(0, -(outcome.effects.batteries ?? 0));
  const next: FieldExpedition = {
    ...expedition,
    randomState: outcome.randomState,
    hoursRemaining: outcome.hoursRemaining,
    energy: outcome.energyRemaining,
    batteries: outcome.batteriesRemaining,
    pendingEncounter: null,
    choicesMade: [...expedition.choicesMade, EXPEDITION_CONFIG.encounter.choiceLabels[choiceId]],
    researchPointsGained: expedition.researchPointsGained + outcome.points,
    resourcesUsed: {
      ...expedition.resourcesUsed,
      energy: expedition.resourcesUsed.energy + energyCost,
      batteries: expedition.resourcesUsed.batteries + batteryCost,
    },
    lastOutcome: { text: outcome.text, effects: outcome.effects },
  };
  const nextJourney = updateExpedition(journey, next);
  const award = outcome.points > 0 ? { animal, points: outcome.points, method: EXPEDITION_CONFIG.encounter.choiceLabels[choiceId] } : null;
  const noHeadlampNight = !journey.gearIds.includes('headlamp')
    && next.hoursRemaining <= EXPEDITION_CONFIG.daylight.totalHours - EXPEDITION_CONFIG.daylight.noHeadlampEndsAt;
  const transition = next.energy === 0 || next.hoursRemaining === 0 || noHeadlampNight
    ? finishTransition(nextJourney, day, award)
    : { journey: nextJourney, day, award };
  return { transition, outcome };
}
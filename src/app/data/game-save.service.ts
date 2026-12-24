import { Injectable, signal } from '@angular/core';
import { ExpeditionTrail, FieldExpedition, FieldNote, JourneyState, ResearchLevel, ResearchPaper, TrailNode } from './game.models';
import { PUBLISHING_CONFIG } from './publishing-data';

export const SAVE_KEY = 'rexp.save.v1';
export const SAVE_SCHEMA_VERSION = 5;

export interface GameSave {
  schemaVersion: 5;
  instituteName: string;
  budget: number;
  reputation: number;
  day: number;
  documentedAnimalIds: number[];
  ownedGearIds: string[];
  journey: JourneyState | null;
  fieldNotes: Record<string, FieldNote>;
  papers: ResearchPaper[];
  grantsEarned: number;
}

export interface SaveStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export function createInitialSave(): GameSave {
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    instituteName: 'Vienna Field Institute',
    budget: 2400,
    reputation: 0,
    day: 1,
    documentedAnimalIds: [],
    ownedGearIds: [],
    journey: null,
    fieldNotes: {},
    papers: [],
    grantsEarned: 0,
  };
}

const isValidResource = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

const isLegacyJourneyState = (value: unknown): value is Omit<JourneyState, 'expedition'> & { expedition?: FieldExpedition | null } => {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const journey = value as Record<string, unknown>;
  return ['outbound', 'basecamp', 'returning', 'complete'].includes(String(journey['stage']))
    && typeof journey['destinationId'] === 'string'
    && Array.isArray(journey['legs'])
    && journey['legs'].every((leg) => typeof leg === 'object' && leg !== null
      && typeof (leg as Record<string, unknown>)['from'] === 'string'
      && typeof (leg as Record<string, unknown>)['to'] === 'string'
      && isValidResource((leg as Record<string, unknown>)['days'])
      && typeof (leg as Record<string, unknown>)['transportType'] === 'string')
    && typeof journey['currentLegIndex'] === 'number'
    && Number.isSafeInteger(journey['currentLegIndex'])
    && (journey['currentLegIndex'] as number) >= 0
    && (journey['currentLegIndex'] as number) < (journey['legs'] as unknown[]).length
    && (journey['pendingEventId'] === null || typeof journey['pendingEventId'] === 'string')
    && typeof journey['randomState'] === 'number'
    && Number.isSafeInteger(journey['randomState'])
    && isValidResource(journey['food'])
    && isValidResource(journey['energy'])
    && isValidResource(journey['batteries'])
    && Array.isArray(journey['gearIds'])
    && journey['gearIds'].every((id) => typeof id === 'string')
    && (journey['selectedEventEffect'] === null || typeof journey['selectedEventEffect'] === 'object');
};

const isTrailNode = (value: unknown): value is TrailNode => {
  if (typeof value !== 'object' || value === null) return false;
  const node = value as Record<string, unknown>;
  return typeof node['id'] === 'string'
    && typeof node['type'] === 'string'
    && typeof node['label'] === 'string'
    && typeof node['row'] === 'number'
    && Number.isSafeInteger(node['row'])
    && ['morning', 'midday', 'dusk', 'night'].includes(String(node['phase']))
    && Array.isArray(node['connectsTo'])
    && node['connectsTo'].every((id) => typeof id === 'string');
};

const isFieldExpedition = (value: unknown, allowMissingVisitedNodeIds = false): value is FieldExpedition => {
  if (typeof value !== 'object' || value === null) return false;
  const expedition = value as Record<string, unknown>;
  const trail = expedition['trail'];
  const resourcesUsed = expedition['resourcesUsed'];
  return ['active', 'summary'].includes(String(expedition['status']))
    && typeof expedition['seed'] === 'number' && Number.isSafeInteger(expedition['seed'])
    && typeof expedition['randomState'] === 'number' && Number.isSafeInteger(expedition['randomState'])
    && typeof expedition['dayStarted'] === 'number' && Number.isSafeInteger(expedition['dayStarted']) && expedition['dayStarted'] >= 1
    && typeof trail === 'object' && trail !== null
    && isTrailNode((trail as Record<string, unknown>)['startNode'])
    && Array.isArray((trail as Record<string, unknown>)['rows'])
    && ((trail as Record<string, unknown>)['rows'] as unknown[]).every((row) => Array.isArray(row) && row.every(isTrailNode))
    && isTrailNode((trail as Record<string, unknown>)['backToCamp'])
    && typeof expedition['currentNodeId'] === 'string'
    && typeof expedition['currentRow'] === 'number' && Number.isSafeInteger(expedition['currentRow'])
    && (allowMissingVisitedNodeIds || (Array.isArray(expedition['visitedNodeIds'])
      && expedition['visitedNodeIds'].every((id) => typeof id === 'string')))
    && isValidResource(expedition['hoursRemaining'])
    && isValidResource(expedition['energy'])
    && isValidResource(expedition['batteries'])
    && (expedition['pendingEncounter'] === null || (typeof expedition['pendingEncounter'] === 'object'
      && expedition['pendingEncounter'] !== null
      && typeof (expedition['pendingEncounter'] as Record<string, unknown>)['id'] === 'number'))
    && Array.isArray(expedition['seenAnimalIds'])
    && expedition['seenAnimalIds'].every((id) => typeof id === 'number' && Number.isSafeInteger(id) && id > 0)
    && typeof expedition['quietSpotBonus'] === 'boolean'
    && (expedition['pendingWeather'] === null || typeof expedition['pendingWeather'] === 'string')
    && Array.isArray(expedition['choicesMade']) && expedition['choicesMade'].every((item) => typeof item === 'string')
    && Array.isArray(expedition['animalsMet']) && expedition['animalsMet'].every((id) => typeof id === 'number' && Number.isSafeInteger(id) && id > 0)
    && isValidResource(expedition['researchPointsGained'])
    && typeof resourcesUsed === 'object' && resourcesUsed !== null
    && isValidResource((resourcesUsed as Record<string, unknown>)['food'])
    && isValidResource((resourcesUsed as Record<string, unknown>)['energy'])
    && isValidResource((resourcesUsed as Record<string, unknown>)['batteries'])
    && (expedition['lastOutcome'] === null || typeof expedition['lastOutcome'] === 'object')
    && (expedition['summary'] === null || typeof expedition['summary'] === 'object');
};

const isJourneyState = (value: unknown, allowMissingVisitedNodeIds = false): value is JourneyState => isLegacyJourneyState(value)
  && (value.expedition === null || isFieldExpedition(value.expedition, allowMissingVisitedNodeIds));

const isResearchLevel = (value: unknown): value is ResearchLevel =>
  PUBLISHING_CONFIG.levelOrder.includes(value as ResearchLevel);

const isLegacyFieldNote = (value: unknown, key: string): value is Record<string, unknown> => {
  if (typeof value !== 'object' || value === null) return false;
  const note = value as Record<string, unknown>;
  return Number.isSafeInteger(Number(key))
    && Number(key) > 0
    && note['animalId'] === Number(key)
    && isValidResource(note['points'])
    && isResearchLevel(note['level'])
    && typeof note['firstDayMet'] === 'number' && Number.isSafeInteger(note['firstDayMet']) && note['firstDayMet'] >= 1
    && typeof note['destinationId'] === 'string'
    && Array.isArray(note['methods']) && note['methods'].every((method) => typeof method === 'string')
    && note['status'] === 'unpublished';
};

const isFieldNote = (value: unknown, key: string): value is FieldNote => {
  if (typeof value !== 'object' || value === null) return false;
  const note = value as Record<string, unknown>;
  return Number.isSafeInteger(Number(key))
    && Number(key) > 0
    && note['animalId'] === Number(key)
    && isValidResource(note['points'])
    && isResearchLevel(note['level'])
    && typeof note['firstDayMet'] === 'number' && Number.isSafeInteger(note['firstDayMet']) && note['firstDayMet'] >= 1
    && typeof note['lastResearchedDay'] === 'number' && Number.isSafeInteger(note['lastResearchedDay'])
    && note['lastResearchedDay'] >= note['firstDayMet']
    && typeof note['destinationId'] === 'string'
    && Array.isArray(note['methods']) && note['methods'].every((method) => typeof method === 'string')
    && (note['publishedLevel'] === null || isResearchLevel(note['publishedLevel']));
};

const isResearchPaper = (value: unknown): value is ResearchPaper => {
  if (typeof value !== 'object' || value === null) return false;
  const paper = value as Record<string, unknown>;
  const animals = paper['animals'];
  return typeof paper['id'] === 'string'
    && paper['id'].length > 0
    && typeof paper['day'] === 'number' && Number.isSafeInteger(paper['day']) && paper['day'] >= 1
    && Array.isArray(animals)
    && animals.length >= PUBLISHING_CONFIG.paperSize.minimum
    && animals.length <= PUBLISHING_CONFIG.paperSize.maximum
    && animals.every((animal) => {
      if (typeof animal !== 'object' || animal === null) return false;
      const published = animal as Record<string, unknown>;
      const methods = published['methods'];
      return typeof published['animalId'] === 'number'
        && Number.isSafeInteger(published['animalId'])
        && (published['animalId'] as number) > 0
        && isResearchLevel(published['level'])
        && (published['destinationId'] === undefined || typeof published['destinationId'] === 'string')
        && (methods === undefined || (Array.isArray(methods) && methods.every((method) => typeof method === 'string')))
        && (published['points'] === undefined || isValidResource(published['points']))
        && (published['firstDayMet'] === undefined || (typeof published['firstDayMet'] === 'number'
          && Number.isSafeInteger(published['firstDayMet'])
          && published['firstDayMet'] >= 1));
    })
    && new Set(animals.map((animal) => (animal as Record<string, unknown>)['animalId'])).size === animals.length
    && isValidResource(paper['grant'])
    && Number.isSafeInteger(paper['grant'])
    && isValidResource(paper['reputation'])
    && Number.isSafeInteger(paper['reputation'])
    && (paper['acceptanceText'] === undefined || typeof paper['acceptanceText'] === 'string');
};

const isGameSave = (value: unknown, allowMissingVisitedNodeIds = false): value is GameSave => {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const save = value as Record<string, unknown>;
  return save['schemaVersion'] === (allowMissingVisitedNodeIds ? 4 : SAVE_SCHEMA_VERSION)
    && typeof save['instituteName'] === 'string'
    && typeof save['budget'] === 'number'
    && Number.isFinite(save['budget'])
    && save['budget'] >= 0
    && typeof save['reputation'] === 'number'
    && Number.isFinite(save['reputation'])
    && save['reputation'] >= 0
    && save['reputation'] <= 100
    && typeof save['day'] === 'number'
    && Number.isSafeInteger(save['day'])
    && save['day'] >= 1
    && Array.isArray(save['documentedAnimalIds'])
    && save['documentedAnimalIds'].every((id) => typeof id === 'number' && Number.isSafeInteger(id) && id > 0)
    && Array.isArray(save['ownedGearIds'])
    && save['ownedGearIds'].every((id) => typeof id === 'string')
    && (save['journey'] === null || isJourneyState(save['journey'], allowMissingVisitedNodeIds))
    && typeof save['fieldNotes'] === 'object'
    && save['fieldNotes'] !== null
    && Object.entries(save['fieldNotes'] as Record<string, unknown>).every(([key, note]) => isFieldNote(note, key))
    && Array.isArray(save['papers']) && save['papers'].every(isResearchPaper)
    && isValidResource(save['grantsEarned']) && Number.isSafeInteger(save['grantsEarned']);
};

const canonicalMethod = (method: string): string =>
  method === 'Gently yoink' || method === 'Yoink it' ? 'Handle with care' : method;

const trailPathToNode = (trail: ExpeditionTrail, destinationId: string): string[] => {
  const nodes = [trail.startNode, ...trail.rows.flat(), trail.backToCamp];
  const nodesById = new Map(nodes.map((node) => [node.id, node]));
  const findPath = (nodeId: string, visited: Set<string>): string[] | null => {
    if (nodeId === destinationId) return [nodeId];
    if (visited.has(nodeId)) return null;
    const node = nodesById.get(nodeId);
    if (!node) return null;
    const nextVisited = new Set(visited).add(nodeId);
    for (const nextId of node.connectsTo) {
      const path = findPath(nextId, nextVisited);
      if (path) return [nodeId, ...path];
    }
    return null;
  };
  return findPath(trail.startNode.id, new Set()) ?? [trail.startNode.id];
};

const upgradeJourney = (journey: JourneyState | null): JourneyState | null => {
  if (!journey?.expedition) return journey;
  const expedition = journey.expedition as FieldExpedition & { visitedNodeIds?: string[] };
  const summary = expedition.summary
    ? { ...expedition.summary, choicesMade: expedition.summary.choicesMade.map(canonicalMethod) }
    : null;
  return {
    ...journey,
    expedition: {
      ...expedition,
      visitedNodeIds: expedition.visitedNodeIds ?? trailPathToNode(expedition.trail, expedition.currentNodeId),
      choicesMade: expedition.choicesMade.map(canonicalMethod),
      summary,
    },
  };
};

const normalizeSavedMethodLabels = (save: GameSave): GameSave => {
  const legacyLabels = new Set(['Gently yoink', 'Yoink it']);
  const hasLegacyLabel = Object.values(save.fieldNotes).some((note) => note.methods.some((method) => legacyLabels.has(method)))
    || save.journey?.expedition?.choicesMade.some((choice) => legacyLabels.has(choice)) === true
    || save.journey?.expedition?.summary?.choicesMade.some((choice) => legacyLabels.has(choice)) === true;
  if (!hasLegacyLabel) return save;
  return {
    ...save,
    fieldNotes: Object.fromEntries(Object.entries(save.fieldNotes).map(([id, note]) => [id, {
      ...note,
      methods: note.methods.map(canonicalMethod),
    }])),
    journey: upgradeJourney(save.journey),
  };
};

const migrateLegacySave = (value: unknown): GameSave | null => {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  const save = value as Record<string, unknown>;
  const version = Number(save['schemaVersion']);
  if (version === 4) {
    if (!isGameSave(value, true)) return null;
    const previousSave = value as GameSave;
    return normalizeSavedMethodLabels({
      ...previousSave,
      schemaVersion: SAVE_SCHEMA_VERSION,
      journey: upgradeJourney(previousSave.journey),
    });
  }
  if (![1, 2, 3].includes(version)
    || typeof save['instituteName'] !== 'string'
    || !isValidResource(save['budget'])
    || typeof save['reputation'] !== 'number'
    || !Number.isFinite(save['reputation'])
    || save['reputation'] < 0
    || save['reputation'] > 100
    || typeof save['day'] !== 'number'
    || !Number.isSafeInteger(save['day'])
    || save['day'] < 1
    || !Array.isArray(save['documentedAnimalIds'])
    || !save['documentedAnimalIds'].every((id) => typeof id === 'number' && Number.isSafeInteger(id) && id > 0)
    || (version >= 2 && (!Array.isArray(save['ownedGearIds'])
      || !save['ownedGearIds'].every((id) => typeof id === 'string')
      || (save['journey'] !== null && !isLegacyJourneyState(save['journey']))))) {
    return null;
  }
  if (version === 3 && ((save['journey'] !== null && !isJourneyState(save['journey'], true))
    || typeof save['fieldNotes'] !== 'object'
    || save['fieldNotes'] === null
    || !Object.entries(save['fieldNotes'] as Record<string, unknown>).every(([key, note]) => isLegacyFieldNote(note, key)))) {
    return null;
  }
  const journey = version === 3
    ? upgradeJourney(save['journey'] as JourneyState | null)
    : version === 2 && save['journey'] !== null
      ? { ...save['journey'] as JourneyState, expedition: null }
      : null;
  const legacyNotes = version === 3 ? save['fieldNotes'] as Record<string, Record<string, unknown>> : {};
  const fieldNotes: Record<string, FieldNote> = Object.fromEntries(Object.entries(legacyNotes).map(([key, note]) => [key, {
    animalId: note['animalId'] as number,
    points: note['points'] as number,
    level: note['level'] as ResearchLevel,
    firstDayMet: note['firstDayMet'] as number,
    lastResearchedDay: note['firstDayMet'] as number,
    destinationId: note['destinationId'] as string,
    methods: (note['methods'] as string[]).map(canonicalMethod),
    publishedLevel: null,
  }]));
  return normalizeSavedMethodLabels({
    schemaVersion: SAVE_SCHEMA_VERSION,
    instituteName: save['instituteName'],
    budget: save['budget'],
    reputation: save['reputation'],
    day: save['day'],
    documentedAnimalIds: save['documentedAnimalIds'],
    ownedGearIds: version >= 2 ? save['ownedGearIds'] as string[] : [],
    journey,
    fieldNotes,
    papers: [],
    grantsEarned: 0,
  });
};

export function writeGameSave(storage: SaveStorage, save: GameSave): void {
  storage.setItem(SAVE_KEY, JSON.stringify(save));
}

export function resetGameSave(storage: SaveStorage): GameSave {
  const freshSave = createInitialSave();
  try {
    writeGameSave(storage, freshSave);
  } catch {
    return freshSave;
  }
  return freshSave;
}

export function peekGameSave(storage: SaveStorage): GameSave | null {
  try {
    const saved = storage.getItem(SAVE_KEY);
    if (saved === null) return null;
    const parsed: unknown = JSON.parse(saved);
    if (isGameSave(parsed)) return normalizeSavedMethodLabels(parsed);
    return migrateLegacySave(parsed);
  } catch {
    return null;
  }
}

export function readGameSave(storage: SaveStorage): GameSave {
  try {
    const saved = storage.getItem(SAVE_KEY);
    if (saved !== null) {
      const parsed: unknown = JSON.parse(saved);
      if (isGameSave(parsed)) {
        const normalized = normalizeSavedMethodLabels(parsed);
        if (normalized !== parsed) writeGameSave(storage, normalized);
        return normalized;
      }
      const migrated = migrateLegacySave(parsed);
      if (migrated) {
        writeGameSave(storage, migrated);
        return migrated;
      }
    }
  } catch {
    return resetGameSave(storage);
  }

  return resetGameSave(storage);
}

@Injectable({ providedIn: 'root' })
export class GameSaveService {
  private readonly storage: SaveStorage = globalThis.localStorage;
  private readonly saveState = signal(readGameSave(this.storage));
  readonly save = this.saveState.asReadonly();

  reset(): void {
    this.saveState.set(resetGameSave(this.storage));
  }

  update(updateSave: (save: GameSave) => GameSave): void {
    const updated = updateSave(this.saveState());
    writeGameSave(this.storage, updated);
    this.saveState.set(updated);
  }
}
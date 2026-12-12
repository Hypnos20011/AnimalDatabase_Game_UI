import { Injectable, signal } from '@angular/core';
import { FieldExpedition, FieldNote, JourneyState, TrailNode } from './game.models';

export const SAVE_KEY = 'rexp.save.v1';
export const SAVE_SCHEMA_VERSION = 3;

export interface GameSave {
  schemaVersion: 3;
  instituteName: string;
  budget: number;
  reputation: number;
  day: number;
  documentedAnimalIds: number[];
  ownedGearIds: string[];
  journey: JourneyState | null;
  fieldNotes: Record<string, FieldNote>;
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

const isFieldExpedition = (value: unknown): value is FieldExpedition => {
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

const isJourneyState = (value: unknown): value is JourneyState => isLegacyJourneyState(value)
  && (value.expedition === null || isFieldExpedition(value.expedition));

const isFieldNote = (value: unknown, key: string): value is FieldNote => {
  if (typeof value !== 'object' || value === null) return false;
  const note = value as Record<string, unknown>;
  return Number.isSafeInteger(Number(key))
    && Number(key) > 0
    && note['animalId'] === Number(key)
    && isValidResource(note['points'])
    && ['sighted', 'studied', 'fully documented'].includes(String(note['level']))
    && typeof note['firstDayMet'] === 'number' && Number.isSafeInteger(note['firstDayMet']) && note['firstDayMet'] >= 1
    && typeof note['destinationId'] === 'string'
    && Array.isArray(note['methods']) && note['methods'].every((method) => typeof method === 'string')
    && note['status'] === 'unpublished';
};

const isGameSave = (value: unknown): value is GameSave => {
  if (typeof value !== 'object' || value === null) {
    return false;
  }

  const save = value as Record<string, unknown>;
  return save['schemaVersion'] === SAVE_SCHEMA_VERSION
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
    && (save['journey'] === null || isJourneyState(save['journey']))
    && typeof save['fieldNotes'] === 'object'
    && save['fieldNotes'] !== null
    && Object.entries(save['fieldNotes'] as Record<string, unknown>).every(([key, note]) => isFieldNote(note, key));
};

const migrateLegacySave = (value: unknown): GameSave | null => {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  const save = value as Record<string, unknown>;
  if (![1, 2].includes(Number(save['schemaVersion']))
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
    || (save['schemaVersion'] === 2 && (!Array.isArray(save['ownedGearIds'])
      || !save['ownedGearIds'].every((id) => typeof id === 'string')
      || (save['journey'] !== null && !isLegacyJourneyState(save['journey']))))) {
    return null;
  }
  const journey = save['schemaVersion'] === 2 && save['journey'] !== null
    ? { ...save['journey'] as JourneyState, expedition: null }
    : null;
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    instituteName: save['instituteName'],
    budget: save['budget'],
    reputation: save['reputation'],
    day: save['day'],
    documentedAnimalIds: save['documentedAnimalIds'],
    ownedGearIds: save['schemaVersion'] === 2 ? save['ownedGearIds'] as string[] : [],
    journey,
    fieldNotes: {},
  };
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

export function readGameSave(storage: SaveStorage): GameSave {
  try {
    const saved = storage.getItem(SAVE_KEY);
    if (saved !== null) {
      const parsed: unknown = JSON.parse(saved);
      if (isGameSave(parsed)) {
        return parsed;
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
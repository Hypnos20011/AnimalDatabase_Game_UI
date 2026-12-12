import { Injectable, signal } from '@angular/core';
import { JourneyState } from './game.models';

export const SAVE_KEY = 'rexp.save.v1';
export const SAVE_SCHEMA_VERSION = 2;

export interface GameSave {
  schemaVersion: 2;
  instituteName: string;
  budget: number;
  reputation: number;
  day: number;
  documentedAnimalIds: number[];
  ownedGearIds: string[];
  journey: JourneyState | null;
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
  };
}

const isValidResource = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0;

const isJourneyState = (value: unknown): value is JourneyState => {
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
    && (save['journey'] === null || isJourneyState(save['journey']));
};

const migrateLegacySave = (value: unknown): GameSave | null => {
  if (typeof value !== 'object' || value === null) {
    return null;
  }
  const save = value as Record<string, unknown>;
  if (save['schemaVersion'] !== 1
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
    || !save['documentedAnimalIds'].every((id) => typeof id === 'number' && Number.isSafeInteger(id) && id > 0)) {
    return null;
  }
  return {
    schemaVersion: SAVE_SCHEMA_VERSION,
    instituteName: save['instituteName'],
    budget: save['budget'],
    reputation: save['reputation'],
    day: save['day'],
    documentedAnimalIds: save['documentedAnimalIds'],
    ownedGearIds: [],
    journey: null,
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
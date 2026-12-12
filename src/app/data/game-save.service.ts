import { Injectable, signal } from '@angular/core';

export const SAVE_KEY = 'rexp.save.v1';
export const SAVE_SCHEMA_VERSION = 1;

export interface GameSave {
  schemaVersion: 1;
  instituteName: string;
  budget: number;
  reputation: number;
  day: number;
  documentedAnimalIds: number[];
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
    reputation: 68,
    day: 1,
    documentedAnimalIds: [],
  };
}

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
    && save['documentedAnimalIds'].every((id) => typeof id === 'number' && Number.isSafeInteger(id) && id > 0);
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
}
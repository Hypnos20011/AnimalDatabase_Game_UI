import { describe, expect, it } from 'vitest';
import {
  createInitialSave,
  readGameSave,
  resetGameSave,
  SAVE_KEY,
  SaveStorage,
  writeGameSave,
} from './game-save.service';

class MemorySaveStorage implements SaveStorage {
  value: string | null = null;

  getItem(key: string): string | null {
    return key === SAVE_KEY ? this.value : null;
  }

  setItem(key: string, value: string): void {
    if (key === SAVE_KEY) {
      this.value = value;
    }
  }
}

describe('game save persistence', () => {
  it('creates and stores a fresh save when no save exists', () => {
    const storage = new MemorySaveStorage();

    expect(readGameSave(storage)).toEqual(createInitialSave());
    expect(JSON.parse(storage.value ?? 'null')).toEqual(createInitialSave());
  });

  it('loads a valid save from the versioned key', () => {
    const storage = new MemorySaveStorage();
    const saved = { ...createInitialSave(), budget: 1875, day: 4, documentedAnimalIds: [17, 24] };
    writeGameSave(storage, saved);

    expect(readGameSave(storage)).toEqual(saved);
  });

  it('writes a clean initial save when the player resets', () => {
    const storage = new MemorySaveStorage();
    writeGameSave(storage, { ...createInitialSave(), budget: 0, day: 8 });

    expect(resetGameSave(storage)).toEqual(createInitialSave());
    expect(JSON.parse(storage.value ?? 'null')).toEqual(createInitialSave());
  });

  it('resets and replaces a corrupt save instead of throwing', () => {
    const storage = new MemorySaveStorage();
    storage.value = '{not valid json';

    expect(readGameSave(storage)).toEqual(createInitialSave());
    expect(JSON.parse(storage.value ?? 'null')).toEqual(createInitialSave());
  });

  it('resets saves with an unsupported schema version', () => {
    const storage = new MemorySaveStorage();
    storage.value = JSON.stringify({ ...createInitialSave(), schemaVersion: 2 });

    expect(readGameSave(storage)).toEqual(createInitialSave());
  });
});
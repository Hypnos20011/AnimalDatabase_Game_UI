import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createInitialSave, SAVE_KEY, SAVE_SCHEMA_VERSION, SaveStorage } from './game-save.service';
import { createOutboundJourney } from './trip-system';
import { DESTINATIONS } from './game-data';
import { defaultUiPrefs, isFreshGame, loadUiPrefs, saveShowsProgress, UI_PREFS_KEY, UiPrefs, UiPrefsService } from './ui-prefs.service';
import { TripLog } from './trip-log';

class MemoryStorage implements SaveStorage {
  private readonly values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }
}

const progressSave = () => ({
  ...createInitialSave(),
  day: 4,
  fieldNotes: {},
});

describe('ui preferences', () => {
  it('keeps the save key and schema version unchanged', () => {
    expect(SAVE_KEY).toBe('rexp.save.v1');
    expect(SAVE_SCHEMA_VERSION).toBe(5);
    expect(UI_PREFS_KEY).toBe('rexp.ui.v1');
  });

  it('defaults onboarding to false when no save exists', () => {
    expect(loadUiPrefs(new MemoryStorage())).toEqual(defaultUiPrefs(null));
    expect(defaultUiPrefs(null).onboardingDone).toBe(false);
  });

  it('defaults onboarding to true when an existing save already shows progress', () => {
    const storage = new MemoryStorage();
    const save = { ...createInitialSave(), ownedGearIds: ['binoculars'] };
    storage.setItem(SAVE_KEY, JSON.stringify(save));

    expect(saveShowsProgress(save)).toBe(true);
    expect(loadUiPrefs(storage).onboardingDone).toBe(true);
    expect(loadUiPrefs(storage).hintsCompact).toBe(false);
    expect(loadUiPrefs(storage).firstFieldDayDone).toBe(false);
    expect(loadUiPrefs(storage).tripLog).toBeNull();
  });

  it('treats a stored initial save as a fresh game', () => {
    const storage = new MemoryStorage();
    storage.setItem(SAVE_KEY, JSON.stringify(createInitialSave()));

    expect(isFreshGame(createInitialSave())).toBe(true);
    expect(loadUiPrefs(storage).onboardingDone).toBe(false);
  });

  it('falls back to defaults when the preference JSON cannot be read', () => {
    const storage = new MemoryStorage();
    storage.setItem(UI_PREFS_KEY, '{not json');

    expect(loadUiPrefs(storage)).toEqual(defaultUiPrefs(null));
  });

  it('falls back to defaults when the preference record is an array', () => {
    const storage = new MemoryStorage();
    storage.setItem(UI_PREFS_KEY, JSON.stringify([{ onboardingDone: true, hintsCompact: true }]));

    expect(loadUiPrefs(storage)).toEqual(defaultUiPrefs(null));
  });

  it('does not treat a corrupt save as progress when choosing onboarding defaults', () => {
    const storage = new MemoryStorage();
    storage.setItem(SAVE_KEY, '{not valid json');

    expect(loadUiPrefs(storage).onboardingDone).toBe(false);
    expect(storage.getItem(SAVE_KEY)).toBe('{not valid json');
  });

  it('treats a migrated legacy save as progress without rewriting storage', () => {
    const storage = new MemoryStorage();
    const legacy = {
      schemaVersion: 1,
      instituteName: 'Vienna Field Institute',
      budget: 1730,
      reputation: 68,
      day: 9,
      documentedAnimalIds: [17],
    };
    storage.setItem(SAVE_KEY, JSON.stringify(legacy));

    expect(loadUiPrefs(storage).onboardingDone).toBe(true);
    expect(JSON.parse(storage.getItem(SAVE_KEY) ?? 'null')).toEqual(legacy);
  });

  it('drops a trip log whose destination or start day is invalid', () => {
    const storage = new MemoryStorage();
    const tripLog = {
      destinationId: 'scottish-highlands',
      startDay: 1,
      budgetAtDeparture: 2400,
      animalIds: [35],
      shown: false,
    };
    storage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: true,
      hintsCompact: false,
      firstFieldDayDone: true,
      tripLog: { ...tripLog, destinationId: '' },
    }));
    expect(loadUiPrefs(storage).tripLog).toBeNull();

    storage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: true,
      hintsCompact: false,
      firstFieldDayDone: true,
      tripLog: { ...tripLog, startDay: 0 },
    }));
    expect(loadUiPrefs(storage).tripLog).toBeNull();
  });

  it('keeps valid fields when the preference record is only partly valid', () => {
    const storage = new MemoryStorage();
    storage.setItem(SAVE_KEY, JSON.stringify(progressSave()));
    storage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: 'yes',
      hintsCompact: true,
      firstFieldDayDone: false,
      tripLog: { destinationId: 4 },
    }));

    expect(loadUiPrefs(storage)).toEqual({
      onboardingDone: true,
      hintsCompact: true,
      firstFieldDayDone: false,
      tripLog: null,
    });
  });

  it('counts a trip, notes, papers, gear, or a later day as progress', () => {
    const destination = DESTINATIONS[0];
    expect(saveShowsProgress({ ...createInitialSave(), journey: createOutboundJourney(destination, [], 1, 0, 1) })).toBe(true);
    expect(saveShowsProgress({ ...createInitialSave(), papers: [{ id: 'paper', day: 2, animals: [{ animalId: 1, level: 'sighted' }], grant: 1, reputation: 1 }] })).toBe(true);
    expect(saveShowsProgress({ ...createInitialSave(), day: 2 })).toBe(true);
    expect(saveShowsProgress({ ...createInitialSave(), budget: 10 })).toBe(false);
    expect(saveShowsProgress({
      ...createInitialSave(),
      fieldNotes: {
        '33': {
          animalId: 33,
          points: 1,
          level: 'sighted',
          firstDayMet: 1,
          lastResearchedDay: 1,
          destinationId: 'amazon',
          methods: ['Wait and observe'],
          publishedLevel: null,
        },
      },
    })).toBe(true);
  });

  it('loads a valid trip log and drops one whose animal ids are invalid', () => {
    const storage = new MemoryStorage();
    const tripLog = {
      destinationId: 'scottish-highlands',
      startDay: 1,
      budgetAtDeparture: 2400,
      animalIds: [35],
      shown: false,
    };
    storage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: true,
      hintsCompact: false,
      firstFieldDayDone: true,
      tripLog,
    }));

    expect(loadUiPrefs(storage).tripLog).toEqual(tripLog);

    const emptyAnimals = { ...tripLog, animalIds: [] };
    storage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: true,
      hintsCompact: false,
      firstFieldDayDone: true,
      tripLog: emptyAnimals,
    }));
    expect(loadUiPrefs(storage).tripLog).toEqual(emptyAnimals);

    storage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: true,
      hintsCompact: false,
      firstFieldDayDone: true,
      tripLog: { ...tripLog, animalIds: [0] },
    }));
    expect(loadUiPrefs(storage).tripLog).toBeNull();

    storage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: true,
      hintsCompact: false,
      firstFieldDayDone: true,
      tripLog: { ...tripLog, budgetAtDeparture: -1 },
    }));
    expect(loadUiPrefs(storage).tripLog).toBeNull();

    storage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: true,
      hintsCompact: false,
      firstFieldDayDone: true,
      tripLog: { ...tripLog, shown: 'no' },
    }));
    expect(loadUiPrefs(storage).tripLog).toBeNull();

    storage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: true,
      hintsCompact: false,
      firstFieldDayDone: true,
      tripLog: { ...tripLog, animalIds: [-1] },
    }));
    expect(loadUiPrefs(storage).tripLog).toBeNull();

    const unknownDeparture = { ...tripLog, startDay: null, budgetAtDeparture: null };
    storage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: true,
      hintsCompact: false,
      firstFieldDayDone: true,
      tripLog: unknownDeparture,
    }));
    expect(loadUiPrefs(storage).tripLog).toEqual(unknownDeparture);

    storage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: true,
      hintsCompact: false,
      firstFieldDayDone: true,
      tripLog: { ...tripLog, startDay: 1.5 },
    }));
    expect(loadUiPrefs(storage).tripLog).toBeNull();

    storage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: true,
      hintsCompact: false,
      firstFieldDayDone: true,
      tripLog: { ...tripLog, animalIds: [1.5] },
    }));
    expect(loadUiPrefs(storage).tripLog).toBeNull();

    const { shown: _shown, ...tripLogWithoutShown } = tripLog;
    storage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: true,
      hintsCompact: false,
      firstFieldDayDone: true,
      tripLog: tripLogWithoutShown,
    }));
    expect(loadUiPrefs(storage).tripLog).toBeNull();

    const { animalIds: _animalIds, ...tripLogWithoutAnimals } = tripLog;
    storage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: true,
      hintsCompact: false,
      firstFieldDayDone: true,
      tripLog: tripLogWithoutAnimals,
    }));
    expect(loadUiPrefs(storage).tripLog).toBeNull();

    const { destinationId: _destinationId, ...tripLogWithoutDestination } = tripLog;
    storage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: true,
      hintsCompact: false,
      firstFieldDayDone: true,
      tripLog: tripLogWithoutDestination,
    }));
    expect(loadUiPrefs(storage).tripLog).toBeNull();

    const { startDay: _startDay, ...tripLogWithoutStartDay } = tripLog;
    storage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: true,
      hintsCompact: false,
      firstFieldDayDone: true,
      tripLog: tripLogWithoutStartDay,
    }));
    expect(loadUiPrefs(storage).tripLog).toBeNull();

    const { budgetAtDeparture: _budgetAtDeparture, ...tripLogWithoutBudget } = tripLog;
    storage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: true,
      hintsCompact: false,
      firstFieldDayDone: true,
      tripLog: tripLogWithoutBudget,
    }));
    expect(loadUiPrefs(storage).tripLog).toBeNull();

    storage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: true,
      hintsCompact: false,
      firstFieldDayDone: true,
      tripLog: { ...tripLog, budgetAtDeparture: '2400' },
    }));
    expect(loadUiPrefs(storage).tripLog).toBeNull();

    storage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: true,
      hintsCompact: false,
      firstFieldDayDone: true,
      tripLog: { ...tripLog, startDay: '1' },
    }));
    expect(loadUiPrefs(storage).tripLog).toBeNull();

    storage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: true,
      hintsCompact: false,
      firstFieldDayDone: true,
      tripLog: { ...tripLog, animalIds: '35' },
    }));
    expect(loadUiPrefs(storage).tripLog).toBeNull();

    storage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: true,
      hintsCompact: false,
      firstFieldDayDone: true,
      tripLog: [],
    }));
    expect(loadUiPrefs(storage).tripLog).toBeNull();

    storage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: true,
      hintsCompact: false,
      firstFieldDayDone: true,
      tripLog: { ...tripLog, startDay: Number.MAX_SAFE_INTEGER + 1 },
    }));
    expect(loadUiPrefs(storage).tripLog).toBeNull();

    storage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: true,
      hintsCompact: false,
      firstFieldDayDone: true,
      tripLog: { ...tripLog, animalIds: [Number.MAX_SAFE_INTEGER + 1] },
    }));
    expect(loadUiPrefs(storage).tripLog).toBeNull();
  });

  it('falls back to default hint and first-field-day flags when those values are not booleans', () => {
    const storage = new MemoryStorage();
    storage.setItem(SAVE_KEY, JSON.stringify(progressSave()));
    storage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: true,
      hintsCompact: 'yes',
      firstFieldDayDone: 1,
      tripLog: null,
    }));

    expect(loadUiPrefs(storage)).toEqual({
      onboardingDone: true,
      hintsCompact: false,
      firstFieldDayDone: false,
      tripLog: null,
    });
  });

  it('falls back to the default onboarding flag when that value is not a boolean', () => {
    const storage = new MemoryStorage();
    storage.setItem(SAVE_KEY, JSON.stringify(createInitialSave()));
    storage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: 1,
      hintsCompact: false,
      firstFieldDayDone: true,
      tripLog: null,
    }));

    expect(loadUiPrefs(storage)).toEqual({
      onboardingDone: false,
      hintsCompact: false,
      firstFieldDayDone: true,
      tripLog: null,
    });
  });

  it('leaves onboarding in place when only the trip log is cleared', () => {
    const prefs: UiPrefs = {
      onboardingDone: true,
      hintsCompact: true,
      firstFieldDayDone: true,
      tripLog: { destinationId: 'scottish-highlands', startDay: 1, budgetAtDeparture: 2400, animalIds: [35], shown: false },
    };
    const cleared: UiPrefs = { ...prefs, tripLog: null };

    expect(cleared.onboardingDone).toBe(true);
    expect(cleared.hintsCompact).toBe(true);
    expect(cleared.firstFieldDayDone).toBe(true);
  });
});

describe('ui preference service', () => {
  beforeEach(() => {
    localStorage.removeItem(UI_PREFS_KEY);
    TestBed.configureTestingModule({});
  });

  afterEach(() => {
    localStorage.removeItem(UI_PREFS_KEY);
  });

  it('records newly observed animals once and ignores a trip that was already shown', () => {
    const prefs = TestBed.inject(UiPrefsService);
    const tripLog: TripLog = {
      destinationId: 'scottish-highlands',
      startDay: 1,
      budgetAtDeparture: 2400,
      animalIds: [35],
      shown: false,
    };
    prefs.beginTrip(tripLog);
    prefs.recordObservedAnimals([35, 36, 36]);
    expect(prefs.prefs().tripLog?.animalIds).toEqual([35, 36]);

    prefs.markTripShown();
    prefs.recordObservedAnimals([37]);
    expect(prefs.prefs().tripLog).toEqual({ ...tripLog, animalIds: [35, 36], shown: true });
  });

  it('persists onboarding, hint, first-field-day, and trip-log changes', () => {
    const prefs = TestBed.inject(UiPrefsService);
    const tripLog: TripLog = {
      destinationId: 'scottish-highlands',
      startDay: 1,
      budgetAtDeparture: 2400,
      animalIds: [],
      shown: false,
    };

    prefs.setOnboardingDone(true);
    prefs.setHintsCompact(true);
    prefs.markFirstFieldDayDone();
    prefs.beginTrip(tripLog);
    expect(JSON.parse(localStorage.getItem(UI_PREFS_KEY) ?? 'null')).toEqual({
      onboardingDone: true,
      hintsCompact: true,
      firstFieldDayDone: true,
      tripLog,
    });

    prefs.clearTripLog();
    expect(JSON.parse(localStorage.getItem(UI_PREFS_KEY) ?? 'null')).toEqual({
      onboardingDone: true,
      hintsCompact: true,
      firstFieldDayDone: true,
      tripLog: null,
    });
  });

  it('ignores observed animals when no trip is open or no ids are given', () => {
    const prefs = TestBed.inject(UiPrefsService);
    prefs.recordObservedAnimals([35]);
    expect(prefs.prefs().tripLog).toBeNull();

    const tripLog: TripLog = {
      destinationId: 'scottish-highlands',
      startDay: 1,
      budgetAtDeparture: 2400,
      animalIds: [],
      shown: false,
    };
    prefs.beginTrip(tripLog);
    prefs.recordObservedAnimals([]);
    expect(prefs.prefs().tripLog).toEqual(tripLog);
  });

  it('keeps preference changes in memory when storage cannot be written', () => {
    const prefs = TestBed.inject(UiPrefsService);
    const originalSetItem = localStorage.setItem.bind(localStorage);
    localStorage.setItem = () => {
      throw new Error('quota');
    };

    try {
      prefs.setHintsCompact(true);
      prefs.markFirstFieldDayDone();
      expect(prefs.prefs().hintsCompact).toBe(true);
      expect(prefs.prefs().firstFieldDayDone).toBe(true);
    } finally {
      localStorage.setItem = originalSetItem;
    }
  });
});


import { Injectable, signal } from '@angular/core';
import { GameSave, peekGameSave, SaveStorage } from './game-save.service';
import { TripLog } from './trip-log';

export const UI_PREFS_KEY = 'rexp.ui.v1';

export interface UiPrefs {
  onboardingDone: boolean;
  hintsCompact: boolean;
  firstFieldDayDone: boolean;
  tripLog: TripLog | null;
}

export type UiPrefsStorage = SaveStorage;

export function saveShowsProgress(save: GameSave): boolean {
  return save.journey !== null
    || Object.keys(save.fieldNotes).length > 0
    || save.papers.length > 0
    || save.ownedGearIds.length > 0
    || save.day > 1;
}

export function isFreshGame(save: GameSave): boolean {
  return !saveShowsProgress(save);
}

export function defaultUiPrefs(existingSave: GameSave | null): UiPrefs {
  return {
    onboardingDone: existingSave !== null && saveShowsProgress(existingSave),
    hintsCompact: false,
    firstFieldDayDone: false,
    tripLog: null,
  };
}

function isAnimalIdList(value: unknown): value is number[] {
  return Array.isArray(value) && value.every((id) => typeof id === 'number' && Number.isSafeInteger(id) && id > 0);
}

function isTripLog(value: unknown): value is TripLog {
  if (typeof value !== 'object' || value === null) return false;
  const log = value as Record<string, unknown>;
  const startDay = log['startDay'];
  const budget = log['budgetAtDeparture'];
  return typeof log['destinationId'] === 'string'
    && log['destinationId'].length > 0
    && (startDay === null || (typeof startDay === 'number' && Number.isSafeInteger(startDay) && startDay >= 1))
    && (budget === null || (typeof budget === 'number' && Number.isFinite(budget) && budget >= 0))
    && isAnimalIdList(log['animalIds'])
    && typeof log['shown'] === 'boolean';
}

export function loadUiPrefs(storage: UiPrefsStorage): UiPrefs {
  const defaults = defaultUiPrefs(peekGameSave(storage));
  try {
    const raw = storage.getItem(UI_PREFS_KEY);
    if (raw === null) return defaults;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return defaults;
    const record = parsed as Record<string, unknown>;
    return {
      onboardingDone: typeof record['onboardingDone'] === 'boolean' ? record['onboardingDone'] : defaults.onboardingDone,
      hintsCompact: typeof record['hintsCompact'] === 'boolean' ? record['hintsCompact'] : defaults.hintsCompact,
      firstFieldDayDone: typeof record['firstFieldDayDone'] === 'boolean' ? record['firstFieldDayDone'] : defaults.firstFieldDayDone,
      tripLog: isTripLog(record['tripLog']) ? record['tripLog'] : null,
    };
  } catch {
    return defaults;
  }
}

@Injectable({ providedIn: 'root' })
export class UiPrefsService {
  private readonly storage: UiPrefsStorage = globalThis.localStorage;
  private readonly prefsState = signal(loadUiPrefs(this.storage));
  readonly prefs = this.prefsState.asReadonly();

  setOnboardingDone(onboardingDone: boolean): void {
    this.write({ ...this.prefsState(), onboardingDone });
  }

  setHintsCompact(hintsCompact: boolean): void {
    this.write({ ...this.prefsState(), hintsCompact });
  }

  markFirstFieldDayDone(): void {
    if (this.prefsState().firstFieldDayDone) return;
    this.write({ ...this.prefsState(), firstFieldDayDone: true });
  }

  beginTrip(tripLog: TripLog): void {
    this.write({ ...this.prefsState(), tripLog });
  }

  recordObservedAnimals(ids: readonly number[]): void {
    const log = this.prefsState().tripLog;
    if (!log || log.shown || ids.length === 0) return;
    const animalIds = [...new Set([...log.animalIds, ...ids])];
    if (animalIds.length === log.animalIds.length) return;
    this.write({ ...this.prefsState(), tripLog: { ...log, animalIds } });
  }

  markTripShown(): void {
    const log = this.prefsState().tripLog;
    if (!log || log.shown) return;
    this.write({ ...this.prefsState(), tripLog: { ...log, shown: true } });
  }

  clearTripLog(): void {
    if (this.prefsState().tripLog === null) return;
    this.write({ ...this.prefsState(), tripLog: null });
  }

  private write(prefs: UiPrefs): void {
    this.prefsState.set(prefs);
    try {
      this.storage.setItem(UI_PREFS_KEY, JSON.stringify(prefs));
    } catch {
      return;
    }
  }
}

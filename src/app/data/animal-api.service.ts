import { HttpClient } from '@angular/common/http';
import { Injectable, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { GameAnimal } from './game.models';
import { normalizeGameAnimal } from './game-data';

const SESSION_CACHE_KEY = 'rexp.animals.session.v2';
const LEGACY_SESSION_CACHE_KEY = 'rexp.animals.session.v1';

@Injectable({ providedIn: 'root' })
export class AnimalApiService {
  private readonly http: HttpClient;
  private request: Promise<void> | null = null;

  private readonly animalsState = signal<GameAnimal[]>([]);
  private readonly loadingState = signal(true);
  private readonly failedState = signal(false);

  readonly animals = this.animalsState.asReadonly();
  readonly loading = this.loadingState.asReadonly();
  readonly failed = this.failedState.asReadonly();

  constructor(http: HttpClient) {
    this.http = http;
  }

  loadAnimalsOnce(): Promise<void> {
    if (this.request) {
      return this.request;
    }

    const cached = this.readSessionCache();
    if (cached !== null) {
      this.animalsState.set(cached);
      this.loadingState.set(false);
      this.request = Promise.resolve();
      return this.request;
    }

    this.request = firstValueFrom(this.http.get<unknown>('/api/animals'))
      .then((response) => {
        const animals = Array.isArray(response)
          ? response.map(normalizeGameAnimal).filter((animal): animal is GameAnimal => animal !== null)
          : [];
        this.animalsState.set(animals);
        try {
          sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify(animals));
        } catch {
          this.failedState.set(true);
        }
      })
      .catch(() => {
        this.failedState.set(true);
      })
      .finally(() => {
        this.loadingState.set(false);
      });

    return this.request;
  }

  loadAnimalDetails(id: number): Promise<GameAnimal | null> {
    this.validateId(id);
    return firstValueFrom(this.http.get<unknown>(`/api/animals/${id}`)).then(normalizeGameAnimal);
  }

  loadAnimalImages(id: number): Promise<unknown> {
    this.validateId(id);
    return firstValueFrom(this.http.get<unknown>(`/api/animals/${id}/images`));
  }

  private readSessionCache(): GameAnimal[] | null {
    try {
      sessionStorage.removeItem(LEGACY_SESSION_CACHE_KEY);
      const cached = sessionStorage.getItem(SESSION_CACHE_KEY);
      if (cached === null) {
        return null;
      }

      const parsed: unknown = JSON.parse(cached);
      if (!Array.isArray(parsed) || parsed.some((record) => !hasStoredActivityFlag(record))) {
        sessionStorage.removeItem(SESSION_CACHE_KEY);
        return null;
      }

      return parsed.map(normalizeGameAnimal).filter((animal): animal is GameAnimal => animal !== null);
    } catch {
      return null;
    }
  }

  private validateId(id: number): void {
    if (!Number.isSafeInteger(id) || id < 1) {
      throw new RangeError('Animal ID must be a positive integer.');
    }
  }
}

function hasStoredActivityFlag(record: unknown): boolean {
  return typeof record === 'object' && record !== null && 'activityPatternKnown' in record;
}
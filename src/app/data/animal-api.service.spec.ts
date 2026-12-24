import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { AnimalApiService } from './animal-api.service';

const SESSION_CACHE_KEY = 'rexp.animals.session.v2';
const LEGACY_SESSION_CACHE_KEY = 'rexp.animals.session.v1';

const petrel = {
  id: 33,
  commonName: 'Bonin petrel',
  scientificName: 'Pterodroma hypoleuca',
  habitatTypes: ['ocean'],
};

const cachedPetrel = {
  ...petrel,
  activityPattern: 'Cathemeral',
  activityPatternKnown: null,
};

describe('animal API loading', () => {
  beforeEach(() => {
    sessionStorage.removeItem(SESSION_CACHE_KEY);
    sessionStorage.removeItem(LEGACY_SESSION_CACHE_KEY);
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
  });

  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
    sessionStorage.removeItem(SESSION_CACHE_KEY);
    sessionStorage.removeItem(LEGACY_SESSION_CACHE_KEY);
  });

  it('loads animals once, drops invalid records, and reuses the in-flight request', async () => {
    const api = TestBed.inject(AnimalApiService);
    const http = TestBed.inject(HttpTestingController);

    const first = api.loadAnimalsOnce();
    const second = api.loadAnimalsOnce();
    expect(second).toBe(first);
    http.expectOne('/api/animals').flush([petrel, { commonName: 'Missing id' }, { id: 34, commonName: 'Blue whale' }]);
    await first;

    expect(api.loading()).toBe(false);
    expect(api.failed()).toBe(false);
    expect(api.animals().map((animal) => animal.id)).toEqual([33, 34]);
    expect(JSON.parse(sessionStorage.getItem(SESSION_CACHE_KEY) ?? 'null')).toHaveLength(2);
  });

  it('reads a valid session cache without calling the network', async () => {
    sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify([cachedPetrel]));
    const api = TestBed.inject(AnimalApiService);

    await api.loadAnimalsOnce();

    expect(api.animals()).toMatchObject([{ id: 33, commonName: 'Bonin petrel', activityPatternKnown: null }]);
    expect(api.loading()).toBe(false);
    expect(api.failed()).toBe(false);
  });

  it('keeps a missing activity pattern unknown after the session cache is read again', async () => {
    const api = TestBed.inject(AnimalApiService);
    const http = TestBed.inject(HttpTestingController);
    const loading = api.loadAnimalsOnce();
    http.expectOne('/api/animals').flush([{ id: 33, commonName: 'Bonin petrel' }]);
    await loading;

    expect(api.animals()[0]?.activityPattern).toBe('Cathemeral');
    expect(api.animals()[0]?.activityPatternKnown).toBeNull();

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const cachedApi = TestBed.inject(AnimalApiService);
    await cachedApi.loadAnimalsOnce();
    TestBed.inject(HttpTestingController).expectNone('/api/animals');

    expect(cachedApi.animals()[0]?.activityPattern).toBe('Cathemeral');
    expect(cachedApi.animals()[0]?.activityPatternKnown).toBeNull();
  });

  it('reloads the animal list when a current session cache is missing the activity known flag', async () => {
    sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify([{
      id: 33,
      commonName: 'Poison dart frog',
      activityPattern: 'Cathemeral',
    }]));
    const api = TestBed.inject(AnimalApiService);
    const http = TestBed.inject(HttpTestingController);

    const loading = api.loadAnimalsOnce();
    expect(sessionStorage.getItem(SESSION_CACHE_KEY)).toBeNull();
    http.expectOne('/api/animals').flush([{ id: 33, commonName: 'Poison dart frog' }]);
    await loading;

    expect(api.animals()[0]?.activityPatternKnown).toBeNull();
    expect(JSON.parse(sessionStorage.getItem(SESSION_CACHE_KEY) ?? 'null')[0]?.activityPatternKnown).toBeNull();
  });

  it('reloads the animal list when a master session cache stored a defaulted activity without a known flag', async () => {
    sessionStorage.setItem(LEGACY_SESSION_CACHE_KEY, JSON.stringify([{
      id: 33,
      commonName: 'Poison dart frog',
      activityPattern: 'Cathemeral',
    }]));
    const api = TestBed.inject(AnimalApiService);
    const http = TestBed.inject(HttpTestingController);

    const loading = api.loadAnimalsOnce();
    expect(sessionStorage.getItem(LEGACY_SESSION_CACHE_KEY)).toBeNull();
    http.expectOne('/api/animals').flush([{ id: 33, commonName: 'Poison dart frog' }]);
    await loading;

    expect(api.animals()[0]?.activityPattern).toBe('Cathemeral');
    expect(api.animals()[0]?.activityPatternKnown).toBeNull();
    expect(JSON.parse(sessionStorage.getItem(SESSION_CACHE_KEY) ?? 'null')[0]?.activityPatternKnown).toBeNull();
  });

  it('discards a non-array session cache and falls back to the network', async () => {
    sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify({ id: 33 }));
    const api = TestBed.inject(AnimalApiService);
    const http = TestBed.inject(HttpTestingController);

    const loading = api.loadAnimalsOnce();
    expect(sessionStorage.getItem(SESSION_CACHE_KEY)).toBeNull();
    http.expectOne('/api/animals').flush([petrel]);
    await loading;

    expect(api.animals().map((animal) => animal.id)).toEqual([33]);
  });

  it('marks the catalogue unavailable when the animal list request fails', async () => {
    const api = TestBed.inject(AnimalApiService);
    const http = TestBed.inject(HttpTestingController);

    const loading = api.loadAnimalsOnce();
    http.expectOne('/api/animals').flush('unavailable', { status: 503, statusText: 'Service Unavailable' });
    await loading;

    expect(api.failed()).toBe(true);
    expect(api.loading()).toBe(false);
    expect(api.animals()).toEqual([]);
  });

  it('treats a non-array animal list as empty and rejects invalid detail ids', async () => {
    const api = TestBed.inject(AnimalApiService);
    const http = TestBed.inject(HttpTestingController);

    const loading = api.loadAnimalsOnce();
    http.expectOne('/api/animals').flush({ animals: [petrel] });
    await loading;

    expect(api.animals()).toEqual([]);
    expect(() => api.loadAnimalDetails(0)).toThrow('Animal ID must be a positive integer.');
    expect(() => api.loadAnimalImages(1.5)).toThrow('Animal ID must be a positive integer.');
  });

  it('falls back to the network when the session cache is not valid JSON', async () => {
    sessionStorage.setItem(SESSION_CACHE_KEY, '{not valid json');
    const api = TestBed.inject(AnimalApiService);
    const http = TestBed.inject(HttpTestingController);

    const loading = api.loadAnimalsOnce();
    http.expectOne('/api/animals').flush([petrel]);
    await loading;

    expect(api.animals().map((animal) => animal.id)).toEqual([33]);
    expect(api.failed()).toBe(false);
  });

  it('keeps valid cached animals and drops invalid cached records without calling the network', async () => {
    sessionStorage.setItem(SESSION_CACHE_KEY, JSON.stringify([
      cachedPetrel,
      { commonName: 'Missing id', activityPatternKnown: null },
      { id: 34, commonName: 'Blue whale', activityPatternKnown: null },
    ]));
    const api = TestBed.inject(AnimalApiService);

    await api.loadAnimalsOnce();

    expect(api.animals().map((animal) => animal.id)).toEqual([33, 34]);
    expect(api.loading()).toBe(false);
    expect(api.failed()).toBe(false);
  });

  it('loads and normalizes animal details and returns null for an invalid detail payload', async () => {
    const api = TestBed.inject(AnimalApiService);
    const http = TestBed.inject(HttpTestingController);

    const details = api.loadAnimalDetails(33);
    http.expectOne('/api/animals/33').flush({ ...petrel, taxonomicClass: 'Aves' });
    await expect(details).resolves.toMatchObject({ id: 33, commonName: 'Bonin petrel', kind: 'Aves' });

    const invalid = api.loadAnimalDetails(34);
    http.expectOne('/api/animals/34').flush({ commonName: 'Missing id' });
    await expect(invalid).resolves.toBeNull();
  });

  it('loads animal images for a valid id', async () => {
    const api = TestBed.inject(AnimalApiService);
    const http = TestBed.inject(HttpTestingController);
    const images = [{ url: 'https://example.test/petrel.jpg' }];

    const loading = api.loadAnimalImages(33);
    http.expectOne('/api/animals/33/images').flush(images);
    await expect(loading).resolves.toEqual(images);
  });

  it('keeps loaded animals when the session cache cannot be written', async () => {
    const api = TestBed.inject(AnimalApiService);
    const http = TestBed.inject(HttpTestingController);
    const originalSetItem = sessionStorage.setItem.bind(sessionStorage);
    sessionStorage.setItem = () => {
      throw new Error('quota');
    };

    try {
      const loading = api.loadAnimalsOnce();
      http.expectOne('/api/animals').flush([petrel]);
      await loading;

      expect(api.animals().map((animal) => animal.id)).toEqual([33]);
      expect(api.loading()).toBe(false);
    } finally {
      sessionStorage.setItem = originalSetItem;
    }
  });

  it('falls back to the network when the session cache cannot be read', async () => {
    const api = TestBed.inject(AnimalApiService);
    const http = TestBed.inject(HttpTestingController);
    const originalGetItem = sessionStorage.getItem.bind(sessionStorage);
    sessionStorage.getItem = () => {
      throw new Error('blocked');
    };

    try {
      const loading = api.loadAnimalsOnce();
      http.expectOne('/api/animals').flush([petrel]);
      await loading;

      expect(api.animals().map((animal) => animal.id)).toEqual([33]);
      expect(api.loading()).toBe(false);
      expect(api.failed()).toBe(false);
    } finally {
      sessionStorage.getItem = originalGetItem;
    }
  });

  it('rejects failed detail and image requests and negative animal ids', async () => {
    const api = TestBed.inject(AnimalApiService);
    const http = TestBed.inject(HttpTestingController);

    expect(() => api.loadAnimalDetails(-1)).toThrow('Animal ID must be a positive integer.');
    expect(() => api.loadAnimalImages(-4)).toThrow('Animal ID must be a positive integer.');

    const details = api.loadAnimalDetails(33);
    http.expectOne('/api/animals/33').flush('missing', { status: 404, statusText: 'Not Found' });
    await expect(details).rejects.toBeTruthy();

    const images = api.loadAnimalImages(33);
    http.expectOne('/api/animals/33/images').flush('unavailable', { status: 503, statusText: 'Service Unavailable' });
    await expect(images).rejects.toBeTruthy();
  });
});

import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SAVE_KEY } from './game-save.service';
import { NOTEBOOK_KEY, NotebookService, readNotebook } from './notebook.service';
import { UI_PREFS_KEY } from './ui-prefs.service';

describe('notebook persistence', () => {
  beforeEach(() => {
    localStorage.removeItem(NOTEBOOK_KEY);
    localStorage.removeItem(SAVE_KEY);
    localStorage.removeItem(UI_PREFS_KEY);
    TestBed.configureTestingModule({});
  });

  afterEach(() => {
    localStorage.removeItem(NOTEBOOK_KEY);
    localStorage.removeItem(SAVE_KEY);
    localStorage.removeItem(UI_PREFS_KEY);
  });

  it('saves and loads rexp.notebook.v1 observations', () => {
    const notebook = TestBed.inject(NotebookService);
    notebook.observe(41, 'rainforest', '2026-12-24T12:00:00.000Z');
    notebook.observe(41, 'rainforest', '2026-12-24T12:05:00.000Z');
    notebook.observe(52, 'coral-reef', '2026-12-24T12:10:00.000Z');

    expect(JSON.parse(localStorage.getItem(NOTEBOOK_KEY) ?? 'null')).toEqual({
      schemaVersion: 1,
      observations: [
        { animalId: 41, scene: 'rainforest', observedAt: '2026-12-24T12:00:00.000Z' },
        { animalId: 52, scene: 'coral-reef', observedAt: '2026-12-24T12:10:00.000Z' },
      ],
    });
    expect(notebook.observationsFor('rainforest')).toEqual([
      { animalId: 41, scene: 'rainforest', observedAt: '2026-12-24T12:00:00.000Z' },
    ]);
  });

  it('starts with an empty notebook when stored data is missing, corrupt or an unknown version', () => {
    expect(readNotebook()).toEqual({ schemaVersion: 1, observations: [] });

    localStorage.setItem(NOTEBOOK_KEY, '{not json');
    expect(readNotebook()).toEqual({ schemaVersion: 1, observations: [] });

    localStorage.setItem(NOTEBOOK_KEY, JSON.stringify({ schemaVersion: 9, observations: [] }));
    expect(readNotebook()).toEqual({ schemaVersion: 1, observations: [] });

    localStorage.setItem(NOTEBOOK_KEY, JSON.stringify({
      schemaVersion: 1,
      observations: [{ animalId: 7, scene: 'rainforest', observedAt: '2026-12-24T12:00:00.000Z' }, { animalId: 'bad' }],
    }));
    expect(readNotebook().observations).toEqual([
      { animalId: 7, scene: 'rainforest', observedAt: '2026-12-24T12:00:00.000Z' },
    ]);

    localStorage.setItem(NOTEBOOK_KEY, JSON.stringify({ schemaVersion: 1, observations: {} }));
    expect(readNotebook()).toEqual({ schemaVersion: 1, observations: [] });

    localStorage.setItem(NOTEBOOK_KEY, JSON.stringify([]));
    expect(readNotebook()).toEqual({ schemaVersion: 1, observations: [] });

    localStorage.setItem(NOTEBOOK_KEY, JSON.stringify({ schemaVersion: 1 }));
    expect(readNotebook()).toEqual({ schemaVersion: 1, observations: [] });
  });

  it('never writes rexp.save.v1 or rexp.ui.v1', () => {
    localStorage.setItem(SAVE_KEY, '{"schemaVersion":5}');
    localStorage.setItem(UI_PREFS_KEY, '{"onboardingDone":true}');
    const notebook = TestBed.inject(NotebookService);
    notebook.observe(18, 'desert-scrub', '2026-12-24T13:00:00.000Z');

    expect(localStorage.getItem(SAVE_KEY)).toBe('{"schemaVersion":5}');
    expect(localStorage.getItem(UI_PREFS_KEY)).toBe('{"onboardingDone":true}');
    expect(localStorage.getItem(NOTEBOOK_KEY)).toContain('desert-scrub');
  });

  it('drops unsafe ids, unknown scenes, blank timestamps, and duplicate scene observations', () => {
    localStorage.setItem(NOTEBOOK_KEY, JSON.stringify({
      schemaVersion: 1,
      observations: [
        { animalId: 41, scene: 'rainforest', observedAt: '2026-12-24T12:00:00.000Z' },
        { animalId: 41, scene: 'rainforest', observedAt: '2026-12-24T12:05:00.000Z' },
        { animalId: 41, scene: 'coral-reef', observedAt: '2026-12-24T12:10:00.000Z' },
        { animalId: 0, scene: 'rainforest', observedAt: '2026-12-24T12:15:00.000Z' },
        { animalId: -3, scene: 'rainforest', observedAt: '2026-12-24T12:16:00.000Z' },
        { animalId: 1.5, scene: 'rainforest', observedAt: '2026-12-24T12:17:00.000Z' },
        { animalId: Number.MAX_SAFE_INTEGER + 1, scene: 'rainforest', observedAt: '2026-12-24T12:18:00.000Z' },
        { animalId: 52, scene: 'tundra', observedAt: '2026-12-24T12:19:00.000Z' },
        { animalId: 53, scene: 'desert-scrub', observedAt: '   ' },
        { animalId: 54, scene: 'desert-scrub' },
        null,
      ],
    }));

    expect(readNotebook().observations).toEqual([
      { animalId: 41, scene: 'rainforest', observedAt: '2026-12-24T12:00:00.000Z' },
      { animalId: 41, scene: 'coral-reef', observedAt: '2026-12-24T12:10:00.000Z' },
    ]);
  });

  it('rejects invalid observe ids and keeps the first observation timestamp', () => {
    const notebook = TestBed.inject(NotebookService);
    notebook.observe(0, 'rainforest', '2026-12-24T12:00:00.000Z');
    notebook.observe(-2, 'rainforest', '2026-12-24T12:00:00.000Z');
    notebook.observe(1.5, 'rainforest', '2026-12-24T12:00:00.000Z');
    notebook.observe(41, 'rainforest', '2026-12-24T12:00:00.000Z');
    notebook.observe(41, 'rainforest', '2026-12-24T12:30:00.000Z');
    notebook.observe(41, 'coral-reef', '2026-12-24T12:40:00.000Z');

    expect(notebook.notebook().observations).toEqual([
      { animalId: 41, scene: 'rainforest', observedAt: '2026-12-24T12:00:00.000Z' },
      { animalId: 41, scene: 'coral-reef', observedAt: '2026-12-24T12:40:00.000Z' },
    ]);
    expect(notebook.hasObserved(41, 'rainforest')).toBe(true);
    expect(notebook.hasObserved(41, 'desert-scrub')).toBe(false);
  });

  it('reloads saved observations in a new notebook service', () => {
    const notebook = TestBed.inject(NotebookService);
    notebook.observe(41, 'rainforest', '2026-12-24T12:00:00.000Z');
    notebook.observe(52, 'coral-reef', '2026-12-24T12:10:00.000Z');

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    const reloaded = TestBed.inject(NotebookService);

    expect(reloaded.observationsFor('rainforest')).toEqual([
      { animalId: 41, scene: 'rainforest', observedAt: '2026-12-24T12:00:00.000Z' },
    ]);
    expect(reloaded.observationsFor('coral-reef')).toEqual([
      { animalId: 52, scene: 'coral-reef', observedAt: '2026-12-24T12:10:00.000Z' },
    ]);
  });

  it('keeps notebook observations in memory when storage cannot be written', () => {
    const notebook = TestBed.inject(NotebookService);
    const originalSetItem = localStorage.setItem.bind(localStorage);
    localStorage.setItem = () => {
      throw new Error('quota');
    };

    try {
      notebook.observe(18, 'desert-scrub', '2026-12-24T13:00:00.000Z');
      expect(notebook.hasObserved(18, 'desert-scrub')).toBe(true);
      expect(notebook.observationsFor('desert-scrub')).toEqual([
        { animalId: 18, scene: 'desert-scrub', observedAt: '2026-12-24T13:00:00.000Z' },
      ]);
    } finally {
      localStorage.setItem = originalSetItem;
    }
  });

  it('starts with an empty notebook when stored data cannot be read', () => {
    const originalGetItem = localStorage.getItem.bind(localStorage);
    localStorage.getItem = () => {
      throw new Error('blocked');
    };

    try {
      expect(readNotebook()).toEqual({ schemaVersion: 1, observations: [] });
    } finally {
      localStorage.getItem = originalGetItem;
    }
  });

  it('strips extra stored observation fields and keeps a safe maximum animal id', () => {
    localStorage.setItem(NOTEBOOK_KEY, JSON.stringify({
      schemaVersion: 1,
      observations: [{
        animalId: Number.MAX_SAFE_INTEGER,
        scene: 'rainforest',
        observedAt: '2026-12-24T12:00:00.000Z',
        extra: true,
      }],
    }));

    expect(readNotebook().observations).toEqual([
      { animalId: Number.MAX_SAFE_INTEGER, scene: 'rainforest', observedAt: '2026-12-24T12:00:00.000Z' },
    ]);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({});
    const notebook = TestBed.inject(NotebookService);
    notebook.observe(Number.NaN, 'rainforest', '2026-12-24T12:05:00.000Z');
    notebook.observe(Number.POSITIVE_INFINITY, 'rainforest', '2026-12-24T12:06:00.000Z');
    notebook.observe(Number.MAX_SAFE_INTEGER, 'coral-reef', '2026-12-24T12:07:00.000Z');

    expect(notebook.notebook().observations).toEqual([
      { animalId: Number.MAX_SAFE_INTEGER, scene: 'rainforest', observedAt: '2026-12-24T12:00:00.000Z' },
      { animalId: Number.MAX_SAFE_INTEGER, scene: 'coral-reef', observedAt: '2026-12-24T12:07:00.000Z' },
    ]);
  });
});

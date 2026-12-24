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
});

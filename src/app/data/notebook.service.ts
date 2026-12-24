import { Injectable, signal } from '@angular/core';

export const NOTEBOOK_KEY = 'rexp.notebook.v1';
export const NOTEBOOK_SCHEMA_VERSION = 1;

export type NotebookSceneId = 'rainforest' | 'coral-reef' | 'desert-scrub';

export interface NotebookObservation {
  animalId: number;
  scene: NotebookSceneId;
  observedAt: string;
}

export interface NotebookSave {
  schemaVersion: 1;
  observations: NotebookObservation[];
}

const sceneIds: NotebookSceneId[] = ['rainforest', 'coral-reef', 'desert-scrub'];

const emptyNotebook = (): NotebookSave => ({
  schemaVersion: NOTEBOOK_SCHEMA_VERSION,
  observations: [],
});

const isSceneId = (value: unknown): value is NotebookSceneId =>
  typeof value === 'string' && sceneIds.includes(value as NotebookSceneId);

const isObservation = (value: unknown): value is NotebookObservation => {
  if (typeof value !== 'object' || value === null) return false;
  const observation = value as Record<string, unknown>;
  return typeof observation['animalId'] === 'number'
    && Number.isSafeInteger(observation['animalId'])
    && observation['animalId'] > 0
    && isSceneId(observation['scene'])
    && typeof observation['observedAt'] === 'string'
    && observation['observedAt'].trim().length > 0;
};

export function readNotebook(storage: Pick<Storage, 'getItem'> = globalThis.localStorage): NotebookSave {
  try {
    const raw = storage.getItem(NOTEBOOK_KEY);
    if (raw === null) return emptyNotebook();
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return emptyNotebook();
    const record = parsed as Record<string, unknown>;
    if (record['schemaVersion'] !== NOTEBOOK_SCHEMA_VERSION || !Array.isArray(record['observations'])) {
      return emptyNotebook();
    }
    const seen = new Set<string>();
    const observations: NotebookObservation[] = [];
    for (const item of record['observations']) {
      if (!isObservation(item)) continue;
      const key = `${item.scene}:${item.animalId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      observations.push({
        animalId: item.animalId,
        scene: item.scene,
        observedAt: item.observedAt,
      });
    }
    return { schemaVersion: NOTEBOOK_SCHEMA_VERSION, observations };
  } catch {
    return emptyNotebook();
  }
}

@Injectable({ providedIn: 'root' })
export class NotebookService {
  private readonly storage = globalThis.localStorage;
  private readonly notebookState = signal(readNotebook(this.storage));
  readonly notebook = this.notebookState.asReadonly();

  observationsFor(scene: NotebookSceneId): NotebookObservation[] {
    return this.notebook().observations.filter((item) => item.scene === scene);
  }

  hasObserved(animalId: number, scene: NotebookSceneId): boolean {
    return this.notebook().observations.some((item) => item.animalId === animalId && item.scene === scene);
  }

  observe(animalId: number, scene: NotebookSceneId, observedAt = new Date().toISOString()): void {
    if (!Number.isSafeInteger(animalId) || animalId < 1 || this.hasObserved(animalId, scene)) return;
    const next: NotebookSave = {
      schemaVersion: NOTEBOOK_SCHEMA_VERSION,
      observations: [...this.notebook().observations, { animalId, scene, observedAt }],
    };
    this.write(next);
  }

  private write(notebook: NotebookSave): void {
    try {
      this.storage.setItem(NOTEBOOK_KEY, JSON.stringify(notebook));
    } catch {
      this.notebookState.set(notebook);
      return;
    }
    this.notebookState.set(notebook);
  }
}

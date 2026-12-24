import { Component, computed, effect, inject, signal } from '@angular/core';
import { AnimalApiService } from '../../data/animal-api.service';
import { GameAnimal } from '../../data/game.models';
import { iucnTitle, kindLabel, notebookFacts, splitProfile } from '../../data/notebook-facts';
import { drawWalk, NOTEBOOK_SCENES, sceneById, WalkAnimal } from '../../data/notebook-scenes';
import { NotebookSceneId, NotebookService } from '../../data/notebook.service';
import { HandwrittenNoteComponent } from '../journal/handwritten-note.component';
import { InkStampComponent } from '../journal/ink-stamp.component';
import { PageTurnerComponent } from '../journal/page-turner.component';
import { TapedPhotoComponent } from '../journal/taped-photo.component';
import { AnimalSilhouetteComponent } from './animal-silhouette.component';
import { CoralReefSceneComponent } from './coral-reef-scene.component';
import { DesertScrubSceneComponent } from './desert-scrub-scene.component';
import { RainforestSceneComponent } from './rainforest-scene.component';

@Component({
  selector: 'app-field-scenes-page',
  standalone: true,
  imports: [
    AnimalSilhouetteComponent,
    CoralReefSceneComponent,
    DesertScrubSceneComponent,
    HandwrittenNoteComponent,
    InkStampComponent,
    PageTurnerComponent,
    RainforestSceneComponent,
    TapedPhotoComponent,
  ],
  templateUrl: './field-scenes-page.component.html',
})
export class FieldScenesPageComponent {
  private readonly animalApi = inject(AnimalApiService);
  private readonly notebookService = inject(NotebookService);

  protected readonly scenes = NOTEBOOK_SCENES;
  protected readonly animals = this.animalApi.animals;
  protected readonly loading = this.animalApi.loading;
  protected readonly failed = this.animalApi.failed;
  protected readonly sceneId = signal<NotebookSceneId>('rainforest');
  protected readonly walk = signal<WalkAnimal[]>([]);
  protected readonly selectedAnimalId = signal<number | null>(null);
  protected readonly notebookView = signal<'observation' | 'notebook'>('observation');
  protected readonly notebookPage = signal(1);
  private drawnScene: NotebookSceneId | null = null;

  protected readonly scene = computed(() => sceneById(this.sceneId()));
  protected readonly sceneObservations = computed(() => {
    const records = this.animals();
    return this.notebookService.observationsFor(this.sceneId())
      .map((observation) => ({
        observation,
        animal: records.find((item) => item.id === observation.animalId) ?? null,
      }))
      .filter((entry) => entry.animal !== null);
  });
  protected readonly notebookPageSize = 2;
  protected readonly notebookPageCount = computed(() => Math.max(1, Math.ceil(this.sceneObservations().length / this.notebookPageSize)));
  protected readonly shownNotebookPage = computed(() => Math.min(Math.max(this.notebookPage(), 1), this.notebookPageCount()));
  protected readonly visibleNotebookEntries = computed(() => {
    const start = (this.shownNotebookPage() - 1) * this.notebookPageSize;
    return this.sceneObservations().slice(start, start + this.notebookPageSize);
  });
  protected readonly selectedAnimal = computed(() => {
    const selectedId = this.selectedAnimalId();
    if (selectedId === null) return null;
    return this.animals().find((animal) => animal.id === selectedId) ?? null;
  });
  protected readonly selectedFacts = computed(() => {
    const animal = this.selectedAnimal();
    return animal ? notebookFacts(animal) : [];
  });
  protected readonly selectedProfile = computed(() => splitProfile(this.selectedAnimal()?.profile));
  protected readonly selectedIucn = computed(() => iucnTitle(this.selectedAnimal()?.iucnStatus ?? null));
  protected readonly selectedKind = computed(() => kindLabel(this.selectedAnimal()?.kind ?? null));

  constructor() {
    effect(() => {
      const animals = this.animals();
      const loading = this.loading();
      const sceneId = this.sceneId();
      if (loading || animals.length === 0) return;
      if (this.drawnScene !== sceneId) {
        this.refreshWalk();
      }
    });
  }

  protected chooseScene(sceneId: NotebookSceneId): void {
    if (this.sceneId() === sceneId) return;
    this.sceneId.set(sceneId);
    this.selectedAnimalId.set(null);
    this.notebookView.set('observation');
    this.notebookPage.set(1);
    this.refreshWalk();
  }

  protected newWalk(): void {
    this.refreshWalk();
    this.selectedAnimalId.set(null);
    this.notebookView.set('observation');
  }

  protected observe(entry: WalkAnimal): void {
    this.notebookService.observe(entry.animal.id, this.sceneId());
    this.selectedAnimalId.set(entry.animal.id);
    this.notebookView.set('observation');
  }

  protected isObserved(animalId: number): boolean {
    return this.notebookService.hasObserved(animalId, this.sceneId());
  }

  protected silhouetteName(entry: WalkAnimal): string {
    return this.isObserved(entry.animal.id)
      ? `Observed animal in the ${entry.spot.label}`
      : `Hidden animal in the ${entry.spot.label}`;
  }

  protected showObservation(): void {
    this.notebookView.set('observation');
  }

  protected showNotebook(): void {
    this.notebookView.set('notebook');
    this.notebookPage.set(1);
  }

  protected setNotebookPage(page: number): void {
    this.notebookPage.set(Math.min(Math.max(page, 1), this.notebookPageCount()));
  }

  protected openNotebookAnimal(animal: GameAnimal): void {
    this.selectedAnimalId.set(animal.id);
    this.notebookView.set('observation');
  }

  private refreshWalk(): void {
    const scene = this.scene();
    if (this.loading() || this.animals().length === 0) {
      this.walk.set([]);
      this.drawnScene = null;
      return;
    }
    const observedIds = new Set(this.notebookService.observationsFor(scene.id).map((item) => item.animalId));
    this.walk.set(drawWalk(this.animals(), scene, observedIds));
    this.drawnScene = scene.id;
  }
}

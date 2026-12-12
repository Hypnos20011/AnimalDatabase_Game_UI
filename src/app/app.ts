import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { AnimalApiService } from './data/animal-api.service';
import { animalsForDestination, DESTINATIONS } from './data/game-data';
import { Destination } from './data/game.models';
import { GameSaveService } from './data/game-save.service';

@Component({
  imports: [CurrencyPipe],
  selector: 'app-root',
  styleUrl: './app-view.css',
  templateUrl: './app-view.html',
})
export class App {
  private readonly animalApi = inject(AnimalApiService);
  private readonly gameSave = inject(GameSaveService);
  protected readonly activeView = signal<'hub' | 'map' | 'catalogue'>('hub');
  protected readonly destinations = DESTINATIONS;
  protected readonly selectedDestinationId = signal('amazon');
  protected readonly selectedDestination = computed(() =>
    this.destinations.find((destination) => destination.id === this.selectedDestinationId()) ?? null,
  );
  protected readonly save = this.gameSave.save;
  protected readonly animals = this.animalApi.animals;
  protected readonly isLoadingAnimals = this.animalApi.loading;
  protected readonly animalsUnavailable = this.animalApi.failed;
  protected readonly dayLabel = computed(() => `Day ${this.save().day}`);
  protected readonly budgetLabel = computed(() =>
    new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(this.save().budget),
  );
  protected readonly selectedAnimalCount = computed(() => {
    const destination = this.selectedDestination();
    return destination ? animalsForDestination(this.animals(), destination).length : 0;
  });
  protected readonly selectedDestinationHabitats = computed(() => this.selectedDestination()?.habitatTypes ?? []);

  constructor() {
    void this.animalApi.loadAnimalsOnce();
  }

  protected showView(view: 'hub' | 'map' | 'catalogue'): void {
    this.activeView.set(view);
  }

  protected selectDestination(destinationId: string): void {
    this.selectedDestinationId.set(destinationId);
  }

  protected animalCountFor(destination: Destination): number {
    return animalsForDestination(this.animals(), destination).length;
  }

  protected resetGame(): void {
    if (window.confirm('Start a new game? Your current institute save will be reset.')) {
      this.gameSave.reset();
      this.activeView.set('hub');
    }
  }
}

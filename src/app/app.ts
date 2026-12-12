import { CurrencyPipe } from '@angular/common';
import { Component, computed, inject, signal } from '@angular/core';
import { AnimalApiService } from './data/animal-api.service';
import { animalsForDestination, DESTINATIONS } from './data/game-data';
import { Destination } from './data/game.models';
import { GameSaveService } from './data/game-save.service';
import { GEAR, JOURNEY_EVENTS, SUPPLIES } from './data/trip-data';
import {
  applyJourneyChoice,
  continueJourney,
  createOutboundJourney,
  createReturnJourney,
  effectSummary,
  seedFromString,
  TripPlan,
  travelDaysForDestination,
  validateTripPlan,
} from './data/trip-system';

@Component({
  imports: [CurrencyPipe],
  selector: 'app-root',
  templateUrl: './app-view.html',
})
export class App {
  private readonly animalApi = inject(AnimalApiService);
  private readonly gameSave = inject(GameSaveService);
  protected readonly activeView = signal<'hub' | 'map' | 'catalogue' | 'plan' | 'journey' | 'basecamp'>('hub');
  protected readonly destinations = DESTINATIONS;
  protected readonly gear = GEAR;
  protected readonly supplies = SUPPLIES;
  protected readonly journeyEvents = JOURNEY_EVENTS;
  protected readonly backpackSlots = [0, 1, 2, 3];
  protected readonly selectedDestinationId = signal('amazon');
  protected readonly selectedDestination = computed(() =>
    this.destinations.find((destination) => destination.id === this.selectedDestinationId()) ?? null,
  );
  protected readonly save = this.gameSave.save;
  protected readonly selectedGearIds = signal<string[]>([]);
  protected readonly foodCount = signal(5);
  protected readonly batteryCount = signal(2);
  protected readonly permitSelected = signal(false);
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
  protected readonly currentTrip = computed(() => this.save().journey);
  protected readonly tripDestination = computed(() => {
    const journey = this.currentTrip();
    return journey ? this.destinations.find((destination) => destination.id === journey.destinationId) ?? null : null;
  });
  protected readonly tripAnimalCount = computed(() => {
    const destination = this.tripDestination();
    return destination ? animalsForDestination(this.animals(), destination).length : 0;
  });
  protected readonly currentLeg = computed(() => {
    const journey = this.currentTrip();
    return journey?.legs[journey.currentLegIndex] ?? null;
  });
  protected readonly currentJourneyEvent = computed(() => {
    const eventId = this.currentTrip()?.pendingEventId;
    return eventId ? this.journeyEvents.find((event) => event.id === eventId) ?? null : null;
  });
  protected readonly tripPlan = computed<TripPlan>(() => ({
    gearIds: this.selectedGearIds(),
    ownedGearIds: this.save().ownedGearIds,
    food: this.foodCount(),
    batteries: this.batteryCount(),
    permitSelected: this.permitSelected(),
  }));
  protected readonly tripValidation = computed(() => {
    const destination = this.selectedDestination();
    return destination ? validateTripPlan(destination, this.tripPlan(), this.save().budget) : { total: 0, errors: [] };
  });
  protected readonly remainingAfterPlan = computed(() => this.save().budget - this.tripValidation().total);
  protected readonly eventEffectLabel = computed(() => {
    const effect = this.currentTrip()?.selectedEventEffect;
    return effect ? effectSummary(effect) : '';
  });
  protected readonly packedGearNames = computed(() => {
    const ids = this.currentTrip()?.gearIds ?? [];
    return ids.map((id) => this.gear.find((item) => item.id === id)?.name ?? id);
  });

  constructor() {
    void this.animalApi.loadAnimalsOnce();
    const journey = this.save().journey;
    if (journey) {
      this.activeView.set(journey.stage === 'basecamp' ? 'basecamp' : journey.stage === 'complete' ? 'hub' : 'journey');
    }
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

  protected travelDaysFor(destination: Destination): number {
    return travelDaysForDestination(destination);
  }

  protected gearNameForSlot(index: number): string | null {
    const id = this.selectedGearIds()[index];
    return id ? this.gear.find((item) => item.id === id)?.name ?? id : null;
  }

  protected openTripPlan(): void {
    if (this.currentTrip()) {
      return;
    }
    this.selectedGearIds.set([]);
    this.foodCount.set(5);
    this.batteryCount.set(2);
    this.permitSelected.set(false);
    this.activeView.set('plan');
  }

  protected toggleGear(id: string): void {
    this.selectedGearIds.update((ids) => {
      if (ids.includes(id)) {
        return ids.filter((item) => item !== id);
      }
      return ids.length < 4 ? [...ids, id] : ids;
    });
  }

  protected setFood(value: string): void {
    this.foodCount.set(this.readCounter(value));
  }

  protected setBatteries(value: string): void {
    this.batteryCount.set(this.readCounter(value));
  }

  protected setPermitSelected(value: boolean): void {
    this.permitSelected.set(value);
  }

  protected depart(): void {
    const destination = this.selectedDestination();
    if (!destination || this.tripValidation().errors.length > 0) {
      return;
    }
    const plan = this.tripPlan();
    const seed = seedFromString(`${this.save().day}:${destination.id}:${this.save().budget}`);
    const journey = createOutboundJourney(destination, plan.gearIds, plan.food, plan.batteries, seed);
    this.gameSave.update((save) => ({
      ...save,
      budget: save.budget - this.tripValidation().total,
      ownedGearIds: [...new Set([...save.ownedGearIds, ...plan.gearIds])],
      journey,
    }));
    this.activeView.set('journey');
  }

  protected chooseJourneyEvent(choiceIndex: number): void {
    const journey = this.currentTrip();
    const event = this.currentJourneyEvent();
    if (!journey || !event) {
      return;
    }
    const result = applyJourneyChoice(journey, event, choiceIndex, {
      budget: this.save().budget,
      day: this.save().day,
      reputation: this.save().reputation,
    });
    this.gameSave.update((save) => ({
      ...save,
      budget: result.totals.budget,
      day: result.totals.day,
      reputation: result.totals.reputation,
      journey: result.journey,
    }));
  }

  protected continueTrip(): void {
    const journey = this.currentTrip();
    const destination = this.tripDestination();
    if (!journey || !destination) {
      return;
    }
    const result = continueJourney(journey, destination);
    if (result.journey.stage === 'complete') {
      this.gameSave.update((save) => ({ ...save, day: save.day + result.daysAdvanced, journey: null }));
      this.activeView.set('hub');
      return;
    }
    this.gameSave.update((save) => ({
      ...save,
      day: save.day + result.daysAdvanced,
      journey: result.journey,
    }));
    if (result.journey.stage === 'basecamp') {
      this.activeView.set('basecamp');
    }
  }

  protected returnToVienna(): void {
    const journey = this.currentTrip();
    const destination = this.tripDestination();
    if (journey && destination) {
      this.gameSave.update((save) => ({
        ...save,
        budget: Math.max(0, save.budget - destination.returnCost),
        journey: createReturnJourney(journey, destination),
      }));
      this.activeView.set('journey');
    }
  }


  protected resetGame(): void {
    if (window.confirm('Start a new game? Your current institute save will be reset.')) {
      this.gameSave.reset();
      this.activeView.set('hub');
    }
  }

  private readCounter(value: string): number {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? Math.max(0, Math.min(20, Math.floor(parsed))) : 0;
  }
}

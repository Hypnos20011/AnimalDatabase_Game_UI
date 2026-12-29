import { Component, computed, inject, signal, viewChild } from '@angular/core';
import { AnimalApiService } from './data/animal-api.service';
import { animalsForDestination, DESTINATIONS } from './data/game-data';
import { ArchiveUiService } from './data/archive-ui.service';
import {
  createFieldDay,
  finishFieldDay,
  nextTrailNodes,
} from './data/expedition-system';
import { EXPEDITION_CONFIG } from './data/expedition-data';
import { formatCount, formatEffectSummary } from './data/effect-format';
import {
  DayResourcesUsed,
  Destination,
  EventEffect,
  FieldExpedition,
  JourneyState,
  ResearchLevel,
} from './data/game.models';
import { GameSaveService } from './data/game-save.service';
import { canReceiveBaseStipend } from './data/institute-support';
import { InstituteDeskService } from './data/institute-desk.service';
import { GuidanceView, NextStep, NextStepTarget, nextStep as deriveNextStep, recommendedFirstDestination as findRecommendedFirstDestination } from './data/guidance';
import { createPresetTripPlan, packingPresetPrice, PackingPresetId, presetForFreshSuggestedCard } from './data/packing-presets';
import { fallbackTripLog } from './data/trip-log';
import { FieldSessionService } from './data/field-session.service';
import { isFreshGame, UiPrefsService } from './data/ui-prefs.service';
import {
  canPublishAtInstitute,
  describePaper,
  hasNewFindings,
  PaperReading,
} from './data/publishing-system';
import { GEAR, JOURNEY_EVENTS } from './data/trip-data';
import { ArchivePageComponent } from './ui/archive-page/archive-page.component';
import { ExpeditionCardGridComponent, ExpeditionCardView } from './ui/expedition-card-grid/expedition-card-grid.component';
import { FieldDayPageComponent } from './ui/field-day-page/field-day-page.component';
import { FieldScenesPageComponent } from './ui/field-scenes-page/field-scenes-page.component';
import { InstitutePageComponent } from './ui/institute-page/institute-page.component';
import { PaperReaderComponent } from './ui/paper-reader/paper-reader.component';
import { HandwrittenNoteComponent } from './ui/journal/handwritten-note.component';
import { ResourceTabComponent } from './ui/journal/resource-tab.component';
import { PageTurnerComponent } from './ui/journal/page-turner.component';
import { StampButtonDirective } from './ui/journal/stamp-button.directive';
import { TapedPhotoComponent } from './ui/journal/taped-photo.component';
import { IntroCardsComponent } from './ui/intro-cards/intro-cards.component';
import { NextStepBarComponent } from './ui/next-step-bar/next-step-bar.component';
import { PackingPresetPickerComponent } from './ui/packing-preset-picker/packing-preset-picker.component';
import { ResearchHintComponent } from './ui/research-hint/research-hint.component';
import { SettingsMenuComponent } from './ui/settings-menu/settings-menu.component';
import { TripSummaryAnimal, TripSummaryComponent } from './ui/trip-summary/trip-summary.component';
import {
  applyJourneyChoice,
  continueJourney,
  createOutboundJourney,
  createReturnJourney,
  effectSummary,
  seedFromString,
  TripPlan,
  validateTripPlan,
} from './data/trip-system';

const destinationWildlifeLabels: Record<string, string> = {
  amazon: 'rainforest',
  madagascar: 'island',
  borneo: 'tropical rainforest',
  'great-barrier-reef': 'reef life',
  galapagos: 'island',
  'australian-outback': 'desert and scrub',
  'scottish-highlands': 'mountains and forest',
  'east-african-savanna': 'grassland',
};

const destinationPhotoHabitats: Record<string, string> = {
  amazon: 'tropical rainforest',
  madagascar: 'forest',
  borneo: 'tropical rainforest',
  'great-barrier-reef': 'coral reef',
  galapagos: 'islands',
  'australian-outback': 'scrubland',
  'scottish-highlands': 'mountains',
  'east-african-savanna': 'savanna',
};

@Component({
  imports: [ArchivePageComponent, ExpeditionCardGridComponent, FieldDayPageComponent, FieldScenesPageComponent, HandwrittenNoteComponent, InstitutePageComponent, IntroCardsComponent, NextStepBarComponent, PackingPresetPickerComponent, PageTurnerComponent, PaperReaderComponent, ResearchHintComponent, ResourceTabComponent, SettingsMenuComponent, StampButtonDirective, TapedPhotoComponent, TripSummaryComponent],
  selector: 'app-root',
  templateUrl: './app-view.html',
})
export class App {
  private readonly animalApi = inject(AnimalApiService);
  private readonly gameSave = inject(GameSaveService);
  private readonly uiPrefs = inject(UiPrefsService);
  private readonly fieldSession = inject(FieldSessionService);
  private readonly instituteDesk = inject(InstituteDeskService);
  private readonly archiveUi = inject(ArchiveUiService);
  private readonly institutePage = viewChild(InstitutePageComponent);
  protected readonly activeView = signal<GuidanceView>('hub');
  protected readonly destinations = DESTINATIONS;
  protected readonly gear = GEAR;
  protected readonly fieldDayFoodCost = EXPEDITION_CONFIG.fieldDay.foodCost;
  protected readonly journeyEvents = JOURNEY_EVENTS;
  protected readonly selectedDestinationId = signal<string | null>('scottish-highlands');
  protected readonly selectedPreset = signal<PackingPresetId | null>(null);
  protected readonly selectedDestination = computed(() =>
    this.destinations.find((destination) => destination.id === this.selectedDestinationId()) ?? null,
  );
  protected readonly save = this.gameSave.save;
  protected readonly baseStipendAvailable = computed(() => this.activeView() === 'hub' && canReceiveBaseStipend(this.save()));
  protected readonly selectedGearIds = signal<string[]>([]);
  protected readonly animals = this.animalApi.animals;
  protected readonly isLoadingAnimals = this.animalApi.loading;
  protected readonly animalsUnavailable = this.animalApi.failed;
  protected readonly budgetLabel = computed(() => this.money(this.save().budget));
  protected readonly currentTrip = computed(() => this.save().journey);
  protected readonly currentFieldDay = computed<FieldExpedition | null>(() => this.currentTrip()?.expedition ?? null);
  protected readonly fieldNoteCount = computed(() => Object.values(this.save().fieldNotes).filter(hasNewFindings).length);
  protected readonly canWritePaper = computed(() => this.activeView() === 'hub' && canPublishAtInstitute(this.currentTrip()));
  protected readonly suggestedDestination = computed(() => this.destinationSuggestion());
  protected readonly expeditionCards = computed<ExpeditionCardView[]>(() => {
    const save = this.save();
    const visited = new Set(Object.values(save.fieldNotes).map((note) => note.destinationId));
    const suggestedId = this.suggestedDestination()?.id;
    return this.destinations.map((destination) => {
      const lightPrice = packingPresetPrice(destination, 'light');
      const matchingAnimals = animalsForDestination(this.animals(), destination);
      const preferredHabitat = destinationPhotoHabitats[destination.id];
      const islandLandAnimal = destination.id === 'madagascar' || destination.id === 'galapagos'
        ? matchingAnimals.find((animal) => (
          Boolean(animal.thumbnailUrl) && !animal.habitatTypes.some((habitat) => habitat === 'ocean' || habitat === 'deep sea')
        ))
        : null;
      const imageAnimal = islandLandAnimal ?? matchingAnimals.find((animal) => (
        Boolean(animal.thumbnailUrl) && animal.habitatTypes.includes(preferredHabitat)
      )) ?? matchingAnimals.find((animal) => Boolean(animal.thumbnailUrl)) ?? null;
      return {
        destination,
        imageAnimal,
        wildlifeLabel: destinationWildlifeLabels[destination.id] ?? destination.habitatTypes[0] ?? 'wildlife',
        lightPrice,
        visited: visited.has(destination.id),
        suggested: destination.id === suggestedId,
        selected: destination.id === this.selectedDestinationId(),
        unaffordable: save.budget < lightPrice,
      };
    });
  });
  private readonly expeditionPageSize = 4;
  protected readonly expeditionPage = signal(1);
  protected readonly hubPage = signal(1);
  protected readonly orderedExpeditionCards = computed(() => {
    const cards = this.expeditionCards();
    const suggestedIndex = cards.findIndex((card) => card.suggested);
    if (suggestedIndex <= 0) return cards;
    const suggested = cards[suggestedIndex];
    return [suggested, ...cards.slice(0, suggestedIndex), ...cards.slice(suggestedIndex + 1)];
  });
  protected readonly expeditionPageCount = computed(() => Math.max(1, Math.ceil(this.orderedExpeditionCards().length / this.expeditionPageSize)));
  protected readonly shownExpeditionPage = computed(() => Math.min(Math.max(this.expeditionPage(), 1), this.expeditionPageCount()));
  protected readonly visibleExpeditionCards = computed(() => {
    const start = (this.shownExpeditionPage() - 1) * this.expeditionPageSize;
    return this.orderedExpeditionCards().slice(start, start + this.expeditionPageSize);
  });
  protected readonly hubPageCount = computed(() => this.canWritePaper() ? 2 : 1);
  protected readonly shownHubPage = computed(() => Math.min(Math.max(this.hubPage(), 1), this.hubPageCount()));
  protected readonly openPaperId = signal<string | null>(null);
  protected readonly paperOrigin = signal<'hub' | 'catalogue'>('catalogue');
  protected readonly tabView = computed(() => this.activeView() === 'paper' ? this.paperOrigin() : this.activeView());
  protected readonly fieldNotesCurrent = computed(() => {
    const view = this.tabView();
    return view === 'basecamp' || view === 'expedition' || view === 'field-summary' || view === 'journey'
      || (view === 'hub' && this.shownHubPage() === 2);
  });
  protected readonly journalPlace = computed(() => {
    const trip = this.currentTrip();
    const view = this.activeView();
    if (!trip || trip.stage === 'complete' || view === 'hub' || view === 'map' || view === 'plan' || view === 'catalogue' || view === 'paper' || view === 'scenes') {
      return 'Vienna';
    }
    return this.destinations.find((destination) => destination.id === trip.destinationId)?.name ?? 'the field';
  });
  protected readonly openPaperReading = computed<PaperReading | null>(() => {
    const paper = this.save().papers.find((item) => item.id === this.openPaperId());
    return paper ? describePaper(paper, this.save().fieldNotes, this.animals(), this.destinations) : null;
  });
  protected readonly availableTrailNodes = computed(() => {
    const expedition = this.currentFieldDay();
    return expedition?.status === 'active' && !expedition.pendingEncounter && !expedition.pendingWeather
      ? nextTrailNodes(expedition)
      : [];
  });
  protected readonly nextStep = computed<NextStep | null>(() => deriveNextStep({
    save: this.save(),
    activeView: this.activeView(),
    selectedDestination: this.selectedDestination(),
    selectedPreset: this.selectedPreset(),
    plan: this.tripPlan(),
    fieldDayFoodCost: this.fieldDayFoodCost,
    hasNewFindings: this.fieldNoteCount() > 0,
    baseStipendAvailable: this.baseStipendAvailable(),
    animalRecords: this.animals(),
    knownVisitedDestinationIds: Object.keys(this.save().fieldNotes).length
      ? [...new Set(Object.values(this.save().fieldNotes).map((note) => note.destinationId))]
      : null,
    reachableTrailNodes: this.availableTrailNodes(),
  }));
  protected readonly showIntro = signal(false);
  protected readonly researchHint = this.fieldSession.researchHint;
  protected readonly hintsCompact = computed(() => this.uiPrefs.prefs().hintsCompact);
  protected readonly recommendedDestinationName = computed(() => findRecommendedFirstDestination().name);
  protected readonly tripSummaryAnimals = computed<TripSummaryAnimal[]>(() => {
    const log = this.uiPrefs.prefs().tripLog;
    if (!log) return [];
    return log.animalIds.map((id) => {
      const animal = this.animals().find((item) => item.id === id) ?? null;
      const note = this.save().fieldNotes[String(id)];
      return {
        id,
        commonName: animal?.commonName ?? `Animal #${id}`,
        scientificName: animal?.scientificName ?? null,
        thumbnailUrl: animal?.thumbnailUrl ?? null,
        levelLabel: note ? this.researchLevelLabel(note.level) : null,
      };
    });
  });
  protected readonly tripSummaryOpen = computed(() => {
    const log = this.uiPrefs.prefs().tripLog;
    return this.activeView() === 'hub' && !this.showIntro() && log !== null && !log.shown && this.save().journey === null;
  });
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
  protected readonly journeyStops = computed(() => {
    const journey = this.currentTrip();
    const leg = this.currentLeg();
    if (!journey?.legs.length || !leg) {
      return [];
    }
    const names = [journey.legs[0].from, ...journey.legs.map((item) => item.to)];
    let marked = false;
    return names.map((name) => {
      const current = !marked && name === leg.from;
      if (current) {
        marked = true;
      }
      return { name, current };
    });
  });
  protected readonly currentJourneyEvent = computed(() => {
    const eventId = this.currentTrip()?.pendingEventId;
    return eventId ? this.journeyEvents.find((event) => event.id === eventId) ?? null : null;
  });
  protected readonly tripPlan = computed<TripPlan | null>(() => {
    const destination = this.selectedDestination();
    const preset = this.selectedPreset();
    return destination && preset
      ? createPresetTripPlan(destination, preset, this.selectedGearIds(), this.save().ownedGearIds)
      : null;
  });
  protected readonly tripValidation = computed(() => {
    const destination = this.selectedDestination();
    const plan = this.tripPlan();
    return destination && plan ? validateTripPlan(destination, plan, this.save().budget) : { total: 0, errors: [] };
  });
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
    this.fieldSession.reset();
    this.selectedDestinationId.set(this.suggestedDestination()?.id ?? null);
    const journey = this.save().journey;
    if (journey) {
      this.activeView.set(journey.stage === 'basecamp'
        ? journey.expedition?.status === 'active' ? 'expedition' : journey.expedition?.status === 'summary' ? 'field-summary' : 'basecamp'
        : journey.stage === 'complete' ? 'hub' : 'journey');
      if (journey.expedition?.status === 'active' && !this.uiPrefs.prefs().firstFieldDayDone) {
        const wideScreen = typeof window === 'undefined' || window.innerWidth >= 1024;
        this.fieldSession.showTrailLegend.set(wideScreen);
      }
      if (journey.expedition?.status === 'active') {
        this.scrollCurrentTrailNodeIntoView();
      }
    } else if (!this.uiPrefs.prefs().onboardingDone) {
      this.showIntro.set(true);
    }
  }

  protected showInstitute(): void {
    this.hubPage.set(1);
    this.showView('hub');
  }

  protected openPaper(paperId: string): void {
    if (!this.save().papers.some((paper) => paper.id === paperId)) return;
    this.openPaperId.set(paperId);
    this.paperOrigin.set(this.activeView() === 'hub' ? 'hub' : 'catalogue');
    this.activeView.set('paper');
    this.scrollJournalToTop();
    this.focusAfterRender('paper-reader-title');
  }

  protected closePaper(): void {
    this.showView(this.paperOrigin());
  }

  protected showView(view: 'hub' | 'map' | 'catalogue'): void {
    this.openPaperId.set(null);
    if (view === 'map' && this.activeView() === 'hub') {
      const destinationId = this.suggestedDestination()?.id ?? null;
      this.selectedDestinationId.set(destinationId);
      this.selectedGearIds.set([]);
      this.selectedPreset.set(this.autoPreset(destinationId));
      this.revealExpedition(destinationId);
    }
    this.activeView.set(view);
    this.scrollJournalToTop();
  }

  protected setExpeditionPage(page: number): void {
    this.expeditionPage.set(Math.min(Math.max(page, 1), this.expeditionPageCount()));
  }

  protected setHubPage(page: number): void {
    this.hubPage.set(Math.min(Math.max(page, 1), this.hubPageCount()));
  }

  private revealExpedition(destinationId: string | null): void {
    if (!destinationId) return;
    const index = this.orderedExpeditionCards().findIndex((card) => card.destination.id === destinationId);
    if (index < 0) return;
    this.expeditionPage.set(Math.floor(index / this.expeditionPageSize) + 1);
  }

  protected handleNextStepAction(target: NextStepTarget): void {
    switch (target.action) {
      case 'open-world-map': {
        const destinationId = target.destinationId ?? this.suggestedDestination()?.id ?? null;
        this.showView('map');
        this.selectedDestinationId.set(destinationId);
        this.selectedGearIds.set([]);
        this.selectedPreset.set(this.autoPreset(destinationId));
        this.revealExpedition(destinationId);
        this.focusAfterRender(`expedition-card-${destinationId ?? ''}`);
        break;
      }
      case 'write-paper':
        this.hubPage.set(2);
        if (this.activeView() !== 'hub') this.showView('hub');
        this.focusAfterRender('paper-section-title');
        break;
      case 'accept-base-stipend':
        this.focusAfterRender('base-stipend-button');
        break;
      case 'choose-preset':
        this.openTripPlan();
        break;
      case 'choose-standard': {
        const destination = this.selectedDestination();
        if (!destination) break;
        const standardPrice = packingPresetPrice(destination, 'standard', this.selectedGearIds(), this.save().ownedGearIds);
        const preset: PackingPresetId = standardPrice <= this.save().budget ? 'standard' : 'light';
        this.selectedPreset.set(preset);
        this.activeView.set('plan');
        this.focusAfterRender(`packing-preset-${preset}`);
        break;
      }
      case 'depart':
        this.depart();
        this.focusNextStepControlAfterRender();
        break;
      case 'continue-journey':
        this.continueTrip();
        this.focusNextStepControlAfterRender();
        break;
      case 'start-field-day':
        this.startFieldDay();
        this.focusNextStepControlAfterRender();
        break;
      case 'return-to-vienna':
        this.returnToVienna();
        this.focusNextStepControlAfterRender();
        break;
      case 'back-to-camp':
        this.returnToCampFromGuidance();
        this.focusNextStepControlAfterRender();
        break;
      case 'continue-to-basecamp':
        this.returnToBasecamp();
        this.focusNextStepControlAfterRender();
        break;
    }
  }

  protected showCurrentField(): void {
    const status = this.currentFieldDay()?.status;
    this.activeView.set(status === 'active' ? 'expedition' : status === 'summary' ? 'field-summary' : 'basecamp');
    this.scrollJournalToTop();
    if (status === 'active') {
      this.scrollCurrentTrailNodeIntoView();
      this.scrollToFieldEventOnMobile();
    }
  }

  protected activeTripActionLabel(): string {
    const stage = this.currentTrip()?.stage;
    if (stage === 'outbound' || stage === 'returning') return 'Back to journey';
    if (stage === 'basecamp' && this.currentFieldDay()?.status === 'active') return 'Back to field day';
    if (stage === 'basecamp' && this.currentFieldDay()?.status === 'summary') return 'Back to day summary';
    return 'Return to base camp';
  }

  protected returnToActiveTrip(): void {
    const journey = this.currentTrip();
    if (!journey) return;
    if (journey.stage === 'outbound' || journey.stage === 'returning') {
      this.activeView.set('journey');
      this.scrollJournalToTop();
      return;
    }
    if (journey.stage === 'basecamp') {
      this.showCurrentField();
    }
  }

  protected showFieldScenes(): void {
    this.openPaperId.set(null);
    this.activeView.set('scenes');
    this.scrollJournalToTop();
    this.focusAfterRender('field-scenes-title');
  }

  protected showFieldNotes(): void {
    const stage = this.currentTrip()?.stage;
    if (stage === 'basecamp') {
      this.showCurrentField();
      return;
    }
    if (stage && stage !== 'complete') {
      this.activeView.set('journey');
      return;
    }
    this.hubPage.set(2);
    this.showView('hub');
    this.focusAfterRender('paper-section-title');
  }

  protected money(amount: number): string {
    return `EUR ${amount}`;
  }

  protected journeyChoiceCost(effect: EventEffect): string {
    return effectSummary(effect);
  }

  protected showFieldSummary(): void {
    this.activeView.set('field-summary');
    this.scrollJournalToTop();
  }

  protected returnToBasecamp(): void {
    this.activeView.set('basecamp');
  }

  protected startFieldDay(): void {
    const journey = this.currentTrip();
    if (!journey || journey.stage !== 'basecamp' || journey.food < this.fieldDayFoodCost) {
      return;
    }
    const seed = seedFromString(`${journey.randomState}:${this.save().day}:${journey.destinationId}`);
    const fieldDay = createFieldDay(journey, this.save().day, seed, this.tripDestination()?.habitatTypes ?? []);
    this.gameSave.update((save) => ({ ...save, journey: fieldDay }));
    const wideScreen = typeof window === 'undefined' || window.innerWidth >= 1024;
    this.fieldSession.showTrailLegend.set(!this.uiPrefs.prefs().firstFieldDayDone && wideScreen);
    this.activeView.set('expedition');
    this.scrollJournalToTop();
    this.scrollCurrentTrailNodeIntoView();
  }

  protected animalPhoto(animalId: number): { id: number; name: string; src: string } {
    const animal = this.animals().find((item) => item.id === animalId) ?? null;
    return { id: animalId, name: animal?.commonName ?? `Animal #${animalId}`, src: animal?.thumbnailUrl ?? '' };
  }

  protected formatCount(count: number, singular: string, plural?: string): string {
    return formatCount(count, singular, plural);
  }

  protected researchLevelLabel(level: ResearchLevel): string {
    return level[0].toUpperCase() + level.slice(1);
  }

  protected fieldEffectLabel(effect: EventEffect): string {
    return effectSummary(effect);
  }

  protected resourceUsageLabel(resources: DayResourcesUsed): string {
    return formatEffectSummary(resources, 'usage');
  }

  protected selectDestination(destinationId: string): void {
    if (this.currentTrip() || !this.destinations.some((destination) => destination.id === destinationId)) return;
    const changed = this.selectedDestinationId() !== destinationId;
    this.selectedDestinationId.set(destinationId);
    if (changed) {
      this.selectedGearIds.set([]);
      this.selectedPreset.set(this.autoPreset(destinationId));
    }
    this.revealExpedition(destinationId);
    this.activeView.set('map');
  }

  protected openTripPlan(): void {
    if (this.currentTrip() || !this.selectedDestination()) return;
    this.activeView.set('plan');
    this.focusAfterRender('packing-preset-group');
  }

  protected selectPreset(preset: PackingPresetId): void {
    if (this.currentTrip()) return;
    this.selectedPreset.set(preset);
    this.activeView.set('plan');
  }

  protected toggleExtra(id: string): void {
    if (this.currentTrip()) return;
    this.selectedGearIds.update((ids) => {
      if (ids.includes(id)) {
        return ids.filter((item) => item !== id);
      }
      return ids.length < 4 ? [...ids, id] : ids;
    });
  }

  protected depart(): void {
    const destination = this.selectedDestination();
    const plan = this.tripPlan();
    if (!destination || !plan || this.tripValidation().errors.length > 0) {
      return;
    }
    const seed = seedFromString(`${this.save().day}:${destination.id}:${this.save().budget}`);
    const journey = createOutboundJourney(destination, plan.gearIds, plan.food, plan.batteries, seed);
    const startDay = this.save().day;
    const budgetAtDeparture = this.save().budget;
    this.gameSave.update((save) => ({
      ...save,
      budget: save.budget - this.tripValidation().total,
      ownedGearIds: [...new Set([...save.ownedGearIds, ...plan.gearIds])],
      journey,
    }));
    this.uiPrefs.beginTrip({
      destinationId: destination.id,
      startDay,
      budgetAtDeparture,
      animalIds: [],
      shown: false,
    });
    this.activeView.set('journey');
    this.scrollJournalToTop();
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
      const endDay = this.save().day + result.daysAdvanced;
      if (!this.uiPrefs.prefs().tripLog) {
        this.uiPrefs.beginTrip(fallbackTripLog(this.save(), journey, endDay));
      }
      this.gameSave.update((save) => ({ ...save, day: endDay, journey: null }));
      this.hubPage.set(1);
      this.activeView.set('hub');
      this.scrollJournalToTop();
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
    this.scrollJournalToTop();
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
      this.scrollJournalToTop();
    }
  }

  private returnToCampFromGuidance(): void {
    const journey = this.currentTrip();
    if (!journey) return;
    const returnNode = this.availableTrailNodes().find((node) => node.type === 'return');
    if (returnNode) {
      const element = document.getElementById(`trail-map-node-${returnNode.id}`);
      element?.focus();
      return;
    }
    const result = finishFieldDay(journey, this.save().day);
    this.gameSave.update((save) => ({ ...save, day: result.day, journey: result.journey }));
    this.uiPrefs.markFirstFieldDayDone();
    this.rememberObservedAnimals(result.journey);
    this.activeView.set('field-summary');
  }

  private focusAfterRender(id: string): void {
    if (typeof document === 'undefined') return;
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
    window.setTimeout(() => {
      const element = document.getElementById(id);
      element?.scrollIntoView?.({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
      element?.focus();
    }, 0);
  }

  private focusNextStepControlAfterRender(): void {
    const step = this.nextStep();
    const targetId = step?.id === 'H1' || step?.id === 'H4'
      ? 'hub-map-action'
      : step?.id === 'H2'
        ? 'paper-section-title'
        : step?.id === 'H3'
          ? 'base-stipend-button'
          : step?.id === 'M2'
            ? 'packing-preset-group'
            : step?.id === 'M1' || step?.id === 'M3'
              ? 'expedition-card-grid-title'
              : step?.id === 'N0'
                ? 'packing-preset-standard'
                : step?.id === 'N1'
                  ? 'packing-preset-group'
                  : step?.id === 'N2'
                    ? 'depart-button'
                    : step?.id === 'J1'
                      ? 'next-step-bar'
                      : step?.id === 'J2' || step?.id === 'J3'
                        ? 'journey-continue-button'
                        : step?.id === 'B1'
                          ? 'start-field-day-button'
                          : step?.id === 'B2' || step?.id === 'B3'
                            ? 'return-to-vienna-button'
                            : step?.id === 'T1' || step?.id === 'T2' || step?.id === 'T3' || step?.id === 'T4'
                              ? 'next-step-bar'
                              : step?.id === 'T5'
                                ? 'next-step-bar-action'
                                : step?.id === 'D1'
                                  ? 'next-step-bar-action'
                                  : 'next-step-bar';
    this.focusAfterRender(targetId);
  }

  private scrollJournalToTop(): void {
    if (typeof window === 'undefined') return;
    if (!navigator.userAgent.includes('jsdom')) {
      window.scrollTo(0, 0);
    }
    document.querySelectorAll('.journal-page').forEach((page) => {
      page.scrollTop = 0;
    });
  }

  private scrollCurrentTrailNodeIntoView(): void {
    if (typeof document === 'undefined' || navigator.userAgent.includes('jsdom')) return;
    const reveal = () => {
      const nodeId = this.currentFieldDay()?.currentNodeId;
      const node = nodeId ? document.getElementById(`trail-map-node-${nodeId}`) : null;
      const scroller = node?.closest('.trail-map-scroll');
      if (!node || !(scroller instanceof HTMLElement)) return;
      const nodeBox = node.getBoundingClientRect();
      const scrollBox = scroller.getBoundingClientRect();
      scroller.scrollTop += nodeBox.top - scrollBox.top - (scrollBox.height / 2) + (nodeBox.height / 2);
      if (this.fieldEventNeedsMobileScroll()) return;
      const page = scroller.closest('.journal-page');
      const visibleNode = node.getBoundingClientRect();
      if (page instanceof HTMLElement && page.scrollHeight > page.clientHeight + 4) {
        const pageBox = page.getBoundingClientRect();
        if (visibleNode.top < pageBox.top + 8 || visibleNode.bottom > pageBox.bottom - 8) {
          page.scrollTop += visibleNode.top - pageBox.top - (pageBox.height / 2) + (visibleNode.height / 2);
        }
      }
      const placed = node.getBoundingClientRect();
      if (placed.top < 8 || placed.bottom > window.innerHeight - 8) {
        node.scrollIntoView({ block: 'center', inline: 'nearest' });
      }
    };
    window.requestAnimationFrame(() => window.requestAnimationFrame(reveal));
  }

  private fieldEventNeedsMobileScroll(): boolean {
    const expedition = this.currentFieldDay();
    return typeof window !== 'undefined'
      && window.innerWidth <= 600
      && Boolean(expedition && (expedition.pendingEncounter || expedition.pendingWeather));
  }

  private scrollToFieldEventOnMobile(): void {
    if (!this.fieldEventNeedsMobileScroll()) return;
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
      document.getElementById('field-event-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }));
  }

  protected resetGame(): void {
    if (window.confirm('Start a new game? Your current institute save will be reset.')) {
      this.gameSave.reset();
      this.selectedDestinationId.set(this.suggestedDestination()?.id ?? null);
      this.selectedPreset.set(null);
      this.selectedGearIds.set([]);
      this.openPaperId.set(null);
      this.institutePage()?.resetDesk();
      this.instituteDesk.reset();
      this.archiveUi.reset();
      this.fieldSession.reset();
      this.expeditionPage.set(1);
      this.hubPage.set(1);
      this.showIntro.set(false);
      this.uiPrefs.clearTripLog();
      this.activeView.set('hub');
    }
  }

  protected completeIntro(): void {
    this.uiPrefs.setOnboardingDone(true);
    this.showIntro.set(false);
  }

  protected replayIntro(): void {
    this.showIntro.set(true);
  }

  protected setHintsCompact(value: boolean): void {
    this.uiPrefs.setHintsCompact(value);
  }

  protected summaryDestinationName(): string {
    const destinationId = this.uiPrefs.prefs().tripLog?.destinationId;
    return this.destinations.find((destination) => destination.id === destinationId)?.name ?? destinationId ?? '';
  }

  protected summaryStartDay(): number | null {
    return this.uiPrefs.prefs().tripLog?.startDay ?? null;
  }

  protected summaryDaysAway(): number | null {
    const startDay = this.summaryStartDay();
    return startDay === null ? null : this.save().day - startDay;
  }

  protected summaryFundsSpent(): number | null {
    const budgetAtDeparture = this.uiPrefs.prefs().tripLog?.budgetAtDeparture;
    return budgetAtDeparture === null || budgetAtDeparture === undefined ? null : Math.max(0, budgetAtDeparture - this.save().budget);
  }

  protected summaryHasFindings(): boolean {
    return Object.values(this.save().fieldNotes).some(hasNewFindings);
  }

  protected closeTripSummary(): void {
    this.uiPrefs.markTripShown();
  }

  protected writePaperFromSummary(): void {
    this.closeTripSummary();
    this.hubPage.set(2);
    this.showView('hub');
    this.focusAfterRender('paper-section-title');
  }

  protected exploreFromSummary(): void {
    this.closeTripSummary();
    this.showView('map');
  }

  private autoPreset(destinationId: string | null): PackingPresetId | null {
    if (!destinationId || !isFreshGame(this.save())) return null;
    const suggested = findRecommendedFirstDestination();
    if (destinationId !== suggested.id) return null;
    return presetForFreshSuggestedCard(this.save().budget, suggested);
  }

  private rememberObservedAnimals(journey: JourneyState): void {
    const met = journey.expedition?.summary?.animalsMet ?? journey.expedition?.animalsMet ?? [];
    this.uiPrefs.recordObservedAnimals(met);
  }

  private destinationSuggestion(): Destination | null {
    const save = this.save();
    const notes = Object.values(save.fieldNotes);
    if (notes.length === 0) {
      return findRecommendedFirstDestination();
    }

    const visited = new Set(notes.map((note) => note.destinationId));
    const affordableNew = this.destinations.find((destination) => (
      !visited.has(destination.id) && packingPresetPrice(destination, 'light') <= save.budget
    ));
    if (affordableNew) return affordableNew;

    const lastVisit = [...notes].sort((left, right) => right.lastResearchedDay - left.lastResearchedDay)[0];
    return this.destinations.find((destination) => destination.id === lastVisit?.destinationId)
      ?? findRecommendedFirstDestination();
  }
}

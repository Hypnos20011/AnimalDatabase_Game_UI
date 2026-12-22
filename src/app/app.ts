import { Component, computed, inject, signal } from '@angular/core';
import { AnimalApiService } from './data/animal-api.service';
import { animalsForDestination, DESTINATIONS } from './data/game-data';
import {
  addFieldNote,
  currentDayPart,
  createFieldDay,
  finishFieldDay,
  enterTrailNode,
  getAnimalHint,
  getEncounterChoices,
  getWeatherChoices,
  nextTrailNodes,
  ResearchAward,
  resolveFieldEncounter,
  resolveWeatherChoice,
} from './data/expedition-system';
import { EXPEDITION_CONFIG } from './data/expedition-data';
import { formatCount, formatEffectSummary } from './data/effect-format';
import { daylightHoursRemaining, fieldTimeIcon, FieldTimeIcon } from './data/field-time';
import {
  DayResourcesUsed,
  Destination,
  EventEffect,
  FieldExpedition,
  FieldNote,
  GameAnimal,
  JourneyState,
  ResearchLevel,
  ResearchPaper,
  TrailNode,
} from './data/game.models';
import { GameSaveService } from './data/game-save.service';
import { BASE_STIPEND_CONFIG, canReceiveBaseStipend, receiveBaseStipend } from './data/institute-support';
import { GuidanceView, NextStep, NextStepTarget, nextStep as deriveNextStep, recommendedFirstDestination as findRecommendedFirstDestination } from './data/guidance';
import { researchProgressLine } from './data/onboarding-copy';
import { createPresetTripPlan, packingPresetPrice, PackingPresetId, presetForFreshSuggestedCard } from './data/packing-presets';
import { fallbackTripLog } from './data/trip-log';
import { isFreshGame, UiPrefsService } from './data/ui-prefs.service';
import { createTrailMapLayout, TrailMapNodeView } from './data/trail-map';
import { PUBLISHING_CONFIG } from './data/publishing-data';
import {
  calculatePaperRewards,
  canPublishAtInstitute,
  createPaperResultText,
  hasNewFindings,
  PaperRewardPreview,
  PaperSelection,
} from './data/publishing-system';
import { GEAR, JOURNEY_EVENTS } from './data/trip-data';
import { ExpeditionCardGridComponent, ExpeditionCardView } from './ui/expedition-card-grid/expedition-card-grid.component';
import { HandwrittenNoteComponent } from './ui/journal/handwritten-note.component';
import { IndexCardComponent } from './ui/journal/index-card.component';
import { InkStampComponent } from './ui/journal/ink-stamp.component';
import { ResourceTabComponent } from './ui/journal/resource-tab.component';
import { PageTurnerComponent } from './ui/journal/page-turner.component';
import { SectionLabelComponent } from './ui/journal/section-label.component';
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

interface CatalogueEntry {
  note: FieldNote;
  animal: GameAnimal | null;
  destination: Destination | null;
}

interface JournalPhoto {
  id: number;
  src: string;
  alt: string;
  caption: string;
  label: string;
}

interface RecentPage {
  day: number;
  text: string;
}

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
  imports: [ExpeditionCardGridComponent, HandwrittenNoteComponent, IndexCardComponent, InkStampComponent, IntroCardsComponent, NextStepBarComponent, PackingPresetPickerComponent, PageTurnerComponent, ResearchHintComponent, ResourceTabComponent, SectionLabelComponent, SettingsMenuComponent, StampButtonDirective, TapedPhotoComponent, TripSummaryComponent],
  selector: 'app-root',
  templateUrl: './app-view.html',
})
export class App {
  private readonly animalApi = inject(AnimalApiService);
  private readonly gameSave = inject(GameSaveService);
  private readonly uiPrefs = inject(UiPrefsService);
  protected readonly activeView = signal<GuidanceView>('hub');
  protected readonly destinations = DESTINATIONS;
  protected readonly gear = GEAR;
  protected readonly publishingConfig = PUBLISHING_CONFIG;
  protected readonly fieldDayFoodCost = EXPEDITION_CONFIG.fieldDay.foodCost;
  protected readonly journeyEvents = JOURNEY_EVENTS;
  protected readonly selectedDestinationId = signal<string | null>('scottish-highlands');
  protected readonly selectedPreset = signal<PackingPresetId | null>(null);
  protected readonly selectedDestination = computed(() =>
    this.destinations.find((destination) => destination.id === this.selectedDestinationId()) ?? null,
  );
  protected readonly save = this.gameSave.save;
  protected readonly baseStipendConfig = BASE_STIPEND_CONFIG;
  protected readonly baseStipendAvailable = computed(() => this.activeView() === 'hub' && canReceiveBaseStipend(this.save()));
  protected readonly baseStipendReceived = signal(false);
  protected readonly selectedGearIds = signal<string[]>([]);
  protected readonly animals = this.animalApi.animals;
  protected readonly isLoadingAnimals = this.animalApi.loading;
  protected readonly animalsUnavailable = this.animalApi.failed;
  protected readonly dayLabel = computed(() => `Day ${this.save().day}`);
  protected readonly budgetLabel = computed(() => this.money(this.save().budget));
  protected readonly currentTrip = computed(() => this.save().journey);
  protected readonly currentFieldDay = computed<FieldExpedition | null>(() => this.currentTrip()?.expedition ?? null);
  protected readonly fieldNoteCount = computed(() => Object.values(this.save().fieldNotes).filter(hasNewFindings).length);
  protected readonly hasAnyFieldNotes = computed(() => Object.keys(this.save().fieldNotes).length > 0);
  protected readonly instituteProgress = computed(() => {
    const save = this.save();
    const latestNote = Object.values(save.fieldNotes).sort((left, right) => right.lastResearchedDay - left.lastResearchedDay)[0];
    const lastPaper = save.papers.at(-1);
    const paperNote = lastPaper ? save.fieldNotes[String(lastPaper.animals[0]?.animalId)] : undefined;
    const destinationId = this.currentTrip()?.destinationId ?? latestNote?.destinationId ?? paperNote?.destinationId;
    const destinationName = this.destinations.find((destination) => destination.id === destinationId)?.name ?? 'the field';
    if (save.papers.length > 0) {
      return {
        heading: 'Welcome back to Vienna.',
        briefingHeading: 'Research milestones',
        body: `You have published ${formatCount(save.papers.length, 'paper')}. Your most recent field notes come from ${destinationName}.`,
        prompt: `Your most recent field notes are from ${destinationName}.`,
      };
    }
    if (this.fieldNoteCount() > 0) {
      return {
        heading: 'Your field notes are back in Vienna.',
        briefingHeading: 'Field notes to review',
        body: `Field notes from ${destinationName} are ready to review and shape into a paper.`,
        prompt: `Your unpublished field notes from ${destinationName} are waiting at the institute.`,
      };
    }
    if (save.day > 1 || this.currentTrip()) {
      if (!latestNote) {
        return {
          heading: 'Welcome back to Vienna.',
          briefingHeading: 'Plan your next expedition',
          body: 'Plan your next expedition whenever you are ready.',
          prompt: 'Plan your next expedition whenever you are ready.',
        };
      }
      return {
        heading: 'Welcome back to Vienna.',
        briefingHeading: 'Plan your next expedition',
        body: `Your last field visit was to ${destinationName}. You can plan another expedition whenever you are ready.`,
        prompt: `Your last field visit reached ${destinationName}.`,
      };
    }
    return {
      heading: 'Welcome to Vienna.',
      briefingHeading: 'Ready to explore',
      body: 'The institute is ready for its first field visit.',
      prompt: 'A first expedition can begin whenever you are ready.',
    };
  });
  protected readonly paperCandidates = computed(() => Object.values(this.save().fieldNotes)
    .map((note) => ({
      note,
      animal: this.animals().find((item) => item.id === note.animalId) ?? null,
      destination: this.destinations.find((item) => item.id === note.destinationId) ?? null,
      hasNewFindings: hasNewFindings(note),
    }))
    .sort((left, right) => (left.animal?.commonName ?? `Animal ${left.note.animalId}`)
      .localeCompare(right.animal?.commonName ?? `Animal ${right.note.animalId}`, 'en')));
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
  protected readonly suggestedCard = computed(() => this.expeditionCards().find((card) => card.suggested) ?? null);
  private readonly expeditionPageSize = 4;
  private readonly cataloguePageSize = 4;
  private readonly paperPageSize = 4;
  protected readonly expeditionPage = signal(1);
  protected readonly cataloguePage = signal(1);
  protected readonly hubPage = signal(1);
  protected readonly paperPage = signal(1);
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
  protected readonly paperPageCount = computed(() => Math.max(1, Math.ceil(this.paperCandidates().length / this.paperPageSize)));
  protected readonly shownPaperPage = computed(() => Math.min(Math.max(this.paperPage(), 1), this.paperPageCount()));
  protected readonly visiblePaperCandidates = computed(() => {
    const start = (this.shownPaperPage() - 1) * this.paperPageSize;
    return this.paperCandidates().slice(start, start + this.paperPageSize);
  });
  protected readonly cataloguePageCount = computed(() => Math.max(1, Math.ceil(this.filteredCatalogueEntries().length / this.cataloguePageSize)));
  protected readonly shownCataloguePage = computed(() => Math.min(Math.max(this.cataloguePage(), 1), this.cataloguePageCount()));
  protected readonly visibleCatalogueEntries = computed(() => {
    const start = (this.shownCataloguePage() - 1) * this.cataloguePageSize;
    return this.filteredCatalogueEntries().slice(start, start + this.cataloguePageSize);
  });
  protected readonly visitedDestinationIds = computed(() => new Set(Object.values(this.save().fieldNotes).map((note) => note.destinationId)));
  protected readonly viennaLeft = 54.53;
  protected readonly viennaTop = 23.22;
  protected readonly fieldNotesCurrent = computed(() => {
    const view = this.activeView();
    return view === 'basecamp' || view === 'expedition' || view === 'field-summary' || view === 'journey'
      || (view === 'hub' && this.shownHubPage() === 2);
  });
  protected readonly journalPlace = computed(() => {
    const trip = this.currentTrip();
    const view = this.activeView();
    if (!trip || trip.stage === 'complete' || view === 'hub' || view === 'map' || view === 'plan' || view === 'catalogue') {
      return 'Vienna';
    }
    return this.destinations.find((destination) => destination.id === trip.destinationId)?.name ?? 'the field';
  });
  protected readonly journalPhotos = computed<JournalPhoto[]>(() => Object.values(this.save().fieldNotes)
    .sort((left, right) => right.lastResearchedDay - left.lastResearchedDay)
    .slice(0, 2)
    .map((note) => {
      const animal = this.animals().find((item) => item.id === note.animalId) ?? null;
      const name = animal?.commonName ?? `Animal #${note.animalId}`;
      return {
        id: note.animalId,
        src: animal?.thumbnailUrl ?? '',
        alt: name,
        caption: name,
        label: this.researchLevelLabel(note.level),
      };
    }));
  protected readonly recentPages = computed<RecentPage[]>(() => {
    const save = this.save();
    const pages: RecentPage[] = save.papers.map((paper) => {
      const names = paper.animals.map((animal) => this.animals().find((item) => item.id === animal.animalId)?.commonName ?? `Animal #${animal.animalId}`).join(', ');
      return { day: paper.day, text: `Day ${paper.day} · Paper on ${names} accepted` };
    });
    const latestByDestination = new Map<string, number>();
    for (const note of Object.values(save.fieldNotes)) {
      const current = latestByDestination.get(note.destinationId) ?? 0;
      if (note.lastResearchedDay > current) latestByDestination.set(note.destinationId, note.lastResearchedDay);
    }
    for (const [destinationId, day] of latestByDestination) {
      const name = this.destinations.find((destination) => destination.id === destinationId)?.name ?? destinationId;
      pages.push({ day, text: `Day ${day} · Notes from ${name}` });
    }
    return pages.sort((left, right) => right.day - left.day).slice(0, 4);
  });
  protected readonly selectedPaperAnimalIds = signal<number[]>([]);
  protected readonly selectedPaperAnimals = computed<PaperSelection[]>(() => this.selectedPaperAnimalIds()
    .map((animalId) => {
      const note = this.save().fieldNotes[String(animalId)];
      return note ? { note, animal: this.animals().find((item) => item.id === animalId) ?? null } : null;
    })
    .filter((selection): selection is PaperSelection => selection !== null));
  protected readonly paperRewardPreview = computed<PaperRewardPreview | null>(() => {
    const selection = this.selectedPaperAnimals();
    if (selection.length === 0) return null;
    try {
      return calculatePaperRewards(selection, this.save().reputation);
    } catch {
      return null;
    }
  });
  protected readonly paperResult = signal<{ text: string; paper: ResearchPaper } | null>(null);
  protected readonly catalogueSearch = signal('');
  protected readonly catalogueLevelFilter = signal<'all' | ResearchLevel>('all');
  protected readonly cataloguePublicationFilter = signal<'all' | 'published' | 'unpublished'>('all');
  protected readonly catalogueDestinationFilter = signal('all');
  protected readonly catalogueSort = signal<'name' | 'recent'>('name');
  protected readonly catalogueEntries = computed(() => Object.values(this.save().fieldNotes)
    .map((note) => ({
      note,
      animal: this.animals().find((item) => item.id === note.animalId) ?? null,
      destination: this.destinations.find((item) => item.id === note.destinationId) ?? null,
    })));
  protected readonly filteredCatalogueEntries = computed(() => {
    const search = this.catalogueSearch().trim().toLocaleLowerCase('en');
    const level = this.catalogueLevelFilter();
    const publication = this.cataloguePublicationFilter();
    const destination = this.catalogueDestinationFilter();
    const filtered = this.catalogueEntries().filter(({ note, animal }) => {
      const matchesSearch = !search || `${animal?.commonName ?? ''} ${animal?.scientificName ?? ''}`.toLocaleLowerCase('en').includes(search);
      const matchesLevel = level === 'all' || note.level === level;
      const isPublished = !hasNewFindings(note) && note.publishedLevel !== null;
      const matchesPublication = publication === 'all' || (publication === 'published' ? isPublished : !isPublished);
      const matchesDestination = destination === 'all' || note.destinationId === destination;
      return matchesSearch && matchesLevel && matchesPublication && matchesDestination;
    });
    return filtered.sort((left, right) => this.catalogueSort() === 'recent'
      ? right.note.lastResearchedDay - left.note.lastResearchedDay || this.catalogueAnimalName(left).localeCompare(this.catalogueAnimalName(right), 'en')
      : this.catalogueAnimalName(left).localeCompare(this.catalogueAnimalName(right), 'en'));
  });
  protected readonly catalogueLevelCounts = computed(() => {
    const notes = Object.values(this.save().fieldNotes);
    return {
      sighted: notes.filter((note) => note.level === 'sighted').length,
      studied: notes.filter((note) => note.level === 'studied').length,
      documented: notes.filter((note) => note.level === 'fully documented').length,
    };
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
  protected readonly trailMapLayout = computed(() => {
    const expedition = this.currentFieldDay();
    return expedition
      ? createTrailMapLayout(expedition, this.availableTrailNodes().map((node) => node.id))
      : null;
  });
  protected readonly animalsSeenToday = computed(() => (this.currentFieldDay()?.animalsMet ?? []).map((id) => this.animalPhoto(id)));
  protected readonly selectedEncounterChoice = signal<'approach' | 'photo' | 'wait' | 'handle' | 'leave' | null>(null);
  protected readonly showTrailLegend = signal(false);
  protected readonly showIntro = signal(false);
  protected readonly researchHint = signal<string | null>(null);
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
  protected readonly currentFieldDayPart = computed(() => {
    const expedition = this.currentFieldDay();
    return expedition ? currentDayPart(expedition.hoursRemaining) : 'morning';
  });
  protected readonly encounterChoices = computed(() => {
    const expedition = this.currentFieldDay();
    const animal = expedition?.pendingEncounter;
    return expedition && animal
      ? getEncounterChoices(animal, {
        dayPart: currentDayPart(expedition.hoursRemaining),
        hoursRemaining: expedition.hoursRemaining,
        energy: expedition.energy,
        batteries: expedition.batteries,
        reputation: this.save().reputation,
        gearIds: this.currentTrip()?.gearIds ?? [],
      })
      : [];
  });
  protected readonly weatherChoices = computed(() => {
    const expedition = this.currentFieldDay();
    const hasHeadlamp = this.currentTrip()?.gearIds.includes('headlamp') ?? false;
    return expedition?.pendingWeather ? getWeatherChoices(expedition.pendingWeather, expedition.hoursRemaining, hasHeadlamp) : [];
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
    this.selectedDestinationId.set(this.suggestedDestination()?.id ?? null);
    const journey = this.save().journey;
    if (journey) {
      this.activeView.set(journey.stage === 'basecamp'
        ? journey.expedition?.status === 'active' ? 'expedition' : journey.expedition?.status === 'summary' ? 'field-summary' : 'basecamp'
        : journey.stage === 'complete' ? 'hub' : 'journey');
      if (journey.expedition?.status === 'active' && !this.uiPrefs.prefs().firstFieldDayDone) {
        this.showTrailLegend.set(true);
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

  protected showView(view: 'hub' | 'map' | 'catalogue'): void {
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

  protected setPaperPage(page: number): void {
    this.paperPage.set(Math.min(Math.max(page, 1), this.paperPageCount()));
  }

  protected setCataloguePage(page: number): void {
    this.cataloguePage.set(Math.min(Math.max(page, 1), this.cataloguePageCount()));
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

  protected pinLeft(destination: Destination): number {
    return (destination.mapX / 1024) * 100;
  }

  protected pinTop(destination: Destination): number {
    return (destination.mapY / 512) * 100;
  }

  protected money(amount: number): string {
    return `EUR ${amount}`;
  }

  protected journeyChoiceCost(effect: EventEffect): string {
    return effectSummary(effect);
  }

  protected fieldHoursNote(): string {
    return 'A field day lasts 12 field hours. Without a headlamp, work ends after 10 hours of daylight.';
  }

  protected researchLevelGuide(): string {
    return 'Sighted starts at 1 research point. Studied starts at 4. Fully documented starts at 8.';
  }

  protected paperStampDetail(text: string, grant: number): string {
    const journal = text.match(/accepted by the (.+)\.$/)?.[1];
    return journal ? `${journal} · ${this.money(grant)}` : text;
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
    this.showTrailLegend.set(!this.uiPrefs.prefs().firstFieldDayDone && wideScreen);
    this.activeView.set('expedition');
    this.scrollJournalToTop();
    this.scrollCurrentTrailNodeIntoView();
  }

  protected chooseTrailNode(nodeId: string): void {
    const journey = this.currentTrip();
    const destination = this.tripDestination();
    if (!journey || !destination) {
      return;
    }
    const pool = animalsForDestination(this.animals(), destination);
    this.applyFieldTransition(enterTrailNode(journey, nodeId, pool, this.save().day));
  }

  protected chooseEncounterAction(choiceId: 'approach' | 'photo' | 'wait' | 'handle' | 'leave'): void {
    const journey = this.currentTrip();
    const expedition = this.currentFieldDay();
    const animal = expedition?.pendingEncounter;
    if (!journey || !expedition || !animal) {
      return;
    }
    const result = resolveFieldEncounter(journey, animal, choiceId, this.save().day, this.save().reputation);
    this.applyFieldTransition(result.transition, result.outcome.effects.reputation ?? 0);
    this.selectedEncounterChoice.set(null);
  }

  protected selectEncounterChoice(choiceId: 'approach' | 'photo' | 'wait' | 'handle' | 'leave'): void {
    if (this.encounterChoices().some((choice) => choice.id === choiceId && choice.enabled)) {
      this.selectedEncounterChoice.set(choiceId);
    }
  }

  protected observeSelectedEncounter(): void {
    const choiceId = this.selectedEncounterChoice();
    if (choiceId) this.chooseEncounterAction(choiceId);
  }

  protected encounterChoiceCostLines(choiceId: 'approach' | 'photo' | 'wait' | 'handle' | 'leave'): string[] {
    const energy = EXPEDITION_CONFIG.energy;
    const encounter = EXPEDITION_CONFIG.encounter;
    switch (choiceId) {
      case 'approach':
        return [`${encounter.approachHours} h`, `${energy.approachCost} energy`];
      case 'photo':
        return [formatCount(encounter.photoBatteryCost, 'battery', 'batteries')];
      case 'wait':
        return [`${encounter.waitHours[0]}-${encounter.waitHours[1]} h`, `${energy.waitCost} energy`];
      case 'handle':
        return [`${energy.handlingCost} energy`];
      case 'leave':
        return ['No cost'];
    }
  }

  protected encounterChoiceCostAriaLabel(choiceId: 'approach' | 'photo' | 'wait' | 'handle' | 'leave'): string {
    const energy = EXPEDITION_CONFIG.energy;
    const encounter = EXPEDITION_CONFIG.encounter;
    switch (choiceId) {
      case 'approach':
        return `${formatCount(encounter.approachHours, 'hour')} · ${formatCount(energy.approachCost, 'energy point', 'energy points')}`;
      case 'photo':
        return formatCount(encounter.photoBatteryCost, 'battery', 'batteries');
      case 'wait':
        return `${encounter.waitHours[0]}-${encounter.waitHours[1]} hours · ${formatCount(energy.waitCost, 'energy point', 'energy points')}`;
      case 'handle':
        return formatCount(energy.handlingCost, 'energy point', 'energy points');
      case 'leave':
        return 'No cost';
    }
  }

  protected encounterChoiceDescription(choiceId: 'approach' | 'photo' | 'wait' | 'handle' | 'leave'): string {
    switch (choiceId) {
      case 'approach': return 'Move closer to observe from a short distance.';
      case 'photo': return 'Take a photograph from a respectful distance.';
      case 'wait': return 'Stay still and watch quietly.';
      case 'handle': return 'Handle the animal with care.';
      case 'leave': return 'Step away without disturbing it.';
    }
  }

  protected encounterIconId(choiceId: 'approach' | 'photo' | 'wait' | 'handle' | 'leave'): string {
    return `#icon-${choiceId}`;
  }

  protected trailIconId(type: TrailNode['type']): string {
    switch (type) {
      case 'trailhead': return '#icon-trailhead';
      case 'return': return '#icon-camp';
      case 'encounter': return '#icon-animal';
      case 'field-sign': return '#icon-field-sign';
      case 'rest': return '#icon-rest';
      case 'weather': return '#icon-weather';
      case 'mishap': return '#icon-rocky-ground';
      case 'quiet-spot': return '#icon-quiet-spot';
    }
    return '#icon-field-sign';
  }

  protected fieldPanelOpen(): boolean {
    const expedition = this.currentFieldDay();
    return Boolean(expedition && (expedition.pendingEncounter || expedition.pendingWeather || expedition.lastOutcome));
  }

  protected trailShowsHabitat(kind: 'trees' | 'river' | 'path'): boolean {
    const habitats = (this.tripDestination()?.habitatTypes ?? []).map((habitat) => habitat.toLowerCase());
    const matches = (needles: readonly string[]) => habitats.some((habitat) => needles.some((needle) => habitat.includes(needle)));
    if (kind === 'trees') return matches(['forest', 'woodland', 'jungle', 'mangrove']);
    if (kind === 'river') return matches(['freshwater', 'wetland', 'river', 'lake', 'swamp', 'stream', 'mangrove']);
    return matches(['grassland', 'savanna', 'scrub', 'desert', 'mountain', 'forest', 'trail', 'path', 'woodland']);
  }

  protected trailDecorPath(layout: { nodes: { node: TrailNode; x: number; y: number }[] }): string {
    const start = layout.nodes.find((node) => node.node.type === 'trailhead');
    const camp = layout.nodes.find((node) => node.node.type === 'return');
    if (!start || !camp) return '';
    const midY = (start.y + camp.y) / 2;
    return `M ${start.x} ${start.y} C ${start.x} ${midY}, ${camp.x} ${midY}, ${camp.x} ${camp.y}`;
  }

  protected trailMarginNotes(): string[] {
    const layout = this.trailMapLayout();
    if (!layout) return [];
    const notes: string[] = [];
    const current = layout.nodes.find((node) => node.state === 'current');
    if (current) {
      notes.push(current.node.label);
      const description = current.node.type === 'trailhead' || current.node.type === 'return'
        ? null
        : EXPEDITION_CONFIG.nodes[current.node.type].description;
      if (description) notes.push(description);
      else notes.push(this.phaseLabel(current.node.phase));
    }
    if (layout.nodes.some((node) => node.node.type === 'return')) notes.push('back before dark');
    return notes.slice(0, 3);
  }

  protected animalPhoto(animalId: number): { id: number; name: string; src: string } {
    const animal = this.animals().find((item) => item.id === animalId) ?? null;
    return { id: animalId, name: animal?.commonName ?? `Animal #${animalId}`, src: animal?.thumbnailUrl ?? '' };
  }

  protected encounterCaption(): string {
    const habitat = this.tripDestination()?.habitatTypes[0] ?? '';
    const time = this.phaseLabel(this.currentFieldDayPart());
    return [habitat, time].filter((part) => part.length > 0).join(' · ');
  }

  protected encounterAnnotations(animal: GameAnimal): string[] {
    const notes: string[] = [];
    if (animal.activityPattern === 'Nocturnal') notes.push('active at night');
    else if (animal.activityPattern === 'Diurnal') notes.push('active by day');
    else if (animal.activityPattern === 'Crepuscular') notes.push('active at dusk');
    else if (animal.activityPattern === 'Cathemeral') notes.push('active day and night');
    notes.push(`Skittishness: ${animal.skittishness}`);
    const habitat = animal.habitatTypes[0] ?? animal.habitat;
    if (habitat) notes.push(habitat);
    return notes;
  }

  protected encounterResearchLabel(animal: GameAnimal): string | null {
    const note = this.save().fieldNotes[String(animal.id)];
    return note ? this.researchLevelLabel(note.level) : null;
  }

  protected timeIconId(): string {
    const icon: FieldTimeIcon = fieldTimeIcon(this.currentFieldDayPart());
    return `#icon-time-${icon}`;
  }

  protected daylightHoursLeft(expedition: FieldExpedition): number {
    return daylightHoursRemaining(expedition.hoursRemaining);
  }

  protected selectTrailMapNode(node: TrailMapNodeView): void {
    if (node.state === 'reachable' && this.isTrailNodeAvailable(node.node.id)) {
      this.chooseTrailNode(node.node.id);
    }
  }

  protected handleTrailMapNodeKeydown(event: KeyboardEvent, node: TrailMapNodeView): void {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.selectTrailMapNode(node);
    }
  }

  protected toggleTrailLegend(): void {
    this.showTrailLegend.update((isOpen) => !isOpen);
  }

  protected formatCount(count: number, singular: string, plural?: string): string {
    return formatCount(count, singular, plural);
  }

  protected chooseWeatherAction(choiceId: string): void {
    const journey = this.currentTrip();
    if (!journey) {
      return;
    }
    const result = resolveWeatherChoice(journey, choiceId, this.save().day);
    this.applyFieldTransition({ ...result, award: null });
  }

  protected isTrailNodeAvailable(nodeId: string): boolean {
    return this.availableTrailNodes().some((node) => node.id === nodeId);
  }


  protected catalogueAnimalName(entry: CatalogueEntry): string {
    return entry.animal?.commonName ?? `Animal #${entry.note.animalId}`;
  }

  protected researchLevelLabel(level: ResearchLevel): string {
    return level[0].toUpperCase() + level.slice(1);
  }

  protected isNotePublished(note: FieldNote): boolean {
    return note.publishedLevel !== null && !hasNewFindings(note);
  }

  protected isPaperAnimalSelected(animalId: number): boolean {
    return this.selectedPaperAnimalIds().includes(animalId);
  }

  protected togglePaperAnimal(animalId: number, selected: boolean): void {
    const note = this.save().fieldNotes[String(animalId)];
    if (!this.canWritePaper() || !note || !hasNewFindings(note)) return;
    this.paperResult.set(null);
    this.selectedPaperAnimalIds.update((ids) => {
      if (!selected) return ids.filter((id) => id !== animalId);
      if (ids.includes(animalId) || ids.length >= PUBLISHING_CONFIG.paperSize.maximum) return ids;
      return [...ids, animalId];
    });
  }

  protected publishPaper(): void {
    const selection = this.selectedPaperAnimals();
    const save = this.save();
    if (!this.canWritePaper() || selection.length < PUBLISHING_CONFIG.paperSize.minimum
      || selection.length > PUBLISHING_CONFIG.paperSize.maximum) return;
    const reward = calculatePaperRewards(selection, save.reputation);
    const paper: ResearchPaper = {
      id: `paper-${save.papers.length + 1}`,
      day: save.day,
      animals: selection.map(({ note }) => ({ animalId: note.animalId, level: note.level })),
      grant: reward.grant,
      reputation: reward.reputation,
    };
    const text = createPaperResultText(selection.map(({ note, animal }) => animal?.commonName ?? `Animal #${note.animalId}`), save.papers.length);
    this.gameSave.update((current) => ({
      ...current,
      budget: current.budget + paper.grant,
      reputation: Math.min(PUBLISHING_CONFIG.reputationMaximum, current.reputation + paper.reputation),
      fieldNotes: Object.fromEntries(Object.entries(current.fieldNotes).map(([id, note]) => [
        id,
        selection.some((item) => item.note.animalId === note.animalId)
          ? { ...note, publishedLevel: note.level }
          : note,
      ])),
      papers: [...current.papers, paper],
      grantsEarned: current.grantsEarned + paper.grant,
    }));
    this.paperResult.set({ text, paper });
    this.selectedPaperAnimalIds.set([]);
  }

  protected setCatalogueSearch(value: string): void {
    this.catalogueSearch.set(value);
    this.cataloguePage.set(1);
  }

  protected setCatalogueLevelFilter(value: string): void {
    this.catalogueLevelFilter.set(value === 'sighted' || value === 'studied' || value === 'fully documented' ? value : 'all');
    this.cataloguePage.set(1);
  }

  protected setCataloguePublicationFilter(value: string): void {
    this.cataloguePublicationFilter.set(value === 'published' || value === 'unpublished' ? value : 'all');
    this.cataloguePage.set(1);
  }

  protected setCatalogueDestinationFilter(value: string): void {
    this.catalogueDestinationFilter.set(value);
    this.cataloguePage.set(1);
  }

  protected setCatalogueSort(value: string): void {
    this.catalogueSort.set(value === 'recent' ? 'recent' : 'name');
  }

  protected animalName(animalId: number): string {
    return this.animals().find((animal) => animal.id === animalId)?.commonName ?? `Animal #${animalId}`;
  }

  protected fieldPhaseLabel(): string {
    const phase = this.currentFieldDayPart();
    return phase[0].toUpperCase() + phase.slice(1);
  }

  protected phaseLabel(phase: string): string {
    return phase[0].toUpperCase() + phase.slice(1);
  }

  protected weatherLabel(weather: string): string {
    return this.phaseLabel(weather);
  }

  protected animalHint(animal: GameAnimal): string {
    return getAnimalHint(animal);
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

  protected acceptBaseStipend(): void {
    if (!this.baseStipendAvailable()) return;
    this.gameSave.update((save) => receiveBaseStipend(save));
    this.baseStipendReceived.set(true);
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
    this.rememberObservedAnimals(result.journey, null);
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


  private applyFieldTransition(transition: { journey: JourneyState; day: number; award: ResearchAward | null }, reputationChange = 0): void {
    const award = transition.award;
    const previous = award ? this.save().fieldNotes[String(award.animal.id)] : undefined;
    this.researchHint.set(award
      ? researchProgressLine(award.animal.commonName, previous?.level ?? null, addFieldNote(previous, award, this.save().day, transition.journey.destinationId).level)
      : null);
    this.gameSave.update((save) => {
      let fieldNotes = save.fieldNotes;
      if (award) {
        const animalId = String(award.animal.id);
        const note: FieldNote = addFieldNote(
          save.fieldNotes[animalId],
          award,
          save.day,
          transition.journey.destinationId,
        );
        fieldNotes = { ...save.fieldNotes, [animalId]: note };
      }
      return {
        ...save,
        day: transition.day,
        reputation: Math.max(0, Math.min(EXPEDITION_CONFIG.reputation.maximum, save.reputation + reputationChange)),
        fieldNotes,
        journey: transition.journey,
      };
    });
    this.rememberObservedAnimals(transition.journey, award);
    if (transition.journey.expedition?.status === 'summary') {
      this.uiPrefs.markFirstFieldDayDone();
      this.activeView.set('field-summary');
    }
    if (transition.journey.expedition?.status === 'active') {
      this.scrollCurrentTrailNodeIntoView();
    }
    if (transition.journey.expedition?.pendingEncounter || transition.journey.expedition?.pendingWeather) {
      this.scrollToFieldEventOnMobile();
    }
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
      this.selectedPaperAnimalIds.set([]);
      this.paperResult.set(null);
      this.baseStipendReceived.set(false);
      this.catalogueSearch.set('');
      this.catalogueLevelFilter.set('all');
      this.cataloguePublicationFilter.set('all');
      this.catalogueDestinationFilter.set('all');
      this.catalogueSort.set('name');
      this.expeditionPage.set(1);
      this.cataloguePage.set(1);
      this.hubPage.set(1);
      this.paperPage.set(1);
      this.selectedEncounterChoice.set(null);
      this.showTrailLegend.set(false);
      this.researchHint.set(null);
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

  private rememberObservedAnimals(journey: JourneyState, award: ResearchAward | null): void {
    const met = journey.expedition?.summary?.animalsMet ?? journey.expedition?.animalsMet ?? [];
    this.uiPrefs.recordObservedAnimals(award ? [...met, award.animal.id] : met);
  }

  private destinationSuggestion(): Destination | null {
    const save = this.save();
    const notes = Object.values(save.fieldNotes);
    if (notes.length === 0) {
      return this.recommendedFirstDestination();
    }

    const visited = new Set(notes.map((note) => note.destinationId));
    const affordableNew = this.destinations.find((destination) => (
      !visited.has(destination.id) && packingPresetPrice(destination, 'light') <= save.budget
    ));
    if (affordableNew) return affordableNew;

    const lastVisit = [...notes].sort((left, right) => right.lastResearchedDay - left.lastResearchedDay)[0];
    return this.destinations.find((destination) => destination.id === lastVisit?.destinationId)
      ?? this.recommendedFirstDestination();
  }

  private recommendedFirstDestination(): Destination {
    return findRecommendedFirstDestination();
  }
}

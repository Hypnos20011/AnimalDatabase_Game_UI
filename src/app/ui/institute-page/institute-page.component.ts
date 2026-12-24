import { Component, computed, EventEmitter, inject, Input, Output } from '@angular/core';
import { AnimalApiService } from '../../data/animal-api.service';
import { formatCount } from '../../data/effect-format';
import { animalsForDestination, DESTINATIONS } from '../../data/game-data';
import { Destination, ResearchLevel } from '../../data/game.models';
import { GameSaveService } from '../../data/game-save.service';
import { InstituteDeskService } from '../../data/institute-desk.service';
import { NextStep, NextStepTarget, recommendedFirstDestination } from '../../data/guidance';
import { BASE_STIPEND_CONFIG, canReceiveBaseStipend, receiveBaseStipend } from '../../data/institute-support';
import { packingPresetPrice } from '../../data/packing-presets';
import { PUBLISHING_CONFIG } from '../../data/publishing-data';
import {
  calculatePaperRewards,
  canPublishAtInstitute,
  createPaperResultText,
  createPublishedPaper,
  hasNewFindings,
  paperAnimalNames,
  PaperRewardPreview,
  PaperSelection,
} from '../../data/publishing-system';
import { HandwrittenNoteComponent } from '../journal/handwritten-note.component';
import { IndexCardComponent } from '../journal/index-card.component';
import { InkStampComponent } from '../journal/ink-stamp.component';
import { PageTurnerComponent } from '../journal/page-turner.component';
import { SectionLabelComponent } from '../journal/section-label.component';
import { TapedPhotoComponent } from '../journal/taped-photo.component';
import { NextStepBarComponent } from '../next-step-bar/next-step-bar.component';
import { ResearchHintComponent } from '../research-hint/research-hint.component';
import { ResourceTabComponent } from '../journal/resource-tab.component';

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
  paperId: string | null;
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
  selector: 'app-institute-page',
  standalone: true,
  imports: [
    HandwrittenNoteComponent,
    IndexCardComponent,
    InkStampComponent,
    NextStepBarComponent,
    PageTurnerComponent,
    ResearchHintComponent,
    ResourceTabComponent,
    SectionLabelComponent,
    TapedPhotoComponent,
  ],
  templateUrl: './institute-page.component.html',
})
export class InstitutePageComponent {
  private readonly animalApi = inject(AnimalApiService);
  private readonly gameSave = inject(GameSaveService);
  private readonly desk = inject(InstituteDeskService);

  @Input() hubPage = 1;
  @Input() nextStep: NextStep | null = null;
  @Input() hintsCompact = false;
  @Output() hubPageChange = new EventEmitter<number>();
  @Output() openMap = new EventEmitter<void>();
  @Output() openArchive = new EventEmitter<void>();
  @Output() openPaper = new EventEmitter<string>();
  @Output() nextStepAction = new EventEmitter<NextStepTarget>();

  protected readonly destinations = DESTINATIONS;
  protected readonly publishingConfig = PUBLISHING_CONFIG;
  protected readonly baseStipendConfig = BASE_STIPEND_CONFIG;
  protected readonly save = this.gameSave.save;
  protected readonly animals = this.animalApi.animals;
  protected readonly viennaLeft = 54.53;
  protected readonly viennaTop = 23.22;
  private readonly paperPageSize = 4;
  protected readonly paperPage = this.desk.paperPage;
  protected readonly selectedPaperAnimalIds = this.desk.selectedPaperAnimalIds;
  protected readonly paperResult = this.desk.paperResult;
  protected readonly baseStipendReceived = this.desk.baseStipendReceived;

  protected readonly currentTrip = computed(() => this.save().journey);
  protected readonly budgetLabel = computed(() => this.money(this.save().budget));
  protected readonly fieldNoteCount = computed(() => Object.values(this.save().fieldNotes).filter(hasNewFindings).length);
  protected readonly hasAnyFieldNotes = computed(() => Object.keys(this.save().fieldNotes).length > 0);
  protected readonly canWritePaper = computed(() => canPublishAtInstitute(this.currentTrip()));
  protected readonly baseStipendAvailable = computed(() => canReceiveBaseStipend(this.save()));
  protected readonly hubPageCount = computed(() => this.canWritePaper() ? 2 : 1);
  protected shownHubPage(): number {
    return Math.min(Math.max(this.hubPage, 1), this.hubPageCount());
  }
  protected readonly visitedDestinationIds = computed(() => new Set(Object.values(this.save().fieldNotes).map((note) => note.destinationId)));
  protected readonly catalogueEntryCount = computed(() => Object.keys(this.save().fieldNotes).length);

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

  protected readonly paperPageCount = computed(() => Math.max(1, Math.ceil(this.paperCandidates().length / this.paperPageSize)));
  protected readonly shownPaperPage = computed(() => Math.min(Math.max(this.paperPage(), 1), this.paperPageCount()));
  protected readonly visiblePaperCandidates = computed(() => {
    const start = (this.shownPaperPage() - 1) * this.paperPageSize;
    return this.paperCandidates().slice(start, start + this.paperPageSize);
  });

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
      const names = paperAnimalNames(paper, this.animals()).join(', ');
      return { day: paper.day, text: `Day ${paper.day} · Paper on ${names} accepted`, paperId: paper.id };
    });
    const latestByDestination = new Map<string, number>();
    for (const note of Object.values(save.fieldNotes)) {
      const current = latestByDestination.get(note.destinationId) ?? 0;
      if (note.lastResearchedDay > current) latestByDestination.set(note.destinationId, note.lastResearchedDay);
    }
    for (const [destinationId, day] of latestByDestination) {
      const name = this.destinations.find((destination) => destination.id === destinationId)?.name ?? destinationId;
      pages.push({ day, text: `Day ${day} · Notes from ${name}`, paperId: null });
    }
    return pages.sort((left, right) => right.day - left.day).slice(0, 4);
  });

  protected readonly suggestedCard = computed(() => {
    const save = this.save();
    const suggested = this.destinationSuggestion();
    if (!suggested) return null;
    const matchingAnimals = animalsForDestination(this.animals(), suggested);
    const preferredHabitat = destinationPhotoHabitats[suggested.id];
    const islandLandAnimal = suggested.id === 'madagascar' || suggested.id === 'galapagos'
      ? matchingAnimals.find((animal) => (
        Boolean(animal.thumbnailUrl) && !animal.habitatTypes.some((habitat) => habitat === 'ocean' || habitat === 'deep sea')
      ))
      : null;
    const imageAnimal = islandLandAnimal ?? matchingAnimals.find((animal) => (
      Boolean(animal.thumbnailUrl) && animal.habitatTypes.includes(preferredHabitat)
    )) ?? matchingAnimals.find((animal) => Boolean(animal.thumbnailUrl)) ?? null;
    return {
      destination: suggested,
      imageAnimal,
      wildlifeLabel: destinationWildlifeLabels[suggested.id] ?? suggested.habitatTypes[0] ?? 'wildlife',
      lightPrice: packingPresetPrice(suggested, 'light'),
    };
  });

  protected setPaperPage(page: number): void {
    this.paperPage.set(Math.min(Math.max(page, 1), this.paperPageCount()));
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

  protected formatCount(count: number, singular: string, plural?: string): string {
    return formatCount(count, singular, plural);
  }

  protected researchLevelGuide(): string {
    return 'Sighted starts at 1 research point. Studied starts at 4. Fully documented starts at 8.';
  }

  protected researchLevelLabel(level: ResearchLevel): string {
    return level[0].toUpperCase() + level.slice(1);
  }

  protected paperStampDetail(text: string, grant: number): string {
    const journal = text.match(/accepted by the (.+)\.$/)?.[1];
    return journal ? `${journal} · ${this.money(grant)}` : text;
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
    const text = createPaperResultText(selection.map(({ note, animal }) => animal?.commonName ?? `Animal #${note.animalId}`), save.papers.length);
    const paper = createPublishedPaper(selection, save.papers.length, save.day, reward.grant, reward.reputation, text);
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

  protected acceptBaseStipend(): void {
    if (!this.baseStipendAvailable()) return;
    this.gameSave.update((save) => receiveBaseStipend(save));
    this.baseStipendReceived.set(true);
  }

  resetDesk(): void {
    this.desk.reset();
  }

  private destinationSuggestion(): Destination | null {
    const save = this.save();
    const notes = Object.values(save.fieldNotes);
    if (notes.length === 0) return recommendedFirstDestination();
    const visited = new Set(notes.map((note) => note.destinationId));
    const affordableNew = this.destinations.find((destination) => (
      !visited.has(destination.id) && packingPresetPrice(destination, 'light') <= save.budget
    ));
    if (affordableNew) return affordableNew;
    const lastVisit = [...notes].sort((left, right) => right.lastResearchedDay - left.lastResearchedDay)[0];
    return this.destinations.find((destination) => destination.id === lastVisit?.destinationId)
      ?? recommendedFirstDestination();
  }
}

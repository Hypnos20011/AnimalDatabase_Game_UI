import { Component, computed, EventEmitter, inject, Input, Output } from '@angular/core';
import { AnimalApiService } from '../../data/animal-api.service';
import { formatCount } from '../../data/effect-format';
import { DESTINATIONS } from '../../data/game-data';
import { Destination, FieldNote, GameAnimal, ResearchLevel } from '../../data/game.models';
import { ArchiveUiService } from '../../data/archive-ui.service';
import { GameSaveService } from '../../data/game-save.service';
import { NextStep, NextStepTarget } from '../../data/guidance';
import { describePaper, hasNewFindings } from '../../data/publishing-system';
import { PageTurnerComponent } from '../journal/page-turner.component';
import { NextStepBarComponent } from '../next-step-bar/next-step-bar.component';
import { ResearchHintComponent } from '../research-hint/research-hint.component';

interface CatalogueEntry {
  note: FieldNote;
  animal: GameAnimal | null;
  destination: Destination | null;
}

@Component({
  selector: 'app-archive-page',
  standalone: true,
  imports: [NextStepBarComponent, PageTurnerComponent, ResearchHintComponent],
  templateUrl: './archive-page.component.html',
})
export class ArchivePageComponent {
  private readonly animalApi = inject(AnimalApiService);
  private readonly gameSave = inject(GameSaveService);
  private readonly archiveUi = inject(ArchiveUiService);

  @Input() nextStep: NextStep | null = null;
  @Input() hintsCompact = false;
  @Output() openPaper = new EventEmitter<string>();
  @Output() openMap = new EventEmitter<void>();
  @Output() nextStepAction = new EventEmitter<NextStepTarget>();

  protected readonly destinations = DESTINATIONS;
  protected readonly save = this.gameSave.save;
  protected readonly animals = this.animalApi.animals;
  private readonly cataloguePageSize = 4;
  protected readonly cataloguePage = this.archiveUi.cataloguePage;
  protected readonly catalogueSearch = this.archiveUi.catalogueSearch;
  protected readonly catalogueLevelFilter = this.archiveUi.catalogueLevelFilter;
  protected readonly cataloguePublicationFilter = this.archiveUi.cataloguePublicationFilter;
  protected readonly catalogueDestinationFilter = this.archiveUi.catalogueDestinationFilter;
  protected readonly catalogueSort = this.archiveUi.catalogueSort;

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

  protected readonly cataloguePageCount = computed(() => Math.max(1, Math.ceil(this.filteredCatalogueEntries().length / this.cataloguePageSize)));
  protected readonly shownCataloguePage = computed(() => Math.min(Math.max(this.cataloguePage(), 1), this.cataloguePageCount()));
  protected readonly visibleCatalogueEntries = computed(() => {
    const start = (this.shownCataloguePage() - 1) * this.cataloguePageSize;
    return this.filteredCatalogueEntries().slice(start, start + this.cataloguePageSize);
  });

  protected readonly publishedPapers = computed(() => [...this.save().papers].reverse().map((paper) => ({
    id: paper.id,
    day: paper.day,
    title: describePaper(paper, this.save().fieldNotes, this.animals(), this.destinations).title,
  })));

  protected setCataloguePage(page: number): void {
    this.cataloguePage.set(Math.min(Math.max(page, 1), this.cataloguePageCount()));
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

  protected catalogueAnimalName(entry: CatalogueEntry): string {
    return entry.animal?.commonName ?? `Animal #${entry.note.animalId}`;
  }

  protected researchLevelLabel(level: ResearchLevel): string {
    return level[0].toUpperCase() + level.slice(1);
  }

  protected researchLevelGuide(): string {
    return 'Sighted starts at 1 research point. Studied starts at 4. Fully documented starts at 8.';
  }

  protected isNotePublished(note: FieldNote): boolean {
    return note.publishedLevel !== null && !hasNewFindings(note);
  }

  protected money(amount: number): string {
    return `EUR ${amount}`;
  }

  protected formatCount(count: number, singular: string, plural?: string): string {
    return formatCount(count, singular, plural);
  }
}

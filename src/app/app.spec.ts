import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { createInitialSave, SAVE_KEY } from './data/game-save.service';
import { DESTINATIONS, normalizeGameAnimal } from './data/game-data';
import { FieldNote } from './data/game.models';
import { createFieldDay } from './data/expedition-system';
import { createOutboundJourney } from './data/trip-system';

const animalRecords = [
  { id: 33, commonName: 'Bonin petrel', scientificName: 'Pterodroma hypoleuca', iucnStatus: 'Vulnerable', thumbnailUrl: 'https://example.test/bonin-petrel.jpg' },
  { id: 34, commonName: 'Blue whale', scientificName: 'Balaenoptera musculus', iucnStatus: 'Endangered', thumbnailUrl: 'https://example.test/blue-whale.jpg' },
];

const fieldNote = (animalId: number, level: FieldNote['level'], publishedLevel: FieldNote['publishedLevel'] = null, lastResearchedDay = 7, destinationId = 'amazon'): FieldNote => ({
  animalId,
  points: level === 'sighted' ? 3 : level === 'studied' ? 6 : 9,
  level,
  firstDayMet: 5,
  lastResearchedDay,
  destinationId,
  methods: ['Wait and observe', 'Field sign'],
  publishedLevel,
});

async function initializeApp() {
  const fixture = TestBed.createComponent(App);
  fixture.detectChanges();
  TestBed.inject(HttpTestingController).expectOne('/api/animals').flush(animalRecords);
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture;
}

describe('App', () => {
  beforeEach(async () => {
    localStorage.removeItem(SAVE_KEY);
    sessionStorage.removeItem('rexp.animals.session.v1');
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    })
      .compileComponents();
  });

  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
    localStorage.removeItem(SAVE_KEY);
    sessionStorage.removeItem('rexp.animals.session.v1');
  });

  it('should show the institute hub', async () => {
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.hub-page h1')?.textContent).toContain('The institute');
  });

  it('previews and publishes a paper once, persisting its grant and published research level', async () => {
    const save = {
      ...createInitialSave(),
      reputation: 99,
      fieldNotes: { '33': fieldNote(33, 'studied') },
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const checkbox = compiled.querySelector('.paper-animal-option input') as HTMLInputElement;
    checkbox.checked = true;
    checkbox.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();

    expect(compiled.querySelector('.paper-preview-card')?.textContent).toContain('216');
    expect((compiled.querySelector('.paper-preview-card button') as HTMLButtonElement).disabled).toBe(false);
    (compiled.querySelector('.paper-preview-card button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const publishedSave = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(publishedSave).toMatchObject({
      budget: 2616,
      reputation: 100,
      grantsEarned: 216,
      papers: [{ day: 1, grant: 216, reputation: 2, animals: [{ animalId: 33, level: 'studied' }] }],
      fieldNotes: { '33': { publishedLevel: 'studied' } },
    });
    expect(compiled.querySelector('.paper-result-card')?.textContent).toContain('Bonin petrel');
    expect(compiled.querySelector('.paper-animal-option')?.textContent).toContain('No new findings since your last paper');
  });

  it('keeps already published research out of the paper selection and shows the no-new-findings reason', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      fieldNotes: { '33': fieldNote(33, 'studied', 'studied') },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    expect((compiled.querySelector('.paper-animal-option input') as HTMLInputElement).disabled).toBe(true);
    expect(compiled.querySelector('.paper-animal-option')?.textContent).toContain('No new findings since your last paper');
    expect((compiled.querySelector('.paper-preview-card button') as HTMLButtonElement).disabled).toBe(true);
  });

  it('keeps paper publishing locked while a journey is in progress', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      journey: createOutboundJourney(DESTINATIONS[0], [], 1, 0, 123),
      fieldNotes: { '33': fieldNote(33, 'sighted') },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.paper-section')).toBeNull();
    expect(compiled.querySelector('.paper-locked-card')?.textContent).toContain('Finish your current journey');
  });

  it('renders day-summary lists as separate items and omits disconnected-node clutter', async () => {
    const baseCamp = {
      ...createOutboundJourney(DESTINATIONS[0], [], 1, 0, 123),
      stage: 'basecamp' as const,
      pendingEventId: null,
    };
    const fieldDay = createFieldDay(baseCamp, 8, 731);
    const summaryJourney = {
      ...fieldDay,
      expedition: {
        ...fieldDay.expedition!,
        status: 'summary' as const,
        animalsMet: [33, 34],
        choicesMade: ['Wait and observe · Bonin petrel', 'Distant photo · Blue whale'],
        summary: {
          dayStarted: 8,
          animalsMet: [33, 34],
          choicesMade: ['Wait and observe · Bonin petrel', 'Distant photo · Blue whale'],
          researchPointsGained: 4,
          resourcesUsed: { food: 1, energy: 12, batteries: 1 },
          lastOutcome: null,
          returnMessage: 'You return to camp with the day’s observations ready to record.',
        },
      },
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 8,
      journey: summaryJourney,
      fieldNotes: { '33': fieldNote(33, 'sighted'), '34': fieldNote(34, 'studied') },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const summaryLists = compiled.querySelectorAll('.field-summary-section ul');
    expect(summaryLists).toHaveLength(2);
    expect(summaryLists[0].querySelectorAll('li')).toHaveLength(2);
    expect(summaryLists[1].querySelectorAll('li')).toHaveLength(2);
    expect(compiled.querySelector('.field-summary-page')?.textContent).toContain('Papers are written back at the institute in Vienna.');
    expect(compiled.querySelector('.field-summary-metrics')?.textContent).toContain('1 food · 12 energy · 1 battery');
    expect(compiled.querySelector('.field-summary-section ul')?.textContent).not.toContain('Photograph');
    expect(compiled.textContent).not.toContain('Not connected from here');
  });

  it('renders every row and node from the generated field trail', async () => {
    const baseCamp = {
      ...createOutboundJourney(DESTINATIONS[7], ['headlamp'], 3, 2, 123),
      stage: 'basecamp' as const,
      pendingEventId: null,
    };
    const fieldDay = createFieldDay(baseCamp, 8, 731, DESTINATIONS[7].habitatTypes);
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 8, journey: fieldDay }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    const renderedRows = compiled.querySelectorAll('.trail-row');
    expect(renderedRows).toHaveLength(fieldDay.expedition!.trail.rows.length);
    fieldDay.expedition!.trail.rows.forEach((row, index) => {
      expect(renderedRows[index].querySelector('.trail-row-heading')?.textContent).toContain(`Trail row ${index + 1}`);
      expect(renderedRows[index].querySelectorAll('.trail-node-card')).toHaveLength(row.length);
    });
    expect(compiled.textContent).toContain('Acacia shade');
  });

  it('places an open encounter in the current field panel and keeps unreachable nodes dimmed without text clutter', async () => {
    const baseCamp = {
      ...createOutboundJourney(DESTINATIONS[0], [], 1, 0, 123),
      stage: 'basecamp' as const,
      pendingEventId: null,
    };
    const fieldDay = createFieldDay(baseCamp, 8, 731);
    const animal = normalizeGameAnimal(animalRecords[0]);
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 8,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, pendingEncounter: animal } },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.expedition-side-panel .encounter-card')?.textContent).toContain('Bonin petrel');
    expect(compiled.querySelector('.trail-node-card.is-available')).not.toBeNull();
    expect(compiled.querySelector('.trail-node-card:not(.is-current):not(.is-available)')).not.toBeNull();
    expect(compiled.textContent).not.toContain('Not connected from here');
  });

  it('shows researched animals with searchable publication and destination details in the catalogue', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      reputation: 14,
      grantsEarned: 340,
      papers: [{ id: 'paper-1', day: 7, grant: 340, reputation: 3, animals: [{ animalId: 33, level: 'studied' }] }],
      fieldNotes: {
        '33': fieldNote(33, 'studied', 'sighted', 12, 'amazon'),
        '34': fieldNote(34, 'fully documented', 'fully documented', 10, 'east-african-savanna'),
      },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(3)') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelectorAll('.catalogue-animal-card')).toHaveLength(2);
    expect(compiled.querySelector('.catalogue-summary-grid')?.textContent).toContain('€340');
    expect(compiled.querySelector('.catalogue-summary-grid')?.textContent).toContain('14 / 100');
    expect(compiled.querySelector('.catalogue-animal-grid')?.textContent).toContain('Published throughSighted');
    expect(compiled.querySelector('.catalogue-animal-grid')?.textContent).toContain('Unpublished');
    expect(compiled.querySelector('.research-level-badge')?.textContent).toBe('Fully documented');
    expect(Array.from(compiled.querySelectorAll('.catalogue-animal-link')).some((link) => link.getAttribute('href')?.endsWith('/animals/33'))).toBe(true);
    expect(compiled.querySelector('.catalogue-animal-card h2')?.textContent).toContain('Blue whale');

    const catalogueSelects = compiled.querySelectorAll('.catalogue-filters select');
    (catalogueSelects[0] as HTMLSelectElement).value = 'fully documented';
    catalogueSelects[0].dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
    expect(compiled.querySelectorAll('.catalogue-animal-card')).toHaveLength(1);
    expect(compiled.querySelector('.catalogue-animal-card h2')?.textContent).toContain('Blue whale');
    (catalogueSelects[0] as HTMLSelectElement).value = 'all';
    catalogueSelects[0].dispatchEvent(new Event('change', { bubbles: true }));
    (catalogueSelects[1] as HTMLSelectElement).value = 'unpublished';
    catalogueSelects[1].dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
    expect(compiled.querySelectorAll('.catalogue-animal-card')).toHaveLength(1);
    expect(compiled.querySelector('.catalogue-animal-card h2')?.textContent).toContain('Bonin petrel');
    (catalogueSelects[1] as HTMLSelectElement).value = 'all';
    catalogueSelects[1].dispatchEvent(new Event('change', { bubbles: true }));
    (catalogueSelects[2] as HTMLSelectElement).value = 'amazon';
    catalogueSelects[2].dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
    expect(compiled.querySelectorAll('.catalogue-animal-card')).toHaveLength(1);
    expect(compiled.querySelector('.catalogue-animal-card h2')?.textContent).toContain('Bonin petrel');
    (catalogueSelects[2] as HTMLSelectElement).value = 'all';
    catalogueSelects[2].dispatchEvent(new Event('change', { bubbles: true }));
    (catalogueSelects[3] as HTMLSelectElement).value = 'recent';
    catalogueSelects[3].dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
    expect(compiled.querySelector('.catalogue-animal-card h2')?.textContent).toContain('Bonin petrel');

    const search = compiled.querySelector('.catalogue-search input') as HTMLInputElement;
    search.value = 'balaenoptera';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(compiled.querySelectorAll('.catalogue-animal-card')).toHaveLength(1);
    expect(compiled.querySelector('.catalogue-animal-card h2')?.textContent).toContain('Blue whale');

    (catalogueSelects[1] as HTMLSelectElement).value = 'published';
    catalogueSelects[1].dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
    expect(compiled.querySelectorAll('.catalogue-animal-card')).toHaveLength(1);
    expect(compiled.querySelector('.catalogue-animal-card h2')?.textContent).toContain('Blue whale');
  });

  it('shows a friendly prompt instead of synthetic records when the catalogue is empty', async () => {
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(3)') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.empty-catalogue')?.textContent).toContain('Plan a trip on the world map');
    expect(compiled.querySelectorAll('.catalogue-animal-card')).toHaveLength(0);
    expect(compiled.querySelector('.catalogue-summary-grid')?.textContent).toContain('Papers published');
  });
});

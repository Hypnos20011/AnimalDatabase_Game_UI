import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { AnimalApiService } from './data/animal-api.service';
import { ArchiveUiService } from './data/archive-ui.service';
import { createInitialSave, GameSaveService, SAVE_KEY } from './data/game-save.service';
import { DESTINATIONS, normalizeGameAnimal } from './data/game-data';
import { FieldNote, TrailNode } from './data/game.models';
import { recommendedFirstDestination } from './data/guidance';
import { createFieldDay, enterTrailNode, resolveFieldEncounter } from './data/expedition-system';
import { createOutboundJourney, createReturnJourney, effectSummary, journeyLegCountForDestination } from './data/trip-system';
import { JOURNEY_EVENTS } from './data/trip-data';
import { packingPresetPrice } from './data/packing-presets';
import { fallbackTripLog } from './data/trip-log';
import { NOTEBOOK_KEY } from './data/notebook.service';
import { UI_PREFS_KEY } from './data/ui-prefs.service';

const animalRecords = [
  { id: 33, commonName: 'Bonin petrel', scientificName: 'Pterodroma hypoleuca', iucnStatus: 'Vulnerable', habitatTypes: ['ocean'], rangeAreas: ['pacific ocean'], thumbnailUrl: 'https://example.test/bonin-petrel.jpg' },
  { id: 34, commonName: 'Blue whale', scientificName: 'Balaenoptera musculus', iucnStatus: 'Endangered', habitatTypes: ['ocean', 'deep sea'], rangeAreas: ['pacific ocean'], thumbnailUrl: 'https://example.test/blue-whale.jpg' },
  { id: 35, commonName: 'Chamois', scientificName: 'Rupicapra rupicapra', iucnStatus: 'Least Concern', habitatTypes: ['mountains'], rangeAreas: ['europe'], thumbnailUrl: 'https://example.test/chamois.jpg' },
  { id: 36, commonName: 'Red-lipped batfish', scientificName: 'Ogcocephalus darwini', iucnStatus: 'Least Concern', habitatTypes: ['ocean', 'coral reef'], rangeAreas: ['pacific ocean'], thumbnailUrl: 'https://example.test/red-lipped-batfish.jpg' },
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

async function initializeApp(records: object[] = animalRecords, options?: { intro?: 'show' | 'skip' }) {
  const fixture = TestBed.createComponent(App);
  fixture.detectChanges();
  TestBed.inject(HttpTestingController).expectOne('/api/animals').flush(records);
  await fixture.whenStable();
  fixture.detectChanges();
  if (options?.intro !== 'show') {
    const skip = (fixture.nativeElement as HTMLElement).querySelector('#intro-skip') as HTMLButtonElement | null;
    skip?.click();
    fixture.detectChanges();
  }
  return fixture;
}

function laterFieldDayPrefs() {
  return JSON.stringify({ onboardingDone: true, hintsCompact: false, firstFieldDayDone: false, tripLog: null });
}

function clickElement(element: Element): void {
  element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
}

function revealExpeditionCard(compiled: HTMLElement, fixture: { detectChanges(): void }, id: string): void {
  if (compiled.querySelector(`#expedition-card-${id}`)) return;
  const next = compiled.querySelector('[aria-label="Next page"]') as HTMLButtonElement | null;
  const previous = compiled.querySelector('[aria-label="Previous page"]') as HTMLButtonElement | null;
  const control = next && !next.disabled ? next : previous;
  control?.click();
  fixture.detectChanges();
}

function openFieldNotes(compiled: HTMLElement, fixture: { detectChanges(): void }): void {
  const button = Array.from(compiled.querySelectorAll('.site-nav button'))
    .find((item) => item.textContent?.includes('Field notes')) as HTMLButtonElement;
  button.click();
  fixture.detectChanges();
}

function fieldSignJourney() {
  const destination = DESTINATIONS.find((item) => item.id === 'scottish-highlands')!;
  const camp = {
    ...createOutboundJourney(destination, [], 2, 0, 11),
    stage: 'basecamp' as const,
    pendingEventId: null,
  };
  const day = createFieldDay(camp, 4, 19, destination.habitatTypes);
  const sign: TrailNode = { id: 'sign-1', type: 'field-sign', label: 'Fresh tracks', row: 0, phase: 'morning', connectsTo: [] };
  const start = { ...day.expedition!.trail.startNode, connectsTo: ['sign-1'] };
  return {
    ...day,
    expedition: {
      ...day.expedition!,
      trail: { startNode: start, rows: [[sign]], backToCamp: day.expedition!.trail.backToCamp },
      currentNodeId: start.id,
      visitedNodeIds: [start.id],
      hoursRemaining: 12,
      energy: 100,
    },
  };
}

function returningHome() {
  const destination = DESTINATIONS.find((item) => item.id === 'scottish-highlands')!;
  const camp = {
    ...createOutboundJourney(destination, [], 1, 0, 4),
    stage: 'basecamp' as const,
    pendingEventId: null,
  };
  const returning = createReturnJourney(camp, destination);
  return { ...returning, currentLegIndex: returning.legs.length - 1, pendingEventId: null };
}

function activeHighlandsFieldDay() {
  const destination = DESTINATIONS.find((item) => item.id === 'scottish-highlands')!;
  const camp = {
    ...createOutboundJourney(destination, ['headlamp'], 3, 2, 123),
    stage: 'basecamp' as const,
    pendingEventId: null,
  };
  return createFieldDay(camp, 4, 731, destination.habitatTypes);
}

function basecampJourney(food: number) {
  return {
    ...createOutboundJourney(DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!, [], food, 0, 123),
    stage: 'basecamp' as const,
    pendingEventId: null,
  };
}

function slipMishapRandomState(): number {
  const expected = 'You slip on the uneven path and take a moment to recover.';
  for (let randomState = 1; randomState <= 40; randomState += 1) {
    const journey = trailNodeJourney('mishap', 'Rough ground', 100);
    const text = enterTrailNode({
      ...journey,
      expedition: { ...journey.expedition!, randomState },
    }, 'node-1', [], 4).journey.expedition?.lastOutcome?.text;
    if (text === expected) return randomState;
  }
  throw new Error('No slip mishap state found');
}

function trailNodeJourney(type: TrailNode['type'], label: string, energy = 50) {
  const destination = DESTINATIONS.find((item) => item.id === 'scottish-highlands')!;
  const camp = {
    ...createOutboundJourney(destination, ['headlamp'], 2, 0, 11),
    stage: 'basecamp' as const,
    pendingEventId: null,
    energy,
  };
  const day = createFieldDay(camp, 4, 19, destination.habitatTypes);
  const node: TrailNode = { id: 'node-1', type, label, row: 0, phase: 'morning', connectsTo: [] };
  const start = { ...day.expedition!.trail.startNode, connectsTo: ['node-1'] };
  return {
    ...day,
    energy,
    expedition: {
      ...day.expedition!,
      trail: { startNode: start, rows: [[node]], backToCamp: day.expedition!.trail.backToCamp },
      currentNodeId: start.id,
      visitedNodeIds: [start.id],
      hoursRemaining: 12,
      energy,
    },
  };
}

function forcedTrailJourney(
  type: TrailNode['type'],
  label: string,
  options: { gearIds?: string[]; energy?: number; randomState?: number } = {},
) {
  const destination = DESTINATIONS.find((item) => item.id === 'scottish-highlands')!;
  const gearIds = options.gearIds ?? ['headlamp'];
  const energy = options.energy ?? 100;
  const camp = {
    ...createOutboundJourney(destination, gearIds, 2, 0, 11),
    stage: 'basecamp' as const,
    pendingEventId: null,
    energy,
  };
  const day = createFieldDay(camp, 4, 19, destination.habitatTypes);
  const node: TrailNode = { id: 'node-1', type, label, row: 0, phase: 'morning', connectsTo: [] };
  const start = { ...day.expedition!.trail.startNode, connectsTo: ['node-1'] };
  return {
    ...day,
    energy,
    expedition: {
      ...day.expedition!,
      trail: { startNode: start, rows: [[node]], backToCamp: day.expedition!.trail.backToCamp },
      currentNodeId: start.id,
      visitedNodeIds: [start.id],
      hoursRemaining: 12,
      energy,
      randomState: options.randomState ?? day.expedition!.randomState,
    },
  };
}

function mishapRandomState(kind: 'sting' | 'slip'): number {
  const expected = kind === 'sting'
    ? 'A small sting interrupts your notes and slows the rest of the walk.'
    : 'You slip on the uneven path and take a moment to recover.';
  for (let randomState = 1; randomState <= 40; randomState += 1) {
    const text = enterTrailNode(forcedTrailJourney('mishap', 'Rough ground', { randomState }), 'node-1', [], 4)
      .journey.expedition?.lastOutcome?.text;
    if (text === expected) return randomState;
  }
  throw new Error(`No ${kind} mishap state found`);
}

function campReturnJourney(energy = 20) {
  const destination = DESTINATIONS.find((item) => item.id === 'scottish-highlands')!;
  const camp = {
    ...createOutboundJourney(destination, ['headlamp'], 2, 0, 11),
    stage: 'basecamp' as const,
    pendingEventId: null,
    energy,
  };
  const day = createFieldDay(camp, 4, 19, destination.habitatTypes);
  const lastRowNode = day.expedition!.trail.rows.at(-1)![0];
  return {
    ...day,
    energy,
    expedition: {
      ...day.expedition!,
      currentNodeId: lastRowNode.id,
      currentRow: lastRowNode.row,
      visitedNodeIds: [...day.expedition!.visitedNodeIds, lastRowNode.id],
      hoursRemaining: 4,
      energy,
    },
  };
}

describe('App', () => {
  beforeEach(async () => {
    localStorage.removeItem(SAVE_KEY);
    localStorage.removeItem(UI_PREFS_KEY);
    sessionStorage.removeItem('rexp.animals.session.v1');
    sessionStorage.removeItem('rexp.animals.session.v2');
    localStorage.removeItem(NOTEBOOK_KEY);
    await TestBed.configureTestingModule({
      imports: [App],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    })
      .compileComponents();
  });

  afterEach(() => {
    TestBed.inject(HttpTestingController).verify();
    localStorage.removeItem(SAVE_KEY);
    localStorage.removeItem(UI_PREFS_KEY);
    sessionStorage.removeItem('rexp.animals.session.v1');
    sessionStorage.removeItem('rexp.animals.session.v2');
    localStorage.removeItem(NOTEBOOK_KEY);
  });

  it('should show the institute hub', async () => {
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.hub-page h1')?.textContent).toContain('The Institute');
    expect(compiled.querySelector('.next-step-bar')?.getAttribute('role')).toBe('region');
    expect(compiled.querySelector('.next-step-bar')?.getAttribute('aria-live')).toBe('polite');
    expect(compiled.querySelector('.next-step-bar .kicker')?.textContent).toBe('Next step');
    expect(compiled.querySelector('.next-step-bar')?.textContent).toContain('The Scottish Highlands are close and affordable');
    expect(Array.from(compiled.querySelectorAll('.btn-primary'), (button) => button.textContent?.trim()))
      .toEqual(['Explore the world']);
    expect(compiled.querySelector('.feature-copy h2')?.textContent).toContain('Welcome to Vienna.');
    expect(compiled.querySelector('.briefing-card p')?.textContent).toContain('A first expedition can begin whenever you are ready.');
    expect(Array.from(compiled.querySelectorAll('.stat-icon svg use'), (icon) => icon.getAttribute('href')))
      .toEqual(['#icon-budget', '#icon-reputation', '#icon-calendar']);
    expect(Array.from(compiled.querySelectorAll('.btn .inline-icon use'), (icon) => icon.getAttribute('href')))
      .toEqual(['#icon-arrow-right', '#icon-arrow-right']);
  });

  it('shows all eight cards, preselects the recommended Highlands, and uses a matching API thumbnail', async () => {
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelector('.expedition-choice-page h1')?.textContent).toBe('Pick an expedition');
    expect(compiled.querySelectorAll('.expedition-card')).toHaveLength(4);
    expect(compiled.querySelector('#expedition-card-scottish-highlands')?.getAttribute('aria-pressed')).toBe('true');
    expect(compiled.querySelector('#expedition-card-scottish-highlands')?.textContent).toContain('Suggested');
    expect(compiled.querySelector('#expedition-card-scottish-highlands img')?.getAttribute('src')).toBe('https://example.test/chamois.jpg');
    expect(compiled.querySelector('#expedition-card-borneo .expedition-card-placeholder')).not.toBeNull();
    revealExpeditionCard(compiled, fixture, 'great-barrier-reef');
    expect(compiled.querySelector('#expedition-card-great-barrier-reef img')?.getAttribute('alt')).toBe('Red-lipped batfish');
    expect(compiled.querySelectorAll('.expedition-card')).toHaveLength(4);
    expect(Array.from(compiled.querySelectorAll('.packing-extra-option strong'), (label) => label.textContent?.trim()))
      .toEqual(['Snorkel', 'Headlamp', 'Macro lens', 'Rain gear', 'First aid kit', 'Binoculars', 'Field guide']);
    expect(compiled.querySelector('.packing-extras')?.textContent)
      .toContain('Snorkel: enable encounters with water-only animals. Pack up to four extras.');
    expect(compiled.querySelector('.packing-extras')?.textContent)
      .toContain('Observe wildlife from a respectful distance.');
  });

  it('keeps four expedition cards on a page, the suggested card on page 1, and the packing panel while turning', async () => {
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelectorAll('.expedition-card')).toHaveLength(4);
    expect(compiled.querySelector('#expedition-card-scottish-highlands')?.textContent).toContain('Suggested');
    expect(compiled.querySelector('.page-turner-label')?.textContent?.trim()).toBe('Page 1');
    expect(compiled.textContent).not.toMatch(/Page\s+\d+\s+of|\b1\s*\/\s*2\b/);
    const packingTitle = compiled.querySelector('#packing-preset-title')?.textContent;
    (compiled.querySelector('[aria-label="Next page"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelectorAll('.expedition-card')).toHaveLength(4);
    expect(compiled.querySelector('#expedition-card-scottish-highlands')).toBeNull();
    expect(compiled.querySelector('#expedition-card-great-barrier-reef')).not.toBeNull();
    expect(compiled.querySelector('.page-turner-label')?.textContent?.trim()).toBe('Page 2');
    expect(compiled.querySelector('#packing-preset-title')?.textContent).toBe(packingTitle);
    expect(compiled.querySelector('#depart-button, #packing-preset-group')).not.toBeNull();
  });

  it('paginates the archive and returns to the first page when a filter changes', async () => {
    const fieldNotes = Object.fromEntries([101, 102, 103, 104, 105, 106, 107, 108, 109].map((id) => [
      String(id),
      fieldNote(id, 'sighted', null, id, id <= 105 ? 'amazon' : 'borneo'),
    ]));
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), fieldNotes }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (Array.from(compiled.querySelectorAll('.site-nav button')).find((button) => button.textContent?.includes('Archive')) as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelectorAll('.catalogue-animal-card')).toHaveLength(4);
    expect(compiled.querySelector('.page-turner-label')?.textContent?.trim()).toBe('Page 1');
    (compiled.querySelector('[aria-label="Next page"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('[aria-label="Next page"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.page-turner-label')?.textContent?.trim()).toBe('Page 3');
    expect(compiled.textContent).not.toMatch(/Page\s+\d+\s+of/);

    const destination = compiled.querySelectorAll('.catalogue-filters select')[2] as HTMLSelectElement;
    destination.value = 'amazon';
    destination.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();

    expect(compiled.querySelector('.page-turner-label')?.textContent?.trim()).toBe('Page 1');
    expect(compiled.querySelectorAll('.catalogue-animal-card')).toHaveLength(4);
    expect(compiled.querySelector('.catalogue-animal-card h2')?.textContent).toContain('Animal #101');
  });

  it('opens the field notes page and focuses the paper title', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      fieldNotes: { '33': fieldNote(33, 'sighted') },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('#paper-section-title')).toBeNull();
    openFieldNotes(compiled, fixture);
    await new Promise<void>((resolve) => window.setTimeout(resolve, 1));

    expect(compiled.querySelector('.page-turner-label')?.textContent?.trim()).toBe('Page 2');
    expect(document.activeElement).toBe(compiled.querySelector('#paper-section-title'));
    expect(compiled.textContent).not.toMatch(/Page\s+\d+\s+of/);
  });

  it('moves from M2 to N0 on a later game, chooses Standard, and keeps Depart as the only primary trip action', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 2 }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (Array.from(compiled.querySelectorAll('.site-nav button'))
      .find((button) => button.textContent?.trim() === 'World map') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.next-step-bar')?.textContent)
      .toContain('Scottish Highlands: from EUR 288 all-in for a short trip. Choose how long to stay.');
    (compiled.querySelector('.next-step-bar button') as HTMLButtonElement).click();
    fixture.detectChanges();
    await new Promise<void>((resolve) => window.setTimeout(resolve, 1));

    expect(compiled.querySelector('.next-step-bar')?.textContent).toContain('Pick a packing preset: Light, Standard or Long.');
    expect(document.activeElement).toBe(compiled.querySelector('#packing-preset-group'));
    (compiled.querySelector('.next-step-bar button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect((compiled.querySelector('#packing-preset-standard') as HTMLInputElement).checked).toBe(true);
    expect(compiled.querySelector('.next-step-bar')?.textContent).toContain('Ready to go: food for 2 field days.');
    expect(Array.from(compiled.querySelectorAll('.btn-primary'), (button) => button.textContent?.trim()))
      .toEqual(['Depart for Scottish Highlands']);
  });

  it('shows Reef permit-inclusive prices and an accessible preset group with optional extras', async () => {
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (Array.from(compiled.querySelectorAll('.site-nav button'))
      .find((button) => button.textContent?.trim() === 'World map') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('#expedition-card-madagascar')?.textContent).not.toContain('permit EUR');
    revealExpeditionCard(compiled, fixture, 'great-barrier-reef');
    (compiled.querySelector('#expedition-card-great-barrier-reef') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelector('#packing-preset-title')?.textContent).toBe('Great Barrier Reef expedition');
    expect(compiled.querySelector('#expedition-card-great-barrier-reef')?.textContent).toContain('permit EUR 180');
    expect(compiled.querySelector('#expedition-card-galapagos')?.textContent).toContain('permit EUR 250');
    expect(Array.from(compiled.querySelectorAll('input[name="packing-preset"]'), (input) => input.getAttribute('aria-checked')))
      .toEqual(['false', 'false', 'false']);
    expect(Array.from(compiled.querySelectorAll('.packing-preset-option'), (option) => option.textContent?.replace(/\s+/g, '').trim()))
      .toEqual([
        'Light1fielddayall-inpriceEUR796',
        'Standard2fielddaysall-inpriceEUR814',
        'Long4fielddaysall-inpriceEUR850',
      ]);
    expect(compiled.querySelectorAll('.packing-extra-option')).toHaveLength(7);
    expect(compiled.querySelector('.packing-extra-option[aria-label^="Add Snorkel"]')).not.toBeNull();
    expect(compiled.querySelector('.packing-extra-option[aria-label^="Add Macro lens"]')).not.toBeNull();
    expect(compiled.querySelector('.packing-extras')?.textContent)
      .toContain('Snorkel: enable encounters with water-only animals.');
    expect(compiled.querySelector('#permit-toggle')).toBeNull();
    expect(compiled.querySelector('#food-count')).toBeNull();
    expect(compiled.querySelector('#battery-count')).toBeNull();
    expect(compiled.querySelector('.backpack-slots, .backpack-slot, .gear-grid, .supply-grid, .trip-cost-card')).toBeNull();
    expect(compiled.textContent).not.toContain('Pack at least one food ration before departure.');
    expect(compiled.textContent).not.toContain('This destination requires a permit before departure.');
  });

  it('suggests the next unvisited affordable destination after a Highlands visit', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 8,
      fieldNotes: { '35': fieldNote(35, 'studied', 'studied', 7, 'scottish-highlands') },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('.glance-row')?.textContent).toContain('EUR 640');
    expect(compiled.querySelector('.next-step-bar')?.textContent)
      .toContain('Amazon Rainforest is new to you and within your budget.');
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelector('#expedition-card-amazon')?.textContent).toContain('Suggested');
    expect(compiled.querySelector('#expedition-card-amazon')?.getAttribute('aria-pressed')).toBe('true');
    revealExpeditionCard(compiled, fixture, 'scottish-highlands');
    expect(compiled.querySelector('#expedition-card-scottish-highlands')?.textContent).toContain('visited');
    expect(compiled.querySelector('#expedition-card-scottish-highlands')?.textContent).not.toContain('Suggested');
  });

  it('suggests the most recently researched site after every destination has notes', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 12,
      fieldNotes: Object.fromEntries(DESTINATIONS.map((destination, index) => {
        const animalId = 40 + index;
        return [String(animalId), fieldNote(animalId, 'studied', 'studied', destination.id === 'madagascar' ? 12 : 7, destination.id)];
      })),
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelector('#expedition-card-madagascar')?.textContent).toContain('Suggested');
    expect(compiled.querySelector('#expedition-card-madagascar')?.getAttribute('aria-pressed')).toBe('true');
    revealExpeditionCard(compiled, fixture, 'scottish-highlands');
    expect(compiled.querySelector('#expedition-card-scottish-highlands')?.textContent).not.toContain('Suggested');
  });

  it('prefers a Madagascar land thumbnail over an ocean thumbnail on the island card', async () => {
    const records = [
      { id: 41, commonName: 'Madagascar reef fish', scientificName: 'Oceanus testus', habitatTypes: ['ocean'], rangeAreas: ['indian ocean'], thumbnailUrl: 'https://example.test/madagascar-ocean.jpg' },
      { id: 42, commonName: 'Ring-tailed lemur', scientificName: 'Lemur catta', habitatTypes: ['forest'], rangeAreas: ['africa'], isEndemic: true, endemicTo: 'Madagascar', thumbnailUrl: 'https://example.test/lemur.jpg' },
      ...animalRecords,
    ] as unknown as typeof animalRecords;
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelector('#expedition-card-madagascar img')?.getAttribute('src')).toBe('https://example.test/lemur.jpg');
    expect(compiled.querySelector('#expedition-card-madagascar img')?.getAttribute('alt')).toBe('Ring-tailed lemur');
  });

  it('prefers a Galápagos land thumbnail over an ocean thumbnail on the island card', async () => {
    const records = [
      { id: 41, commonName: 'Galápagos reef fish', scientificName: 'Oceanus testus', habitatTypes: ['ocean'], rangeAreas: ['pacific ocean'], thumbnailUrl: 'https://example.test/galapagos-ocean.jpg' },
      { id: 42, commonName: 'Galápagos tortoise', scientificName: 'Chelonoidis niger', habitatTypes: ['grassland'], rangeAreas: ['south america'], isEndemic: true, endemicTo: 'Galápagos', thumbnailUrl: 'https://example.test/tortoise.jpg' },
      ...animalRecords,
    ] as unknown as typeof animalRecords;
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    revealExpeditionCard(compiled, fixture, 'galapagos');

    expect(compiled.querySelector('#expedition-card-galapagos img')?.getAttribute('src')).toBe('https://example.test/tortoise.jpg');
    expect(compiled.querySelector('#expedition-card-galapagos img')?.getAttribute('alt')).toBe('Galápagos tortoise');
  });

  it('marks visited and unaffordable cards without showing permit chips at other sites', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      budget: 287,
      fieldNotes: { '33': fieldNote(33, 'sighted', null, 7, 'scottish-highlands') },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelector('#expedition-card-scottish-highlands')?.textContent).toContain('visited');
    expect(compiled.querySelector('#expedition-card-scottish-highlands')?.textContent).toContain('not enough funds');
    revealExpeditionCard(compiled, fixture, 'great-barrier-reef');
    expect(compiled.querySelector('#expedition-card-great-barrier-reef')?.textContent).toContain('not enough funds');
    expect(compiled.querySelector('#expedition-card-galapagos')?.textContent).toContain('permit EUR 250');
    for (const id of ['amazon', 'madagascar', 'borneo', 'australian-outback', 'scottish-highlands', 'east-african-savanna']) {
      revealExpeditionCard(compiled, fixture, id);
      expect(compiled.querySelector(`#expedition-card-${id}`)?.textContent).not.toContain('permit EUR');
    }
    expect(compiled.querySelector('.next-step-bar')?.textContent)
      .toContain('Scottish Highlands costs more than your funds. Try a closer field site.');
  });

  it('shows owned extras at EUR 0 without selecting them and charges no extra when packed', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), ownedGearIds: ['binoculars'] }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    revealExpeditionCard(compiled, fixture, 'great-barrier-reef');
    (compiled.querySelector('#expedition-card-great-barrier-reef') as HTMLButtonElement).click();
    fixture.detectChanges();

    const binoculars = compiled.querySelector('.packing-extra-option[aria-label^="Add Binoculars"]') as HTMLButtonElement;
    expect(binoculars.getAttribute('aria-pressed')).toBe('false');
    expect(binoculars.getAttribute('aria-label')).toContain('owned, EUR 0');
    expect(binoculars.textContent).toContain('EUR 0');
    (compiled.querySelector('#packing-preset-light') as HTMLInputElement).click();
    fixture.detectChanges();
    binoculars.click();
    fixture.detectChanges();

    expect(compiled.querySelector('.packing-total')?.textContent).toContain('Light + Binoculars');
    expect(compiled.querySelector('.packing-total')?.textContent).toContain('EUR 796');
  });

  it('charges a selected extra on departure and preserves the same packed journey data', async () => {
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    const expectedTotal = packingPresetPrice(highlands, 'light', ['binoculars']);
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#packing-preset-light') as HTMLInputElement).click();
    fixture.detectChanges();
    (compiled.querySelector('.packing-extra-option[aria-label^="Add Binoculars"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#depart-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2400 - expectedTotal,
      ownedGearIds: ['binoculars'],
      journey: { destinationId: 'scottish-highlands', food: 3, batteries: 2, gearIds: ['binoculars'] },
    });
  });

  it('shows Madagascar Standard prices and the collapsed cost breakdown', async () => {
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#expedition-card-madagascar') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#packing-preset-standard') as HTMLInputElement).click();
    fixture.detectChanges();

    const details = compiled.querySelector('.packing-breakdown') as HTMLDetailsElement;
    expect(details.open).toBe(false);
    expect(details.querySelector('summary')?.textContent).toBe('What Standard includes');
    (details.querySelector('summary') as HTMLElement).click();
    fixture.detectChanges();

    expect(details.open).toBe(true);
    expect(details.textContent).toContain('Travel from Vienna, 2 travel days');
    expect(details.textContent).toContain('Food: 2 rations for the journey + 2 for field days, at EUR 18');
    expect(details.textContent).toContain('Camera batteries, 2 at EUR 12');
    expect(details.textContent).toContain('Not needed');
    expect(compiled.querySelector('.packing-total')?.textContent).toContain('Standard');
    expect(compiled.querySelector('.packing-total')?.textContent).toContain('EUR 876');
    expect(compiled.querySelector('.packing-total')?.textContent).toContain('EUR 1254 left after the return fare');
    expect(compiled.querySelector('.packing-return-cost')?.textContent)
      .toBe('Return to Vienna: EUR 270, paid when you return.');
  });

  it('stops packing extras after four selections and still lets a packed extra be removed', async () => {
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#packing-preset-light') as HTMLInputElement).click();
    fixture.detectChanges();

    for (const name of ['Field guide', 'Headlamp', 'First aid kit', 'Rain gear']) {
      (compiled.querySelector(`.packing-extra-option[aria-label^="Add ${name}"]`) as HTMLButtonElement).click();
      fixture.detectChanges();
    }

    const extras = Array.from(compiled.querySelectorAll('.packing-extra-option')) as HTMLButtonElement[];
    expect(extras.filter((button) => button.getAttribute('aria-pressed') === 'true')).toHaveLength(4);
    expect(extras.filter((button) => button.disabled).map((button) => button.querySelector('strong')?.textContent?.trim()))
      .toEqual(['Snorkel', 'Macro lens', 'Binoculars']);
    expect((compiled.querySelector('.packing-extra-option[aria-label^="Remove Field guide"]') as HTMLButtonElement).disabled).toBe(false);

    (compiled.querySelector('.packing-extra-option[aria-label^="Remove Field guide"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect((compiled.querySelector('.packing-extra-option[aria-label^="Add Binoculars"]') as HTMLButtonElement).disabled).toBe(false);
  });

  it('keeps extras optional, prices them into the total, and moves to N1 when one exceeds funds', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), budget: packingPresetPrice(DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!, 'light') }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(Array.from(compiled.querySelectorAll('.packing-extra-option'), (button) => button.getAttribute('aria-pressed')))
      .toEqual(['false', 'false', 'false', 'false', 'false', 'false', 'false']);
    (compiled.querySelector('#packing-preset-light') as HTMLInputElement).click();
    fixture.detectChanges();
    (compiled.querySelector('.packing-extra-option[aria-label^="Add Binoculars"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelector('.next-step-bar')?.textContent)
      .toContain('This preset costs more than your funds. Pick a lighter preset or another site. Or remove an extra.');
    expect((compiled.querySelector('#depart-button') as HTMLButtonElement).disabled).toBe(true);
    expect(compiled.querySelector('.packing-total')?.textContent).toContain('Light + Binoculars');
  });

  it('allows the N0 action to fall back to Light when Standard is unaffordable on a later game', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), budget: 300, day: 2 }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('.next-step-bar button') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('.next-step-bar button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect((compiled.querySelector('#packing-preset-light') as HTMLInputElement).checked).toBe(true);
    expect(compiled.querySelector('.next-step-bar')?.textContent).toContain('Ready to go: food for 1 field day.');
  });

  it('charges a Light preset exactly and starts a field day from the remaining Highlands ration', async () => {
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#packing-preset-light') as HTMLInputElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#depart-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2112,
      journey: { destinationId: 'scottish-highlands', food: 3, batteries: 2, gearIds: [] },
    });
    expect(Array.from(compiled.querySelectorAll('.journey-resources app-resource-tab'), (tab) => tab.textContent ?? '').join(' '))
      .toContain('Funds');
    expect(compiled.querySelector('.journey-resources')?.textContent).toContain('EUR 2112');
    const pendingEvent = JOURNEY_EVENTS.find((event) => event.id === JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null').journey.pendingEventId);
    expect(pendingEvent).toBeTruthy();
    expect(Array.from(compiled.querySelectorAll('.event-choices button small'), (cost) => cost.textContent?.trim()))
      .toEqual(pendingEvent!.choices.map((choice) => effectSummary(choice.effect)));

    for (let step = 0; step < 12 && !compiled.querySelector('.basecamp-page'); step += 1) {
      const eventChoice = compiled.querySelector('.event-choices button') as HTMLButtonElement | null;
      if (eventChoice) {
        eventChoice.click();
      } else {
        (compiled.querySelector('#journey-continue-button') as HTMLButtonElement).click();
      }
      fixture.detectChanges();
    }

    expect(compiled.querySelector('.basecamp-page')).not.toBeNull();
    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null').journey.food).toBe(1);
    expect((compiled.querySelector('#start-field-day-button') as HTMLButtonElement).disabled).toBe(false);
    (compiled.querySelector('#start-field-day-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelector('.expedition-page')).not.toBeNull();
    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null').journey.food).toBe(0);
    const highlandsTrailNames = ['Heather slope', 'Rocky scree', 'Alpine meadow', 'Misty ridge', 'Forest edge', 'Shaded path', 'Mossy hollow', 'Fallen timber', 'Riverbank', 'Reed beds', 'Gravel bar', 'Backwater pool'];
    const trailLabels = Array.from(compiled.querySelectorAll('.trail-map-node'), (node) => node.textContent ?? '');
    expect(trailLabels.some((label) => highlandsTrailNames.some((name) => label.includes(name)))).toBe(true);
  });

  it('offers and accepts the institute base stipend when no findings remain', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), budget: 0, day: 2 }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const card = compiled.querySelector('.base-stipend-card');

    expect(card?.textContent).toContain('Institute support');
    expect(card?.querySelector('h2')?.textContent).toBe('Base stipend');
    expect(card?.textContent).toContain('Your funds do not cover another expedition and no new findings are left to publish. The institute offers a base stipend to bring your funds up to EUR 600. It takes 3 days.');
    const button = card?.querySelector('button');
    expect(button?.getAttribute('aria-label') ?? button?.textContent?.trim()).toBe('Accept base stipend');

    button?.click();
    fixture.detectChanges();

    expect(compiled.querySelector('.stat-card strong')?.textContent?.trim()).toBe('EUR 600');
    expect(compiled.querySelector('.day-pill')?.textContent).toContain('Day 5');
    expect(compiled.querySelector('.base-stipend-confirmation')?.textContent)
      .toContain('Base stipend received: funds brought up to EUR 600.');
    expect(compiled.querySelector('.base-stipend-card')).toBeNull();
  });

  it('uses the H3 bar action to focus the existing stipend control without accepting it', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), budget: 0, day: 2 }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('.next-step-bar')?.textContent)
      .toContain("Your funds do not cover another useful trip. Accept the institute's base stipend to keep going.");
    expect(compiled.querySelector('#base-stipend-button')?.classList.contains('btn-primary')).toBe(true);
    expect(compiled.querySelector('#hub-map-action')?.classList.contains('btn-secondary')).toBe(true);
    expect(Array.from(compiled.querySelectorAll('.btn-primary'), (button) => button.textContent?.trim()))
      .toEqual(['Accept base stipend']);
    (compiled.querySelector('.next-step-bar button') as HTMLButtonElement).click();
    fixture.detectChanges();
    await new Promise<void>((resolve) => window.setTimeout(resolve, 1));

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({ budget: 0, day: 2 });
    expect(document.activeElement).toBe(compiled.querySelector('#base-stipend-button'));
  });

  it('prioritizes new findings at the hub and focuses the paper section from its bar action', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 8,
      fieldNotes: {
        '33': fieldNote(33, 'sighted', null, 8),
        '34': fieldNote(34, 'sighted', null, 8),
        '35': fieldNote(35, 'sighted', null, 8),
      },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('.next-step-bar')?.textContent)
      .toContain('Publish your findings. Three animals have new findings ready for a paper.');
    expect((compiled.querySelector('.feature-copy button') as HTMLButtonElement).classList.contains('btn-secondary')).toBe(true);
    openFieldNotes(compiled, fixture);
    expect(Array.from(compiled.querySelectorAll('.btn-primary'), (button) => button.textContent?.trim()))
      .toEqual(['Publish paper']);
    (compiled.querySelector('.next-step-bar button') as HTMLButtonElement).click();
    fixture.detectChanges();
    await new Promise<void>((resolve) => window.setTimeout(resolve, 1));

    expect(document.activeElement).toBe(compiled.querySelector('#paper-section-title'));
  });

  it('hides the base stipend while unpublished findings remain, even when funds are empty', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      budget: 0,
      day: 2,
      fieldNotes: { '35': fieldNote(35, 'sighted', null, 5, 'scottish-highlands') },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('.base-stipend-card')).toBeNull();
    expect(compiled.querySelector('#base-stipend-button')).toBeNull();
    expect(compiled.querySelector('.next-step-bar')?.textContent)
      .toContain('Publish your findings. One animal has new findings ready for a paper.');
  });

  it('opens field notes from a fresh hub even before any notes exist', async () => {
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    openFieldNotes(compiled, fixture);
    expect(compiled.querySelector('#paper-section-title')?.textContent).toBe('Write a paper');
    expect(compiled.textContent).toContain('No field notes are ready for a paper.');
    expect(compiled.querySelector('.journal-tab-notes')?.getAttribute('aria-current')).toBe('page');
    expect(compiled.querySelector('.journal-tab-institute')?.hasAttribute('aria-current')).toBe(false);

    (compiled.querySelector('.journal-tab-institute') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.hub-page h1')?.textContent).toContain('The Institute');
    expect(compiled.querySelector('.journal-tab-institute')?.getAttribute('aria-current')).toBe('page');
    expect(compiled.querySelector('#paper-section-title')).toBeNull();
  });

  it('uses the post-trip hub fallback and hides the empty paper workspace', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 8 }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('.feature-copy h2')?.textContent).toBe('Welcome back to Vienna.');
    expect(compiled.querySelector('.feature-copy p')?.textContent).toBe('Plan your next expedition whenever you are ready.');
    expect(compiled.querySelector('.next-step-bar')?.textContent).toContain('Pick any field site you can afford.');
    expect(compiled.querySelector('.paper-section')).toBeNull();
    expect(compiled.textContent).not.toContain('No field notes are ready for a paper.');
  });

  it('makes starting a field day primary when food remains at base camp', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), journey: basecampJourney(2) }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('.next-step-bar')?.textContent).toContain('Start a field day to walk the trail and observe animals. It uses 1 food ration.');
    expect(compiled.querySelector('#start-field-day-button')?.classList.contains('btn-primary')).toBe(true);
    expect(compiled.querySelector('#return-to-vienna-button')?.classList.contains('btn-secondary')).toBe(true);
    expect(Array.from(compiled.querySelectorAll('.btn-primary'), (button) => button.textContent?.trim()))
      .toEqual(['Start field day · use 1 food ration']);
    expect(compiled.querySelector('.next-step-bar button')).toBeNull();
    (compiled.querySelector('#start-field-day-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.expedition-page')).not.toBeNull();
  });

  it('keeps Start field day disabled and makes Return to Vienna primary when base-camp food is empty', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), journey: basecampJourney(0) }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('.next-step-bar')?.textContent)
      .toContain('You are out of food. Return to Vienna, and pack more rations next time.');
    expect((compiled.querySelector('#start-field-day-button') as HTMLButtonElement).disabled).toBe(true);
    expect(compiled.querySelector('#start-field-day-button')?.classList.contains('btn-secondary')).toBe(true);
    expect(compiled.querySelector('#return-to-vienna-button')?.classList.contains('btn-primary')).toBe(true);
    expect(Array.from(compiled.querySelectorAll('.btn-primary'), (button) => button.textContent?.trim()))
      .toEqual([expect.stringContaining('Return to Vienna')]);
  });

  it('charges the return fare and starts the journey home from base camp', async () => {
    const destination = DESTINATIONS.find((item) => item.id === 'scottish-highlands')!;
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      budget: 2400,
      journey: basecampJourney(0),
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (compiled.querySelector('#return-to-vienna-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(saved.budget).toBe(2400 - destination.returnCost);
    expect(saved.journey).toMatchObject({ stage: 'returning', destinationId: 'scottish-highlands', currentLegIndex: 0 });
    expect(compiled.querySelector('.journey-page')).not.toBeNull();
  });

  it('does not let the return fare drive funds below zero', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      budget: 10,
      journey: basecampJourney(0),
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (compiled.querySelector('#return-to-vienna-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null').budget).toBe(0);
    expect(compiled.querySelector('.journey-page')).not.toBeNull();
  });


  it('uses relative map assets and a same-tab link back to the main site', async () => {
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const backLink = compiled.querySelector('.back-link');

    expect(compiled.querySelector('.map-feature-art img')?.getAttribute('src')).toBe('assets/maps/world.svg');
    expect(backLink?.getAttribute('href')).toBe('/');
    expect(backLink?.hasAttribute('target')).toBe(false);
    expect(backLink?.hasAttribute('rel')).toBe(false);
    expect(backLink?.querySelector('.back-link-full')?.textContent).toBe('Back to Unusual Animals');
    expect(backLink?.querySelector('.back-link-mobile')?.textContent).toBe('Back');

    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelector('.expedition-card-grid')).not.toBeNull();
    expect(compiled.querySelectorAll('.expedition-card')).toHaveLength(4);
    (compiled.querySelector('[aria-label="Next page"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelectorAll('.expedition-card')).toHaveLength(4);
    expect(compiled.querySelector('.map-canvas')).toBeNull();
  });

  it('renders the journey screen with a current-stop kicker and transport copy without route jargon', async () => {
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    const journey = {
      ...createOutboundJourney(highlands, [], 3, 2, 772),
      pendingEventId: null,
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), journey }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('.journey-page .section-head .kicker')?.textContent).toBe('On the way · Vienna');
    expect(compiled.querySelector('.route-card .kicker')?.textContent).toBe('On the way · flight');
    expect(compiled.querySelector('.route-card p')?.textContent).toBe('1 travel day to London');
    expect(Array.from(compiled.querySelectorAll('.journey-stop-name'), (stop) => stop.textContent?.trim()))
      .toEqual([journey.legs[0].from, ...journey.legs.map((item) => item.to)]);
    expect(compiled.querySelector('.journey-stop.is-current .journey-stop-name')?.textContent?.trim()).toBe(journey.legs[0].from);
    expect(compiled.querySelector('.journey-stop.is-current')?.textContent).toContain('You are here');
    expect(compiled.textContent).not.toMatch(/\blegs?\b/i);
  });

  it('renders every expedition card with its name and chips, preset prices, and a breakdown without route jargon', async () => {
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelectorAll('.expedition-card')).toHaveLength(4);
    for (const destination of DESTINATIONS) {
      revealExpeditionCard(compiled, fixture, destination.id);
      const card = compiled.querySelector(`#expedition-card-${destination.id}`);
      expect(card?.textContent).toContain(destination.name);
      expect(card?.textContent).toContain('from EUR');
      expect(card?.querySelectorAll('.expedition-card-chip').length).toBeGreaterThan(0);
    }

    const madagascar = DESTINATIONS.find((destination) => destination.id === 'madagascar')!;
    revealExpeditionCard(compiled, fixture, 'madagascar');
    (compiled.querySelector('#expedition-card-madagascar') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(Array.from(compiled.querySelectorAll('.packing-preset-option'), (option) => option.textContent?.replace(/\s+/g, '')))
      .toEqual([
        `Light1fielddayall-inpriceEUR${packingPresetPrice(madagascar, 'light')}`,
        `Standard2fielddaysall-inpriceEUR${packingPresetPrice(madagascar, 'standard')}`,
        `Long4fielddaysall-inpriceEUR${packingPresetPrice(madagascar, 'long')}`,
      ]);

    (compiled.querySelector('#packing-preset-standard') as HTMLInputElement).click();
    fixture.detectChanges();
    const details = compiled.querySelector('.packing-breakdown') as HTMLDetailsElement;
    (details.querySelector('summary') as HTMLElement).click();
    fixture.detectChanges();
    expect(details.textContent).toContain('travel days');
    expect(details.textContent).toContain('for the journey');
    expect(details.textContent).not.toMatch(/\blegs?\b/i);
  });

  it('welcomes field notes back to Vienna before the first paper is published', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 8,
      fieldNotes: { '33': fieldNote(33, 'sighted', null, 8) },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('.feature-copy h2')?.textContent).toContain('Your field notes are back in Vienna.');
    expect(compiled.querySelector('.feature-copy p')?.textContent).toContain('Amazon Rainforest');
    expect(compiled.querySelector('.briefing-card p')?.textContent).toContain('unpublished field notes');
  });

  it('uses a separate institute briefing heading after a paper is published', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      papers: [{ id: 'paper-1', day: 7, grant: 100, reputation: 2, animals: [{ animalId: 33, level: 'studied' }] }],
      fieldNotes: { '33': fieldNote(33, 'studied', 'studied') },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('.feature-copy h2')?.textContent).toBe('Welcome back to Vienna.');
    expect(compiled.querySelector('.briefing-card h2')?.textContent).toBe('Research milestones');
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
    openFieldNotes(compiled, fixture);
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
      papers: [{
        day: 1,
        grant: 216,
        reputation: 2,
        animals: [{
          animalId: 33,
          level: 'studied',
          destinationId: 'amazon',
          methods: ['Wait and observe', 'Field sign'],
          points: 6,
          firstDayMet: 5,
        }],
      }],
      fieldNotes: { '33': { publishedLevel: 'studied' } },
    });
    expect(compiled.querySelector('.paper-result-card')?.textContent).toContain('Bonin petrel');
    expect(compiled.querySelector('.paper-animal-option')?.textContent).toContain('No new findings since your last paper');

    const readPaper = Array.from(compiled.querySelectorAll('button')).find((button) => button.textContent?.includes('Read this paper')) as HTMLButtonElement;
    readPaper.click();
    fixture.detectChanges();
    expect(compiled.querySelector('#paper-reader-title')?.textContent).toContain('Bonin petrel');
    expect(compiled.querySelector('.paper-finding')?.textContent).toContain('Wait and observe');
    expect(compiled.querySelector('.paper-finding img')?.getAttribute('src')).toBe('https://example.test/bonin-petrel.jpg');
    expect(compiled.querySelector('.journal-tab-notes')?.getAttribute('aria-current')).toBe('page');
    expect(compiled.querySelector('.journal-tab-institute')?.getAttribute('aria-current')).toBeNull();
    (compiled.querySelector('.paper-record-card button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('#paper-section-title')).not.toBeNull();
    (compiled.querySelector('.journal-tab-archive') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.published-paper-link')?.textContent).toContain('Bonin petrel');
  });

  it('opens a published paper from recent pages and the archive, then returns to where it was opened', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      papers: [{
        id: 'paper-1',
        day: 7,
        grant: 100,
        reputation: 2,
        acceptanceText: 'Accepted by the Journal of Field Zoology.',
        animals: [{ animalId: 33, level: 'studied', destinationId: 'amazon', methods: ['Wait and observe'], points: 6, firstDayMet: 5 }],
      }],
      fieldNotes: { '33': fieldNote(33, 'studied', 'studied') },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (compiled.querySelector('.recent-page-link') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('#paper-reader-title')?.textContent).toContain('Bonin petrel');
    expect(compiled.querySelector('.page-subtitle')?.textContent).toContain('Journal of Field Zoology');
    const backToInstitute = compiled.querySelector('.paper-record-card button') as HTMLButtonElement;
    expect(backToInstitute.textContent).toBe('Back to the institute');
    expect(compiled.querySelector('.journal-tab-institute')?.getAttribute('aria-current')).toBe('page');
    expect(compiled.querySelector('.journal-tab-archive')?.getAttribute('aria-current')).toBeNull();
    backToInstitute.click();
    fixture.detectChanges();
    expect(compiled.querySelector('.hub-page')).not.toBeNull();
    expect(compiled.querySelector('.catalogue-page')).toBeNull();

    (compiled.querySelector('.journal-tab-archive') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('.published-paper-link') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('#paper-reader-title')?.textContent).toContain('Bonin petrel');
    const backToArchive = compiled.querySelector('.paper-record-card button') as HTMLButtonElement;
    expect(backToArchive.textContent).toBe('Back to the archive');
    expect(compiled.querySelector('.journal-tab-archive')?.getAttribute('aria-current')).toBe('page');
    backToArchive.click();
    fixture.detectChanges();
    expect(compiled.querySelector('.catalogue-page')).not.toBeNull();
    expect(compiled.querySelector('#paper-reader-title')).toBeNull();
  });

  it('keeps the findings recorded at publication after later research', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      papers: [{
        id: 'paper-1',
        day: 7,
        grant: 100,
        reputation: 2,
        animals: [{ animalId: 33, level: 'studied', destinationId: 'amazon', methods: ['Wait and observe'], points: 6, firstDayMet: 5 }],
      }],
      fieldNotes: {
        '33': { ...fieldNote(33, 'fully documented', 'studied', 12, 'borneo'), methods: ['Photograph'], points: 12 },
      },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(3)') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('.published-paper-link') as HTMLButtonElement).click();
    fixture.detectChanges();

    const finding = compiled.querySelector('.paper-finding')?.textContent ?? '';
    expect(finding).toContain('Studied');
    expect(finding).toContain('Amazon Rainforest');
    expect(finding).toContain('Wait and observe');
    expect(finding).toContain('6 points');
    expect(finding).not.toContain('Photograph');
    expect(finding).not.toContain('Borneo');
    expect(finding).not.toContain('Fully documented');
  });

  it('keeps archive filters after opening and closing a published paper', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      papers: [{ id: 'paper-1', day: 7, grant: 100, reputation: 2, animals: [{ animalId: 33, level: 'studied' }] }],
      fieldNotes: {
        '33': fieldNote(33, 'studied', 'studied', 12, 'amazon'),
        '34': fieldNote(34, 'fully documented', 'fully documented', 10, 'east-african-savanna'),
      },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(3)') as HTMLButtonElement).click();
    fixture.detectChanges();

    const destination = compiled.querySelectorAll('.catalogue-filters select')[2] as HTMLSelectElement;
    destination.value = 'amazon';
    destination.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
    expect(compiled.querySelectorAll('.catalogue-animal-card')).toHaveLength(1);
    expect(compiled.querySelector('.catalogue-animal-card h2')?.textContent).toContain('Bonin petrel');

    (compiled.querySelector('.published-paper-link') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('.paper-record-card button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelector('.catalogue-page')).not.toBeNull();
    expect(compiled.querySelectorAll('.catalogue-animal-card')).toHaveLength(1);
    expect(compiled.querySelector('.catalogue-animal-card h2')?.textContent).toContain('Bonin petrel');
  });

  it('publishes later findings as a new paper and leaves the earlier snapshot unchanged', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      reputation: 0,
      grantsEarned: 120,
      papers: [{
        id: 'paper-1',
        day: 4,
        grant: 120,
        reputation: 2,
        acceptanceText: 'Accepted by the Journal of Field Zoology.',
        animals: [{ animalId: 33, level: 'studied', destinationId: 'amazon', methods: ['Wait and observe'], points: 6, firstDayMet: 5 }],
      }],
      fieldNotes: {
        '33': { ...fieldNote(33, 'fully documented', 'studied', 12, 'amazon'), methods: ['Photograph'], points: 12 },
      },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    openFieldNotes(compiled, fixture);

    const checkbox = compiled.querySelector('.paper-animal-option input') as HTMLInputElement;
    expect(checkbox.disabled).toBe(false);
    checkbox.checked = true;
    checkbox.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
    (compiled.querySelector('.paper-preview-card button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const publishedSave = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(publishedSave.papers).toHaveLength(2);
    expect(publishedSave.papers[0].animals[0]).toMatchObject({
      level: 'studied',
      methods: ['Wait and observe'],
      points: 6,
    });
    expect(publishedSave.papers[1]).toMatchObject({
      id: 'paper-2',
      grant: 216,
      reputation: 2,
      animals: [{
        animalId: 33,
        level: 'fully documented',
        destinationId: 'amazon',
        methods: ['Photograph'],
        points: 12,
        firstDayMet: 5,
      }],
    });
    expect(publishedSave).toMatchObject({
      budget: 2616,
      reputation: 2,
      grantsEarned: 336,
      fieldNotes: { '33': { publishedLevel: 'fully documented' } },
    });

    (compiled.querySelector('.site-nav button:nth-of-type(3)') as HTMLButtonElement).click();
    fixture.detectChanges();
    const paperLinks = Array.from(compiled.querySelectorAll('.published-paper-link')) as HTMLButtonElement[];
    expect(paperLinks).toHaveLength(2);
    paperLinks[1].click();
    fixture.detectChanges();
    const earlierFinding = compiled.querySelector('.paper-finding')?.textContent ?? '';
    expect(earlierFinding).toContain('Studied');
    expect(earlierFinding).toContain('Wait and observe');
    expect(earlierFinding).not.toContain('Photograph');
    expect(earlierFinding).not.toContain('Fully documented');
  });

  it('lists the newest published paper first in the archive', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      papers: [
        { id: 'paper-1', day: 4, grant: 40, reputation: 1, animals: [{ animalId: 33, level: 'sighted' }] },
        { id: 'paper-2', day: 9, grant: 120, reputation: 2, animals: [{ animalId: 34, level: 'studied' }] },
      ],
      fieldNotes: {
        '33': fieldNote(33, 'sighted', 'sighted'),
        '34': fieldNote(34, 'studied', 'studied'),
      },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(3)') as HTMLButtonElement).click();
    fixture.detectChanges();

    const paperLinks = Array.from(compiled.querySelectorAll('.published-paper-link'));
    expect(paperLinks[0].querySelector('strong')?.textContent).toBe('Field notes on Blue whale');
    expect(paperLinks[0].querySelector('span')?.textContent).toBe('Day 9');
    expect(paperLinks[1].querySelector('strong')?.textContent).toBe('Field notes on Bonin petrel');
    expect(paperLinks[1].querySelector('span')?.textContent).toBe('Day 4');
  });

  it('shows that no method was recorded when a paper snapshot stored an empty method list', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      papers: [{
        id: 'paper-1',
        day: 7,
        grant: 100,
        reputation: 2,
        animals: [{ animalId: 33, level: 'studied', methods: [] }],
      }],
      fieldNotes: { '33': fieldNote(33, 'studied', 'studied') },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(3)') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('.published-paper-link') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelector('.paper-finding')?.textContent).toContain('No method recorded');
    expect(compiled.querySelector('.paper-finding')?.textContent).not.toContain('Wait and observe');
  });

  it('closes an open paper and returns to the institute when a new game starts', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      papers: [{ id: 'paper-1', day: 7, grant: 100, reputation: 2, animals: [{ animalId: 33, level: 'studied' }] }],
      fieldNotes: { '33': fieldNote(33, 'studied', 'studied') },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(3)') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('.published-paper-link') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('#paper-reader-title')).not.toBeNull();

    const originalConfirm = window.confirm;
    window.confirm = () => true;
    try {
      (compiled.querySelector('#settings-button') as HTMLButtonElement).click();
      fixture.detectChanges();
      (compiled.querySelector('#settings-reset') as HTMLButtonElement).click();
    } finally {
      window.confirm = originalConfirm;
    }
    fixture.detectChanges();

    expect(compiled.querySelector('#paper-reader-title')).toBeNull();
    expect(compiled.querySelector('.hub-page')).not.toBeNull();
    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({ papers: [], day: 1 });
  });

  it('clears the previous paper result when starting a new game', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      fieldNotes: { '33': fieldNote(33, 'sighted') },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    openFieldNotes(compiled, fixture);
    const checkbox = compiled.querySelector('.paper-animal-option input') as HTMLInputElement;
    checkbox.checked = true;
    checkbox.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
    (compiled.querySelector('.paper-preview-card button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.paper-result-card')).not.toBeNull();

    const originalConfirm = window.confirm;
    window.confirm = () => true;
    try {
      (compiled.querySelector('#settings-button') as HTMLButtonElement).click();
      fixture.detectChanges();
      (compiled.querySelector('#settings-reset') as HTMLButtonElement).click();
    } finally {
      window.confirm = originalConfirm;
    }
    fixture.detectChanges();

    expect(compiled.querySelector('.paper-result-card')).toBeNull();
    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2400,
      day: 1,
      papers: [],
    });
  });

  it('stops paper selection at five animals and keeps the remaining notes unselected', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      fieldNotes: {
        '33': fieldNote(33, 'sighted'),
        '34': fieldNote(34, 'sighted'),
        '35': fieldNote(35, 'sighted'),
        '36': fieldNote(36, 'sighted'),
        '101': fieldNote(101, 'sighted'),
        '102': fieldNote(102, 'sighted'),
      },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    openFieldNotes(compiled, fixture);

    const selectVisible = () => {
      Array.from(compiled.querySelectorAll('.paper-animal-option input')).forEach((input) => {
        const checkbox = input as HTMLInputElement;
        if (!checkbox.disabled && !checkbox.checked) {
          checkbox.checked = true;
          checkbox.dispatchEvent(new Event('change', { bubbles: true }));
          fixture.detectChanges();
        }
      });
    };

    selectVisible();
    expect(compiled.querySelector('.paper-section-heading .pill')?.textContent).toContain('4 animals selected');
    (compiled.querySelector('.paper-workspace [aria-label="Next page"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    selectVisible();

    expect(compiled.querySelector('.paper-section-heading .pill')?.textContent).toContain('5 animals selected');
    const remaining = Array.from(compiled.querySelectorAll('.paper-animal-option input')) as HTMLInputElement[];
    expect(remaining.some((checkbox) => checkbox.checked)).toBe(true);
    expect(remaining.filter((checkbox) => !checkbox.checked).every((checkbox) => checkbox.disabled)).toBe(true);
    expect((compiled.querySelector('.paper-preview-card button') as HTMLButtonElement).disabled).toBe(false);

    const selected = remaining.find((checkbox) => checkbox.checked)!;
    selected.checked = false;
    selected.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
    expect(compiled.querySelector('.paper-section-heading .pill')?.textContent).toContain('4 animals selected');
    expect((Array.from(compiled.querySelectorAll('.paper-animal-option input')) as HTMLInputElement[])
      .some((checkbox) => !checkbox.checked && !checkbox.disabled)).toBe(true);
  });

  it('clears archive filters when a new game starts', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      fieldNotes: {
        '33': fieldNote(33, 'studied', 'studied', 12, 'amazon'),
        '34': fieldNote(34, 'fully documented', 'fully documented', 10, 'east-african-savanna'),
      },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(3)') as HTMLButtonElement).click();
    fixture.detectChanges();

    const destination = compiled.querySelectorAll('.catalogue-filters select')[2] as HTMLSelectElement;
    destination.value = 'amazon';
    destination.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
    expect(compiled.querySelectorAll('.catalogue-animal-card')).toHaveLength(1);

    const originalConfirm = window.confirm;
    window.confirm = () => true;
    try {
      (compiled.querySelector('#settings-button') as HTMLButtonElement).click();
      fixture.detectChanges();
      (compiled.querySelector('#settings-reset') as HTMLButtonElement).click();
    } finally {
      window.confirm = originalConfirm;
    }
    fixture.detectChanges();

    const archiveUi = TestBed.inject(ArchiveUiService);
    expect(archiveUi.catalogueDestinationFilter()).toBe('all');
    expect(archiveUi.catalogueSearch()).toBe('');
    expect(archiveUi.cataloguePage()).toBe(1);
    (compiled.querySelector('.site-nav button:nth-of-type(3)') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.empty-catalogue')).not.toBeNull();
  });

  it('keeps already published research out of the paper selection and shows the no-new-findings reason', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      fieldNotes: { '33': fieldNote(33, 'studied', 'studied') },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    openFieldNotes(compiled, fixture);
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
    expect(compiled.querySelector('.journey-page')).not.toBeNull();
    expect(compiled.textContent).not.toContain('Papers are written back at the institute in Vienna.');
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
    expect(summaryLists).toHaveLength(1);
    expect(summaryLists[0].classList.contains('handwritten-choices')).toBe(true);
    expect(summaryLists[0].querySelectorAll('li')).toHaveLength(2);
    const photos = compiled.querySelectorAll('.field-summary-section .seen-today-list app-taped-photo');
    expect(photos).toHaveLength(2);
    expect(photos[0].querySelector('img')?.getAttribute('alt')).toBe('Bonin petrel');
    expect(photos[1].querySelector('img')?.getAttribute('alt')).toBe('Blue whale');
    expect(photos[0].textContent).toContain('Bonin petrel');
    expect(compiled.querySelector('.field-summary-section ul')).not.toBeNull();
    expect(Array.from(compiled.querySelectorAll('button'), (button) => button.textContent?.includes('Continue to base camp')).filter(Boolean)).toHaveLength(1);
    expect(compiled.querySelector('#summary-continue-button')).toBeNull();
    expect(compiled.querySelector('#next-step-bar-action')?.textContent).toContain('Continue to base camp');
    expect(compiled.querySelector('.field-summary-page')?.textContent).not.toContain('Papers are written back at the institute in Vienna.');
    expect(compiled.querySelector('.next-step-bar')?.textContent).toContain('Field day done. Continue to base camp to plan the next day.');
    expect(compiled.querySelector('.field-summary-metrics')?.textContent).toContain('1 food · 12 energy · 1 battery');
    expect(compiled.querySelector('.field-summary-section ul')?.textContent).not.toContain('Photograph');
    expect(compiled.textContent).not.toContain('Not connected from here');

    (compiled.querySelector('.next-step-bar button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.basecamp-page .kicker')?.textContent).toContain('Base camp · Day 8');
    expect(Array.from(compiled.querySelectorAll('.site-nav button'))
      .find((button) => button.textContent?.trim() === 'Base camp')).toBeDefined();
    expect(compiled.querySelector('.basecamp-page .page-subtitle')?.textContent).toContain('Back at base camp in Amazon Rainforest.');
    expect(compiled.querySelector('.basecamp-page .page-subtitle')?.textContent).not.toContain('You have arrived');
    expect(compiled.querySelector('.basecamp-page')?.textContent).not.toContain('Papers are written back at the institute in Vienna.');
  });

  it('keeps a single continue action when fewer hints hides the day summary sentence', async () => {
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
        animalsMet: [33],
        choicesMade: ['Wait and observe · Bonin petrel'],
        summary: {
          dayStarted: 8,
          animalsMet: [33],
          choicesMade: ['Wait and observe · Bonin petrel'],
          researchPointsGained: 2,
          resourcesUsed: { food: 1, energy: 4, batteries: 0 },
          lastOutcome: null,
          returnMessage: 'You return to camp with the day’s observations ready to record.',
        },
      },
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 8, journey: summaryJourney }));
    localStorage.setItem(UI_PREFS_KEY, JSON.stringify({ onboardingDone: true, hintsCompact: true, firstFieldDayDone: true, tripLog: null }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('#summary-continue-button')).toBeNull();
    expect(compiled.querySelector('#next-step-bar-action')?.textContent).toContain('Continue to base camp');
    expect(compiled.querySelector('.next-step-bar')?.textContent).not.toContain('Field day done. Continue to base camp to plan the next day.');
    expect(compiled.querySelector('.seen-today-list app-taped-photo img')?.getAttribute('alt')).toBe('Bonin petrel');
  });

  it('focuses the day summary continue action after the field day ends', async () => {
    const baseCamp = {
      ...createOutboundJourney(DESTINATIONS[0], [], 1, 0, 123),
      stage: 'basecamp' as const,
      pendingEventId: null,
    };
    const fieldDay = createFieldDay(baseCamp, 8, 731);
    fieldDay.expedition!.currentNodeId = 'missing-node';
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 8, journey: fieldDay }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('#next-step-bar-action')?.textContent).toContain('Back to camp');
    (compiled.querySelector('#next-step-bar-action') as HTMLButtonElement).click();
    fixture.detectChanges();
    await new Promise<void>((resolve) => window.setTimeout(resolve, 1));
    fixture.detectChanges();
    expect(compiled.querySelector('#field-summary-title')).not.toBeNull();
    expect(document.activeElement).toBe(compiled.querySelector('#next-step-bar-action'));
    expect(compiled.querySelector('#summary-continue-button')).toBeNull();
  });

  it('renders every graph node and connection in the expedition route map', async () => {
    const baseCamp = {
      ...createOutboundJourney(DESTINATIONS[7], ['headlamp'], 3, 2, 123),
      stage: 'basecamp' as const,
      pendingEventId: null,
    };
    const fieldDay = createFieldDay(baseCamp, 8, 731, DESTINATIONS[7].habitatTypes);
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 8, journey: fieldDay }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    const trail = fieldDay.expedition!.trail;
    const graphNodes = [trail.startNode, ...trail.rows.flat(), trail.backToCamp];
    const graphEdges = graphNodes.reduce((count, node) => count + node.connectsTo.length, 0);
    const renderedNodes = compiled.querySelectorAll('.trail-map-node');
    expect(renderedNodes).toHaveLength(graphNodes.length);
    expect(compiled.querySelectorAll('.trail-map-edge')).toHaveLength(graphEdges);
    graphNodes.forEach((node) => {
      expect(compiled.querySelector(`[data-node-id="${node.id}"]`)?.textContent).toContain(node.label);
    });
    expect(compiled.textContent).toContain('Acacia shade');
    expect(compiled.querySelector('.trail-map-node.is-current')?.getAttribute('aria-current')).toBe('step');
    expect(compiled.querySelector('.expedition-layout:has(> .expedition-side-panel:empty)')).not.toBeNull();
    expect(Array.from(compiled.querySelectorAll('.trail-map-node[role="button"]'))
      .map((node) => node.getAttribute('data-node-id')).sort())
      .toEqual([...trail.startNode.connectsTo].sort());
  });

  it('distinguishes field hours remaining from daylight remaining', async () => {
    const destination = DESTINATIONS.find((item) => item.id === 'australian-outback')!;
    const baseCamp = {
      ...createOutboundJourney(destination, ['headlamp'], 3, 2, 123),
      stage: 'basecamp' as const,
      pendingEventId: null,
    };
    const fieldDay = createFieldDay(baseCamp, 8, 731, destination.habitatTypes);
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 8,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, hoursRemaining: 2 } },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('.expedition-page .page-subtitle')?.textContent).toContain('2 field hours left');
    expect(compiled.querySelector('.field-time-badge')?.textContent).toContain('0 h of daylight left');
  });

  it('toggles the trail icon legend and exposes its expanded state', async () => {
    const baseCamp = {
      ...createOutboundJourney(DESTINATIONS[0], ['headlamp'], 3, 2, 123),
      stage: 'basecamp' as const,
      pendingEventId: null,
    };
    const fieldDay = createFieldDay(baseCamp, 8, 731);
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 8, journey: fieldDay }));
    localStorage.setItem(UI_PREFS_KEY, JSON.stringify({ onboardingDone: true, hintsCompact: false, firstFieldDayDone: true, tripLog: null }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const legendButton = compiled.querySelector('.trail-map-legend-toggle') as HTMLButtonElement;

    expect(legendButton.textContent).toContain('Legend');
    expect(legendButton.querySelector('.trail-map-legend-icon')).not.toBeNull();
    expect(legendButton.getAttribute('aria-expanded')).toBe('false');
    expect(legendButton.querySelector('.trail-map-legend-chevron')?.classList.contains('is-open')).toBe(false);
    expect(compiled.querySelector('.trail-map-legend')).toBeNull();
    legendButton.click();
    fixture.detectChanges();
    expect(legendButton.getAttribute('aria-expanded')).toBe('true');
    expect(legendButton.querySelector('.trail-map-legend-chevron')?.classList.contains('is-open')).toBe(true);
    expect(compiled.querySelector('.trail-map-icon-legend')?.textContent).toContain('Animal nearby');
    legendButton.click();
    fixture.detectChanges();
    expect(legendButton.getAttribute('aria-expanded')).toBe('false');
    expect(compiled.querySelector('.trail-map-legend')).toBeNull();
  });

  it('keeps route selection locked during an encounter and reveals outcomes only after confirmation', async () => {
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
    expect(compiled.querySelector('.trail-map-node[role="button"]')).toBeNull();
    expect(compiled.querySelectorAll('.field-choice-card').length).toBeGreaterThan(0);
    expect(compiled.querySelector('.field-choice-card .choice-cost')?.getAttribute('aria-label')).toBe('1 hour · 8 energy points');
    const confirmButton = compiled.querySelector('.encounter-confirm-button') as HTMLButtonElement;
    expect(confirmButton.disabled).toBe(true);
    expect(compiled.querySelector('.field-outcome-card')).toBeNull();
    expect(compiled.textContent).not.toContain('Not connected from here');

    const firstEnabledChoice = Array.from(compiled.querySelectorAll('.field-choice-card'))
      .find((button) => !(button as HTMLButtonElement).disabled) as HTMLButtonElement;
    firstEnabledChoice.click();
    fixture.detectChanges();
    expect(firstEnabledChoice.getAttribute('aria-pressed')).toBe('true');
    expect(confirmButton.disabled).toBe(false);
    expect(compiled.querySelector('.field-outcome-card')).toBeNull();
    confirmButton.click();
    fixture.detectChanges();
    expect(compiled.querySelector('.field-outcome-card')).not.toBeNull();
  });

  it('keeps route selection locked during weather and offers the weather choices', async () => {
    const baseCamp = {
      ...createOutboundJourney(DESTINATIONS[0], ['headlamp'], 1, 0, 123),
      stage: 'basecamp' as const,
      pendingEventId: null,
    };
    const fieldDay = createFieldDay(baseCamp, 8, 731);
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 8,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, pendingWeather: 'rain' } },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('.weather-card')?.textContent).toContain('along the trail');
    expect(compiled.querySelector('.trail-map-node[role="button"]')).toBeNull();
    expect(Array.from(compiled.querySelectorAll('.weather-card button'), (button) => button.textContent?.trim()))
      .toEqual(['Wait beneath the canopy', 'Continue through the rain']);

    (Array.from(compiled.querySelectorAll('.weather-card button'))
      .find((button) => button.textContent?.includes('Wait beneath the canopy')) as HTMLButtonElement).click();
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(saved.journey.expedition.pendingWeather).toBeNull();
    expect(saved.journey.expedition.hoursRemaining).toBe(fieldDay.expedition!.hoursRemaining - 1);
    expect(saved.journey.expedition.energy).toBe(Math.min(100, fieldDay.expedition!.energy + 2));
    expect(compiled.querySelector('.weather-card')).toBeNull();
    expect(compiled.querySelector('.trail-map-node[role="button"]')).not.toBeNull();
  });

  it('uses short encounter costs with accessible labels and mutes unsafe handling', async () => {
    const destination = DESTINATIONS.find((item) => item.id === 'australian-outback')!;
    const baseCamp = {
      ...createOutboundJourney(destination, ['headlamp'], 3, 2, 123),
      stage: 'basecamp' as const,
      pendingEventId: null,
    };
    const fieldDay = createFieldDay(baseCamp, 8, 731, destination.habitatTypes);
    const animal = normalizeGameAnimal({ ...animalRecords[0], handlingOk: false });
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 8,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, pendingEncounter: animal } },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const cards = Array.from(compiled.querySelectorAll('.field-choice-card'));
    const cardFor = (label: string): HTMLButtonElement => cards.find((card) =>
      card.querySelector('.choice-copy strong')?.textContent?.trim() === label,
    ) as HTMLButtonElement;
    const costFor = (label: string): HTMLElement => cardFor(label).querySelector('.choice-cost') as HTMLElement;
    const costLinesFor = (label: string): string[] =>
      Array.from(costFor(label).querySelectorAll('span'), (line) => line.textContent?.trim() ?? '');

    expect(costLinesFor('Approach slowly')).toEqual(['1 h', '8 energy']);
    expect(costFor('Approach slowly').getAttribute('aria-label')).toBe('1 hour · 8 energy points');
    expect(costLinesFor('Wait and observe')).toEqual(['2-3 h', '3 energy']);
    expect(costFor('Wait and observe').getAttribute('aria-label')).toBe('2-3 hours · 3 energy points');
    expect(costLinesFor('Distant photo')).toEqual(['1 battery']);
    expect(costFor('Distant photo').getAttribute('aria-label')).toBe('1 battery');
    expect(costLinesFor('Handle with care')).toEqual(['3 energy']);
    expect(costFor('Handle with care').getAttribute('aria-label')).toBe('3 energy points');
    expect(costLinesFor('Leave it be')).toEqual(['No cost']);
    expect(costFor('Leave it be').getAttribute('aria-label')).toBe('No cost');

    expect(cardFor('Handle with care').disabled).toBe(true);
    expect(cardFor('Handle with care').querySelector('.choice-copy small')?.textContent).toBe('Not safe to handle');
    expect(costFor('Handle with care').classList.contains('is-muted')).toBe(true);
    expect(cardFor('Wait and observe').querySelector('.choice-icon-box')).not.toBeNull();
    cardFor('Wait and observe').click();
    fixture.detectChanges();
    expect(cardFor('Wait and observe').classList.contains('is-selected')).toBe(true);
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
    expect(compiled.querySelector('.feature-copy p')?.textContent)
      .toContain(`You have published 1 paper. Your most recent field notes come from ${DESTINATIONS[0].name}.`);
    (compiled.querySelector('.site-nav button:nth-of-type(3)') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelectorAll('.catalogue-animal-card')).toHaveLength(2);
    expect(compiled.querySelector('.catalogue-summary-grid')?.textContent).toContain('EUR 340');
    expect(compiled.querySelector('.catalogue-summary-grid')?.textContent).toContain('14 reputation points');
    expect(compiled.querySelector('.catalogue-animal-grid')?.textContent).toContain('Published up toSighted');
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

  it('uses the SVG photo icon when a catalogue record has no thumbnail', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      fieldNotes: { '33': fieldNote(33, 'sighted') },
    }));
    const records = [{ ...animalRecords[0], thumbnailUrl: null }] as unknown as typeof animalRecords;
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(3)') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelector('.thumbnail-placeholder svg use')?.getAttribute('href')).toBe('#icon-photo');
  });

  it('shows the intro on a fresh browser and walks the three cards', async () => {
    const fixture = await initializeApp(animalRecords, { intro: 'show' });
    const compiled = fixture.nativeElement as HTMLElement;
    const dialog = compiled.querySelector('#intro-dialog');

    expect(dialog?.getAttribute('role')).toBe('dialog');
    expect(dialog?.getAttribute('aria-modal')).toBe('true');
    expect(dialog?.getAttribute('aria-labelledby')).toBe('intro-title');
    expect(dialog?.textContent).toContain('Welcome to the Vienna institute. You plan expeditions here and publish what you learn.');
    expect(dialog?.textContent).not.toMatch(/\b\d+\s+of\s+\d+\b/i);
    (compiled.querySelector('#intro-next') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(dialog?.textContent).toContain('Every expedition: pack, travel, walk the trail, observe animals, come home, publish a paper.');
    (compiled.querySelector('#intro-next') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(dialog?.textContent).toContain(`Start with the ${recommendedFirstDestination().name}.`);
    expect(compiled.querySelector('#intro-next')?.textContent).toBe('Start');
    (compiled.querySelector('#intro-next') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelector('#intro-dialog')).toBeNull();
    expect(JSON.parse(localStorage.getItem(UI_PREFS_KEY) ?? 'null').onboardingDone).toBe(true);
  });

  it('keeps the intro closed when onboarding is already done', async () => {
    localStorage.setItem(UI_PREFS_KEY, JSON.stringify({ onboardingDone: true, hintsCompact: false, firstFieldDayDone: false, tripLog: null }));
    const fixture = await initializeApp();
    expect((fixture.nativeElement as HTMLElement).querySelector('#intro-dialog')).toBeNull();
  });

  it('closes the intro with Skip and records that onboarding is done', async () => {
    const fixture = await initializeApp(animalRecords, { intro: 'show' });
    (fixture.nativeElement as HTMLElement).querySelector('#intro-skip')?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('#intro-dialog')).toBeNull();
    expect(JSON.parse(localStorage.getItem(UI_PREFS_KEY) ?? 'null').onboardingDone).toBe(true);
  });

  it('closes the intro with Escape and records that onboarding is done', async () => {
    const fixture = await initializeApp(animalRecords, { intro: 'show' });
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('#intro-dialog')).toBeNull();
    expect(JSON.parse(localStorage.getItem(UI_PREFS_KEY) ?? 'null').onboardingDone).toBe(true);
  });

  it('opens settings, replays the intro, and shortens ordinary hints', async () => {
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.hub-footer')).toBeNull();
    expect(compiled.textContent).not.toContain('The field is calling');

    (compiled.querySelector('#settings-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('#settings-button')?.getAttribute('aria-expanded')).toBe('true');
    (compiled.querySelector('#settings-show-intro') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('#intro-dialog')).not.toBeNull();
    (compiled.querySelector('#intro-skip') as HTMLButtonElement).click();
    fixture.detectChanges();

    (compiled.querySelector('#settings-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#settings-fewer-hints') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('#settings-fewer-hints')?.getAttribute('aria-checked')).toBe('true');
    expect(compiled.querySelector('.next-step-bar')?.textContent).toContain('Next step');
    expect(compiled.querySelector('.next-step-bar')?.textContent).toContain('Open the world map');
    expect(compiled.querySelector('.next-step-bar')?.textContent).not.toContain('The Scottish Highlands are close and affordable');
    document.body.click();
    fixture.detectChanges();
    expect(compiled.querySelector('#settings-menu-panel')).toBeNull();
  });

  it('keeps the full text of a stuck hint when fewer hints is on', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), budget: 0, day: 2 }));
    localStorage.setItem(UI_PREFS_KEY, JSON.stringify({ onboardingDone: true, hintsCompact: true, firstFieldDayDone: false, tripLog: null }));
    const fixture = await initializeApp();
    expect((fixture.nativeElement as HTMLElement).querySelector('.next-step-bar')?.textContent)
      .toContain("Your funds do not cover another useful trip. Accept the institute's base stipend to keep going.");
  });

  it('asks for confirmation before resetting and keeps onboarding done', async () => {
    localStorage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: true,
      hintsCompact: false,
      firstFieldDayDone: true,
      tripLog: { destinationId: 'scottish-highlands', startDay: 1, budgetAtDeparture: 2400, animalIds: [35], shown: false },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('#settings-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const originalConfirm = window.confirm;
    window.confirm = () => false;
    try {
      (compiled.querySelector('#settings-reset') as HTMLButtonElement).click();
    } finally {
      window.confirm = originalConfirm;
    }
    fixture.detectChanges();
    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null').budget).toBe(2400);
    expect(compiled.querySelector('#trip-summary')).not.toBeNull();

    window.confirm = () => true;
    try {
      (compiled.querySelector('#settings-button') as HTMLButtonElement).click();
      fixture.detectChanges();
      (compiled.querySelector('#settings-reset') as HTMLButtonElement).click();
    } finally {
      window.confirm = originalConfirm;
    }
    fixture.detectChanges();

    expect(compiled.querySelector('#intro-dialog')).toBeNull();
    expect(compiled.querySelector('#trip-summary')).toBeNull();
    expect(JSON.parse(localStorage.getItem(UI_PREFS_KEY) ?? 'null')).toMatchObject({ onboardingDone: true, tripLog: null });
    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({ budget: 2400, day: 1, papers: [] });
  });

  it('leaves notebook observations in place when Research Expeditions is reset', async () => {
    localStorage.setItem(NOTEBOOK_KEY, JSON.stringify({
      schemaVersion: 1,
      observations: [{ animalId: 41, scene: 'rainforest', observedAt: '2026-12-24T12:00:00.000Z' }],
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const originalConfirm = window.confirm;
    window.confirm = () => true;
    try {
      (compiled.querySelector('#settings-button') as HTMLButtonElement).click();
      fixture.detectChanges();
      (compiled.querySelector('#settings-reset') as HTMLButtonElement).click();
    } finally {
      window.confirm = originalConfirm;
    }
    fixture.detectChanges();
    expect(JSON.parse(localStorage.getItem(NOTEBOOK_KEY) ?? 'null')).toEqual({
      schemaVersion: 1,
      observations: [{ animalId: 41, scene: 'rainforest', observedAt: '2026-12-24T12:00:00.000Z' }],
    });
    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({ budget: 2400, day: 1 });
  });

  it('preselects Standard on a fresh suggested card', async () => {
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect((compiled.querySelector('#packing-preset-standard') as HTMLInputElement).checked).toBe(true);
    expect(Array.from(compiled.querySelectorAll('.packing-extra-option'), (button) => button.getAttribute('aria-pressed')))
      .toEqual(['false', 'false', 'false', 'false', 'false', 'false', 'false']);
    expect(compiled.querySelector('.next-step-bar')?.textContent).toContain('Ready to go: food for 2 field days.');
  });

  it('preselects Light when only Light fits a fresh suggested card', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), budget: 300 }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect((compiled.querySelector('#packing-preset-light') as HTMLInputElement).checked).toBe(true);
    expect((compiled.querySelector('#packing-preset-standard') as HTMLInputElement).checked).toBe(false);
  });

  it('preselects no preset when a fresh game cannot afford Light', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), budget: 200 }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(Array.from(compiled.querySelectorAll('input[name="packing-preset"]'), (input) => (input as HTMLInputElement).checked))
      .toEqual([false, false, false]);
  });

  it('leaves the packing preset empty on a later game', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 2 }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(Array.from(compiled.querySelectorAll('input[name="packing-preset"]'), (input) => (input as HTMLInputElement).checked))
      .toEqual([false, false, false]);
  });

  it('keeps the trip summary closed when Institute is opened during an active journey', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      journey: createOutboundJourney(DESTINATIONS[0], [], 1, 0, 123),
    }));
    localStorage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: true,
      hintsCompact: false,
      firstFieldDayDone: true,
      tripLog: { destinationId: 'scottish-highlands', startDay: 1, budgetAtDeparture: 2400, animalIds: [35], shown: false },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const institute = Array.from(compiled.querySelectorAll('.site-nav button'))
      .find((button) => button.textContent?.trim() === 'Institute') as HTMLButtonElement;
    institute.click();
    fixture.detectChanges();

    expect(compiled.querySelector('.hub-page h1')?.textContent).toContain('The Institute');
    expect(compiled.querySelector('#trip-summary')).toBeNull();
    expect(JSON.parse(localStorage.getItem(UI_PREFS_KEY) ?? 'null').tripLog.shown).toBe(false);
  });

  it('shows Back in Vienna once, with the observed animal, days away and funds spent', async () => {
    const journey = returningHome();
    const departDay = 1;
    const endDay = 4 + journey.legs[journey.currentLegIndex].days;
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      budget: 2000,
      journey,
      fieldNotes: { '35': fieldNote(35, 'studied', null, 5, 'scottish-highlands') },
    }));
    localStorage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: true,
      hintsCompact: false,
      firstFieldDayDone: true,
      tripLog: { destinationId: 'scottish-highlands', startDay: departDay, budgetAtDeparture: 2400, animalIds: [35], shown: false },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('#journey-continue-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const summary = compiled.querySelector('#trip-summary');
    expect(summary?.textContent).toContain('Trip complete');
    expect(summary?.textContent).toContain('Back in Vienna');
    expect(summary?.textContent).toContain(`Scottish Highlands · Day ${departDay} to Day ${endDay}`);
    expect(summary?.textContent).toContain('Chamois');
    expect(summary?.textContent).toContain('Rupicapra rupicapra');
    expect(summary?.textContent).toContain('Studied');
    expect(summary?.textContent).toContain(`Days away: ${endDay - departDay}`);
    expect(summary?.textContent).toContain('Funds spent: EUR 400');
    expect(summary?.textContent).toContain('Your new findings are ready for a paper.');
    (compiled.querySelector('#trip-summary-primary') as HTMLButtonElement).click();
    fixture.detectChanges();
    await new Promise<void>((resolve) => window.setTimeout(resolve, 1));

    expect(compiled.querySelector('#trip-summary')).toBeNull();
    expect(document.activeElement).toBe(compiled.querySelector('#paper-section-title'));
    expect(JSON.parse(localStorage.getItem(UI_PREFS_KEY) ?? 'null').tripLog.shown).toBe(true);
  });

  it('uses the plan-another-trip summary when nothing new was found', async () => {
    const journey = returningHome();
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 4, budget: 2000, journey }));
    localStorage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: true,
      hintsCompact: false,
      firstFieldDayDone: true,
      tripLog: { destinationId: 'scottish-highlands', startDay: 1, budgetAtDeparture: 2400, animalIds: [], shown: false },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('#journey-continue-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('#trip-summary')?.textContent).toContain('No animals were observed on this trip.');
    expect(compiled.querySelector('#trip-summary')?.textContent).toContain('No new findings this time. Plan another trip when you are ready.');
    expect(compiled.querySelector('#trip-summary-primary')?.textContent).toBe('Plan another trip');
    (compiled.querySelector('#trip-summary-primary') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('#trip-summary')).toBeNull();
    expect(compiled.querySelector('.expedition-card-grid')).not.toBeNull();
    expect(JSON.parse(localStorage.getItem(UI_PREFS_KEY) ?? 'null').tripLog.shown).toBe(true);
  });

  it('opens the world map from the trip summary explore action and closes the summary with Escape', async () => {
    const journey = returningHome();
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      budget: 2000,
      journey,
      fieldNotes: { '35': fieldNote(35, 'studied', null, 5, 'scottish-highlands') },
    }));
    localStorage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: true,
      hintsCompact: false,
      firstFieldDayDone: true,
      tripLog: { destinationId: 'scottish-highlands', startDay: 1, budgetAtDeparture: 2400, animalIds: [35], shown: false },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('#journey-continue-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelector('#trip-summary-secondary')?.textContent).toBe('Explore the world');
    (compiled.querySelector('#trip-summary-secondary') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('#trip-summary')).toBeNull();
    expect(compiled.querySelector('.expedition-card-grid')).not.toBeNull();
    expect(JSON.parse(localStorage.getItem(UI_PREFS_KEY) ?? 'null').tripLog.shown).toBe(true);
  });

  it('closes the trip summary with Escape and keeps the player at the institute', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 6,
      budget: 2000,
      fieldNotes: { '35': fieldNote(35, 'studied', null, 5, 'scottish-highlands') },
    }));
    localStorage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: true,
      hintsCompact: false,
      firstFieldDayDone: true,
      tripLog: { destinationId: 'scottish-highlands', startDay: 1, budgetAtDeparture: 2400, animalIds: [35], shown: false },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('#trip-summary')).not.toBeNull();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(compiled.querySelector('#trip-summary')).toBeNull();
    expect(compiled.querySelector('.hub-page')).not.toBeNull();
    expect(JSON.parse(localStorage.getItem(UI_PREFS_KEY) ?? 'null').tripLog.shown).toBe(true);
  });

  it('builds the summary from field notes when the trip log is missing and omits unknown figures', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      budget: 2000,
      journey: returningHome(),
      fieldNotes: { '35': fieldNote(35, 'sighted', null, 5, 'scottish-highlands') },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('#journey-continue-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    const summary = compiled.querySelector('#trip-summary');
    expect(summary?.textContent).toContain('Chamois');
    expect(summary?.textContent).toContain('Sighted');
    expect(summary?.textContent).not.toContain('Days away');
    expect(summary?.textContent).not.toContain('Funds spent');
  });

  it('names the new research level after a first field sign', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 4, journey: fieldSignJourney() }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    clickElement(compiled.querySelector('[data-node-id="sign-1"]') as Element);
    fixture.detectChanges();
    const hint = compiled.querySelector('.research-hint')?.textContent ?? '';
    expect(hint).toBe('Chamois: now Sighted.');
    expect(hint).not.toMatch(/\d|%|point/);
    expect(compiled.querySelector('.seen-today')?.textContent).toContain('Chamois');
  });

  it('says the animal is closer when research does not change the level', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: fieldSignJourney(),
      fieldNotes: { '35': { ...fieldNote(35, 'sighted', null, 5, 'scottish-highlands'), points: 2 } },
    }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    clickElement(compiled.querySelector('[data-node-id="sign-1"]') as Element);
    fixture.detectChanges();
    expect(compiled.querySelector('.research-hint')?.textContent).toBe('Chamois: closer to Studied.');
  });

  it('says the animal is fully documented without asking for more', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: fieldSignJourney(),
      fieldNotes: { '35': fieldNote(35, 'fully documented', null, 5, 'scottish-highlands') },
    }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    clickElement(compiled.querySelector('[data-node-id="sign-1"]') as Element);
    fixture.detectChanges();
    expect(compiled.querySelector('.research-hint')?.textContent).toBe('Chamois: fully documented.');
  });

  it('records a left animal without a research hint', async () => {
    const animal = normalizeGameAnimal(animalRecords[2]);
    const pending = fieldSignJourney();
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: { ...pending, expedition: { ...pending.expedition!, pendingEncounter: animal, animalsMet: [35] } },
    }));
    localStorage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: true,
      hintsCompact: false,
      firstFieldDayDone: false,
      tripLog: { destinationId: 'scottish-highlands', startDay: 1, budgetAtDeparture: 2400, animalIds: [], shown: false },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (Array.from(compiled.querySelectorAll('.field-choice-card')).find((button) => button.textContent?.includes('Leave it be')) as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('.encounter-confirm-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.research-hint')).toBeNull();
    expect(JSON.parse(localStorage.getItem(UI_PREFS_KEY) ?? 'null').tripLog.animalIds).toEqual([35]);
    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null').reputation).toBe(1);
  });

  it('writes a field note after a successful encounter observation and spends the photo battery', async () => {
    const animal = normalizeGameAnimal({ ...animalRecords[2], skittishness: 'Low', dangerLevel: 'Harmless' });
    const fieldDay = activeHighlandsFieldDay();
    let successState: number | null = null;
    for (let randomState = 1; randomState <= 40 && successState === null; randomState += 1) {
      const journey = {
        ...fieldDay,
        expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState },
      };
      if (animal && resolveFieldEncounter(journey, animal, 'photo', 4).outcome.success) {
        successState = randomState;
      }
    }
    expect(animal).not.toBeNull();
    expect(successState).not.toBeNull();
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState: successState } },
    }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (Array.from(compiled.querySelectorAll('.field-choice-card')).find((button) => button.textContent?.includes('Distant photo')) as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('.encounter-confirm-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(saved.fieldNotes['35']).toMatchObject({
      animalId: 35,
      destinationId: 'scottish-highlands',
      methods: ['Distant photo'],
    });
    expect(saved.journey.expedition.pendingEncounter).toBeNull();
    expect(saved.journey.batteries).toBe(fieldDay.batteries - 1);
    expect(compiled.querySelector('.research-hint')?.textContent).toContain('Chamois');
  });

  it('writes a field note after a successful wait and spends the wait hours and energy', async () => {
    const animal = normalizeGameAnimal({ ...animalRecords[2], skittishness: 'Low', dangerLevel: 'Harmless' });
    const fieldDay = activeHighlandsFieldDay();
    let successState: number | null = null;
    for (let randomState = 1; randomState <= 40 && successState === null; randomState += 1) {
      const journey = {
        ...fieldDay,
        expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState },
      };
      if (animal && resolveFieldEncounter(journey, animal, 'wait', 4).outcome.success) {
        successState = randomState;
      }
    }
    expect(animal).not.toBeNull();
    expect(successState).not.toBeNull();
    const expected = resolveFieldEncounter({
      ...fieldDay,
      expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState: successState! },
    }, animal!, 'wait', 4);
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState: successState } },
    }));
    localStorage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: true,
      hintsCompact: false,
      firstFieldDayDone: false,
      tripLog: { destinationId: 'scottish-highlands', startDay: 1, budgetAtDeparture: 2400, animalIds: [], shown: false },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (Array.from(compiled.querySelectorAll('.field-choice-card')).find((button) => button.textContent?.includes('Wait and observe')) as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('.encounter-confirm-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(saved.fieldNotes['35']).toMatchObject({
      animalId: 35,
      destinationId: 'scottish-highlands',
      methods: ['Wait and observe'],
    });
    expect(saved.journey.expedition.pendingEncounter).toBeNull();
    expect(saved.journey.expedition.hoursRemaining).toBe(expected.outcome.hoursRemaining);
    expect(saved.journey.energy).toBe(expected.outcome.energyRemaining);
    expect(JSON.parse(localStorage.getItem(UI_PREFS_KEY) ?? 'null').tripLog.animalIds).toEqual([35]);
    expect(compiled.querySelector('.research-hint')?.textContent).toContain('Chamois');
  });

  it('writes a field note after a successful careful examination and spends handling energy', async () => {
    const animal = normalizeGameAnimal({
      ...animalRecords[2],
      handlingOk: true,
      dangerLevel: 'Harmless',
      skittishness: 'Low',
    });
    const fieldDay = activeHighlandsFieldDay();
    let successState: number | null = null;
    for (let randomState = 1; randomState <= 40 && successState === null; randomState += 1) {
      const journey = {
        ...fieldDay,
        expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState },
      };
      if (animal && resolveFieldEncounter(journey, animal, 'handle', 4).outcome.success) {
        successState = randomState;
      }
    }
    expect(animal).not.toBeNull();
    expect(successState).not.toBeNull();
    const expected = resolveFieldEncounter({
      ...fieldDay,
      expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState: successState! },
    }, animal!, 'handle', 4);
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState: successState } },
    }));
    localStorage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: true,
      hintsCompact: false,
      firstFieldDayDone: false,
      tripLog: { destinationId: 'scottish-highlands', startDay: 1, budgetAtDeparture: 2400, animalIds: [], shown: false },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (Array.from(compiled.querySelectorAll('.field-choice-card')).find((button) => button.textContent?.includes('Handle with care')) as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('.encounter-confirm-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(saved.fieldNotes['35']).toMatchObject({
      animalId: 35,
      destinationId: 'scottish-highlands',
      methods: ['Handle with care'],
    });
    expect(saved.journey.expedition.pendingEncounter).toBeNull();
    expect(saved.journey.expedition.hoursRemaining).toBe(fieldDay.expedition!.hoursRemaining);
    expect(saved.journey.energy).toBe(expected.outcome.energyRemaining);
    expect(JSON.parse(localStorage.getItem(UI_PREFS_KEY) ?? 'null').tripLog.animalIds).toEqual([35]);
    expect(compiled.querySelector('.research-hint')?.textContent).toContain('Chamois');
  });

  it('disables a late weather pause when no headlamp is packed', async () => {
    const destination = DESTINATIONS.find((item) => item.id === 'scottish-highlands')!;
    const camp = {
      ...createOutboundJourney(destination, [], 2, 1, 123),
      stage: 'basecamp' as const,
      pendingEventId: null,
    };
    const fieldDay = createFieldDay(camp, 8, 731, destination.habitatTypes);
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 8,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, pendingWeather: 'rain', hoursRemaining: 3 } },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const weatherButtons = Array.from(compiled.querySelectorAll('.weather-card button')) as HTMLButtonElement[];
    const shelter = weatherButtons.find((button) => button.textContent?.includes('Wait beneath the canopy'));
    const pressOn = weatherButtons.find((button) => button.textContent?.includes('Continue through the rain'));

    expect(shelter?.disabled).toBe(true);
    expect(pressOn?.disabled).toBe(false);
  });

  it('asks for another observation on paper cards below fully documented', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      fieldNotes: {
        '35': fieldNote(35, 'sighted', null, 5, 'scottish-highlands'),
        '34': fieldNote(34, 'fully documented', null, 5, 'amazon'),
      },
    }));
    localStorage.setItem(UI_PREFS_KEY, JSON.stringify({ onboardingDone: true, hintsCompact: false, firstFieldDayDone: true, tripLog: null }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    openFieldNotes(compiled, fixture);
    const paperCards = Array.from(compiled.querySelectorAll('.paper-animal-option'));
    expect(paperCards.find((card) => card.textContent?.includes('Chamois'))?.textContent).toContain('Observe again to learn more');
    expect(paperCards.find((card) => card.textContent?.includes('Blue whale'))?.textContent).not.toContain('Observe again to learn more');

    (compiled.querySelector('.site-nav button:nth-of-type(3)') as HTMLButtonElement).click();
    fixture.detectChanges();
    const catalogueCards = Array.from(compiled.querySelectorAll('.catalogue-animal-card'));
    expect(catalogueCards.find((card) => card.textContent?.includes('Chamois'))?.textContent).toContain('Observe again to learn more');
    expect(catalogueCards.find((card) => card.textContent?.includes('Blue whale'))?.textContent).not.toContain('Observe again to learn more');
  });

  it('opens the trail legend on the first field day', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 4, journey: activeHighlandsFieldDay() }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.trail-map-legend-toggle')?.getAttribute('aria-expanded')).toBe('true');
    expect(compiled.querySelector('.trail-map-legend')).not.toBeNull();
  });

  it('leaves the trail legend closed after the first field day', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 4, journey: activeHighlandsFieldDay() }));
    localStorage.setItem(UI_PREFS_KEY, JSON.stringify({ onboardingDone: true, hintsCompact: false, firstFieldDayDone: true, tripLog: null }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.trail-map-legend-toggle')?.getAttribute('aria-expanded')).toBe('false');
    expect(compiled.querySelector('.trail-map-legend')).toBeNull();
  });

  it('draws one sketch for every trail node and lists who was seen today', async () => {
    const fieldDay = activeHighlandsFieldDay();
    const withAnimals = {
      ...fieldDay,
      expedition: { ...fieldDay.expedition!, animalsMet: [35] },
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 4, journey: withAnimals }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const trail = withAnimals.expedition!.trail;
    const graphNodes = [trail.startNode, ...trail.rows.flat(), trail.backToCamp];
    expect(compiled.querySelectorAll('.trail-map-node')).toHaveLength(graphNodes.length);
    graphNodes.forEach((node) => {
      const sketch = compiled.querySelector(`.trail-map-node[data-node-id="${node.id}"] .trail-node-sketch`);
      expect(sketch?.getAttribute('data-sketch')).toBe(node.type);
      expect(sketch?.getAttribute('href') ?? '').toMatch(/^#icon-/);
    });
    expect(compiled.querySelector('.seen-today')?.textContent).toContain('Chamois');
    expect(compiled.querySelector('.seen-today-empty')).toBeNull();
  });

  it('shows a handwritten empty note when nothing was seen today', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 4, journey: activeHighlandsFieldDay() }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('.seen-today-empty')?.textContent).toContain('Nothing seen yet today.');
  });

  function encounterCard(root: HTMLElement, label: string): HTMLButtonElement {
    return Array.from(root.querySelectorAll('.field-choice-card'))
      .find((card) => card.querySelector('.choice-copy strong')?.textContent?.trim() === label) as HTMLButtonElement;
  }

  async function renderEncounter(animal: ReturnType<typeof normalizeGameAnimal>): Promise<HTMLElement> {
    const fieldDay = activeHighlandsFieldDay();
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, pendingEncounter: animal } },
    }));
    const fixture = await initializeApp();
    return fixture.nativeElement as HTMLElement;
  }

  it('fans five encounter cards and disables close handling of a dangerous animal', async () => {
    const compiled = await renderEncounter(normalizeGameAnimal({ ...animalRecords[2], dangerLevel: 'Dangerous', handlingOk: false }));
    expect(compiled.querySelectorAll('.field-choice-card')).toHaveLength(5);
    expect(encounterCard(compiled, 'Approach slowly').disabled).toBe(true);
    expect(encounterCard(compiled, 'Approach slowly').querySelector('.choice-copy small')?.textContent).toBe('Too risky to get close');
    expect(encounterCard(compiled, 'Handle with care').disabled).toBe(true);
    expect(encounterCard(compiled, 'Handle with care').querySelector('.choice-copy small')?.textContent).toBe('Not safe to handle');
  });

  it('disables handling a venomous animal and still allows a slow approach', async () => {
    const compiled = await renderEncounter(normalizeGameAnimal({ ...animalRecords[2], dangerLevel: 'Venomous', handlingOk: false }));
    expect(encounterCard(compiled, 'Handle with care').disabled).toBe(true);
    expect(encounterCard(compiled, 'Handle with care').querySelector('.choice-copy small')?.textContent).toBe('Not safe to handle');
    expect(encounterCard(compiled, 'Approach slowly').disabled).toBe(false);
  });

  it('allows handling a harmless animal when the record says handling is ok', async () => {
    const compiled = await renderEncounter(normalizeGameAnimal({ ...animalRecords[2], dangerLevel: 'Harmless', handlingOk: true }));
    expect(encounterCard(compiled, 'Handle with care').disabled).toBe(false);
  });

  it('renders catalogue entries as field records', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      fieldNotes: {
        '33': fieldNote(33, 'studied', null, 12, 'amazon'),
        '35': fieldNote(35, 'sighted', null, 10, 'scottish-highlands'),
      },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(3)') as HTMLButtonElement).click();
    fixture.detectChanges();
    const cards = Array.from(compiled.querySelectorAll('.catalogue-animal-card'));
    expect(cards).toHaveLength(2);
    expect(cards.some((card) => card.textContent?.includes('Bonin petrel') && card.textContent?.includes('Pterodroma hypoleuca'))).toBe(true);
    expect(cards.some((card) => card.textContent?.includes('Chamois') && card.textContent?.includes('Scottish Highlands'))).toBe(true);
  });

  it('marks the institute tab, shows resource values, and keeps the next-step action', async () => {
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const tabs = Array.from(compiled.querySelectorAll('.journal-tab'), (tab) => tab.textContent?.trim());
    expect(tabs).toEqual(['Institute', 'World map', 'Archive', 'Field notes', 'Field scenes']);
    expect(compiled.querySelector('.journal-tab-institute')?.getAttribute('aria-current')).toBe('page');
    expect(compiled.querySelector('.journal-tab-world')?.hasAttribute('aria-current')).toBe(false);
    const resources = Array.from(compiled.querySelectorAll('app-resource-tab'), (tab) => tab.textContent ?? '');
    expect(resources[0]).toContain('EUR 2400');
    expect(resources[1]).toContain('0 reputation points');
    expect(resources[2]).toContain('1 day');
    expect(compiled.querySelector('.next-step-bar')?.textContent).toContain('The Scottish Highlands are close and affordable');
    expect(compiled.querySelector('#next-step-bar-action')?.textContent?.trim()).not.toBe('');
  });

  it('gives the inactive Base camp tab a journal surface', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), journey: basecampJourney(2) }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    let tab = compiled.querySelector('.journal-tab-field') as HTMLButtonElement;
    expect(tab.classList.contains('journal-tab')).toBe(true);
    expect(tab.textContent?.trim()).toBe('Base camp');
    expect(tab.classList.contains('is-active')).toBe(true);
    expect(tab.disabled).toBe(false);
    expect(tab.getAttribute('aria-disabled')).toBeNull();
    (compiled.querySelector('.journal-tab-world') as HTMLButtonElement).click();
    fixture.detectChanges();
    tab = compiled.querySelector('.journal-tab-field') as HTMLButtonElement;
    expect(tab.textContent?.trim()).toBe('Base camp');
    expect(tab.classList.contains('is-active')).toBe(false);
    expect(tab.getAttribute('aria-current')).toBeNull();
  });

  it('keeps the Field day tab inactive when the institute is open', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), journey: activeHighlandsFieldDay() }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const tab = compiled.querySelector('.journal-tab-field') as HTMLButtonElement;
    expect(tab.textContent?.trim()).toBe('Field day');
    expect(tab.classList.contains('journal-tab')).toBe(true);
    expect(tab.classList.contains('is-active')).toBe(true);
    (compiled.querySelector('.journal-tab-institute') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.journal-tab-field')?.textContent?.trim()).toBe('Field day');
    expect(compiled.querySelector('.journal-tab-field')?.classList.contains('is-active')).toBe(false);
  });

  it('labels the field tab Day summary and clears it on the world map', async () => {
    const baseCamp = {
      ...createOutboundJourney(DESTINATIONS[0], [], 1, 0, 123),
      stage: 'basecamp' as const,
      pendingEventId: null,
    };
    const fieldDay = createFieldDay(baseCamp, 8, 731);
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 8,
      journey: {
        ...fieldDay,
        expedition: { ...fieldDay.expedition!, status: 'summary' as const },
      },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    let tab = compiled.querySelector('.journal-tab-field') as HTMLButtonElement;
    expect(tab.textContent?.trim()).toBe('Day summary');
    expect(tab.classList.contains('is-active')).toBe(true);
    (compiled.querySelector('.journal-tab-world') as HTMLButtonElement).click();
    fixture.detectChanges();
    tab = compiled.querySelector('.journal-tab-field') as HTMLButtonElement;
    expect(tab.classList.contains('journal-tab')).toBe(true);
    expect(tab.classList.contains('is-active')).toBe(false);
    expect(tab.textContent?.trim()).toBe('Base camp');
  });

  it('applies a journey event choice to funds, day, and remaining resources', async () => {
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    const journey = {
      ...createOutboundJourney(highlands, [], 3, 2, 772),
      pendingEventId: 'flight-delay',
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      budget: 2400,
      day: 1,
      reputation: 4,
      journey,
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const waitChoice = Array.from(compiled.querySelectorAll('.event-choices button'))
      .find((button) => button.textContent?.includes('Wait patiently for the next flight')) as HTMLButtonElement;

    expect(compiled.querySelector('.journey-page')).not.toBeNull();
    expect(compiled.querySelector('#journey-continue-button')).toBeNull();
    expect(waitChoice).toBeTruthy();
    waitChoice.click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2400,
      day: 2,
      reputation: 4,
      journey: { pendingEventId: null, lastEventId: 'flight-delay', food: 3, energy: 102, batteries: 2 },
    });
    expect(compiled.querySelector('#journey-continue-button')).not.toBeNull();
    expect(compiled.querySelector('.event-result-card')?.textContent).toContain('Decision made');
    expect(compiled.querySelector('.event-result-card')?.textContent).toContain('+1 day · +2 energy points');
    expect(compiled.querySelector('.journey-event-card')).toBeNull();

    (compiled.querySelector('#journey-continue-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.event-result-card')).toBeNull();
    expect(compiled.querySelector('.journey-event-card')).not.toBeNull();
  });

  it('warns on the world map when animal records cannot be loaded', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController).expectOne('/api/animals').flush('unavailable', { status: 503, statusText: 'Service Unavailable' });
    await TestBed.inject(AnimalApiService).loadAnimalsOnce();
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('#intro-skip') as HTMLButtonElement | null)?.click();
    fixture.detectChanges();
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelector('.api-status.warning')?.textContent).toContain('Animal records are unavailable right now.');
  });

  it('renders the settings menu items with their roles and ids', async () => {
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('#settings-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('#settings-menu-panel')?.getAttribute('role')).toBe('menu');
    expect(compiled.querySelector('#settings-show-intro')?.getAttribute('role')).toBe('menuitem');
    const fewerHints = compiled.querySelector('#settings-fewer-hints');
    expect(fewerHints?.getAttribute('role')).toBe('menuitemcheckbox');
    expect(fewerHints?.getAttribute('aria-checked')).toBe('false');
    expect(compiled.querySelector('#settings-reset')?.getAttribute('role')).toBe('menuitem');
  });

  it('spends the photo battery after a failed observation without writing a field note', async () => {
    const animal = normalizeGameAnimal({ ...animalRecords[2], skittishness: 'Low', dangerLevel: 'Harmless' });
    const fieldDay = activeHighlandsFieldDay();
    let failureState: number | null = null;
    for (let randomState = 1; randomState <= 80 && failureState === null; randomState += 1) {
      const journey = {
        ...fieldDay,
        expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState },
      };
      if (animal && !resolveFieldEncounter(journey, animal, 'photo', 4).outcome.success) {
        failureState = randomState;
      }
    }
    expect(animal).not.toBeNull();
    expect(failureState).not.toBeNull();
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState: failureState } },
    }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (Array.from(compiled.querySelectorAll('.field-choice-card')).find((button) => button.textContent?.includes('Distant photo')) as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('.encounter-confirm-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(saved.fieldNotes).toEqual({});
    expect(saved.journey.expedition.pendingEncounter).toBeNull();
    expect(saved.journey.batteries).toBe(fieldDay.batteries - 1);
    expect(compiled.querySelector('.research-hint')).toBeNull();
    expect(compiled.querySelector('.field-outcome-card')).not.toBeNull();
  });

  it('returns to base camp from the day summary and keeps the finished field day', async () => {
    const destination = DESTINATIONS.find((item) => item.id === 'scottish-highlands')!;
    const camp = {
      ...createOutboundJourney(destination, ['headlamp'], 2, 2, 123),
      stage: 'basecamp' as const,
      pendingEventId: null,
    };
    const fieldDay = createFieldDay(camp, 8, 731, destination.habitatTypes);
    const summaryJourney = {
      ...fieldDay,
      expedition: {
        ...fieldDay.expedition!,
        status: 'summary' as const,
        animalsMet: [35],
        choicesMade: ['Distant photo · Chamois'],
        summary: {
          dayStarted: 8,
          animalsMet: [35],
          choicesMade: ['Distant photo · Chamois'],
          researchPointsGained: 2,
          resourcesUsed: { food: 1, energy: 4, batteries: 1 },
          lastOutcome: null,
          returnMessage: 'You return to camp with the day’s observations ready to record.',
        },
      },
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 9,
      journey: summaryJourney,
      fieldNotes: { '35': fieldNote(35, 'sighted', null, 8, 'scottish-highlands') },
    }));
    localStorage.setItem(UI_PREFS_KEY, JSON.stringify({ onboardingDone: true, hintsCompact: false, firstFieldDayDone: true, tripLog: null }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('.field-summary-page')).not.toBeNull();
    (compiled.querySelector('#next-step-bar-action') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelector('.basecamp-page')).not.toBeNull();
    expect(compiled.querySelector('.field-summary-page')).toBeNull();
    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null').journey).toMatchObject({
      stage: 'basecamp',
      food: 1,
      expedition: { status: 'summary' },
    });
    expect((compiled.querySelector('#start-field-day-button') as HTMLButtonElement).disabled).toBe(false);
  });

  it('starts another field day after a summarized day and spends the remaining ration', async () => {
    const destination = DESTINATIONS.find((item) => item.id === 'scottish-highlands')!;
    const camp = {
      ...createOutboundJourney(destination, ['headlamp'], 2, 2, 123),
      stage: 'basecamp' as const,
      pendingEventId: null,
    };
    const fieldDay = createFieldDay(camp, 8, 731, destination.habitatTypes);
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 9,
      journey: {
        ...fieldDay,
        expedition: {
          ...fieldDay.expedition!,
          status: 'summary' as const,
          summary: {
            dayStarted: 8,
            animalsMet: [],
            choicesMade: [],
            researchPointsGained: 0,
            resourcesUsed: { food: 1, energy: 4, batteries: 0 },
            lastOutcome: null,
            returnMessage: 'You return to camp with the day’s observations ready to record.',
          },
        },
      },
    }));
    localStorage.setItem(UI_PREFS_KEY, JSON.stringify({ onboardingDone: true, hintsCompact: false, firstFieldDayDone: true, tripLog: null }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('.field-summary-page')).not.toBeNull();
    (compiled.querySelector('#next-step-bar-action') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#start-field-day-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(compiled.querySelector('.expedition-page')).not.toBeNull();
    expect(saved.day).toBe(9);
    expect(saved.journey).toMatchObject({
      stage: 'basecamp',
      food: 0,
      expedition: { status: 'active', dayStarted: 9 },
    });
  });

  it('keeps owned gear after the trip home is complete', async () => {
    const journey = returningHome();
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      budget: 2000,
      ownedGearIds: ['binoculars'],
      journey,
    }));
    localStorage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: true,
      hintsCompact: false,
      firstFieldDayDone: true,
      tripLog: { destinationId: 'scottish-highlands', startDay: 1, budgetAtDeparture: 2400, animalIds: [], shown: false },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (compiled.querySelector('#journey-continue-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      ownedGearIds: ['binoculars'],
      journey: null,
    });
    expect(compiled.querySelector('#trip-summary')).not.toBeNull();
  });

  it('advances the calendar when travel continues after a resolved journey event', async () => {
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    const journey = {
      ...createOutboundJourney(highlands, [], 3, 2, 772),
      pendingEventId: 'flight-delay',
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      budget: 2400,
      day: 1,
      journey,
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const waitChoice = Array.from(compiled.querySelectorAll('.event-choices button'))
      .find((button) => button.textContent?.includes('Wait patiently for the next flight')) as HTMLButtonElement;

    waitChoice.click();
    fixture.detectChanges();
    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null').day).toBe(2);

    (compiled.querySelector('#journey-continue-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(saved.day).toBe(2 + journey.legs[0].days);
    expect(saved.journey).toMatchObject({
      stage: 'outbound',
      currentLegIndex: 1,
      food: 2,
    });
    expect(saved.journey.pendingEventId).toBeTruthy();
    expect(compiled.querySelector('.journey-page')).not.toBeNull();
  });

  it('keeps Field notes on the journey and locks the world map while a trip is underway', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      journey: createOutboundJourney(DESTINATIONS[0], [], 1, 0, 123),
      fieldNotes: { '33': fieldNote(33, 'sighted') },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    openFieldNotes(compiled, fixture);
    expect(compiled.querySelector('.journey-page')).not.toBeNull();
    expect(compiled.querySelector('#paper-section-title')).toBeNull();
    expect(compiled.querySelector('.paper-section')).toBeNull();

    (compiled.querySelector('.journal-tab-world') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.destination-footnote')).toBeNull();
    expect(compiled.querySelector('.mid-trip-lock-banner')?.textContent)
      .toContain('Finish your current expedition before planning another trip.');
    const cards = Array.from(compiled.querySelectorAll('.expedition-card')) as HTMLButtonElement[];
    expect(cards.length).toBeGreaterThan(0);
    expect(cards.every((card) => card.disabled)).toBe(true);
    expect((compiled.querySelector('#packing-preset-group') as HTMLFieldSetElement).disabled).toBe(true);
    cards[0].click();
    fixture.detectChanges();
    expect(compiled.querySelector('.expedition-choice-page')).not.toBeNull();
    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null').journey.stage).toBe('outbound');
  });

  it('hides the mid-trip lock banner on World map when no trip is active', async () => {
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.journal-tab-world') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.mid-trip-lock-banner')).toBeNull();
    expect(compiled.querySelector('#return-to-active-trip-button')).toBeNull();
    expect(compiled.querySelector('.destination-footnote')).toBeNull();
    expect(compiled.querySelector('.packing-preset-picker')?.classList.contains('is-locked')).toBe(false);
    expect((compiled.querySelector('#packing-preset-group') as HTMLFieldSetElement).disabled).toBe(false);
  });

  it('names the Highlands on the World map lock banner and returns to the outbound journey', async () => {
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      journey: createOutboundJourney(highlands, [], 2, 0, 11),
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.journal-tab-world') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.mid-trip-lock-banner')?.textContent).toContain('Expedition in progress · Scottish Highlands');
    expect(compiled.querySelector('.destination-footnote')).toBeNull();
    expect((compiled.querySelector('#return-to-active-trip-button') as HTMLButtonElement).textContent).toContain('Back to journey');
    (compiled.querySelector('#return-to-active-trip-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.journey-page')).not.toBeNull();
  });

  it('returns from the World map lock banner to the return journey', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 4, journey: returningHome() }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.journal-tab-world') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.mid-trip-lock-banner')?.textContent).toContain('Expedition in progress · Scottish Highlands');
    expect((compiled.querySelector('#return-to-active-trip-button') as HTMLButtonElement).textContent).toContain('Back to journey');
    (compiled.querySelector('#return-to-active-trip-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.journey-page')).not.toBeNull();
  });

  it('returns from the World map lock banner to base camp', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), journey: basecampJourney(2) }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.journal-tab-world') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.mid-trip-lock-banner')?.textContent).toContain('Expedition in progress · Scottish Highlands');
    expect((compiled.querySelector('#return-to-active-trip-button') as HTMLButtonElement).textContent).toContain('Return to base camp');
    (compiled.querySelector('#return-to-active-trip-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.basecamp-page')).not.toBeNull();
  });

  it('returns from the World map lock banner to the active field day', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 4, journey: activeHighlandsFieldDay() }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.journal-tab-world') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.mid-trip-lock-banner')?.textContent).toContain('Expedition in progress · Scottish Highlands');
    expect((compiled.querySelector('#return-to-active-trip-button') as HTMLButtonElement).textContent).toContain('Back to field day');
    (compiled.querySelector('#return-to-active-trip-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.expedition-page')).not.toBeNull();
  });

  it('returns from the World map lock banner to the day summary', async () => {
    const fieldDay = activeHighlandsFieldDay();
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: {
        ...fieldDay,
        expedition: {
          ...fieldDay.expedition!,
          status: 'summary' as const,
          summary: {
            dayStarted: 4,
            animalsMet: [],
            choicesMade: [],
            researchPointsGained: 0,
            resourcesUsed: { food: 1, energy: 0, batteries: 0 },
            lastOutcome: null,
            returnMessage: 'You return to camp with the day’s observations ready to record.',
          },
        },
      },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.journal-tab-world') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.mid-trip-lock-banner')?.textContent).toContain('Expedition in progress · Scottish Highlands');
    expect((compiled.querySelector('#return-to-active-trip-button') as HTMLButtonElement).textContent).toContain('Back to day summary');
    (compiled.querySelector('#return-to-active-trip-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.field-summary-page')).not.toBeNull();
  });

  it('names the Amazon trip on the World map lock banner while Highlands stays the selected card', async () => {
    const amazon = DESTINATIONS.find((destination) => destination.id === 'amazon')!;
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      journey: createOutboundJourney(amazon, [], 2, 0, 11),
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.journal-tab-world') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelector('#expedition-card-scottish-highlands')?.classList.contains('is-selected')).toBe(true);
    expect(compiled.querySelector('.mid-trip-lock-banner')?.textContent).toContain('Expedition in progress · Amazon Rainforest');
    expect(compiled.querySelector('.mid-trip-lock-banner')?.textContent).not.toContain('Scottish Highlands');
    expect((compiled.querySelector('#return-to-active-trip-button') as HTMLButtonElement).textContent).toContain('Back to journey');
  });

  it('keeps extras and Depart locked on the World map during an active trip', async () => {
    const journey = createOutboundJourney(DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!, ['binoculars'], 2, 0, 11);
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      journey,
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.journal-tab-world') as HTMLButtonElement).click();
    fixture.detectChanges();

    const extras = Array.from(compiled.querySelectorAll('.packing-extra-option')) as HTMLButtonElement[];
    const depart = compiled.querySelector('#depart-button') as HTMLButtonElement;
    expect(compiled.querySelector('.packing-preset-picker')?.classList.contains('is-locked')).toBe(true);
    expect(extras.length).toBeGreaterThan(0);
    expect(extras.every((button) => button.disabled)).toBe(true);
    expect(depart.disabled).toBe(true);

    extras[0].click();
    depart.click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2400,
      journey: { destinationId: 'scottish-highlands', stage: 'outbound', gearIds: ['binoculars'] },
    });
    expect(compiled.querySelector('.journey-page')).toBeNull();
    expect(compiled.querySelector('.mid-trip-lock-banner')).not.toBeNull();
  });

  it('returns from the World map lock banner to an unresolved journey event without changing the save', async () => {
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    const journey = {
      ...createOutboundJourney(highlands, [], 3, 2, 772),
      pendingEventId: 'flight-delay',
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      budget: 2400,
      day: 1,
      reputation: 4,
      journey,
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const before = localStorage.getItem(SAVE_KEY);

    (compiled.querySelector('.journal-tab-world') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.mid-trip-lock-banner')?.textContent).toContain('Expedition in progress · Scottish Highlands');
    (compiled.querySelector('#return-to-active-trip-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelector('.journey-page')).not.toBeNull();
    expect(compiled.querySelector('#journey-continue-button')).toBeNull();
    expect(compiled.querySelector('.journey-event-card')).not.toBeNull();
    expect(localStorage.getItem(SAVE_KEY)).toBe(before);
  });

  it('returns Field notes to base camp while a field trip is still in progress', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      journey: basecampJourney(2),
      fieldNotes: { '35': fieldNote(35, 'sighted', null, 5, 'scottish-highlands') },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (compiled.querySelector('.journal-tab-institute') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.hub-page')).not.toBeNull();

    openFieldNotes(compiled, fixture);
    expect(compiled.querySelector('.basecamp-page')).not.toBeNull();
    expect(compiled.querySelector('#paper-section-title')).toBeNull();
    expect(compiled.querySelector('#start-field-day-button')).not.toBeNull();
  });

  it('lets Enter choose the next reachable trail node', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 4, journey: fieldSignJourney() }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const sign = compiled.querySelector('[data-node-id="sign-1"]') as Element;

    sign.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(compiled.querySelector('.trail-map-node.is-current')?.getAttribute('data-node-id')).toBe('sign-1');
    expect(compiled.querySelector('.research-hint')?.textContent).toBe('Chamois: now Sighted.');
  });

  it('lets Space choose the next reachable trail node', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 4, journey: fieldSignJourney() }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const sign = compiled.querySelector('[data-node-id="sign-1"]') as Element;

    sign.dispatchEvent(new KeyboardEvent('keydown', { key: ' ', bubbles: true, cancelable: true }));
    fixture.detectChanges();
    expect(compiled.querySelector('.trail-map-node.is-current')?.getAttribute('data-node-id')).toBe('sign-1');
    expect(compiled.querySelector('.research-hint')?.textContent).toBe('Chamois: now Sighted.');
  });

  it('lists the snorkel first at water destinations and keeps the usual extra order on land', async () => {
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (Array.from(compiled.querySelectorAll('.site-nav button'))
      .find((button) => button.textContent?.trim() === 'World map') as HTMLButtonElement).click();
    fixture.detectChanges();

    const extraNames = () => Array.from(compiled.querySelectorAll('.packing-extra-option strong'), (label) => label.textContent?.trim());
    expect(extraNames()[0]).toBe('Snorkel');
    expect(compiled.querySelector('.packing-extras')?.textContent)
      .toContain('Snorkel: enable encounters with water-only animals.');

    revealExpeditionCard(compiled, fixture, 'australian-outback');
    (compiled.querySelector('#expedition-card-australian-outback') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(extraNames()[0]).toBe('Headlamp');

    revealExpeditionCard(compiled, fixture, 'great-barrier-reef');
    (compiled.querySelector('#expedition-card-great-barrier-reef') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(extraNames()[0]).toBe('Snorkel');
    expect(compiled.querySelector('.packing-extras')?.textContent)
      .toContain('Snorkel: enable encounters with water-only animals.');
  });

  it('clears packed extras and the packing preset when the destination changes', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 2 }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (Array.from(compiled.querySelectorAll('.site-nav button'))
      .find((button) => button.textContent?.trim() === 'World map') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#packing-preset-light') as HTMLInputElement).click();
    fixture.detectChanges();
    (compiled.querySelector('.packing-extra-option[aria-label^="Add Binoculars"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect((compiled.querySelector('#packing-preset-light') as HTMLInputElement).checked).toBe(true);
    expect(compiled.querySelector('.packing-total')?.textContent).toContain('Light + Binoculars');

    revealExpeditionCard(compiled, fixture, 'australian-outback');
    (compiled.querySelector('#expedition-card-australian-outback') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect((compiled.querySelector('#packing-preset-light') as HTMLInputElement).checked).toBe(false);
    expect((compiled.querySelector('#packing-preset-standard') as HTMLInputElement).checked).toBe(false);
    expect(Array.from(compiled.querySelectorAll('.packing-extra-option'), (button) => button.getAttribute('aria-pressed')))
      .toEqual(['false', 'false', 'false', 'false', 'false', 'false', 'false']);
    expect(compiled.querySelector('.packing-total')).toBeNull();
    expect(compiled.querySelector('.next-step-bar')?.textContent)
      .toContain('Australian Outback: from EUR 716 all-in for a short trip. Choose how long to stay.');
  });

  it('keeps Field notes on the return journey and locks the world map until Vienna', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: returningHome(),
      fieldNotes: { '35': fieldNote(35, 'sighted', null, 5, 'scottish-highlands') },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    openFieldNotes(compiled, fixture);
    expect(compiled.querySelector('.journey-page')).not.toBeNull();
    expect(compiled.querySelector('#paper-section-title')).toBeNull();
    expect(compiled.querySelector('.paper-section')).toBeNull();

    (compiled.querySelector('.journal-tab-world') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.destination-footnote')).toBeNull();
    expect(compiled.querySelector('.mid-trip-lock-banner')?.textContent)
      .toContain('Finish your current expedition before planning another trip.');
    const cards = Array.from(compiled.querySelectorAll('.expedition-card')) as HTMLButtonElement[];
    expect(cards.length).toBeGreaterThan(0);
    expect(cards.every((card) => card.disabled)).toBe(true);
    expect((compiled.querySelector('#packing-preset-group') as HTMLFieldSetElement).disabled).toBe(true);
  });

  it('ignores clicks on future or unreachable trail nodes', async () => {
    const fieldDay = activeHighlandsFieldDay();
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 4, journey: fieldDay }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const future = compiled.querySelector('.trail-map-node.is-future') as Element | null;
    const unreachable = compiled.querySelector('.trail-map-node.is-unreachable') as Element | null;
    const startId = fieldDay.expedition!.trail.startNode.id;

    expect(compiled.querySelector('.trail-map-node.is-current')?.getAttribute('data-node-id')).toBe(startId);
    expect(future).not.toBeNull();
    clickElement(future!);
    fixture.detectChanges();
    expect(compiled.querySelector('.trail-map-node.is-current')?.getAttribute('data-node-id')).toBe(startId);
    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null').journey.expedition.currentNodeId).toBe(startId);

    if (unreachable) {
      clickElement(unreachable);
      fixture.detectChanges();
      expect(compiled.querySelector('.trail-map-node.is-current')?.getAttribute('data-node-id')).toBe(startId);
    }
  });

  it('drops the fresh-game Standard preset when a different destination is chosen', async () => {
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('.packing-extra-option[aria-label^="Add Binoculars"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect((compiled.querySelector('#packing-preset-standard') as HTMLInputElement).checked).toBe(true);
    expect(compiled.querySelector('.packing-extra-option[aria-label^="Remove Binoculars"]')).not.toBeNull();

    revealExpeditionCard(compiled, fixture, 'australian-outback');
    (compiled.querySelector('#expedition-card-australian-outback') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(Array.from(compiled.querySelectorAll('input[name="packing-preset"]'), (input) => (input as HTMLInputElement).checked))
      .toEqual([false, false, false]);
    expect(Array.from(compiled.querySelectorAll('.packing-extra-option'), (button) => button.getAttribute('aria-pressed')))
      .toEqual(['false', 'false', 'false', 'false', 'false', 'false', 'false']);
    expect(compiled.querySelector('.packing-total')).toBeNull();
    expect(compiled.querySelector('.next-step-bar')?.textContent)
      .toContain('Australian Outback: from EUR 716 all-in for a short trip. Choose how long to stay.');
  });

  it('keeps the packed preset and extras when the current destination is chosen again', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 2 }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (Array.from(compiled.querySelectorAll('.site-nav button'))
      .find((button) => button.textContent?.trim() === 'World map') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#packing-preset-light') as HTMLInputElement).click();
    fixture.detectChanges();
    (compiled.querySelector('.packing-extra-option[aria-label^="Add Binoculars"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    (compiled.querySelector('#expedition-card-scottish-highlands') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect((compiled.querySelector('#packing-preset-light') as HTMLInputElement).checked).toBe(true);
    expect(compiled.querySelector('.packing-extra-option[aria-label^="Remove Binoculars"]')).not.toBeNull();
    expect(compiled.querySelector('.packing-total')?.textContent).toContain('Light + Binoculars');
  });

  it('finds catalogue animals by common name and returns to the first page after a search', async () => {
    const records = [1, 2, 3, 4, 5, 6].map((id) => ({
      id: 200 + id,
      commonName: `Field animal ${id}`,
      scientificName: `Animalia testus ${id}`,
      habitatTypes: ['forest'],
      rangeAreas: ['europe'],
      thumbnailUrl: `https://example.test/field-animal-${id}.jpg`,
    }));
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      fieldNotes: Object.fromEntries(records.map((record) => [String(record.id), fieldNote(record.id, 'sighted')])),
    }));
    const fixture = await initializeApp(records as unknown as typeof animalRecords);
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(3)') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelectorAll('.catalogue-animal-card')).toHaveLength(4);
    (compiled.querySelector('[aria-label="Next page"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.page-turner-label')?.textContent?.trim()).toBe('Page 2');

    const search = compiled.querySelector('.catalogue-search input') as HTMLInputElement;
    search.value = 'Field animal';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(compiled.querySelector('.page-turner-label')?.textContent?.trim()).toBe('Page 1');
    expect(compiled.querySelectorAll('.catalogue-animal-card')).toHaveLength(4);

    search.value = 'Field animal 6';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(compiled.querySelectorAll('.catalogue-animal-card')).toHaveLength(1);
    expect(compiled.querySelector('.catalogue-animal-card h2')?.textContent).toContain('Field animal 6');

    search.value = '  FIELD ANIMAL 6  ';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(compiled.querySelectorAll('.catalogue-animal-card')).toHaveLength(1);
    expect(compiled.querySelector('.catalogue-animal-card h2')?.textContent).toContain('Field animal 6');

    search.value = '  ANIMALIA TESTUS 6  ';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(compiled.querySelectorAll('.catalogue-animal-card')).toHaveLength(1);
    expect(compiled.querySelector('.catalogue-animal-card h2')?.textContent).toContain('Field animal 6');
  });

  it('records the departure day and funds on the trip log and replaces a previous summary', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 4, budget: 2100 }));
    localStorage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: true,
      hintsCompact: false,
      firstFieldDayDone: true,
      tripLog: { destinationId: 'amazon', startDay: 1, budgetAtDeparture: 2400, animalIds: [33], shown: true },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#packing-preset-light') as HTMLInputElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#depart-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      day: 4,
      journey: { destinationId: 'scottish-highlands' },
    });
    expect(JSON.parse(localStorage.getItem(UI_PREFS_KEY) ?? 'null').tripLog).toEqual({
      destinationId: 'scottish-highlands',
      startDay: 4,
      budgetAtDeparture: 2100,
      animalIds: [],
      shown: false,
    });
  });

  it('writes a field note after a successful slow approach and spends the approach hour and energy', async () => {
    const animal = normalizeGameAnimal({ ...animalRecords[2], skittishness: 'Low', dangerLevel: 'Harmless' });
    const fieldDay = activeHighlandsFieldDay();
    let successState: number | null = null;
    for (let randomState = 1; randomState <= 40 && successState === null; randomState += 1) {
      const journey = {
        ...fieldDay,
        expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState },
      };
      if (animal && resolveFieldEncounter(journey, animal, 'approach', 4).outcome.success) {
        successState = randomState;
      }
    }
    expect(animal).not.toBeNull();
    expect(successState).not.toBeNull();
    const expected = resolveFieldEncounter({
      ...fieldDay,
      expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState: successState! },
    }, animal!, 'approach', 4);
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState: successState } },
    }));
    localStorage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: true,
      hintsCompact: false,
      firstFieldDayDone: false,
      tripLog: { destinationId: 'scottish-highlands', startDay: 1, budgetAtDeparture: 2400, animalIds: [], shown: false },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (Array.from(compiled.querySelectorAll('.field-choice-card')).find((button) => button.textContent?.includes('Approach slowly')) as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('.encounter-confirm-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(saved.fieldNotes['35']).toMatchObject({
      animalId: 35,
      destinationId: 'scottish-highlands',
      methods: ['Approach slowly'],
    });
    expect(saved.journey.expedition.pendingEncounter).toBeNull();
    expect(saved.journey.expedition.hoursRemaining).toBe(expected.outcome.hoursRemaining);
    expect(saved.journey.energy).toBe(expected.outcome.energyRemaining);
    expect(JSON.parse(localStorage.getItem(UI_PREFS_KEY) ?? 'null').tripLog.animalIds).toEqual([35]);
    expect(compiled.querySelector('.research-hint')?.textContent).toContain('Chamois');
  });

  it('spends wait hours and energy after a failed wait without writing a field note', async () => {
    const animal = normalizeGameAnimal({ ...animalRecords[2], skittishness: 'Low', dangerLevel: 'Harmless' });
    const fieldDay = activeHighlandsFieldDay();
    let failureState: number | null = null;
    for (let randomState = 1; randomState <= 80 && failureState === null; randomState += 1) {
      const journey = {
        ...fieldDay,
        expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState },
      };
      if (animal && !resolveFieldEncounter(journey, animal, 'wait', 4).outcome.success) {
        failureState = randomState;
      }
    }
    expect(animal).not.toBeNull();
    expect(failureState).not.toBeNull();
    const expected = resolveFieldEncounter({
      ...fieldDay,
      expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState: failureState! },
    }, animal!, 'wait', 4);
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState: failureState } },
    }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (Array.from(compiled.querySelectorAll('.field-choice-card')).find((button) => button.textContent?.includes('Wait and observe')) as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('.encounter-confirm-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(saved.fieldNotes).toEqual({});
    expect(saved.journey.expedition.pendingEncounter).toBeNull();
    expect(saved.journey.expedition.hoursRemaining).toBe(expected.outcome.hoursRemaining);
    expect(saved.journey.energy).toBe(expected.outcome.energyRemaining);
    expect(compiled.querySelector('.research-hint')).toBeNull();
    expect(compiled.querySelector('.field-outcome-card')).not.toBeNull();
  });

  it('spends handling energy after a failed careful examination without writing a field note', async () => {
    const animal = normalizeGameAnimal({
      ...animalRecords[2],
      handlingOk: true,
      dangerLevel: 'Harmless',
      skittishness: 'High',
    });
    const fieldDay = activeHighlandsFieldDay();
    let failureState: number | null = null;
    for (let randomState = 1; randomState <= 80 && failureState === null; randomState += 1) {
      const journey = {
        ...fieldDay,
        expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState },
      };
      if (animal && !resolveFieldEncounter(journey, animal, 'handle', 4).outcome.success) {
        failureState = randomState;
      }
    }
    expect(animal).not.toBeNull();
    expect(failureState).not.toBeNull();
    const expected = resolveFieldEncounter({
      ...fieldDay,
      expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState: failureState! },
    }, animal!, 'handle', 4);
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState: failureState } },
    }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (Array.from(compiled.querySelectorAll('.field-choice-card')).find((button) => button.textContent?.includes('Handle with care')) as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('.encounter-confirm-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(saved.fieldNotes).toEqual({});
    expect(saved.journey.expedition.pendingEncounter).toBeNull();
    expect(saved.journey.expedition.hoursRemaining).toBe(fieldDay.expedition!.hoursRemaining);
    expect(saved.journey.energy).toBe(expected.outcome.energyRemaining);
    expect(compiled.querySelector('.research-hint')).toBeNull();
    expect(compiled.querySelector('.field-outcome-card')).not.toBeNull();
  });

  it('opens Field scenes from its tab and keeps the other journal tabs working', async () => {
    const records = [
      ...animalRecords,
      { id: 41, commonName: 'Harpy eagle', scientificName: 'Harpia harpyja', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'], iucnStatus: 'vulnerable', thumbnailUrl: 'https://example.test/harpy.jpg' },
      { id: 42, commonName: 'Poison dart frog', taxonomicClass: 'amphibian', habitatTypes: ['tropical rainforest'] },
      { id: 43, commonName: 'Jaguar', taxonomicClass: 'mammal', habitatTypes: ['tropical rainforest'] },
      { id: 44, commonName: 'Toucan', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 45, commonName: 'Leaf insect', taxonomicClass: 'invertebrate', habitatTypes: ['tropical rainforest'] },
      { id: 46, commonName: 'Anaconda', taxonomicClass: 'reptile', habitatTypes: ['tropical rainforest'] },
    ];
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;
    const saveBefore = localStorage.getItem(SAVE_KEY);

    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(compiled.querySelector('#field-scenes-title')?.textContent).toContain('Rainforest');
    expect(compiled.querySelector('.journal-tab-scenes')?.getAttribute('aria-current')).toBe('page');
    expect(localStorage.getItem(SAVE_KEY)).toBe(saveBefore);

    (compiled.querySelector('.journal-tab-institute') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.hub-page h1')?.textContent).toContain('The Institute');
    (compiled.querySelector('.journal-tab-world') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('#expedition-card-grid-title')).not.toBeNull();
    (compiled.querySelector('.journal-tab-archive') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.catalogue-page, app-archive-page')).not.toBeNull();
  });

  it('draws matching silhouettes, observes with the keyboard, and records a notebook entry', async () => {
    const records = [
      { id: 41, commonName: 'Harpy eagle', scientificName: 'Harpia harpyja', taxonomicClass: 'bird', habitat: 'Rainforest canopy', habitatTypes: ['tropical rainforest'], iucnStatus: 'vulnerable', thumbnailUrl: 'https://example.test/harpy.jpg', family: 'Accipitridae', profile: 'A canopy hunter. Fun fact: It nests in tall emergent trees.', lengthMmMax: 1000, activityPattern: 'Diurnal' },
      { id: 42, commonName: 'Poison dart frog', taxonomicClass: 'amphibian', habitatTypes: ['tropical rainforest'] },
      { id: 43, commonName: 'Jaguar', taxonomicClass: 'mammal', habitatTypes: ['tropical rainforest'] },
      { id: 44, commonName: 'Toucan', taxonomicClass: 'bird', habitatTypes: ['TROPICAL RAINFOREST'] },
      { id: 45, commonName: 'Leaf insect', taxonomicClass: 'invertebrate', habitatTypes: ['tropical rainforest'] },
      { id: 46, commonName: 'Anaconda', taxonomicClass: 'reptile', habitatTypes: ['tropical rainforest'] },
      { id: 47, commonName: 'Chamois', taxonomicClass: 'mammal', habitatTypes: ['mountains'] },
      { id: 51, commonName: 'Clownfish', taxonomicClass: 'fish', habitatTypes: ['coral reef'] },
      { id: 52, commonName: 'Reef shark', taxonomicClass: 'fish', habitatTypes: ['coral reef'] },
      { id: 53, commonName: 'Sea fan shrimp', taxonomicClass: 'invertebrate', habitatTypes: ['coral reef'] },
      { id: 54, commonName: 'Parrotfish', taxonomicClass: 'fish', habitatTypes: ['coral reef'] },
      { id: 55, commonName: 'Brain coral crab', taxonomicClass: 'invertebrate', habitatTypes: ['coral reef'] },
      { id: 61, commonName: 'Fennec fox', taxonomicClass: 'mammal', habitatTypes: ['desert'] },
      { id: 62, commonName: 'Thorny devil', taxonomicClass: 'reptile', habitatTypes: ['desert'] },
      { id: 63, commonName: 'Sand grouse', taxonomicClass: 'bird', habitatTypes: ['scrubland'] },
      { id: 64, commonName: 'Desert beetle', taxonomicClass: 'invertebrate', habitatTypes: ['scrubland'] },
      { id: 65, commonName: 'Sidewinder', taxonomicClass: 'reptile', habitatTypes: ['desert'] },
    ];
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const rainforestButtons = Array.from(compiled.querySelectorAll('.scene-silhouette')) as HTMLButtonElement[];
    expect(rainforestButtons.length).toBeGreaterThanOrEqual(5);
    expect(rainforestButtons.length).toBeLessThanOrEqual(6);
    expect(rainforestButtons.every((button) => button.tagName === 'BUTTON')).toBe(true);
    expect(rainforestButtons.every((button) => /Hidden animal in the /.test(button.getAttribute('aria-label') ?? ''))).toBe(true);
    expect(rainforestButtons.some((button) => (button.getAttribute('aria-label') ?? '').includes('Harpy'))).toBe(false);

    rainforestButtons[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    rainforestButtons[0].click();
    fixture.detectChanges();
    expect(compiled.querySelector('.scene-silhouette.is-observed')).not.toBeNull();
    expect(['Harpy eagle', 'Poison dart frog', 'Jaguar', 'Toucan', 'Leaf insect', 'Anaconda']).toContain(compiled.querySelector('.notebook-entry h2')?.textContent?.trim());

    (compiled.querySelector('#scene-tab-coral-reef') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const reefButtons = Array.from(compiled.querySelectorAll('.scene-silhouette')) as HTMLButtonElement[];
    expect(reefButtons.length).toBe(5);
    expect(reefButtons.every((button) => button.getAttribute('data-spot')?.startsWith('cr-'))).toBe(true);

    (compiled.querySelector('#scene-tab-desert-scrub') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const desertButtons = Array.from(compiled.querySelectorAll('.scene-silhouette')) as HTMLButtonElement[];
    expect(desertButtons.length).toBe(5);
    expect(desertButtons.every((button) => button.getAttribute('data-spot')?.startsWith('ds-'))).toBe(true);
  });

  it('starts a new walk without another animal request and pages earlier observations', async () => {
    const records = [
      { id: 41, commonName: 'Harpy eagle', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 42, commonName: 'Poison dart frog', taxonomicClass: 'amphibian', habitatTypes: ['tropical rainforest'] },
      { id: 43, commonName: 'Jaguar', taxonomicClass: 'mammal', habitatTypes: ['tropical rainforest'] },
      { id: 44, commonName: 'Toucan', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 45, commonName: 'Leaf insect', taxonomicClass: 'invertebrate', habitatTypes: ['tropical rainforest'] },
      { id: 46, commonName: 'Anaconda', taxonomicClass: 'reptile', habitatTypes: ['tropical rainforest'] },
      { id: 48, commonName: 'Caiman', taxonomicClass: 'reptile', habitatTypes: ['tropical rainforest'] },
    ];
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;
    const http = TestBed.inject(HttpTestingController);
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const firstWalk = Array.from(compiled.querySelectorAll('.scene-silhouette')).map((button) => button.getAttribute('data-spot'));
    (compiled.querySelector('#new-walk-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    http.expectNone('/api/animals');
    http.expectNone((request) => request.url.startsWith('/api/'));
    expect(Array.from(compiled.querySelectorAll('.scene-silhouette')).length).toBe(6);

    const buttons = Array.from(compiled.querySelectorAll('.scene-silhouette')) as HTMLButtonElement[];
    buttons[0].click();
    fixture.detectChanges();
    buttons[1].click();
    fixture.detectChanges();
    buttons[2].click();
    fixture.detectChanges();

    (compiled.querySelector('.notebook-toggle-button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.field-notebook-page h2')?.textContent).toContain('Rainforest');
    expect(compiled.querySelector('.page-turner-label')?.textContent?.trim()).toBe('Page 1');
    expect(compiled.querySelector('.field-notebook-page')?.textContent).not.toMatch(/Page \d+ of \d+|\d+ of \d+/);
    (compiled.querySelector('[aria-label="Next page"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.page-turner-label')?.textContent?.trim()).toBe('Page 2');
    expect(firstWalk.length).toBe(6);
  });

  it('draws the walk after animals load even if a scene was chosen while records were still loading', async () => {
    const records = [
      { id: 51, commonName: 'Clownfish', taxonomicClass: 'fish', habitatTypes: ['coral reef'] },
      { id: 52, commonName: 'Reef shark', taxonomicClass: 'fish', habitatTypes: ['coral reef'] },
      { id: 53, commonName: 'Sea fan shrimp', taxonomicClass: 'invertebrate', habitatTypes: ['coral reef'] },
      { id: 54, commonName: 'Parrotfish', taxonomicClass: 'fish', habitatTypes: ['coral reef'] },
      { id: 55, commonName: 'Brain coral crab', taxonomicClass: 'invertebrate', habitatTypes: ['coral reef'] },
    ];
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('#intro-skip') as HTMLButtonElement | null)?.click();
    fixture.detectChanges();
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.textContent).toContain('Syncing the animal database');
    (compiled.querySelector('#scene-tab-coral-reef') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#new-walk-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelectorAll('.scene-silhouette')).toHaveLength(0);

    TestBed.inject(HttpTestingController).expectOne('/api/animals').flush(records);
    await TestBed.inject(AnimalApiService).loadAnimalsOnce();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(compiled.querySelector('#field-scenes-title')?.textContent).toContain('Coral reef');
    expect(compiled.querySelectorAll('.scene-silhouette').length).toBe(5);
    const plate = compiled.querySelector('.scene-plate') as HTMLElement;
    const children = Array.from(plate.children);
    const silhouetteIndex = children.findIndex((child) => child.classList.contains('scene-silhouette'));
    const foregroundIndex = children.findIndex((child) => child.classList.contains('scene-foreground'));
    expect(silhouetteIndex).toBeGreaterThan(-1);
    expect(foregroundIndex).toBeGreaterThan(silhouetteIndex);
    expect(plate.querySelector('.scene-foreground .habitat-scene-front')).not.toBeNull();
  });

  it('opens Field scenes during a trip without changing the save and keeps the date on Vienna', async () => {
    const journey = {
      ...createOutboundJourney(DESTINATIONS[0], [], 1, 0, 123),
      pendingEventId: null,
    };
    const saved = { ...createInitialSave(), day: 6, budget: 1760, journey };
    localStorage.setItem(SAVE_KEY, JSON.stringify(saved));
    const records = [
      ...animalRecords,
      { id: 41, commonName: 'Harpy eagle', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 42, commonName: 'Poison dart frog', taxonomicClass: 'amphibian', habitatTypes: ['tropical rainforest'] },
      { id: 43, commonName: 'Jaguar', taxonomicClass: 'mammal', habitatTypes: ['tropical rainforest'] },
      { id: 44, commonName: 'Toucan', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 45, commonName: 'Leaf insect', taxonomicClass: 'invertebrate', habitatTypes: ['tropical rainforest'] },
    ];
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('.journey-page')).not.toBeNull();
    expect(compiled.querySelector('.journal-date')?.textContent).toContain('Amazon Rainforest');

    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(compiled.querySelector('#field-scenes-title')?.textContent).toContain('Rainforest');
    expect(compiled.querySelector('.journal-date')?.textContent).toContain('Day 6 · Vienna');
    expect(compiled.querySelector('.next-step-bar')).toBeNull();
    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toEqual(saved);

    openFieldNotes(compiled, fixture);
    expect(compiled.querySelector('.journey-page')).not.toBeNull();
    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toEqual(saved);
  });

  it('warns on Field scenes when animal records cannot be loaded', async () => {
    const fixture = TestBed.createComponent(App);
    fixture.detectChanges();
    TestBed.inject(HttpTestingController).expectOne('/api/animals').flush('unavailable', { status: 503, statusText: 'Service Unavailable' });
    await TestBed.inject(AnimalApiService).loadAnimalsOnce();
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('#intro-skip') as HTMLButtonElement | null)?.click();
    fixture.detectChanges();
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelector('#field-scenes-title')?.textContent).toContain('Rainforest');
    expect(compiled.querySelectorAll('.scene-silhouette')).toHaveLength(0);
    expect(compiled.querySelector('.api-status.warning')?.textContent).toContain('Animal records are unavailable right now.');
  });

  it('keeps scene notebooks separate and reopens an earlier observation from a notebook card', async () => {
    const records = [
      { id: 41, commonName: 'Harpy eagle', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 42, commonName: 'Poison dart frog', taxonomicClass: 'amphibian', habitatTypes: ['tropical rainforest'] },
      { id: 43, commonName: 'Jaguar', taxonomicClass: 'mammal', habitatTypes: ['tropical rainforest'] },
      { id: 44, commonName: 'Toucan', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 45, commonName: 'Leaf insect', taxonomicClass: 'invertebrate', habitatTypes: ['tropical rainforest'] },
      { id: 51, commonName: 'Clownfish', taxonomicClass: 'fish', habitatTypes: ['coral reef'] },
      { id: 52, commonName: 'Reef shark', taxonomicClass: 'fish', habitatTypes: ['coral reef'] },
      { id: 53, commonName: 'Sea fan shrimp', taxonomicClass: 'invertebrate', habitatTypes: ['coral reef'] },
      { id: 54, commonName: 'Parrotfish', taxonomicClass: 'fish', habitatTypes: ['coral reef'] },
      { id: 55, commonName: 'Brain coral crab', taxonomicClass: 'invertebrate', habitatTypes: ['coral reef'] },
    ];
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const rainforestButton = compiled.querySelector('.scene-silhouette') as HTMLButtonElement;
    rainforestButton.click();
    fixture.detectChanges();
    const firstNotebook = localStorage.getItem(NOTEBOOK_KEY);
    rainforestButton.click();
    fixture.detectChanges();
    expect(localStorage.getItem(NOTEBOOK_KEY)).toBe(firstNotebook);
    expect(rainforestButton.getAttribute('aria-label')).toMatch(/^Observed animal in the /);

    (compiled.querySelector('#scene-tab-coral-reef') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    (compiled.querySelector('.notebook-toggle-button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.field-notebook-page')?.textContent).toContain('No observations are written for this scene yet.');

    (compiled.querySelector('.notebook-toggle-button:nth-of-type(1)') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('.scene-silhouette') as HTMLButtonElement).click();
    fixture.detectChanges();
    const reefName = compiled.querySelector('.notebook-entry h2')?.textContent?.trim();
    expect(['Clownfish', 'Reef shark', 'Sea fan shrimp', 'Parrotfish', 'Brain coral crab']).toContain(reefName);

    (compiled.querySelector('#scene-tab-rainforest') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    (compiled.querySelector('.notebook-toggle-button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    const rainforestCard = compiled.querySelector('.notebook-card') as HTMLButtonElement;
    expect(rainforestCard).not.toBeNull();
    expect(compiled.querySelectorAll('.notebook-card')).toHaveLength(1);
    rainforestCard.click();
    fixture.detectChanges();
    expect(compiled.querySelector('.notebook-entry h2')?.textContent?.trim()).not.toBe(reefName);
    expect(['Harpy eagle', 'Poison dart frog', 'Jaguar', 'Toucan', 'Leaf insect']).toContain(compiled.querySelector('.notebook-entry h2')?.textContent?.trim());
  });

  it('omits notebook observations whose animals are missing from the loaded list', async () => {
    localStorage.setItem(NOTEBOOK_KEY, JSON.stringify({
      schemaVersion: 1,
      observations: [
        { animalId: 41, scene: 'rainforest', observedAt: '2026-12-24T12:00:00.000Z' },
        { animalId: 99, scene: 'rainforest', observedAt: '2026-12-24T12:05:00.000Z' },
      ],
    }));
    const records = [
      { id: 41, commonName: 'Harpy eagle', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 42, commonName: 'Poison dart frog', taxonomicClass: 'amphibian', habitatTypes: ['tropical rainforest'] },
      { id: 43, commonName: 'Jaguar', taxonomicClass: 'mammal', habitatTypes: ['tropical rainforest'] },
      { id: 44, commonName: 'Toucan', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 45, commonName: 'Leaf insect', taxonomicClass: 'invertebrate', habitatTypes: ['tropical rainforest'] },
    ];
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    (compiled.querySelector('.notebook-toggle-button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(Array.from(compiled.querySelectorAll('.notebook-card-name'), (card) => card.textContent?.trim())).toEqual(['Harpy eagle']);
    expect(compiled.querySelector('.field-notebook-page')?.textContent).not.toContain('Animal #99');
  });

  it('loads an existing schema version 5 save unchanged after notebook observations', async () => {
    const saved = { ...createInitialSave(), budget: 90, day: 32 };
    localStorage.setItem(SAVE_KEY, JSON.stringify(saved));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toEqual(saved);
    expect(compiled.querySelector('.journal-date')?.textContent).toContain('Day 32');
  });

  it('unlocks the World map after the trip home and lets the player plan another expedition', async () => {
    const journey = returningHome();
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      budget: 2000,
      journey,
    }));
    localStorage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: true,
      hintsCompact: false,
      firstFieldDayDone: true,
      tripLog: { destinationId: 'scottish-highlands', startDay: 1, budgetAtDeparture: 2400, animalIds: [], shown: false },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (compiled.querySelector('#journey-continue-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null').journey).toBeNull();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    (compiled.querySelector('.journal-tab-world') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelector('.mid-trip-lock-banner')).toBeNull();
    expect(compiled.querySelector('#return-to-active-trip-button')).toBeNull();
    const cards = Array.from(compiled.querySelectorAll('.expedition-card')) as HTMLButtonElement[];
    expect(cards.length).toBeGreaterThan(0);
    expect(cards.every((card) => !card.disabled)).toBe(true);
    expect(compiled.querySelector('.packing-preset-picker')?.classList.contains('is-locked')).toBe(false);
    expect((compiled.querySelector('#packing-preset-group') as HTMLFieldSetElement).disabled).toBe(false);

    (compiled.querySelector('#packing-preset-light') as HTMLInputElement).click();
    fixture.detectChanges();
    expect((compiled.querySelector('#depart-button') as HTMLButtonElement).disabled).toBe(false);
    (compiled.querySelector('#depart-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.journey-page')).not.toBeNull();
    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null').journey).toMatchObject({
      destinationId: 'scottish-highlands',
      stage: 'outbound',
    });
  });

  it('keeps every expedition-card page locked while a trip is underway', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      journey: createOutboundJourney(DESTINATIONS[0], [], 2, 0, 11),
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.journal-tab-world') as HTMLButtonElement).click();
    fixture.detectChanges();

    (compiled.querySelector('[aria-label="Next page"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.page-turner-label')?.textContent?.trim()).toBe('Page 2');
    const cards = Array.from(compiled.querySelectorAll('.expedition-card')) as HTMLButtonElement[];
    expect(cards.length).toBeGreaterThan(0);
    expect(cards.every((card) => card.disabled)).toBe(true);

    const before = localStorage.getItem(SAVE_KEY);
    cards[0].click();
    fixture.detectChanges();
    expect(localStorage.getItem(SAVE_KEY)).toBe(before);
    expect(compiled.querySelector('.mid-trip-lock-banner')).not.toBeNull();
    expect(compiled.querySelector('.journey-page')).toBeNull();
  });

  it('keeps extras and Depart locked on the World map at base camp', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      journey: basecampJourney(2),
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.journal-tab-world') as HTMLButtonElement).click();
    fixture.detectChanges();

    const extras = Array.from(compiled.querySelectorAll('.packing-extra-option')) as HTMLButtonElement[];
    const depart = compiled.querySelector('#depart-button') as HTMLButtonElement;
    expect(compiled.querySelector('.packing-preset-picker')?.classList.contains('is-locked')).toBe(true);
    expect(extras.length).toBeGreaterThan(0);
    expect(extras.every((button) => button.disabled)).toBe(true);
    expect(depart.disabled).toBe(true);

    extras[0].click();
    depart.click();
    fixture.detectChanges();
    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null').journey).toMatchObject({
      destinationId: 'scottish-highlands',
      stage: 'basecamp',
    });
    expect(compiled.querySelector('.basecamp-page')).toBeNull();
    expect(compiled.querySelector('.mid-trip-lock-banner')).not.toBeNull();
  });

  it('returns from the World map lock banner to a pending encounter without changing the save', async () => {
    const animal = normalizeGameAnimal(animalRecords[2]);
    const fieldDay = activeHighlandsFieldDay();
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, pendingEncounter: animal } },
    }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const before = localStorage.getItem(SAVE_KEY);

    (compiled.querySelector('.journal-tab-world') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.mid-trip-lock-banner')?.textContent).toContain('Expedition in progress · Scottish Highlands');
    expect((compiled.querySelector('#return-to-active-trip-button') as HTMLButtonElement).textContent).toContain('Back to field day');
    (compiled.querySelector('#return-to-active-trip-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelector('.expedition-page')).not.toBeNull();
    expect(compiled.querySelector('.encounter-card')?.textContent).toContain('Chamois');
    expect(compiled.querySelector('.trail-map-node[role="button"]')).toBeNull();
    expect(localStorage.getItem(SAVE_KEY)).toBe(before);
  });

  it('returns from the World map lock banner to pending weather without changing the save', async () => {
    const fieldDay = activeHighlandsFieldDay();
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, pendingWeather: 'rain' } },
    }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const before = localStorage.getItem(SAVE_KEY);

    (compiled.querySelector('.journal-tab-world') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect((compiled.querySelector('#return-to-active-trip-button') as HTMLButtonElement).textContent).toContain('Back to field day');
    (compiled.querySelector('#return-to-active-trip-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelector('.expedition-page')).not.toBeNull();
    expect(compiled.querySelector('.weather-card')?.textContent).toContain('along the trail');
    expect(compiled.querySelector('.trail-map-node[role="button"]')).toBeNull();
    expect(localStorage.getItem(SAVE_KEY)).toBe(before);
  });

  it('clears the mid-trip World map lock after a confirmed game reset', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      journey: createOutboundJourney(DESTINATIONS[0], [], 2, 0, 11),
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.journal-tab-world') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.mid-trip-lock-banner')).not.toBeNull();

    const originalConfirm = window.confirm;
    window.confirm = () => true;
    try {
      (compiled.querySelector('#settings-button') as HTMLButtonElement).click();
      fixture.detectChanges();
      (compiled.querySelector('#settings-reset') as HTMLButtonElement).click();
    } finally {
      window.confirm = originalConfirm;
    }
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null').journey).toBeNull();
    (compiled.querySelector('.journal-tab-world') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.mid-trip-lock-banner')).toBeNull();
    expect(compiled.querySelector('.packing-preset-picker')?.classList.contains('is-locked')).toBe(false);
    expect((compiled.querySelector('#packing-preset-group') as HTMLFieldSetElement).disabled).toBe(false);
    const cards = Array.from(compiled.querySelectorAll('.expedition-card')) as HTMLButtonElement[];
    expect(cards.length).toBeGreaterThan(0);
    expect(cards.every((card) => !card.disabled)).toBe(true);
  });

  it('spends the approach hour and energy after a failed slow approach without writing a field note', async () => {
    const animal = normalizeGameAnimal({ ...animalRecords[2], skittishness: 'High', dangerLevel: 'Harmless' });
    const fieldDay = activeHighlandsFieldDay();
    let failureState: number | null = null;
    for (let randomState = 1; randomState <= 80 && failureState === null; randomState += 1) {
      const journey = {
        ...fieldDay,
        expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState },
      };
      if (animal && !resolveFieldEncounter(journey, animal, 'approach', 4).outcome.success) {
        failureState = randomState;
      }
    }
    expect(animal).not.toBeNull();
    expect(failureState).not.toBeNull();
    const expected = resolveFieldEncounter({
      ...fieldDay,
      expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState: failureState! },
    }, animal!, 'approach', 4);
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState: failureState } },
    }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (Array.from(compiled.querySelectorAll('.field-choice-card')).find((button) => button.textContent?.includes('Approach slowly')) as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('.encounter-confirm-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(saved.fieldNotes).toEqual({});
    expect(saved.journey.expedition.pendingEncounter).toBeNull();
    expect(saved.journey.expedition.hoursRemaining).toBe(expected.outcome.hoursRemaining);
    expect(saved.journey.energy).toBe(expected.outcome.energyRemaining);
    expect(compiled.querySelector('.research-hint')).toBeNull();
    expect(compiled.querySelector('.field-outcome-card')).not.toBeNull();
  });

  it('keeps confirm locked after a disabled dangerous approach is clicked', async () => {
    const compiled = await renderEncounter(normalizeGameAnimal({ ...animalRecords[2], dangerLevel: 'Dangerous', handlingOk: false }));
    const approach = encounterCard(compiled, 'Approach slowly');
    const confirmButton = compiled.querySelector('.encounter-confirm-button') as HTMLButtonElement;
    expect(approach.disabled).toBe(true);
    expect(confirmButton.disabled).toBe(true);

    approach.click();
    expect(approach.getAttribute('aria-pressed')).not.toBe('true');
    expect(confirmButton.disabled).toBe(true);
    expect(compiled.querySelector('.field-outcome-card')).toBeNull();
  });

  it('disables a distant photo when no camera batteries remain and keeps Observe locked', async () => {
    const animal = normalizeGameAnimal({ ...animalRecords[2], dangerLevel: 'Harmless', handlingOk: false });
    const fieldDay = activeHighlandsFieldDay();
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: {
        ...fieldDay,
        batteries: 0,
        expedition: { ...fieldDay.expedition!, batteries: 0, pendingEncounter: animal },
      },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const photo = encounterCard(compiled, 'Distant photo');
    const confirmButton = compiled.querySelector('.encounter-confirm-button') as HTMLButtonElement;

    expect(photo.disabled).toBe(true);
    expect(photo.querySelector('.choice-copy small')?.textContent).toBe('No camera batteries left');
    expect(confirmButton.disabled).toBe(true);

    photo.click();
    fixture.detectChanges();
    expect(photo.getAttribute('aria-pressed')).not.toBe('true');
    expect(confirmButton.disabled).toBe(true);
    expect(compiled.querySelector('.field-outcome-card')).toBeNull();
    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null').journey.expedition.pendingEncounter.id).toBe(35);
  });

  it('disables wait without a headlamp when five field hours remain and still allows a slow approach', async () => {
    const destination = DESTINATIONS.find((item) => item.id === 'scottish-highlands')!;
    const camp = {
      ...createOutboundJourney(destination, [], 3, 2, 123),
      stage: 'basecamp' as const,
      pendingEventId: null,
    };
    const fieldDay = createFieldDay(camp, 4, 731, destination.habitatTypes);
    const animal = normalizeGameAnimal({ ...animalRecords[2], dangerLevel: 'Harmless', handlingOk: false });
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, hoursRemaining: 5, pendingEncounter: animal } },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const wait = encounterCard(compiled, 'Wait and observe');
    const approach = encounterCard(compiled, 'Approach slowly');
    const confirmButton = compiled.querySelector('.encounter-confirm-button') as HTMLButtonElement;

    expect(wait.disabled).toBe(true);
    expect(wait.querySelector('.choice-copy small')?.textContent).toBe('Not enough daylight remains');
    expect(approach.disabled).toBe(false);

    wait.click();
    fixture.detectChanges();
    expect(wait.getAttribute('aria-pressed')).not.toBe('true');
    expect(confirmButton.disabled).toBe(true);
    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null').journey.expedition.pendingEncounter.id).toBe(35);
  });

  it('disables wait after dark when no headlamp is packed', async () => {
    const destination = DESTINATIONS.find((item) => item.id === 'scottish-highlands')!;
    const camp = {
      ...createOutboundJourney(destination, [], 3, 2, 123),
      stage: 'basecamp' as const,
      pendingEventId: null,
    };
    const fieldDay = createFieldDay(camp, 4, 731, destination.habitatTypes);
    const animal = normalizeGameAnimal({ ...animalRecords[2], dangerLevel: 'Harmless', handlingOk: false });
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, hoursRemaining: 2, pendingEncounter: animal } },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const wait = encounterCard(compiled, 'Wait and observe');
    const confirmButton = compiled.querySelector('.encounter-confirm-button') as HTMLButtonElement;

    expect(wait.disabled).toBe(true);
    expect(wait.querySelector('.choice-copy small')?.textContent).toBe('A headlamp is needed after dark');

    wait.click();
    fixture.detectChanges();
    expect(wait.getAttribute('aria-pressed')).not.toBe('true');
    expect(confirmButton.disabled).toBe(true);
    expect(compiled.querySelector('.field-outcome-card')).toBeNull();
  });

  it('keeps pending rain unresolved after a disabled late weather pause is clicked', async () => {
    const destination = DESTINATIONS.find((item) => item.id === 'scottish-highlands')!;
    const camp = {
      ...createOutboundJourney(destination, [], 2, 1, 123),
      stage: 'basecamp' as const,
      pendingEventId: null,
    };
    const fieldDay = createFieldDay(camp, 8, 731, destination.habitatTypes);
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 8,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, pendingWeather: 'rain', hoursRemaining: 3 } },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const before = localStorage.getItem(SAVE_KEY);
    const shelter = Array.from(compiled.querySelectorAll('.weather-card button'))
      .find((button) => button.textContent?.includes('Wait beneath the canopy')) as HTMLButtonElement;

    expect(shelter.disabled).toBe(true);
    shelter.click();
    fixture.detectChanges();

    expect(localStorage.getItem(SAVE_KEY)).toBe(before);
    expect(compiled.querySelector('.weather-card')).not.toBeNull();
    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null').journey.expedition.pendingWeather).toBe('rain');
  });

  it('returns from the World map lock banner to a pending return-journey event without changing the save', async () => {
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    const camp = {
      ...createOutboundJourney(highlands, [], 2, 1, 123),
      stage: 'basecamp' as const,
      pendingEventId: null,
    };
    const journey = createReturnJourney(camp, highlands);
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey,
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const before = localStorage.getItem(SAVE_KEY);

    (compiled.querySelector('.journal-tab-world') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.mid-trip-lock-banner')?.textContent).toContain('Expedition in progress · Scottish Highlands');
    expect((compiled.querySelector('#return-to-active-trip-button') as HTMLButtonElement).textContent).toContain('Back to journey');
    (compiled.querySelector('#return-to-active-trip-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelector('.journey-page')).not.toBeNull();
    expect(compiled.querySelector('#journey-continue-button')).toBeNull();
    expect(compiled.querySelector('.journey-event-card')).not.toBeNull();
    expect(localStorage.getItem(SAVE_KEY)).toBe(before);
  });
  it('returns Field notes to the active field day and keeps papers locked', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: activeHighlandsFieldDay(),
      fieldNotes: { '35': fieldNote(35, 'sighted', null, 5, 'scottish-highlands') },
    }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const before = localStorage.getItem(SAVE_KEY);

    (compiled.querySelector('.journal-tab-institute') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.hub-page')).not.toBeNull();

    openFieldNotes(compiled, fixture);
    expect(compiled.querySelector('.expedition-page')).not.toBeNull();
    expect(compiled.querySelector('#paper-section-title')).toBeNull();
    expect(compiled.querySelector('.paper-section')).toBeNull();
    expect(localStorage.getItem(SAVE_KEY)).toBe(before);
  });

  it('returns Field notes to the day summary and keeps papers locked', async () => {
    const fieldDay = activeHighlandsFieldDay();
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 5,
      journey: {
        ...fieldDay,
        expedition: {
          ...fieldDay.expedition!,
          status: 'summary' as const,
          summary: {
            dayStarted: 4,
            animalsMet: [],
            choicesMade: [],
            researchPointsGained: 0,
            resourcesUsed: { food: 1, energy: 0, batteries: 0 },
            lastOutcome: null,
            returnMessage: 'You return to camp with the day’s observations ready to record.',
          },
        },
      },
      fieldNotes: { '35': fieldNote(35, 'sighted', null, 5, 'scottish-highlands') },
    }));
    localStorage.setItem(UI_PREFS_KEY, JSON.stringify({
      onboardingDone: true,
      hintsCompact: false,
      firstFieldDayDone: true,
      tripLog: null,
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const before = localStorage.getItem(SAVE_KEY);

    (compiled.querySelector('.journal-tab-institute') as HTMLButtonElement).click();
    fixture.detectChanges();
    openFieldNotes(compiled, fixture);

    expect(compiled.querySelector('.field-summary-page')).not.toBeNull();
    expect(compiled.querySelector('#paper-section-title')).toBeNull();
    expect(compiled.querySelector('.paper-section')).toBeNull();
    expect(localStorage.getItem(SAVE_KEY)).toBe(before);
  });

  it('charges a Standard preset and packs food for two Highlands field days', async () => {
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect((compiled.querySelector('#packing-preset-standard') as HTMLInputElement).checked).toBe(true);
    (compiled.querySelector('#depart-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2400 - packingPresetPrice(highlands, 'standard'),
      journey: { destinationId: 'scottish-highlands', food: 4, batteries: 2, gearIds: [] },
    });
    expect(compiled.querySelector('.journey-page')).not.toBeNull();
  });

  it('charges the Galápagos permit on a Light departure', async () => {
    const galapagos = DESTINATIONS.find((destination) => destination.id === 'galapagos')!;
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    revealExpeditionCard(compiled, fixture, 'galapagos');
    (compiled.querySelector('#expedition-card-galapagos') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#packing-preset-light') as HTMLInputElement).click();
    fixture.detectChanges();
    expect((compiled.querySelector('#depart-button') as HTMLButtonElement).disabled).toBe(false);
    (compiled.querySelector('#depart-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2400 - packingPresetPrice(galapagos, 'light'),
      journey: { destinationId: 'galapagos', food: 4, batteries: 2, gearIds: [] },
    });
    expect(compiled.querySelector('.journey-page')).not.toBeNull();
  });

  it('persists a fallback trip log when the player arrives in Vienna without one', async () => {
    const journey = returningHome();
    const save = {
      ...createInitialSave(),
      day: 4,
      budget: 2000,
      journey,
      fieldNotes: { '35': fieldNote(35, 'sighted', null, 5, 'scottish-highlands') },
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('#journey-continue-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const endDay = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null').day;
    expect(JSON.parse(localStorage.getItem(UI_PREFS_KEY) ?? 'null').tripLog).toEqual(
      fallbackTripLog(save, journey, endDay),
    );
    expect(compiled.querySelector('#trip-summary')?.textContent).toContain('Chamois');
  });

  it('keeps confirm locked after a disabled dangerous handling choice is clicked', async () => {
    const compiled = await renderEncounter(normalizeGameAnimal({ ...animalRecords[2], dangerLevel: 'Dangerous', handlingOk: false }));
    const handling = encounterCard(compiled, 'Handle with care');
    const confirmButton = compiled.querySelector('.encounter-confirm-button') as HTMLButtonElement;
    expect(handling.disabled).toBe(true);
    expect(confirmButton.disabled).toBe(true);

    handling.click();
    expect(handling.getAttribute('aria-pressed')).not.toBe('true');
    expect(confirmButton.disabled).toBe(true);
    expect(compiled.querySelector('.field-outcome-card')).toBeNull();
    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null').journey.expedition.pendingEncounter.id).toBe(35);
  });

  it('clamps a journey-event reputation award at 100', async () => {
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    const journey = {
      ...createOutboundJourney(highlands, [], 3, 2, 772),
      pendingEventId: 'lost-luggage',
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      reputation: 100,
      journey,
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const keepBackpack = Array.from(compiled.querySelectorAll('.event-choices button'))
      .find((button) => button.textContent?.includes('Continue with your backpack')) as HTMLButtonElement;

    expect(keepBackpack).toBeTruthy();
    keepBackpack.click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null').reputation).toBe(100);
    expect(compiled.querySelector('.event-result-card')?.textContent).toContain('Decision made');
  });

  it('opens Field scenes during an active field day without changing the pending encounter', async () => {
    const animal = normalizeGameAnimal({ ...animalRecords[2], dangerLevel: 'Harmless', handlingOk: false });
    const fieldDay = activeHighlandsFieldDay();
    const saved = {
      ...createInitialSave(),
      day: 4,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, pendingEncounter: animal } },
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(saved));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const before = localStorage.getItem(SAVE_KEY);

    expect(compiled.querySelector('.expedition-page')).not.toBeNull();
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(compiled.querySelector('#field-scenes-title')?.textContent).toContain('Rainforest');
    expect(compiled.querySelector('.journal-date')?.textContent).toContain('Day 4 · Vienna');
    expect(compiled.querySelector('.next-step-bar')).toBeNull();
    expect(localStorage.getItem(SAVE_KEY)).toBe(before);

    (compiled.querySelector('.journal-tab-field') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.expedition-page')).not.toBeNull();
    expect(compiled.querySelector('.encounter-card, .field-choice-card')).not.toBeNull();
    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null').journey.expedition.pendingEncounter.id).toBe(35);
    expect(localStorage.getItem(SAVE_KEY)).toBe(before);
  });

  it('opens Field scenes during a day summary and returns to the summary without changing the save', async () => {
    const fieldDay = activeHighlandsFieldDay();
    const saved = {
      ...createInitialSave(),
      day: 5,
      journey: {
        ...fieldDay,
        expedition: {
          ...fieldDay.expedition!,
          status: 'summary' as const,
          summary: {
            dayStarted: 4,
            animalsMet: [],
            choicesMade: [],
            researchPointsGained: 0,
            resourcesUsed: { food: 1, energy: 0, batteries: 0 },
            lastOutcome: null,
            returnMessage: 'You return to camp with the day’s observations ready to record.',
          },
        },
      },
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(saved));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const before = localStorage.getItem(SAVE_KEY);

    expect(compiled.querySelector('.field-summary-page')).not.toBeNull();
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(compiled.querySelector('#field-scenes-title')?.textContent).toContain('Rainforest');
    expect(compiled.querySelector('.journal-date')?.textContent).toContain('Day 5 · Vienna');
    expect(localStorage.getItem(SAVE_KEY)).toBe(before);

    openFieldNotes(compiled, fixture);
    expect(compiled.querySelector('.field-summary-page')).not.toBeNull();
    expect(localStorage.getItem(SAVE_KEY)).toBe(before);
  });

  it('opens Field scenes during the return journey and keeps Field notes on the trip home', async () => {
    const journey = returningHome();
    const saved = { ...createInitialSave(), day: 4, budget: 2000, journey };
    localStorage.setItem(SAVE_KEY, JSON.stringify(saved));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const before = localStorage.getItem(SAVE_KEY);

    expect(compiled.querySelector('.journey-page')).not.toBeNull();
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(compiled.querySelector('#field-scenes-title')?.textContent).toContain('Rainforest');
    expect(compiled.querySelector('.journal-date')?.textContent).toContain('Day 4 · Vienna');
    expect(localStorage.getItem(SAVE_KEY)).toBe(before);

    openFieldNotes(compiled, fixture);
    expect(compiled.querySelector('.journey-page')).not.toBeNull();
    expect(localStorage.getItem(SAVE_KEY)).toBe(before);
  });

  it('keeps the World map lock when it is opened from Field scenes during a trip', async () => {
    const journey = {
      ...createOutboundJourney(DESTINATIONS[0], [], 1, 0, 123),
      pendingEventId: null,
    };
    const saved = { ...createInitialSave(), day: 6, budget: 1760, journey };
    localStorage.setItem(SAVE_KEY, JSON.stringify(saved));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const before = localStorage.getItem(SAVE_KEY);

    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(compiled.querySelector('#field-scenes-title')).not.toBeNull();

    (compiled.querySelector('.journal-tab-world') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.mid-trip-lock-banner')?.textContent).toContain('Expedition in progress · Amazon Rainforest');
    expect((compiled.querySelector('#packing-preset-group') as HTMLFieldSetElement).disabled).toBe(true);
    (compiled.querySelector('#return-to-active-trip-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelector('.journey-page')).not.toBeNull();
    expect(localStorage.getItem(SAVE_KEY)).toBe(before);
  });

  it('charges a Long preset and packs food for four Highlands field days', async () => {
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#packing-preset-long') as HTMLInputElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#depart-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2400 - packingPresetPrice(highlands, 'long'),
      journey: { destinationId: 'scottish-highlands', food: 6, batteries: 2, gearIds: [] },
    });
    expect(compiled.querySelector('.journey-page')).not.toBeNull();
  });

  it('disables a slow approach without a headlamp when three field hours remain', async () => {
    const destination = DESTINATIONS.find((item) => item.id === 'scottish-highlands')!;
    const camp = {
      ...createOutboundJourney(destination, [], 3, 2, 123),
      stage: 'basecamp' as const,
      pendingEventId: null,
    };
    const fieldDay = createFieldDay(camp, 4, 731, destination.habitatTypes);
    const animal = normalizeGameAnimal({ ...animalRecords[2], dangerLevel: 'Harmless', handlingOk: false });
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, hoursRemaining: 3, pendingEncounter: animal } },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const approach = encounterCard(compiled, 'Approach slowly');
    const confirmButton = compiled.querySelector('.encounter-confirm-button') as HTMLButtonElement;

    expect(approach.disabled).toBe(true);
    expect(approach.querySelector('.choice-copy small')?.textContent).toBe('Not enough daylight remains');

    approach.click();
    fixture.detectChanges();
    expect(approach.getAttribute('aria-pressed')).not.toBe('true');
    expect(confirmButton.disabled).toBe(true);
    expect(compiled.querySelector('.field-outcome-card')).toBeNull();
    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null').journey.expedition.pendingEncounter.id).toBe(35);
  });

  it('starts a fresh institute game when the stored save is corrupt', async () => {
    localStorage.setItem(SAVE_KEY, '{not valid json');
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toEqual(createInitialSave());
    expect(compiled.querySelector('.hub-page')).not.toBeNull();
    expect(compiled.querySelector('.journey-page')).toBeNull();
    expect(compiled.textContent).toContain('EUR 2400');
  });

  it('clears a selected encounter choice when a new game starts', async () => {
    const animal = normalizeGameAnimal({ ...animalRecords[2], dangerLevel: 'Harmless', handlingOk: false });
    const fieldDay = activeHighlandsFieldDay();
    const pendingSave = {
      ...createInitialSave(),
      day: 4,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, pendingEncounter: animal } },
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(pendingSave));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const wait = encounterCard(compiled, 'Wait and observe');
    wait.click();
    fixture.detectChanges();
    expect(wait.getAttribute('aria-pressed')).toBe('true');
    expect((compiled.querySelector('.encounter-confirm-button') as HTMLButtonElement).disabled).toBe(false);

    const originalConfirm = window.confirm;
    window.confirm = () => true;
    try {
      (compiled.querySelector('#settings-button') as HTMLButtonElement).click();
      fixture.detectChanges();
      (compiled.querySelector('#settings-reset') as HTMLButtonElement).click();
    } finally {
      window.confirm = originalConfirm;
    }
    fixture.detectChanges();

    TestBed.inject(GameSaveService).update(() => pendingSave);
    fixture.detectChanges();
    openFieldNotes(compiled, fixture);

    expect(compiled.querySelector('.expedition-page')).not.toBeNull();
    expect(encounterCard(compiled, 'Wait and observe').getAttribute('aria-pressed')).not.toBe('true');
    expect((compiled.querySelector('.encounter-confirm-button') as HTMLButtonElement).disabled).toBe(true);
  });

  it('records a Field scenes observation during a trip without changing the save', async () => {
    const journey = {
      ...createOutboundJourney(DESTINATIONS[0], [], 1, 0, 123),
      pendingEventId: null,
    };
    const saved = { ...createInitialSave(), day: 6, budget: 1760, journey };
    localStorage.setItem(SAVE_KEY, JSON.stringify(saved));
    const records = [
      { id: 41, commonName: 'Harpy eagle', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 42, commonName: 'Poison dart frog', taxonomicClass: 'amphibian', habitatTypes: ['tropical rainforest'] },
      { id: 43, commonName: 'Jaguar', taxonomicClass: 'mammal', habitatTypes: ['tropical rainforest'] },
      { id: 44, commonName: 'Toucan', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 45, commonName: 'Leaf insect', taxonomicClass: 'invertebrate', habitatTypes: ['tropical rainforest'] },
    ];
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;

    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    (compiled.querySelector('.scene-silhouette') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toEqual(saved);
    expect(JSON.parse(localStorage.getItem(NOTEBOOK_KEY) ?? 'null').observations).toHaveLength(1);
    expect(['Harpy eagle', 'Poison dart frog', 'Jaguar', 'Toucan', 'Leaf insect'])
      .toContain(compiled.querySelector('.notebook-entry h2')?.textContent?.trim());
  });

  it('opens Field scenes at base camp and returns to camp without changing the save', async () => {
    const saved = { ...createInitialSave(), day: 4, journey: basecampJourney(2) };
    localStorage.setItem(SAVE_KEY, JSON.stringify(saved));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const before = localStorage.getItem(SAVE_KEY);

    expect(compiled.querySelector('.basecamp-page')).not.toBeNull();
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(compiled.querySelector('#field-scenes-title')?.textContent).toContain('Rainforest');
    expect(compiled.querySelector('.journal-date')?.textContent).toContain('Day 4 · Vienna');
    expect(localStorage.getItem(SAVE_KEY)).toBe(before);

    openFieldNotes(compiled, fixture);
    expect(compiled.querySelector('.basecamp-page')).not.toBeNull();
    expect(localStorage.getItem(SAVE_KEY)).toBe(before);

    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('.journal-tab-field') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.basecamp-page')).not.toBeNull();
    expect(localStorage.getItem(SAVE_KEY)).toBe(before);
  });

  it('closes an open paper when Field scenes is opened', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      papers: [{
        id: 'paper-1',
        day: 7,
        grant: 100,
        reputation: 2,
        acceptanceText: 'Accepted by the Journal of Field Zoology.',
        animals: [{ animalId: 33, level: 'studied', destinationId: 'amazon', methods: ['Wait and observe'], points: 6, firstDayMet: 5 }],
      }],
      fieldNotes: { '33': fieldNote(33, 'studied', 'studied') },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (compiled.querySelector('.recent-page-link') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('#paper-reader-title')?.textContent).toContain('Bonin petrel');

    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(compiled.querySelector('#paper-reader-title')).toBeNull();
    expect(compiled.querySelector('#field-scenes-title')?.textContent).toContain('Rainforest');
  });

  it('clears the selected observation when the scene changes or a new walk starts', async () => {
    const records = [
      { id: 41, commonName: 'Harpy eagle', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 42, commonName: 'Poison dart frog', taxonomicClass: 'amphibian', habitatTypes: ['tropical rainforest'] },
      { id: 43, commonName: 'Jaguar', taxonomicClass: 'mammal', habitatTypes: ['tropical rainforest'] },
      { id: 44, commonName: 'Toucan', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 45, commonName: 'Leaf insect', taxonomicClass: 'invertebrate', habitatTypes: ['tropical rainforest'] },
      { id: 51, commonName: 'Clownfish', taxonomicClass: 'fish', habitatTypes: ['coral reef'] },
      { id: 52, commonName: 'Reef shark', taxonomicClass: 'fish', habitatTypes: ['coral reef'] },
      { id: 53, commonName: 'Sea fan shrimp', taxonomicClass: 'invertebrate', habitatTypes: ['coral reef'] },
      { id: 54, commonName: 'Parrotfish', taxonomicClass: 'fish', habitatTypes: ['coral reef'] },
      { id: 55, commonName: 'Brain coral crab', taxonomicClass: 'invertebrate', habitatTypes: ['coral reef'] },
    ];
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    (compiled.querySelector('.scene-silhouette') as HTMLButtonElement).click();
    fixture.detectChanges();
    const rainforestName = compiled.querySelector('.notebook-entry h2')?.textContent?.trim();
    expect(['Harpy eagle', 'Poison dart frog', 'Jaguar', 'Toucan', 'Leaf insect']).toContain(rainforestName);

    (compiled.querySelector('#scene-tab-coral-reef') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(compiled.querySelector('.notebook-entry h2')).toBeNull();
    expect(compiled.querySelector('.field-notebook-page')?.textContent)
      .toContain('Look closely. When you observe a hidden animal, its real photograph and field notes will appear on this page.');
    expect(compiled.querySelector('.notebook-entry')?.textContent).not.toContain(rainforestName);

    (compiled.querySelector('.scene-silhouette') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(['Clownfish', 'Reef shark', 'Sea fan shrimp', 'Parrotfish', 'Brain coral crab'])
      .toContain(compiled.querySelector('.notebook-entry h2')?.textContent?.trim());

    (compiled.querySelector('#new-walk-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.notebook-entry h2')).toBeNull();
    expect(compiled.querySelector('.field-notebook-page')?.textContent)
      .toContain('Look closely. When you observe a hidden animal, its real photograph and field notes will appear on this page.');
  });

  it('keeps unmatched animals out of a Field scenes walk', async () => {
    const records = [
      { id: 41, commonName: 'Harpy eagle', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 42, commonName: 'Poison dart frog', taxonomicClass: 'amphibian', habitatTypes: ['tropical rainforest'] },
      { id: 43, commonName: 'Jaguar', taxonomicClass: 'mammal', habitatTypes: ['tropical rainforest'] },
      { id: 44, commonName: 'Toucan', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 45, commonName: 'Leaf insect', taxonomicClass: 'invertebrate', habitatTypes: ['tropical rainforest'] },
      { id: 46, commonName: 'Anaconda', taxonomicClass: 'reptile', habitatTypes: ['tropical rainforest'] },
      { id: 47, commonName: 'Chamois', taxonomicClass: 'mammal', habitatTypes: ['mountains'] },
    ];
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const buttons = Array.from(compiled.querySelectorAll('.scene-silhouette')) as HTMLButtonElement[];
    expect(buttons).toHaveLength(6);
    const observedNames: string[] = [];
    for (const button of buttons) {
      button.click();
      fixture.detectChanges();
      observedNames.push(compiled.querySelector('.notebook-entry h2')?.textContent?.trim() ?? '');
    }

    expect(observedNames.sort()).toEqual(['Anaconda', 'Harpy eagle', 'Jaguar', 'Leaf insect', 'Poison dart frog', 'Toucan']);
    expect(observedNames).not.toContain('Chamois');
  });

  it('opens Field scenes from a corrupt notebook and still draws hidden animals', async () => {
    localStorage.setItem(NOTEBOOK_KEY, '{not json');
    const records = [
      { id: 41, commonName: 'Harpy eagle', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 42, commonName: 'Poison dart frog', taxonomicClass: 'amphibian', habitatTypes: ['tropical rainforest'] },
      { id: 43, commonName: 'Jaguar', taxonomicClass: 'mammal', habitatTypes: ['tropical rainforest'] },
      { id: 44, commonName: 'Toucan', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 45, commonName: 'Leaf insect', taxonomicClass: 'invertebrate', habitatTypes: ['tropical rainforest'] },
    ];
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(compiled.querySelector('#field-scenes-title')?.textContent).toContain('Rainforest');
    expect(compiled.querySelectorAll('.scene-silhouette').length).toBeGreaterThanOrEqual(5);
    expect(compiled.querySelector('.notebook-card')).toBeNull();
  });

  it('charges the Reef permit on a Light departure', async () => {
    const reef = DESTINATIONS.find((destination) => destination.id === 'great-barrier-reef')!;
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    revealExpeditionCard(compiled, fixture, 'great-barrier-reef');
    (compiled.querySelector('#expedition-card-great-barrier-reef') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#packing-preset-light') as HTMLInputElement).click();
    fixture.detectChanges();
    expect((compiled.querySelector('#depart-button') as HTMLButtonElement).disabled).toBe(false);
    (compiled.querySelector('#depart-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2400 - packingPresetPrice(reef, 'light'),
      journey: { destinationId: 'great-barrier-reef', food: 4, batteries: 2, gearIds: [] },
    });
    expect(compiled.querySelector('.journey-page')).not.toBeNull();
  });

  it('opens Field scenes during a pending journey event and returns to the unresolved choice', async () => {
    const journey = {
      ...createOutboundJourney(DESTINATIONS[0], [], 1, 0, 123),
      pendingEventId: 'flight-delay',
    };
    const saved = { ...createInitialSave(), day: 6, budget: 1760, journey };
    localStorage.setItem(SAVE_KEY, JSON.stringify(saved));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const before = localStorage.getItem(SAVE_KEY);

    expect(compiled.querySelector('.journey-event-card')).not.toBeNull();
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(compiled.querySelector('#field-scenes-title')?.textContent).toContain('Rainforest');
    expect(compiled.querySelector('.journal-date')?.textContent).toContain('Day 6 · Vienna');
    expect(localStorage.getItem(SAVE_KEY)).toBe(before);

    openFieldNotes(compiled, fixture);
    expect(compiled.querySelector('.journey-page')).not.toBeNull();
    expect(compiled.querySelector('.journey-event-card')).not.toBeNull();
    expect(compiled.querySelector('#journey-continue-button')).toBeNull();
    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null').journey.pendingEventId).toBe('flight-delay');
    expect(localStorage.getItem(SAVE_KEY)).toBe(before);
  });

  it('records a Field scenes observation during an active field day without changing the pending encounter', async () => {
    const animal = normalizeGameAnimal({ ...animalRecords[2], dangerLevel: 'Harmless', handlingOk: false });
    const fieldDay = activeHighlandsFieldDay();
    const saved = {
      ...createInitialSave(),
      day: 4,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, pendingEncounter: animal } },
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(saved));
    const records = [
      { id: 41, commonName: 'Harpy eagle', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 42, commonName: 'Poison dart frog', taxonomicClass: 'amphibian', habitatTypes: ['tropical rainforest'] },
      { id: 43, commonName: 'Jaguar', taxonomicClass: 'mammal', habitatTypes: ['tropical rainforest'] },
      { id: 44, commonName: 'Toucan', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 45, commonName: 'Leaf insect', taxonomicClass: 'invertebrate', habitatTypes: ['tropical rainforest'] },
    ];
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;
    const before = localStorage.getItem(SAVE_KEY);

    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    (compiled.querySelector('.scene-silhouette') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(localStorage.getItem(SAVE_KEY)).toBe(before);
    expect(JSON.parse(localStorage.getItem(NOTEBOOK_KEY) ?? 'null').observations).toHaveLength(1);
    expect(['Harpy eagle', 'Poison dart frog', 'Jaguar', 'Toucan', 'Leaf insect'])
      .toContain(compiled.querySelector('.notebook-entry h2')?.textContent?.trim());

    (compiled.querySelector('.journal-tab-field') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.expedition-page')).not.toBeNull();
    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null').journey.expedition.pendingEncounter.id).toBe(35);
    expect(localStorage.getItem(SAVE_KEY)).toBe(before);
  });

  it('opens Field scenes during pending weather and returns to the unresolved weather choice', async () => {
    const fieldDay = activeHighlandsFieldDay();
    const saved = {
      ...createInitialSave(),
      day: 4,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, pendingWeather: 'rain' } },
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(saved));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const before = localStorage.getItem(SAVE_KEY);

    expect(compiled.querySelector('.weather-card')).not.toBeNull();
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(compiled.querySelector('#field-scenes-title')?.textContent).toContain('Rainforest');
    expect(compiled.querySelector('.journal-date')?.textContent).toContain('Day 4 · Vienna');
    expect(localStorage.getItem(SAVE_KEY)).toBe(before);

    (compiled.querySelector('.journal-tab-field') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.weather-card')).not.toBeNull();
    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null').journey.expedition.pendingWeather).toBe('rain');
    expect(localStorage.getItem(SAVE_KEY)).toBe(before);
  });

  it('returns to the institute from Field scenes after a confirmed reset and keeps notebook observations', async () => {
    localStorage.setItem(NOTEBOOK_KEY, JSON.stringify({
      schemaVersion: 1,
      observations: [{ animalId: 41, scene: 'rainforest', observedAt: '2026-12-24T12:00:00.000Z' }],
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(compiled.querySelector('#field-scenes-title')).not.toBeNull();

    const originalConfirm = window.confirm;
    window.confirm = () => true;
    try {
      (compiled.querySelector('#settings-button') as HTMLButtonElement).click();
      fixture.detectChanges();
      (compiled.querySelector('#settings-reset') as HTMLButtonElement).click();
    } finally {
      window.confirm = originalConfirm;
    }
    fixture.detectChanges();

    expect(compiled.querySelector('.hub-page')).not.toBeNull();
    expect(compiled.querySelector('#field-scenes-title')).toBeNull();
    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({ budget: 2400, day: 1, journey: null });
    expect(JSON.parse(localStorage.getItem(NOTEBOOK_KEY) ?? 'null')).toEqual({
      schemaVersion: 1,
      observations: [{ animalId: 41, scene: 'rainforest', observedAt: '2026-12-24T12:00:00.000Z' }],
    });
  });

  it('draws no rainforest silhouettes when no loaded animal matches that scene', async () => {
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(compiled.querySelector('#field-scenes-title')?.textContent).toContain('Rainforest');
    expect(compiled.querySelectorAll('.scene-silhouette')).toHaveLength(0);
    expect(compiled.querySelector('.notebook-entry h2')).toBeNull();
  });

  it('shows the remaining notebook observation on the second notebook page', async () => {
    localStorage.setItem(NOTEBOOK_KEY, JSON.stringify({
      schemaVersion: 1,
      observations: [
        { animalId: 41, scene: 'rainforest', observedAt: '2026-12-24T12:00:00.000Z' },
        { animalId: 42, scene: 'rainforest', observedAt: '2026-12-24T12:05:00.000Z' },
        { animalId: 43, scene: 'rainforest', observedAt: '2026-12-24T12:10:00.000Z' },
      ],
    }));
    const records = [
      { id: 41, commonName: 'Harpy eagle', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 42, commonName: 'Poison dart frog', taxonomicClass: 'amphibian', habitatTypes: ['tropical rainforest'] },
      { id: 43, commonName: 'Jaguar', taxonomicClass: 'mammal', habitatTypes: ['tropical rainforest'] },
      { id: 44, commonName: 'Toucan', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 45, commonName: 'Leaf insect', taxonomicClass: 'invertebrate', habitatTypes: ['tropical rainforest'] },
    ];
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    (compiled.querySelector('.notebook-toggle-button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(Array.from(compiled.querySelectorAll('.notebook-card-name'), (card) => card.textContent?.trim()))
      .toEqual(['Harpy eagle', 'Poison dart frog']);
    (compiled.querySelector('[aria-label="Next page"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(Array.from(compiled.querySelectorAll('.notebook-card-name'), (card) => card.textContent?.trim()))
      .toEqual(['Jaguar']);
  });

  it('restores field energy after a rest stop and records the rest outcome', async () => {
    const journey = trailNodeJourney('rest', 'Rest point');
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 4, journey }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    clickElement(compiled.querySelector('[data-node-id="node-1"]') as Element);
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(saved.journey.expedition.energy).toBe(81);
    expect(saved.journey.expedition.hoursRemaining).toBe(11);
    expect(compiled.querySelector('.field-outcome-card')?.textContent)
      .toContain('A short rest restores your energy before the next stretch of trail.');
  });

  it('sets the quiet-spot bonus after a quiet stop and records the quiet outcome', async () => {
    const journey = trailNodeJourney('quiet-spot', 'Quiet hollow');
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 4, journey }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    clickElement(compiled.querySelector('[data-node-id="node-1"]') as Element);
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(saved.journey.expedition.quietSpotBonus).toBe(true);
    expect(saved.journey.expedition.energy).toBe(46);
    expect(compiled.querySelector('.field-outcome-card')?.textContent)
      .toContain('You pause quietly; the next encounter may reveal a shy or rarely seen animal.');
  });

  it('shows the observed animal photograph, facts, profile, and fun fact', async () => {
    const records = [{
      id: 41,
      commonName: 'Harpy eagle',
      scientificName: 'Harpia harpyja',
      taxonomicClass: 'bird',
      habitat: 'Rainforest canopy',
      habitatTypes: ['tropical rainforest'],
      iucnStatus: 'vulnerable',
      thumbnailUrl: 'https://example.test/harpy.jpg',
      family: 'Accipitridae',
      profile: 'A canopy hunter. Fun fact: It nests in tall emergent trees.',
      lengthMmMax: 1000,
      activityPattern: 'Diurnal',
    }];
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(compiled.querySelectorAll('.scene-silhouette')).toHaveLength(1);
    (compiled.querySelector('.scene-silhouette') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelector('.notebook-entry h2')?.textContent?.trim()).toBe('Harpy eagle');
    expect(compiled.querySelector('.scientific-name')?.textContent?.trim()).toBe('Harpia harpyja');
    expect(compiled.querySelector('.notebook-entry img')?.getAttribute('src')).toBe('https://example.test/harpy.jpg');
    expect(compiled.querySelector('.notebook-stamps .ink-stamp strong')?.textContent?.trim()).toBe('Vulnerable');
    expect(compiled.querySelector('.notebook-stamps .ink-stamp span')?.textContent?.trim()).toBe('IUCN');
    expect(compiled.querySelector('.kind-line')?.textContent?.replace(/\s+/g, ' ').trim()).toBe('Bird · Accipitridae');
    expect(Array.from(compiled.querySelectorAll('.notebook-facts dt'), (item) => item.textContent?.trim()))
      .toEqual(['Habitat', 'Habitat types', 'Length', 'Activity']);
    expect(compiled.querySelector('.notebook-profile')?.textContent?.trim()).toBe('A canopy hunter.');
    expect(compiled.querySelector('.notebook-entry .handwritten-note')?.textContent)
      .toContain('Fun fact: It nests in tall emergent trees.');
  });

  it('returns Field notes from Field scenes to the Vienna paper workspace', async () => {
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(compiled.querySelector('#field-scenes-title')).not.toBeNull();

    openFieldNotes(compiled, fixture);
    expect(compiled.querySelector('#paper-section-title')?.textContent).toBe('Write a paper');
    expect(compiled.querySelector('#field-scenes-title')).toBeNull();
    expect(compiled.querySelector('.journal-tab-notes')?.getAttribute('aria-current')).toBe('page');
  });

  it('restores observed Field scenes silhouettes from a stored notebook', async () => {
    localStorage.setItem(NOTEBOOK_KEY, JSON.stringify({
      schemaVersion: 1,
      observations: [
        { animalId: 41, scene: 'rainforest', observedAt: '2026-12-24T12:00:00.000Z' },
        { animalId: 42, scene: 'rainforest', observedAt: '2026-12-24T12:05:00.000Z' },
        { animalId: 43, scene: 'rainforest', observedAt: '2026-12-24T12:10:00.000Z' },
        { animalId: 44, scene: 'rainforest', observedAt: '2026-12-24T12:15:00.000Z' },
        { animalId: 45, scene: 'rainforest', observedAt: '2026-12-24T12:20:00.000Z' },
      ],
    }));
    const records = [
      { id: 41, commonName: 'Harpy eagle', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 42, commonName: 'Poison dart frog', taxonomicClass: 'amphibian', habitatTypes: ['tropical rainforest'] },
      { id: 43, commonName: 'Jaguar', taxonomicClass: 'mammal', habitatTypes: ['tropical rainforest'] },
      { id: 44, commonName: 'Toucan', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 45, commonName: 'Leaf insect', taxonomicClass: 'invertebrate', habitatTypes: ['tropical rainforest'] },
    ];
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const buttons = Array.from(compiled.querySelectorAll('.scene-silhouette')) as HTMLButtonElement[];
    expect(buttons).toHaveLength(5);
    expect(buttons.every((button) => button.classList.contains('is-observed'))).toBe(true);
    expect(buttons.every((button) => /^Observed animal in the /.test(button.getAttribute('aria-label') ?? ''))).toBe(true);
  });

  it('records a Field scenes observation during the return journey without changing the save', async () => {
    const journey = returningHome();
    const saved = { ...createInitialSave(), day: 4, budget: 2000, journey };
    localStorage.setItem(SAVE_KEY, JSON.stringify(saved));
    const records = [
      { id: 41, commonName: 'Harpy eagle', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 42, commonName: 'Poison dart frog', taxonomicClass: 'amphibian', habitatTypes: ['tropical rainforest'] },
      { id: 43, commonName: 'Jaguar', taxonomicClass: 'mammal', habitatTypes: ['tropical rainforest'] },
      { id: 44, commonName: 'Toucan', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 45, commonName: 'Leaf insect', taxonomicClass: 'invertebrate', habitatTypes: ['tropical rainforest'] },
    ];
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;

    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    (compiled.querySelector('.scene-silhouette') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toEqual(saved);
    expect(JSON.parse(localStorage.getItem(NOTEBOOK_KEY) ?? 'null').observations).toHaveLength(1);
    expect(['Harpy eagle', 'Poison dart frog', 'Jaguar', 'Toucan', 'Leaf insect'])
      .toContain(compiled.querySelector('.notebook-entry h2')?.textContent?.trim());
  });

  it('opens Field scenes during a pending return-journey event and returns to the unresolved choice', async () => {
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    const camp = {
      ...createOutboundJourney(highlands, [], 2, 1, 123),
      stage: 'basecamp' as const,
      pendingEventId: null,
    };
    const journey = createReturnJourney(camp, highlands);
    const saved = { ...createInitialSave(), day: 4, budget: 2000, journey };
    localStorage.setItem(SAVE_KEY, JSON.stringify(saved));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const before = localStorage.getItem(SAVE_KEY);

    expect(compiled.querySelector('.journey-event-card')).not.toBeNull();
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(compiled.querySelector('#field-scenes-title')?.textContent).toContain('Rainforest');
    expect(compiled.querySelector('.journal-date')?.textContent).toContain('Day 4 · Vienna');
    expect(localStorage.getItem(SAVE_KEY)).toBe(before);

    openFieldNotes(compiled, fixture);
    expect(compiled.querySelector('.journey-page')).not.toBeNull();
    expect(compiled.querySelector('.journey-event-card')).not.toBeNull();
    expect(compiled.querySelector('#journey-continue-button')).toBeNull();
    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null').journey.pendingEventId).toBe(journey.pendingEventId);
    expect(localStorage.getItem(SAVE_KEY)).toBe(before);
  });

  it('draws no Field scenes silhouettes and no warning when the animal list is empty', async () => {
    const fixture = await initializeApp([]);
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(compiled.querySelector('#field-scenes-title')?.textContent).toContain('Rainforest');
    expect(compiled.querySelectorAll('.scene-silhouette')).toHaveLength(0);
    expect(compiled.querySelector('.api-status.warning')).toBeNull();
    expect(compiled.textContent).not.toContain('Syncing the animal database');
  });

  it('returns from the notebook view to observation when a new walk starts', async () => {
    const records = [
      { id: 41, commonName: 'Harpy eagle', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 42, commonName: 'Poison dart frog', taxonomicClass: 'amphibian', habitatTypes: ['tropical rainforest'] },
      { id: 43, commonName: 'Jaguar', taxonomicClass: 'mammal', habitatTypes: ['tropical rainforest'] },
      { id: 44, commonName: 'Toucan', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 45, commonName: 'Leaf insect', taxonomicClass: 'invertebrate', habitatTypes: ['tropical rainforest'] },
    ];
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    (compiled.querySelector('.scene-silhouette') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('.notebook-toggle-button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.field-notebook-page h2')?.textContent).toContain('Rainforest');

    (compiled.querySelector('#new-walk-button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.notebook-entry h2')).toBeNull();
    expect(compiled.querySelector('.field-notebook-page')?.textContent)
      .toContain('Look closely. When you observe a hidden animal, its real photograph and field notes will appear on this page.');
  });

  it('keeps the selected observation when the current scene tab is chosen again', async () => {
    const records = [{
      id: 41,
      commonName: 'Harpy eagle',
      taxonomicClass: 'bird',
      habitatTypes: ['tropical rainforest'],
    }];
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    (compiled.querySelector('.scene-silhouette') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.notebook-entry h2')?.textContent?.trim()).toBe('Harpy eagle');

    (compiled.querySelector('#scene-tab-rainforest') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.notebook-entry h2')?.textContent?.trim()).toBe('Harpy eagle');
  });

  it('shows a family name when an observed animal has no taxonomic class', async () => {
    const records = [{
      id: 41,
      commonName: 'Mystery bird',
      family: 'Accipitridae',
      habitatTypes: ['tropical rainforest'],
    }];
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    (compiled.querySelector('.scene-silhouette') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelector('.notebook-entry h2')?.textContent?.trim()).toBe('Mystery bird');
    expect(compiled.querySelector('.kind-line')?.textContent?.trim()).toBe('Accipitridae');
  });

  it('pages the notebook back to the first page of earlier observations', async () => {
    localStorage.setItem(NOTEBOOK_KEY, JSON.stringify({
      schemaVersion: 1,
      observations: [
        { animalId: 41, scene: 'rainforest', observedAt: '2026-12-24T12:00:00.000Z' },
        { animalId: 42, scene: 'rainforest', observedAt: '2026-12-24T12:05:00.000Z' },
        { animalId: 43, scene: 'rainforest', observedAt: '2026-12-24T12:10:00.000Z' },
      ],
    }));
    const records = [
      { id: 41, commonName: 'Harpy eagle', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 42, commonName: 'Poison dart frog', taxonomicClass: 'amphibian', habitatTypes: ['tropical rainforest'] },
      { id: 43, commonName: 'Jaguar', taxonomicClass: 'mammal', habitatTypes: ['tropical rainforest'] },
      { id: 44, commonName: 'Toucan', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 45, commonName: 'Leaf insect', taxonomicClass: 'invertebrate', habitatTypes: ['tropical rainforest'] },
    ];
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    (compiled.querySelector('.notebook-toggle-button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('[aria-label="Next page"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(Array.from(compiled.querySelectorAll('.notebook-card-name'), (card) => card.textContent?.trim()))
      .toEqual(['Jaguar']);

    (compiled.querySelector('[aria-label="Previous page"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(Array.from(compiled.querySelectorAll('.notebook-card-name'), (card) => card.textContent?.trim()))
      .toEqual(['Harpy eagle', 'Poison dart frog']);
  });

  it('spends full mishap energy and shows the sting outcome when no first-aid kit is packed', async () => {
    const journey = forcedTrailJourney('mishap', 'Rough ground', { randomState: mishapRandomState('sting') });
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 4, journey }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    clickElement(compiled.querySelector('[data-node-id="node-1"]') as Element);
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(saved.journey.expedition.energy).toBe(78);
    expect(saved.journey.expedition.hoursRemaining).toBe(11);
    expect(compiled.querySelector('.field-outcome-card')?.textContent)
      .toContain('A small sting interrupts your notes and slows the rest of the walk.');
  });

  it('halves mishap energy loss and names the first-aid sting when a kit is packed', async () => {
    const journey = forcedTrailJourney('mishap', 'Rough ground', {
      gearIds: ['headlamp', 'first-aid-kit'],
      randomState: mishapRandomState('sting'),
    });
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 4, journey }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    clickElement(compiled.querySelector('[data-node-id="node-1"]') as Element);
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(saved.journey.gearIds).toContain('first-aid-kit');
    expect(saved.journey.expedition.energy).toBe(87);
    expect(compiled.querySelector('.field-outcome-card')?.textContent)
      .toContain('A small sting interrupts your notes, but your first-aid kit softens the setback.');
  });

  it('opens a weather choice after a weather trail node and locks further route selection', async () => {
    const journey = forcedTrailJourney('weather', 'Changing sky');
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 4, journey }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    clickElement(compiled.querySelector('[data-node-id="node-1"]') as Element);
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(['rain', 'heat', 'wind']).toContain(saved.journey.expedition.pendingWeather);
    expect(saved.journey.expedition.hoursRemaining).toBe(11);
    expect(compiled.querySelector('.weather-card')?.textContent).toContain('along the trail');
    expect(compiled.querySelector('.trail-map-node[role="button"]')).toBeNull();
  });

  it('ends the field day after returning to camp and restores overnight energy', async () => {
    const journey = campReturnJourney(20);
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 4, journey }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    clickElement(compiled.querySelector('[data-node-id="back-to-camp"]') as Element);
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(saved.day).toBe(5);
    expect(saved.journey.expedition.status).toBe('summary');
    expect(saved.journey.energy).toBe(76);
    expect(compiled.querySelector('.field-summary-page')).not.toBeNull();
  });

  it('records a Field scenes observation during pending weather without changing the save', async () => {
    const fieldDay = activeHighlandsFieldDay();
    const saved = {
      ...createInitialSave(),
      day: 4,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, pendingWeather: 'rain' } },
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(saved));
    const records = [
      { id: 41, commonName: 'Harpy eagle', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 42, commonName: 'Poison dart frog', taxonomicClass: 'amphibian', habitatTypes: ['tropical rainforest'] },
      { id: 43, commonName: 'Jaguar', taxonomicClass: 'mammal', habitatTypes: ['tropical rainforest'] },
      { id: 44, commonName: 'Toucan', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 45, commonName: 'Leaf insect', taxonomicClass: 'invertebrate', habitatTypes: ['tropical rainforest'] },
    ];
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;
    const before = localStorage.getItem(SAVE_KEY);

    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    (compiled.querySelector('.scene-silhouette') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(localStorage.getItem(SAVE_KEY)).toBe(before);
    expect(JSON.parse(localStorage.getItem(NOTEBOOK_KEY) ?? 'null').observations).toHaveLength(1);

    (compiled.querySelector('.journal-tab-field') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.weather-card')).not.toBeNull();
    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null').journey.expedition.pendingWeather).toBe('rain');
    expect(localStorage.getItem(SAVE_KEY)).toBe(before);
  });

  it('records a Field scenes observation during a pending journey event without changing the save', async () => {
    const journey = {
      ...createOutboundJourney(DESTINATIONS[0], [], 1, 0, 123),
      pendingEventId: 'flight-delay',
    };
    const saved = { ...createInitialSave(), day: 6, budget: 1760, journey };
    localStorage.setItem(SAVE_KEY, JSON.stringify(saved));
    const records = [
      { id: 41, commonName: 'Harpy eagle', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 42, commonName: 'Poison dart frog', taxonomicClass: 'amphibian', habitatTypes: ['tropical rainforest'] },
      { id: 43, commonName: 'Jaguar', taxonomicClass: 'mammal', habitatTypes: ['tropical rainforest'] },
      { id: 44, commonName: 'Toucan', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 45, commonName: 'Leaf insect', taxonomicClass: 'invertebrate', habitatTypes: ['tropical rainforest'] },
    ];
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;

    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    (compiled.querySelector('.scene-silhouette') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toEqual(saved);
    expect(JSON.parse(localStorage.getItem(NOTEBOOK_KEY) ?? 'null').observations).toHaveLength(1);

    openFieldNotes(compiled, fixture);
    expect(compiled.querySelector('.journey-event-card')).not.toBeNull();
    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null').journey.pendingEventId).toBe('flight-delay');
  });

  it('draws rainforest fallback animals when fewer than six primary matches exist', async () => {
    const records = [
      { id: 41, commonName: 'Harpy eagle', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 42, commonName: 'Poison dart frog', taxonomicClass: 'amphibian', habitatTypes: ['tropical rainforest'] },
      { id: 43, commonName: 'Jaguar', taxonomicClass: 'mammal', habitatTypes: ['tropical rainforest'] },
      { id: 44, commonName: 'Toucan', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 45, commonName: 'Leaf insect', taxonomicClass: 'invertebrate', habitatTypes: ['tropical rainforest'] },
      { id: 48, commonName: 'Capybara', taxonomicClass: 'mammal', habitatTypes: ['forest'] },
    ];
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const buttons = Array.from(compiled.querySelectorAll('.scene-silhouette')) as HTMLButtonElement[];
    expect(buttons).toHaveLength(6);
    const observedNames: string[] = [];
    for (const button of buttons) {
      button.click();
      fixture.detectChanges();
      observedNames.push(compiled.querySelector('.notebook-entry h2')?.textContent?.trim() ?? '');
    }
    expect(observedNames.sort()).toEqual(['Capybara', 'Harpy eagle', 'Jaguar', 'Leaf insect', 'Poison dart frog', 'Toucan']);
  });

  it('keeps ocean-only animals out of a coral-reef Field scenes walk', async () => {
    const records = [
      { id: 51, commonName: 'Clownfish', taxonomicClass: 'fish', habitatTypes: ['coral reef'] },
      { id: 52, commonName: 'Reef shark', taxonomicClass: 'fish', habitatTypes: ['coral reef'] },
      { id: 53, commonName: 'Sea fan shrimp', taxonomicClass: 'invertebrate', habitatTypes: ['coral reef'] },
      { id: 54, commonName: 'Parrotfish', taxonomicClass: 'fish', habitatTypes: ['coral reef'] },
      { id: 55, commonName: 'Brain coral crab', taxonomicClass: 'invertebrate', habitatTypes: ['coral reef'] },
      { id: 34, commonName: 'Blue whale', taxonomicClass: 'mammal', habitatTypes: ['ocean', 'deep sea'] },
    ];
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    (compiled.querySelector('#scene-tab-coral-reef') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const buttons = Array.from(compiled.querySelectorAll('.scene-silhouette')) as HTMLButtonElement[];
    expect(buttons).toHaveLength(5);
    const observedNames: string[] = [];
    for (const button of buttons) {
      button.click();
      fixture.detectChanges();
      observedNames.push(compiled.querySelector('.notebook-entry h2')?.textContent?.trim() ?? '');
    }
    expect(observedNames.sort()).toEqual(['Brain coral crab', 'Clownfish', 'Parrotfish', 'Reef shark', 'Sea fan shrimp']);
    expect(observedNames).not.toContain('Blue whale');
  });

  it('still shows a Field scenes observation when notebook storage cannot be written', async () => {
    const records = [
      { id: 41, commonName: 'Harpy eagle', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 42, commonName: 'Poison dart frog', taxonomicClass: 'amphibian', habitatTypes: ['tropical rainforest'] },
      { id: 43, commonName: 'Jaguar', taxonomicClass: 'mammal', habitatTypes: ['tropical rainforest'] },
      { id: 44, commonName: 'Toucan', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 45, commonName: 'Leaf insect', taxonomicClass: 'invertebrate', habitatTypes: ['tropical rainforest'] },
    ];
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const originalSetItem = localStorage.setItem.bind(localStorage);
    localStorage.setItem = (key: string, value: string) => {
      if (key === NOTEBOOK_KEY) throw new Error('quota');
      originalSetItem(key, value);
    };
    try {
      (compiled.querySelector('.scene-silhouette') as HTMLButtonElement).click();
      fixture.detectChanges();
      expect(compiled.querySelector('.scene-silhouette.is-observed')).not.toBeNull();
      expect(['Harpy eagle', 'Poison dart frog', 'Jaguar', 'Toucan', 'Leaf insect'])
        .toContain(compiled.querySelector('.notebook-entry h2')?.textContent?.trim());
    } finally {
      localStorage.setItem = originalSetItem;
    }
  });

  it('opens a pending encounter after an encounter trail node and locks further route selection', async () => {
    const journey = trailNodeJourney('encounter', 'Animal nearby', 100);
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 4, journey }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const records = [
      ...animalRecords,
      { id: 71, commonName: 'Red deer', taxonomicClass: 'mammal', habitatTypes: ['forest'], rangeAreas: ['europe'], activityPattern: 'Diurnal' },
    ];
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;

    clickElement(compiled.querySelector('[data-node-id="node-1"]') as Element);
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect([35, 71]).toContain(saved.journey.expedition.pendingEncounter.id);
    expect(saved.journey.expedition.hoursRemaining).toBe(11);
    expect(saved.journey.expedition.energy).toBe(96);
    expect(compiled.querySelector('.encounter-card')).not.toBeNull();
    expect(['Chamois', 'Red deer']).toContain(compiled.querySelector('.encounter-card h2')?.textContent?.trim());
    expect(compiled.querySelector('.trail-map-node[role="button"]')).toBeNull();
  });

  it('turns a thin encounter pool into a named field sign on the trail', async () => {
    const journey = trailNodeJourney('encounter', 'Animal nearby', 100);
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 4, journey }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    clickElement(compiled.querySelector('[data-node-id="node-1"]') as Element);
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(saved.journey.expedition.pendingEncounter).toBeNull();
    expect(saved.fieldNotes['35']).toMatchObject({ points: 1, level: 'sighted', methods: ['field sign'] });
    expect(compiled.querySelector('.research-hint')?.textContent).toBe('Chamois: now Sighted.');
    expect(compiled.querySelector('.field-outcome-card')?.textContent)
      .toContain('The Chamois sign is recent, though the maker is nowhere in sight.');
  });

  it('uses the quiet fallback when an encounter node has no matching animal records', async () => {
    const journey = trailNodeJourney('encounter', 'Animal nearby', 100);
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 4, journey }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp(animalRecords.filter((animal) => animal.id !== 35));
    const compiled = fixture.nativeElement as HTMLElement;

    clickElement(compiled.querySelector('[data-node-id="node-1"]') as Element);
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(saved.journey.expedition.pendingEncounter).toBeNull();
    expect(saved.journey.expedition.quietSpotBonus).toBe(true);
    expect(saved.fieldNotes).toEqual({});
    expect(compiled.querySelector('.field-outcome-card')?.textContent)
      .toContain('No matching animal records are available here; you find a quiet place to wait.');
  });

  it('uses the quiet fallback when a field-sign node has no matching animal records', async () => {
    const journey = trailNodeJourney('field-sign', 'Fresh tracks', 100);
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 4, journey }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp(animalRecords.filter((animal) => animal.id !== 35));
    const compiled = fixture.nativeElement as HTMLElement;

    clickElement(compiled.querySelector('[data-node-id="node-1"]') as Element);
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(saved.fieldNotes).toEqual({});
    expect(saved.journey.expedition.animalsMet).toEqual([]);
    expect(compiled.querySelector('.research-hint')).toBeNull();
    expect(compiled.querySelector('.field-outcome-card')?.textContent)
      .toContain('No matching animal records are available here; you find a quiet place to wait.');
  });

  it('applies a heat weather choice from the field-day screen', async () => {
    const fieldDay = activeHighlandsFieldDay();
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, pendingWeather: 'heat', energy: 100 } },
    }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('.weather-card h2')?.textContent).toContain('Heat along the trail');
    expect(Array.from(compiled.querySelectorAll('.weather-card button'), (button) => button.textContent?.trim()))
      .toEqual(['Rest in the shade', 'Keep a steady pace']);

    (Array.from(compiled.querySelectorAll('.weather-card button'))
      .find((button) => button.textContent?.includes('Keep a steady pace')) as HTMLButtonElement).click();
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(saved.journey.expedition.pendingWeather).toBeNull();
    expect(saved.journey.expedition.energy).toBe(91);
    expect(saved.journey.expedition.hoursRemaining).toBe(fieldDay.expedition!.hoursRemaining);
    expect(compiled.querySelector('.field-outcome-card')?.textContent)
      .toContain('You move steadily through the warmth.');
  });

  it('applies a wind weather choice from the field-day screen', async () => {
    const fieldDay = activeHighlandsFieldDay();
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, pendingWeather: 'wind', energy: 100 } },
    }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('.weather-card h2')?.textContent).toContain('Wind along the trail');
    expect(Array.from(compiled.querySelectorAll('.weather-card button'), (button) => button.textContent?.trim()))
      .toEqual(['Wait for calmer gusts', 'Take the sheltered route']);

    (Array.from(compiled.querySelectorAll('.weather-card button'))
      .find((button) => button.textContent?.includes('Take the sheltered route')) as HTMLButtonElement).click();
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(saved.journey.expedition.pendingWeather).toBeNull();
    expect(saved.journey.expedition.energy).toBe(94);
    expect(compiled.querySelector('.field-outcome-card')?.textContent)
      .toContain('The sheltered path keeps your footing steady.');
  });

  it('halves rain press-on energy loss when rain gear is packed', async () => {
    const destination = DESTINATIONS.find((item) => item.id === 'scottish-highlands')!;
    const camp = {
      ...createOutboundJourney(destination, ['headlamp', 'rain-gear'], 3, 2, 123),
      stage: 'basecamp' as const,
      pendingEventId: null,
    };
    const fieldDay = createFieldDay(camp, 4, 731, destination.habitatTypes);
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, pendingWeather: 'rain', energy: 100 } },
    }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (Array.from(compiled.querySelectorAll('.weather-card button'))
      .find((button) => button.textContent?.includes('Continue through the rain')) as HTMLButtonElement).click();
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(saved.journey.gearIds).toContain('rain-gear');
    expect(saved.journey.expedition.pendingWeather).toBeNull();
    expect(saved.journey.expedition.energy).toBe(95);
    expect(compiled.querySelector('.field-outcome-card')?.textContent)
      .toContain('The rain slows your steps, but your notes stay safe.');
  });

  it('records a Field scenes observation during a day summary without changing the save', async () => {
    const fieldDay = activeHighlandsFieldDay();
    const saved = {
      ...createInitialSave(),
      day: 5,
      journey: {
        ...fieldDay,
        expedition: {
          ...fieldDay.expedition!,
          status: 'summary' as const,
          summary: {
            dayStarted: 4,
            animalsMet: [],
            choicesMade: [],
            researchPointsGained: 0,
            resourcesUsed: { food: 1, energy: 0, batteries: 0 },
            lastOutcome: null,
            returnMessage: 'You return to camp with the day’s observations ready to record.',
          },
        },
      },
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify(saved));
    const records = [
      { id: 41, commonName: 'Harpy eagle', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 42, commonName: 'Poison dart frog', taxonomicClass: 'amphibian', habitatTypes: ['tropical rainforest'] },
      { id: 43, commonName: 'Jaguar', taxonomicClass: 'mammal', habitatTypes: ['tropical rainforest'] },
      { id: 44, commonName: 'Toucan', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 45, commonName: 'Leaf insect', taxonomicClass: 'invertebrate', habitatTypes: ['tropical rainforest'] },
    ];
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;
    const before = localStorage.getItem(SAVE_KEY);

    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    (compiled.querySelector('.scene-silhouette') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(localStorage.getItem(SAVE_KEY)).toBe(before);
    expect(JSON.parse(localStorage.getItem(NOTEBOOK_KEY) ?? 'null').observations).toHaveLength(1);
    expect(['Harpy eagle', 'Poison dart frog', 'Jaguar', 'Toucan', 'Leaf insect'])
      .toContain(compiled.querySelector('.notebook-entry h2')?.textContent?.trim());

    openFieldNotes(compiled, fixture);
    expect(compiled.querySelector('.field-summary-page')).not.toBeNull();
    expect(localStorage.getItem(SAVE_KEY)).toBe(before);
  });

  it('draws desert fallback animals when fewer than six primary matches exist', async () => {
    const records = [
      { id: 61, commonName: 'Fennec fox', taxonomicClass: 'mammal', habitatTypes: ['desert'] },
      { id: 62, commonName: 'Thorny devil', taxonomicClass: 'reptile', habitatTypes: ['desert'] },
      { id: 63, commonName: 'Sand grouse', taxonomicClass: 'bird', habitatTypes: ['scrubland'] },
      { id: 64, commonName: 'Desert beetle', taxonomicClass: 'invertebrate', habitatTypes: ['scrubland'] },
      { id: 65, commonName: 'Sidewinder', taxonomicClass: 'reptile', habitatTypes: ['desert'] },
      { id: 66, commonName: 'Meerkat', taxonomicClass: 'mammal', habitatTypes: ['savanna'] },
    ];
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    (compiled.querySelector('#scene-tab-desert-scrub') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const buttons = Array.from(compiled.querySelectorAll('.scene-silhouette')) as HTMLButtonElement[];
    expect(buttons).toHaveLength(6);
    const observedNames: string[] = [];
    for (const button of buttons) {
      button.click();
      fixture.detectChanges();
      observedNames.push(compiled.querySelector('.notebook-entry h2')?.textContent?.trim() ?? '');
    }
    expect(observedNames.sort()).toEqual(['Desert beetle', 'Fennec fox', 'Meerkat', 'Sand grouse', 'Sidewinder', 'Thorny devil']);
  });

  it('shows an observed Field scenes animal that has no thumbnail', async () => {
    const records = [{
      id: 41,
      commonName: 'Harpy eagle',
      taxonomicClass: 'bird',
      habitatTypes: ['tropical rainforest'],
    }];
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    (compiled.querySelector('.scene-silhouette') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelector('.notebook-entry h2')?.textContent?.trim()).toBe('Harpy eagle');
    expect(compiled.querySelector('.notebook-entry img')).toBeNull();
    expect(compiled.querySelector('.notebook-entry .photo-placeholder')).not.toBeNull();
  });

  it('spends full rain energy when continuing through rain without rain gear', async () => {
    const fieldDay = activeHighlandsFieldDay();
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, pendingWeather: 'rain', energy: 100 } },
    }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (Array.from(compiled.querySelectorAll('.weather-card button'))
      .find((button) => button.textContent?.includes('Continue through the rain')) as HTMLButtonElement).click();
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(saved.journey.gearIds).not.toContain('rain-gear');
    expect(saved.journey.expedition.pendingWeather).toBeNull();
    expect(saved.journey.expedition.energy).toBe(90);
    expect(saved.journey.expedition.hoursRemaining).toBe(fieldDay.expedition!.hoursRemaining);
    expect(compiled.querySelector('.field-outcome-card')?.textContent)
      .toContain('The rain slows your steps, but your notes stay safe.');
  });

  it('restores field energy after resting in the shade during heat', async () => {
    const fieldDay = activeHighlandsFieldDay();
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, pendingWeather: 'heat', energy: 50 } },
    }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('.weather-card h2')?.textContent).toContain('Heat along the trail');
    (Array.from(compiled.querySelectorAll('.weather-card button'))
      .find((button) => button.textContent?.includes('Rest in the shade')) as HTMLButtonElement).click();
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(saved.journey.expedition.pendingWeather).toBeNull();
    expect(saved.journey.expedition.energy).toBe(53);
    expect(saved.journey.expedition.hoursRemaining).toBe(fieldDay.expedition!.hoursRemaining - 1);
    expect(compiled.querySelector('.field-outcome-card')?.textContent)
      .toContain('A shaded pause makes the heat easier to bear.');
  });

  it('spends extra energy and shows the sting outcome after a failed venomous approach', async () => {
    const animal = normalizeGameAnimal({ ...animalRecords[2], skittishness: 'High', dangerLevel: 'Venomous' });
    const fieldDay = activeHighlandsFieldDay();
    const journey = {
      ...fieldDay,
      expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState: 4294967295 },
    };
    const expected = resolveFieldEncounter(journey, animal!, 'approach', 4);
    expect(expected.outcome.success).toBe(false);
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 4, journey }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (Array.from(compiled.querySelectorAll('.field-choice-card')).find((button) => button.textContent?.includes('Approach slowly')) as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('.encounter-confirm-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(saved.fieldNotes).toEqual({});
    expect(saved.journey.expedition.pendingEncounter).toBeNull();
    expect(saved.journey.energy).toBe(84);
    expect(saved.journey.expedition.hoursRemaining).toBe(expected.outcome.hoursRemaining);
    expect(compiled.querySelector('.field-outcome-card')?.textContent)
      .toContain('It darts away, and a nearby sting calls for a brief pause.');
  });

  it('halves venomous approach energy loss when a first-aid kit is packed', async () => {
    const animal = normalizeGameAnimal({ ...animalRecords[2], skittishness: 'High', dangerLevel: 'Venomous' });
    const destination = DESTINATIONS.find((item) => item.id === 'scottish-highlands')!;
    const camp = {
      ...createOutboundJourney(destination, ['headlamp', 'first-aid-kit'], 3, 2, 123),
      stage: 'basecamp' as const,
      pendingEventId: null,
    };
    const fieldDay = createFieldDay(camp, 4, 731, destination.habitatTypes);
    const journey = {
      ...fieldDay,
      expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState: 4294967295 },
    };
    const expected = resolveFieldEncounter(journey, animal!, 'approach', 4);
    expect(expected.outcome.success).toBe(false);
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 4, journey }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (Array.from(compiled.querySelectorAll('.field-choice-card')).find((button) => button.textContent?.includes('Approach slowly')) as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('.encounter-confirm-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(saved.journey.gearIds).toContain('first-aid-kit');
    expect(saved.fieldNotes).toEqual({});
    expect(saved.journey.energy).toBe(88);
    expect(compiled.querySelector('.field-outcome-card')?.textContent)
      .toContain('It darts away, and a nearby sting calls for a brief pause.');
  });

  it('shows the slip mishap outcome and spends mishap energy on the trail', async () => {
    const journey = trailNodeJourney('mishap', 'Rough ground', 100);
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: { ...journey, expedition: { ...journey.expedition!, randomState: slipMishapRandomState() } },
    }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    clickElement(compiled.querySelector('[data-node-id="node-1"]') as Element);
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(saved.journey.expedition.energy).toBe(78);
    expect(saved.journey.expedition.hoursRemaining).toBe(11);
    expect(compiled.querySelector('.field-outcome-card')?.textContent)
      .toContain('You slip on the uneven path and take a moment to recover.');
  });

  it('ends the field day after the last field hour is spent on a trail node', async () => {
    const journey = trailNodeJourney('rest', 'Rest point', 50);
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: { ...journey, expedition: { ...journey.expedition!, hoursRemaining: 1 } },
    }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    clickElement(compiled.querySelector('[data-node-id="node-1"]') as Element);
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(saved.day).toBe(5);
    expect(saved.journey.expedition.status).toBe('summary');
    expect(saved.journey.energy).toBe(100);
    expect(compiled.querySelector('.field-summary-page')).not.toBeNull();
  });

  it('ends the field day at dusk after trail movement when no headlamp is packed', async () => {
    const destination = DESTINATIONS.find((item) => item.id === 'scottish-highlands')!;
    const camp = {
      ...createOutboundJourney(destination, [], 2, 0, 11),
      stage: 'basecamp' as const,
      pendingEventId: null,
      energy: 50,
    };
    const day = createFieldDay(camp, 4, 19, destination.habitatTypes);
    const node: TrailNode = { id: 'node-1', type: 'rest', label: 'Rest point', row: 0, phase: 'dusk', connectsTo: [] };
    const start = { ...day.expedition!.trail.startNode, connectsTo: ['node-1'] };
    const journey = {
      ...day,
      energy: 50,
      expedition: {
        ...day.expedition!,
        trail: { startNode: start, rows: [[node]], backToCamp: day.expedition!.trail.backToCamp },
        currentNodeId: start.id,
        visitedNodeIds: [start.id],
        hoursRemaining: 3,
        energy: 50,
      },
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 4, journey }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    clickElement(compiled.querySelector('[data-node-id="node-1"]') as Element);
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(saved.journey.gearIds).toEqual([]);
    expect(saved.day).toBe(5);
    expect(saved.journey.expedition.status).toBe('summary');
    expect(saved.journey.energy).toBe(100);
    expect(compiled.querySelector('.field-summary-page')).not.toBeNull();
  });

  it('charges a Standard Amazon departure and packs food for two field days', async () => {
    const amazon = DESTINATIONS.find((destination) => destination.id === 'amazon')!;
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    revealExpeditionCard(compiled, fixture, 'amazon');
    (compiled.querySelector('#expedition-card-amazon') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#packing-preset-standard') as HTMLInputElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#depart-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2400 - packingPresetPrice(amazon, 'standard'),
      journey: { destinationId: 'amazon', food: 5, batteries: 2, gearIds: [] },
    });
    expect(compiled.querySelector('.journey-page')).not.toBeNull();
  });

  it('records a Field scenes observation at base camp without changing the save', async () => {
    const saved = { ...createInitialSave(), day: 4, journey: basecampJourney(2) };
    localStorage.setItem(SAVE_KEY, JSON.stringify(saved));
    const records = [
      { id: 41, commonName: 'Harpy eagle', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 42, commonName: 'Poison dart frog', taxonomicClass: 'amphibian', habitatTypes: ['tropical rainforest'] },
      { id: 43, commonName: 'Jaguar', taxonomicClass: 'mammal', habitatTypes: ['tropical rainforest'] },
      { id: 44, commonName: 'Toucan', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 45, commonName: 'Leaf insect', taxonomicClass: 'invertebrate', habitatTypes: ['tropical rainforest'] },
    ];
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;
    const before = localStorage.getItem(SAVE_KEY);

    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    (compiled.querySelector('.scene-silhouette') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(localStorage.getItem(SAVE_KEY)).toBe(before);
    expect(JSON.parse(localStorage.getItem(NOTEBOOK_KEY) ?? 'null').observations).toHaveLength(1);
    expect(['Harpy eagle', 'Poison dart frog', 'Jaguar', 'Toucan', 'Leaf insect'])
      .toContain(compiled.querySelector('.notebook-entry h2')?.textContent?.trim());

    openFieldNotes(compiled, fixture);
    expect(compiled.querySelector('.basecamp-page')).not.toBeNull();
    expect(localStorage.getItem(SAVE_KEY)).toBe(before);
  });

  it('records a Field scenes observation during a pending return-journey event without changing the save', async () => {
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    const camp = {
      ...createOutboundJourney(highlands, [], 2, 1, 123),
      stage: 'basecamp' as const,
      pendingEventId: null,
    };
    const journey = createReturnJourney(camp, highlands);
    const saved = { ...createInitialSave(), day: 4, budget: 2000, journey };
    localStorage.setItem(SAVE_KEY, JSON.stringify(saved));
    const records = [
      { id: 41, commonName: 'Harpy eagle', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 42, commonName: 'Poison dart frog', taxonomicClass: 'amphibian', habitatTypes: ['tropical rainforest'] },
      { id: 43, commonName: 'Jaguar', taxonomicClass: 'mammal', habitatTypes: ['tropical rainforest'] },
      { id: 44, commonName: 'Toucan', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 45, commonName: 'Leaf insect', taxonomicClass: 'invertebrate', habitatTypes: ['tropical rainforest'] },
    ];
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;
    const before = localStorage.getItem(SAVE_KEY);

    expect(compiled.querySelector('.journey-event-card')).not.toBeNull();
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    (compiled.querySelector('.scene-silhouette') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(localStorage.getItem(SAVE_KEY)).toBe(before);
    expect(JSON.parse(localStorage.getItem(NOTEBOOK_KEY) ?? 'null').observations).toHaveLength(1);

    openFieldNotes(compiled, fixture);
    expect(compiled.querySelector('.journey-event-card')).not.toBeNull();
    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null').journey.pendingEventId).toBe(journey.pendingEventId);
    expect(localStorage.getItem(SAVE_KEY)).toBe(before);
  });

  it('restores the selected observation after returning from the notebook view', async () => {
    const records = [{
      id: 41,
      commonName: 'Harpy eagle',
      taxonomicClass: 'bird',
      habitatTypes: ['tropical rainforest'],
    }];
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    (compiled.querySelector('.scene-silhouette') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.notebook-entry h2')?.textContent?.trim()).toBe('Harpy eagle');

    (compiled.querySelector('.notebook-toggle-button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.field-notebook-page h2')?.textContent).toContain('Rainforest');

    (compiled.querySelector('.notebook-toggle-button:nth-of-type(1)') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.notebook-entry h2')?.textContent?.trim()).toBe('Harpy eagle');
  });

  it('restores field energy after waiting for calmer gusts', async () => {
    const fieldDay = activeHighlandsFieldDay();
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, pendingWeather: 'wind', energy: 50 } },
    }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    expect(compiled.querySelector('.weather-card h2')?.textContent).toContain('Wind along the trail');
    expect(Array.from(compiled.querySelectorAll('.weather-card button'), (button) => button.textContent?.trim()))
      .toEqual(['Wait for calmer gusts', 'Take the sheltered route']);

    (Array.from(compiled.querySelectorAll('.weather-card button'))
      .find((button) => button.textContent?.includes('Wait for calmer gusts')) as HTMLButtonElement).click();
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(saved.journey.expedition.pendingWeather).toBeNull();
    expect(saved.journey.expedition.energy).toBe(51);
    expect(saved.journey.expedition.hoursRemaining).toBe(fieldDay.expedition!.hoursRemaining - 1);
    expect(compiled.querySelector('.field-outcome-card')?.textContent)
      .toContain('The gusts settle before you continue.');
  });

  it('keeps the field day open after dusk movement when a headlamp is packed', async () => {
    const destination = DESTINATIONS.find((item) => item.id === 'scottish-highlands')!;
    const camp = {
      ...createOutboundJourney(destination, ['headlamp'], 2, 0, 11),
      stage: 'basecamp' as const,
      pendingEventId: null,
      energy: 50,
    };
    const day = createFieldDay(camp, 4, 19, destination.habitatTypes);
    const node: TrailNode = { id: 'node-1', type: 'rest', label: 'Rest point', row: 0, phase: 'dusk', connectsTo: [] };
    const start = { ...day.expedition!.trail.startNode, connectsTo: ['node-1'] };
    const journey = {
      ...day,
      energy: 50,
      expedition: {
        ...day.expedition!,
        trail: { startNode: start, rows: [[node]], backToCamp: day.expedition!.trail.backToCamp },
        currentNodeId: start.id,
        visitedNodeIds: [start.id],
        hoursRemaining: 3,
        energy: 50,
      },
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 4, journey }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    clickElement(compiled.querySelector('[data-node-id="node-1"]') as Element);
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(saved.journey.gearIds).toContain('headlamp');
    expect(saved.day).toBe(4);
    expect(saved.journey.expedition.status).toBe('active');
    expect(saved.journey.expedition.hoursRemaining).toBe(2);
    expect(saved.journey.expedition.energy).toBe(81);
    expect(compiled.querySelector('.expedition-page')).not.toBeNull();
    expect(compiled.querySelector('.field-summary-page')).toBeNull();
  });

  it('ends the field day when trail movement uses the last energy', async () => {
    const journey = trailNodeJourney('rest', 'Rest point', 4);
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 4, journey }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    clickElement(compiled.querySelector('[data-node-id="node-1"]') as Element);
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(saved.day).toBe(5);
    expect(saved.journey.expedition.status).toBe('summary');
    expect(saved.journey.energy).toBe(60);
    expect(compiled.querySelector('.field-summary-page')).not.toBeNull();
  });

  it('ends the field day when a weather pause uses the last remaining hour', async () => {
    const fieldDay = activeHighlandsFieldDay();
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, pendingWeather: 'rain', hoursRemaining: 1, energy: 50 } },
    }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (Array.from(compiled.querySelectorAll('.weather-card button'))
      .find((button) => button.textContent?.includes('Wait beneath the canopy')) as HTMLButtonElement).click();
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(saved.day).toBe(5);
    expect(saved.journey.expedition.status).toBe('summary');
    expect(saved.journey.expedition.pendingWeather).toBeNull();
    expect(compiled.querySelector('.field-summary-page')).not.toBeNull();
  });

  it('spends funds when a journey event choice books an earlier flight', async () => {
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    const journey = {
      ...createOutboundJourney(highlands, [], 3, 2, 772),
      pendingEventId: 'flight-delay',
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      budget: 2400,
      day: 1,
      journey,
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const bookChoice = Array.from(compiled.querySelectorAll('.event-choices button'))
      .find((button) => button.textContent?.includes('Book the earlier alternative')) as HTMLButtonElement;

    expect(bookChoice).toBeTruthy();
    bookChoice.click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2370,
      day: 1,
      journey: { pendingEventId: null, lastEventId: 'flight-delay', food: 3, energy: journey.energy, batteries: 2 },
    });
    expect(compiled.querySelector('.event-result-card')?.textContent).toContain('Decision made');
    expect(compiled.querySelector('#journey-continue-button')).not.toBeNull();
  });

  it('charges a Light Amazon departure and packs food for one field day', async () => {
    const amazon = DESTINATIONS.find((destination) => destination.id === 'amazon')!;
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    revealExpeditionCard(compiled, fixture, 'amazon');
    (compiled.querySelector('#expedition-card-amazon') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#packing-preset-light') as HTMLInputElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#depart-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2400 - packingPresetPrice(amazon, 'light'),
      journey: { destinationId: 'amazon', food: 4, batteries: 2, gearIds: [] },
    });
    expect(compiled.querySelector('.journey-page')).not.toBeNull();
  });

  it('records a desert Field scenes observation without changing the save', async () => {
    const records = [
      { id: 61, commonName: 'Fennec fox', taxonomicClass: 'mammal', habitatTypes: ['desert'] },
      { id: 62, commonName: 'Thorny devil', taxonomicClass: 'reptile', habitatTypes: ['desert'] },
      { id: 63, commonName: 'Sand grouse', taxonomicClass: 'bird', habitatTypes: ['scrubland'] },
      { id: 64, commonName: 'Desert beetle', taxonomicClass: 'invertebrate', habitatTypes: ['scrubland'] },
      { id: 65, commonName: 'Sidewinder', taxonomicClass: 'reptile', habitatTypes: ['desert'] },
    ];
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;
    const before = localStorage.getItem(SAVE_KEY);
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    (compiled.querySelector('#scene-tab-desert-scrub') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    (compiled.querySelector('.scene-silhouette') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(localStorage.getItem(SAVE_KEY)).toBe(before);
    expect(JSON.parse(localStorage.getItem(NOTEBOOK_KEY) ?? 'null').observations).toEqual([
      expect.objectContaining({ scene: 'desert-scrub' }),
    ]);
    expect(['Fennec fox', 'Thorny devil', 'Sand grouse', 'Desert beetle', 'Sidewinder'])
      .toContain(compiled.querySelector('.notebook-entry h2')?.textContent?.trim());
  });

  it('shows the catalogue empty-results prompt when no researched animal matches', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      fieldNotes: { '35': fieldNote(35, 'sighted', null, 5, 'scottish-highlands') },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(3)') as HTMLButtonElement).click();
    fixture.detectChanges();

    const search = compiled.querySelector('.catalogue-search input') as HTMLInputElement;
    search.value = 'no matching animal';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();

    expect(compiled.querySelectorAll('.catalogue-animal-card')).toHaveLength(0);
    expect(compiled.querySelector('.catalogue-no-results')?.textContent)
      .toContain('No researched animals match those controls.');
  });

  it('buys market rations and spends the journey-event fare', async () => {
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    const journey = {
      ...createOutboundJourney(highlands, [], 3, 2, 772),
      pendingEventId: 'market',
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      budget: 2400,
      day: 1,
      journey,
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const buyChoice = Array.from(compiled.querySelectorAll('.event-choices button'))
      .find((button) => button.textContent?.includes('Buy two food rations')) as HTMLButtonElement;

    expect(buyChoice).toBeTruthy();
    buyChoice.click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2382,
      day: 1,
      journey: { pendingEventId: null, lastEventId: 'market', food: 5, energy: journey.energy, batteries: 2 },
    });
    expect(compiled.querySelector('.event-result-card')?.textContent).toContain('Decision made');
    expect(compiled.querySelector('#journey-continue-button')).not.toBeNull();
  });

  it('adds a camera battery after exchanging observations with a fellow researcher', async () => {
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    const journey = {
      ...createOutboundJourney(highlands, [], 3, 2, 772),
      pendingEventId: 'researcher',
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      reputation: 4,
      journey,
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const exchangeChoice = Array.from(compiled.querySelectorAll('.event-choices button'))
      .find((button) => button.textContent?.includes('Exchange observations')) as HTMLButtonElement;

    expect(exchangeChoice).toBeTruthy();
    exchangeChoice.click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      reputation: 6,
      journey: { pendingEventId: null, lastEventId: 'researcher', food: 3, batteries: 3 },
    });
    expect(compiled.querySelector('.event-result-card')?.textContent).toContain('Decision made');
  });

  it('spends a food ration when sharing a meal with a fellow researcher', async () => {
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    const journey = {
      ...createOutboundJourney(highlands, [], 3, 2, 772),
      pendingEventId: 'researcher',
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      reputation: 4,
      journey,
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const mealChoice = Array.from(compiled.querySelectorAll('.event-choices button'))
      .find((button) => button.textContent?.includes('Share a meal and compare notes')) as HTMLButtonElement;

    expect(mealChoice).toBeTruthy();
    mealChoice.click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      reputation: 7,
      journey: { pendingEventId: null, lastEventId: 'researcher', food: 2, batteries: 2 },
    });
    expect(compiled.querySelector('.event-result-card')?.textContent).toContain('Decision made');
  });

  it('spends funds when a lost bag is forwarded during the journey', async () => {
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    const journey = {
      ...createOutboundJourney(highlands, [], 3, 2, 772),
      pendingEventId: 'lost-luggage',
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      budget: 2400,
      journey,
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const forwardChoice = Array.from(compiled.querySelectorAll('.event-choices button'))
      .find((button) => button.textContent?.includes('Ask the desk to forward it')) as HTMLButtonElement;

    expect(forwardChoice).toBeTruthy();
    forwardChoice.click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2380,
      journey: { pendingEventId: null, lastEventId: 'lost-luggage', food: 3, batteries: 2 },
    });
    expect(compiled.querySelector('.event-result-card')?.textContent).toContain('Decision made');
  });

  it('charges a Long Amazon departure and packs food for four field days', async () => {
    const amazon = DESTINATIONS.find((destination) => destination.id === 'amazon')!;
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    revealExpeditionCard(compiled, fixture, 'amazon');
    (compiled.querySelector('#expedition-card-amazon') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#packing-preset-long') as HTMLInputElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#depart-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2400 - packingPresetPrice(amazon, 'long'),
      journey: { destinationId: 'amazon', food: 7, batteries: 2, gearIds: [] },
    });
    expect(compiled.querySelector('.journey-page')).not.toBeNull();
  });

  it('halves slip mishap energy loss when a first-aid kit is packed', async () => {
    const journey = forcedTrailJourney('mishap', 'Rough ground', {
      gearIds: ['headlamp', 'first-aid-kit'],
      randomState: mishapRandomState('slip'),
    });
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 4, journey }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    clickElement(compiled.querySelector('[data-node-id="node-1"]') as Element);
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(saved.journey.gearIds).toContain('first-aid-kit');
    expect(saved.journey.expedition.energy).toBe(87);
    expect(saved.journey.expedition.hoursRemaining).toBe(11);
    expect(compiled.querySelector('.field-outcome-card')?.textContent)
      .toContain('You slip on the uneven path and take a moment to recover.');
  });

  it('spends the last camera battery after a successful distant photo', async () => {
    const animal = normalizeGameAnimal({ ...animalRecords[2], skittishness: 'Low', dangerLevel: 'Harmless' });
    const fieldDay = activeHighlandsFieldDay();
    let successState: number | null = null;
    for (let randomState = 1; randomState <= 40 && successState === null; randomState += 1) {
      const journey = {
        ...fieldDay,
        batteries: 1,
        expedition: { ...fieldDay.expedition!, batteries: 1, pendingEncounter: animal, randomState },
      };
      if (animal && resolveFieldEncounter(journey, animal, 'photo', 4).outcome.success) {
        successState = randomState;
      }
    }
    expect(animal).not.toBeNull();
    expect(successState).not.toBeNull();
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: {
        ...fieldDay,
        batteries: 1,
        expedition: { ...fieldDay.expedition!, batteries: 1, pendingEncounter: animal, randomState: successState },
      },
    }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (Array.from(compiled.querySelectorAll('.field-choice-card')).find((button) => button.textContent?.includes('Distant photo')) as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('.encounter-confirm-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(saved.fieldNotes['35']).toMatchObject({ methods: ['Distant photo'] });
    expect(saved.journey.batteries).toBe(0);
    expect(saved.journey.expedition.batteries).toBe(0);
    expect(saved.journey.expedition.pendingEncounter).toBeNull();
  });

  it('records a coral-reef Field scenes observation without changing the save', async () => {
    const records = [
      { id: 51, commonName: 'Clownfish', taxonomicClass: 'fish', habitatTypes: ['coral reef'] },
      { id: 52, commonName: 'Reef shark', taxonomicClass: 'fish', habitatTypes: ['coral reef'] },
      { id: 53, commonName: 'Sea fan shrimp', taxonomicClass: 'invertebrate', habitatTypes: ['coral reef'] },
      { id: 54, commonName: 'Parrotfish', taxonomicClass: 'fish', habitatTypes: ['coral reef'] },
      { id: 55, commonName: 'Brain coral crab', taxonomicClass: 'invertebrate', habitatTypes: ['coral reef'] },
    ];
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;
    const before = localStorage.getItem(SAVE_KEY);
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    (compiled.querySelector('#scene-tab-coral-reef') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    (compiled.querySelector('.scene-silhouette') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(localStorage.getItem(SAVE_KEY)).toBe(before);
    expect(JSON.parse(localStorage.getItem(NOTEBOOK_KEY) ?? 'null').observations).toEqual([
      expect.objectContaining({ scene: 'coral-reef' }),
    ]);
    expect(['Clownfish', 'Reef shark', 'Sea fan shrimp', 'Parrotfish', 'Brain coral crab'])
      .toContain(compiled.querySelector('.notebook-entry h2')?.textContent?.trim());
  });

  it('draws no coral-reef silhouettes when no loaded animal matches that scene', async () => {
    const records = [
      { id: 41, commonName: 'Harpy eagle', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 34, commonName: 'Blue whale', taxonomicClass: 'mammal', habitatTypes: ['ocean', 'deep sea'] },
    ];
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    (compiled.querySelector('#scene-tab-coral-reef') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(compiled.querySelector('#field-scenes-title')?.textContent).toContain('Coral reef');
    expect(compiled.querySelectorAll('.scene-silhouette')).toHaveLength(0);
    expect(compiled.querySelector('.notebook-entry h2')).toBeNull();
  });

  it('draws no desert silhouettes when no loaded animal matches that scene', async () => {
    const records = [
      { id: 41, commonName: 'Harpy eagle', taxonomicClass: 'bird', habitatTypes: ['tropical rainforest'] },
      { id: 51, commonName: 'Clownfish', taxonomicClass: 'fish', habitatTypes: ['coral reef'] },
    ];
    const fixture = await initializeApp(records);
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.journal-tab-scenes') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    (compiled.querySelector('#scene-tab-desert-scrub') as HTMLButtonElement).click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(compiled.querySelector('#field-scenes-title')?.textContent).toContain('Desert and scrub');
    expect(compiled.querySelectorAll('.scene-silhouette')).toHaveLength(0);
    expect(compiled.querySelector('.notebook-entry h2')).toBeNull();
  });

  it('spends funds and adds reputation when a local guide is hired', async () => {
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    const journey = {
      ...createOutboundJourney(highlands, [], 3, 2, 772),
      pendingEventId: 'local-guide',
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      budget: 2400,
      day: 1,
      reputation: 4,
      journey,
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const hireChoice = Array.from(compiled.querySelectorAll('.event-choices button'))
      .find((button) => button.textContent?.includes('Hire the guide')) as HTMLButtonElement;

    expect(hireChoice).toBeTruthy();
    hireChoice.click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2365,
      day: 1,
      reputation: 6,
      journey: { pendingEventId: null, lastEventId: 'local-guide', food: 3, energy: journey.energy, batteries: 2 },
    });
    expect(compiled.querySelector('.event-result-card')?.textContent).toContain('Decision made');
    expect(compiled.querySelector('.event-result-card')?.textContent).toContain('-35 funds · +2 reputation points');
    expect(compiled.querySelector('#journey-continue-button')).not.toBeNull();
  });

  it('spends funds when a storm uses the sheltered alternative route', async () => {
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    const journey = {
      ...createOutboundJourney(highlands, [], 3, 2, 772),
      pendingEventId: 'storm',
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      budget: 2400,
      day: 1,
      journey,
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const shelterChoice = Array.from(compiled.querySelectorAll('.event-choices button'))
      .find((button) => button.textContent?.includes('Use the sheltered alternative route')) as HTMLButtonElement;

    expect(shelterChoice).toBeTruthy();
    shelterChoice.click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2380,
      day: 1,
      journey: { pendingEventId: null, lastEventId: 'storm', food: 3, energy: journey.energy, batteries: 2 },
    });
    expect(compiled.querySelector('.event-result-card')?.textContent).toContain('-20 funds');
    expect(compiled.querySelector('#journey-continue-button')).not.toBeNull();
  });

  it('spends funds when a closed route uses the alternate connection', async () => {
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    const journey = {
      ...createOutboundJourney(highlands, [], 3, 2, 772),
      pendingEventId: 'route-closure',
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      budget: 2400,
      day: 1,
      journey,
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const alternateChoice = Array.from(compiled.querySelectorAll('.event-choices button'))
      .find((button) => button.textContent?.includes('Use the alternate connection')) as HTMLButtonElement;

    expect(alternateChoice).toBeTruthy();
    alternateChoice.click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2375,
      day: 1,
      journey: { pendingEventId: null, lastEventId: 'route-closure', food: 3, energy: journey.energy, batteries: 2 },
    });
    expect(compiled.querySelector('.event-result-card')?.textContent).toContain('-25 funds');
    expect(compiled.querySelector('#journey-continue-button')).not.toBeNull();
  });

  it('spends funds and adds reputation when joining a guided Amazon river crossing', async () => {
    const amazon = DESTINATIONS.find((destination) => destination.id === 'amazon')!;
    const journey = {
      ...createOutboundJourney(amazon, [], 3, 2, 772),
      pendingEventId: 'river-weather',
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      budget: 2400,
      day: 1,
      reputation: 4,
      journey,
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const guidedChoice = Array.from(compiled.querySelectorAll('.event-choices button'))
      .find((button) => button.textContent?.includes('Join the next guided crossing')) as HTMLButtonElement;

    expect(guidedChoice).toBeTruthy();
    guidedChoice.click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2385,
      day: 1,
      reputation: 5,
      journey: { pendingEventId: null, lastEventId: 'river-weather', food: 3, energy: journey.energy, batteries: 2 },
    });
    expect(compiled.querySelector('.event-result-card')?.textContent).toContain('-15 funds · +1 reputation point');
    expect(compiled.querySelector('#journey-continue-button')).not.toBeNull();
  });

  it('adds a camera battery after a careful camera check', async () => {
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    const journey = {
      ...createOutboundJourney(highlands, [], 3, 2, 772),
      pendingEventId: 'camera-check',
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      journey,
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const conserveChoice = Array.from(compiled.querySelectorAll('.event-choices button'))
      .find((button) => button.textContent?.includes('Carefully conserve a battery')) as HTMLButtonElement;

    expect(conserveChoice).toBeTruthy();
    conserveChoice.click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      journey: { pendingEventId: null, lastEventId: 'camera-check', food: 3, batteries: 3 },
    });
    expect(compiled.querySelector('.event-result-card')?.textContent).toContain('+1 battery');
    expect(compiled.querySelector('#journey-continue-button')).not.toBeNull();
  });

  it('spends journey energy when keeping a steady pace through a choppy crossing', async () => {
    const galapagos = DESTINATIONS.find((destination) => destination.id === 'galapagos')!;
    const journey = {
      ...createOutboundJourney(galapagos, [], 3, 2, 772),
      pendingEventId: 'seasick',
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      journey,
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const paceChoice = Array.from(compiled.querySelectorAll('.event-choices button'))
      .find((button) => button.textContent?.includes('Keep a steady pace')) as HTMLButtonElement;

    expect(paceChoice).toBeTruthy();
    paceChoice.click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      day: 1,
      journey: { pendingEventId: null, lastEventId: 'seasick', food: 3, energy: 95, batteries: 2 },
    });
    expect(compiled.querySelector('.event-result-card')?.textContent).toContain('-5 energy points');
    expect(compiled.querySelector('#journey-continue-button')).not.toBeNull();
  });

  it('adds reputation when presenting a Galápagos research permit', async () => {
    const galapagos = DESTINATIONS.find((destination) => destination.id === 'galapagos')!;
    const journey = {
      ...createOutboundJourney(galapagos, [], 3, 2, 772),
      pendingEventId: 'customs',
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      reputation: 4,
      journey,
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const permitChoice = Array.from(compiled.querySelectorAll('.event-choices button'))
      .find((button) => button.textContent?.includes('Present your permit and explain the visit')) as HTMLButtonElement;

    expect(permitChoice).toBeTruthy();
    permitChoice.click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      reputation: 6,
      journey: { pendingEventId: null, lastEventId: 'customs', food: 3, batteries: 2 },
    });
    expect(compiled.querySelector('.event-result-card')?.textContent).toContain('+2 reputation points');
    expect(compiled.querySelector('#journey-continue-button')).not.toBeNull();
  });

  it('restores journey energy when keeping a booked Highlands train seat', async () => {
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    const journey = {
      ...createOutboundJourney(highlands, [], 3, 2, 772),
      pendingEventId: 'train-platform',
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      journey,
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const seatChoice = Array.from(compiled.querySelectorAll('.event-choices button'))
      .find((button) => button.textContent?.includes('Keep your booked seat')) as HTMLButtonElement;

    expect(seatChoice).toBeTruthy();
    seatChoice.click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      day: 1,
      journey: { pendingEventId: null, lastEventId: 'train-platform', food: 3, energy: 103, batteries: 2 },
    });
    expect(compiled.querySelector('.event-result-card')?.textContent).toContain('+3 energy points');
    expect(compiled.querySelector('#journey-continue-button')).not.toBeNull();
  });

  it('charges a Standard Galápagos departure and packs food for two field days', async () => {
    const galapagos = DESTINATIONS.find((destination) => destination.id === 'galapagos')!;
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    revealExpeditionCard(compiled, fixture, 'galapagos');
    (compiled.querySelector('#expedition-card-galapagos') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#packing-preset-standard') as HTMLInputElement).click();
    fixture.detectChanges();
    expect((compiled.querySelector('#depart-button') as HTMLButtonElement).disabled).toBe(false);
    (compiled.querySelector('#depart-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2400 - packingPresetPrice(galapagos, 'standard'),
      journey: { destinationId: 'galapagos', food: 5, batteries: 2, gearIds: [] },
    });
    expect(compiled.querySelector('.journey-page')).not.toBeNull();
  });

  it('charges a Standard Madagascar departure and packs food for two field days', async () => {
    const madagascar = DESTINATIONS.find((destination) => destination.id === 'madagascar')!;
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    revealExpeditionCard(compiled, fixture, 'madagascar');
    (compiled.querySelector('#expedition-card-madagascar') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#packing-preset-standard') as HTMLInputElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#depart-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2400 - packingPresetPrice(madagascar, 'standard'),
      journey: { destinationId: 'madagascar', food: 4, batteries: 2, gearIds: [] },
    });
    expect(compiled.querySelector('.journey-page')).not.toBeNull();
  });

  it('writes the field-guide research bonus after a successful wait', async () => {
    const animal = normalizeGameAnimal({ ...animalRecords[2], skittishness: 'Low', dangerLevel: 'Harmless' });
    const fieldDay = {
      ...activeHighlandsFieldDay(),
      gearIds: ['headlamp', 'field-guide'],
    };
    let successState: number | null = null;
    for (let randomState = 1; randomState <= 40 && successState === null; randomState += 1) {
      const journey = {
        ...fieldDay,
        expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState },
      };
      if (animal && resolveFieldEncounter(journey, animal, 'wait', 4).outcome.success) {
        successState = randomState;
      }
    }
    expect(animal).not.toBeNull();
    expect(successState).not.toBeNull();
    const expected = resolveFieldEncounter({
      ...fieldDay,
      expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState: successState! },
    }, animal!, 'wait', 4);
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState: successState } },
    }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (Array.from(compiled.querySelectorAll('.field-choice-card')).find((button) => button.textContent?.includes('Wait and observe')) as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('.encounter-confirm-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(expected.outcome.points).toBe(5);
    expect(saved.fieldNotes['35']).toMatchObject({
      animalId: 35,
      points: 5,
      level: 'studied',
      destinationId: 'scottish-highlands',
      methods: ['Wait and observe'],
    });
    expect(saved.journey.expedition.researchPointsGained).toBe(5);
    expect(saved.journey.expedition.pendingEncounter).toBeNull();
    expect(saved.journey.expedition.hoursRemaining).toBe(expected.outcome.hoursRemaining);
    expect(saved.journey.energy).toBe(expected.outcome.energyRemaining);
  });

  it('adds reputation when continuing with a backpack after lost luggage', async () => {
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    const journey = {
      ...createOutboundJourney(highlands, [], 3, 2, 772),
      pendingEventId: 'lost-luggage',
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      budget: 2400,
      reputation: 4,
      journey,
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const backpackChoice = Array.from(compiled.querySelectorAll('.event-choices button'))
      .find((button) => button.textContent?.includes('Continue with your backpack')) as HTMLButtonElement;

    expect(backpackChoice).toBeTruthy();
    backpackChoice.click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2400,
      reputation: 5,
      journey: { pendingEventId: null, lastEventId: 'lost-luggage', food: 3, batteries: 2 },
    });
    expect(compiled.querySelector('.event-result-card')?.textContent).toContain('+1 reputation point');
    expect(compiled.querySelector('#journey-continue-button')).not.toBeNull();
  });

  it('adds reputation when thanking a local guide', async () => {
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    const journey = {
      ...createOutboundJourney(highlands, [], 3, 2, 772),
      pendingEventId: 'local-guide',
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      budget: 2400,
      reputation: 4,
      journey,
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const thankChoice = Array.from(compiled.querySelectorAll('.event-choices button'))
      .find((button) => button.textContent?.includes('Thank them and continue together briefly')) as HTMLButtonElement;

    expect(thankChoice).toBeTruthy();
    thankChoice.click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2400,
      reputation: 5,
      journey: { pendingEventId: null, lastEventId: 'local-guide', food: 3, batteries: 2 },
    });
    expect(compiled.querySelector('.event-result-card')?.textContent).toContain('+1 reputation point');
    expect(compiled.querySelector('#journey-continue-button')).not.toBeNull();
  });

  it('advances the calendar when a closed route uses the marked detour', async () => {
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    const journey = {
      ...createOutboundJourney(highlands, [], 3, 2, 772),
      pendingEventId: 'route-closure',
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      budget: 2400,
      day: 1,
      journey,
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const detourChoice = Array.from(compiled.querySelectorAll('.event-choices button'))
      .find((button) => button.textContent?.includes('Take the marked detour')) as HTMLButtonElement;

    expect(detourChoice).toBeTruthy();
    detourChoice.click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2400,
      day: 2,
      journey: { pendingEventId: null, lastEventId: 'route-closure', food: 3, energy: journey.energy, batteries: 2 },
    });
    expect(compiled.querySelector('.event-result-card')?.textContent).toContain('+1 day');
    expect(compiled.querySelector('#journey-continue-button')).not.toBeNull();
  });

  it('floors journey-event funds at zero when the fare exceeds remaining money', async () => {
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    const journey = {
      ...createOutboundJourney(highlands, [], 3, 2, 772),
      pendingEventId: 'lost-luggage',
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      budget: 10,
      journey,
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const forwardChoice = Array.from(compiled.querySelectorAll('.event-choices button'))
      .find((button) => button.textContent?.includes('Ask the desk to forward it')) as HTMLButtonElement;

    expect(forwardChoice).toBeTruthy();
    forwardChoice.click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 0,
      journey: { pendingEventId: null, lastEventId: 'lost-luggage', food: 3, batteries: 2 },
    });
    expect(compiled.querySelector('.event-result-card')?.textContent).toContain('Decision made');
  });

  it('keeps food at zero when sharing a meal with no rations left', async () => {
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    const journey = {
      ...createOutboundJourney(highlands, [], 0, 2, 772),
      pendingEventId: 'researcher',
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      reputation: 4,
      journey,
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const mealChoice = Array.from(compiled.querySelectorAll('.event-choices button'))
      .find((button) => button.textContent?.includes('Share a meal and compare notes')) as HTMLButtonElement;

    expect(mealChoice).toBeTruthy();
    mealChoice.click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      reputation: 7,
      journey: { pendingEventId: null, lastEventId: 'researcher', food: 0, batteries: 2 },
    });
    expect(compiled.querySelector('.event-result-card')?.textContent).toContain('Decision made');
  });

  it('charges a Standard Outback departure and packs food for two field days', async () => {
    const outback = DESTINATIONS.find((destination) => destination.id === 'australian-outback')!;
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    revealExpeditionCard(compiled, fixture, 'australian-outback');
    (compiled.querySelector('#expedition-card-australian-outback') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#packing-preset-standard') as HTMLInputElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#depart-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2400 - packingPresetPrice(outback, 'standard'),
      journey: { destinationId: 'australian-outback', food: 5, batteries: 2, gearIds: [] },
    });
    expect(compiled.querySelector('.journey-page')).not.toBeNull();
  });

  it('charges a Standard Savanna departure and packs food for two field days', async () => {
    const savanna = DESTINATIONS.find((destination) => destination.id === 'east-african-savanna')!;
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    revealExpeditionCard(compiled, fixture, 'east-african-savanna');
    (compiled.querySelector('#expedition-card-east-african-savanna') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#packing-preset-standard') as HTMLInputElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#depart-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2400 - packingPresetPrice(savanna, 'standard'),
      journey: { destinationId: 'east-african-savanna', food: 5, batteries: 2, gearIds: [] },
    });
    expect(compiled.querySelector('.journey-page')).not.toBeNull();
  });

  it('charges a Long Galápagos departure and packs food for four field days', async () => {
    const galapagos = DESTINATIONS.find((destination) => destination.id === 'galapagos')!;
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    revealExpeditionCard(compiled, fixture, 'galapagos');
    (compiled.querySelector('#expedition-card-galapagos') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#packing-preset-long') as HTMLInputElement).click();
    fixture.detectChanges();
    expect((compiled.querySelector('#depart-button') as HTMLButtonElement).disabled).toBe(false);
    (compiled.querySelector('#depart-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2400 - packingPresetPrice(galapagos, 'long'),
      journey: { destinationId: 'galapagos', food: 7, batteries: 2, gearIds: [] },
    });
    expect(compiled.querySelector('.journey-page')).not.toBeNull();
  });

  it('charges a Long Reef departure and packs food for four field days', async () => {
    const reef = DESTINATIONS.find((destination) => destination.id === 'great-barrier-reef')!;
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    revealExpeditionCard(compiled, fixture, 'great-barrier-reef');
    (compiled.querySelector('#expedition-card-great-barrier-reef') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#packing-preset-long') as HTMLInputElement).click();
    fixture.detectChanges();
    expect((compiled.querySelector('#depart-button') as HTMLButtonElement).disabled).toBe(false);
    (compiled.querySelector('#depart-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2400 - packingPresetPrice(reef, 'long'),
      journey: { destinationId: 'great-barrier-reef', food: 7, batteries: 2, gearIds: [] },
    });
    expect(compiled.querySelector('.journey-page')).not.toBeNull();
  });

  it('charges a Light Borneo departure and packs food for one field day', async () => {
    const borneo = DESTINATIONS.find((destination) => destination.id === 'borneo')!;
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    revealExpeditionCard(compiled, fixture, 'borneo');
    (compiled.querySelector('#expedition-card-borneo') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#packing-preset-light') as HTMLInputElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#depart-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2400 - packingPresetPrice(borneo, 'light'),
      journey: { destinationId: 'borneo', food: 3, batteries: 2, gearIds: [] },
    });
    expect(compiled.querySelector('.journey-page')).not.toBeNull();
  });

  it('starts an Amazon field day with rainforest trail names', async () => {
    const amazon = DESTINATIONS.find((destination) => destination.id === 'amazon')!;
    const camp = {
      ...createOutboundJourney(amazon, [], 2, 2, 123),
      stage: 'basecamp' as const,
      pendingEventId: null,
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 4, journey: camp }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (compiled.querySelector('#start-field-day-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const rainforestTrailNames = ['Canopy crossing', 'Forest clearing', 'River bend', 'Liana thicket'];
    const trailLabels = Array.from(compiled.querySelectorAll('.trail-map-node'), (node) => node.textContent ?? '');
    expect(compiled.querySelector('.expedition-page')).not.toBeNull();
    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null').journey.food).toBe(1);
    expect(trailLabels.some((label) => rainforestTrailNames.some((name) => label.includes(name)))).toBe(true);
  });

  it('advances the calendar and restores journey energy after sheltering from a storm', async () => {
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    const journey = {
      ...createOutboundJourney(highlands, [], 3, 2, 772),
      pendingEventId: 'storm',
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      budget: 2400,
      day: 1,
      journey,
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const shelterChoice = Array.from(compiled.querySelectorAll('.event-choices button'))
      .find((button) => button.textContent?.includes('Take shelter and wait')) as HTMLButtonElement;

    expect(shelterChoice).toBeTruthy();
    shelterChoice.click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2400,
      day: 2,
      journey: { pendingEventId: null, lastEventId: 'storm', food: 3, energy: 105, batteries: 2 },
    });
    expect(compiled.querySelector('.event-result-card')?.textContent).toContain('+1 day · +5 energy points');
    expect(compiled.querySelector('#journey-continue-button')).not.toBeNull();
  });

  it('advances the calendar when a customs officer is asked for a patient review', async () => {
    const galapagos = DESTINATIONS.find((destination) => destination.id === 'galapagos')!;
    const journey = {
      ...createOutboundJourney(galapagos, [], 3, 2, 772),
      pendingEventId: 'customs',
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 1,
      journey,
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const reviewChoice = Array.from(compiled.querySelectorAll('.event-choices button'))
      .find((button) => button.textContent?.includes('Ask for a patient review')) as HTMLButtonElement;

    expect(reviewChoice).toBeTruthy();
    reviewChoice.click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      day: 2,
      journey: { pendingEventId: null, lastEventId: 'customs', food: 3, energy: journey.energy, batteries: 2 },
    });
    expect(compiled.querySelector('.event-result-card')?.textContent).toContain('+1 day');
    expect(compiled.querySelector('#journey-continue-button')).not.toBeNull();
  });

  it('advances the calendar and restores journey energy after resting on deck', async () => {
    const galapagos = DESTINATIONS.find((destination) => destination.id === 'galapagos')!;
    const journey = {
      ...createOutboundJourney(galapagos, [], 3, 2, 772),
      pendingEventId: 'seasick',
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 1,
      journey,
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const restChoice = Array.from(compiled.querySelectorAll('.event-choices button'))
      .find((button) => button.textContent?.includes('Rest on deck')) as HTMLButtonElement;

    expect(restChoice).toBeTruthy();
    restChoice.click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      day: 2,
      journey: { pendingEventId: null, lastEventId: 'seasick', food: 3, energy: 108, batteries: 2 },
    });
    expect(compiled.querySelector('.event-result-card')?.textContent).toContain('+1 day · +8 energy points');
    expect(compiled.querySelector('#journey-continue-button')).not.toBeNull();
  });

  it('advances the calendar and restores journey energy after waiting for calmer river water', async () => {
    const amazon = DESTINATIONS.find((destination) => destination.id === 'amazon')!;
    const journey = {
      ...createOutboundJourney(amazon, [], 3, 2, 772),
      pendingEventId: 'river-weather',
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 1,
      journey,
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const waitChoice = Array.from(compiled.querySelectorAll('.event-choices button'))
      .find((button) => button.textContent?.includes('Wait for calmer water')) as HTMLButtonElement;

    expect(waitChoice).toBeTruthy();
    waitChoice.click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      day: 2,
      journey: { pendingEventId: null, lastEventId: 'river-weather', food: 3, energy: 104, batteries: 2 },
    });
    expect(compiled.querySelector('.event-result-card')?.textContent).toContain('+1 day · +4 energy points');
    expect(compiled.querySelector('#journey-continue-button')).not.toBeNull();
  });

  it('advances the calendar and adds reputation after taking a local Highlands train connection', async () => {
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    const journey = {
      ...createOutboundJourney(highlands, [], 3, 2, 772),
      pendingEventId: 'train-platform',
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 1,
      reputation: 4,
      journey,
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const localChoice = Array.from(compiled.querySelectorAll('.event-choices button'))
      .find((button) => button.textContent?.includes('Take the local connection')) as HTMLButtonElement;

    expect(localChoice).toBeTruthy();
    localChoice.click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      day: 2,
      reputation: 5,
      journey: { pendingEventId: null, lastEventId: 'train-platform', food: 3, energy: journey.energy, batteries: 2 },
    });
    expect(compiled.querySelector('.event-result-card')?.textContent).toContain('+1 day · +1 reputation point');
    expect(compiled.querySelector('#journey-continue-button')).not.toBeNull();
  });

  it('restores journey energy after a short camera-check rest', async () => {
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    const journey = {
      ...createOutboundJourney(highlands, [], 3, 2, 772),
      pendingEventId: 'camera-check',
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 1,
      journey,
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const restChoice = Array.from(compiled.querySelectorAll('.event-choices button'))
      .find((button) => button.textContent?.includes('Take a short rest')) as HTMLButtonElement;

    expect(restChoice).toBeTruthy();
    restChoice.click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      day: 1,
      journey: { pendingEventId: null, lastEventId: 'camera-check', food: 3, energy: 106, batteries: 2 },
    });
    expect(compiled.querySelector('.event-result-card')?.textContent).toContain('+6 energy points');
    expect(compiled.querySelector('#journey-continue-button')).not.toBeNull();
  });

  it('adds reputation when market funds are saved for later', async () => {
    const highlands = DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!;
    const journey = {
      ...createOutboundJourney(highlands, [], 3, 2, 772),
      pendingEventId: 'market',
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      budget: 2400,
      day: 1,
      reputation: 4,
      journey,
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const saveChoice = Array.from(compiled.querySelectorAll('.event-choices button'))
      .find((button) => button.textContent?.includes('Save your funds and move on')) as HTMLButtonElement;

    expect(saveChoice).toBeTruthy();
    saveChoice.click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2400,
      day: 1,
      reputation: 5,
      journey: { pendingEventId: null, lastEventId: 'market', food: 3, energy: journey.energy, batteries: 2 },
    });
    expect(compiled.querySelector('.event-result-card')?.textContent).toContain('+1 reputation point');
    expect(compiled.querySelector('#journey-continue-button')).not.toBeNull();
  });

  it('charges a Standard Borneo departure and packs food for two field days', async () => {
    const borneo = DESTINATIONS.find((destination) => destination.id === 'borneo')!;
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    revealExpeditionCard(compiled, fixture, 'borneo');
    (compiled.querySelector('#expedition-card-borneo') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#packing-preset-standard') as HTMLInputElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#depart-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2400 - packingPresetPrice(borneo, 'standard'),
      journey: { destinationId: 'borneo', food: 4, batteries: 2, gearIds: [] },
    });
    expect(compiled.querySelector('.journey-page')).not.toBeNull();
  });

  it('charges a Standard Reef departure and packs food for two field days', async () => {
    const reef = DESTINATIONS.find((destination) => destination.id === 'great-barrier-reef')!;
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    revealExpeditionCard(compiled, fixture, 'great-barrier-reef');
    (compiled.querySelector('#expedition-card-great-barrier-reef') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#packing-preset-standard') as HTMLInputElement).click();
    fixture.detectChanges();
    expect((compiled.querySelector('#depart-button') as HTMLButtonElement).disabled).toBe(false);
    (compiled.querySelector('#depart-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2400 - packingPresetPrice(reef, 'standard'),
      journey: { destinationId: 'great-barrier-reef', food: 5, batteries: 2, gearIds: [] },
    });
    expect(compiled.querySelector('.journey-page')).not.toBeNull();
  });

  it('charges a Light Madagascar departure and packs food for one field day', async () => {
    const madagascar = DESTINATIONS.find((destination) => destination.id === 'madagascar')!;
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    revealExpeditionCard(compiled, fixture, 'madagascar');
    (compiled.querySelector('#expedition-card-madagascar') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#packing-preset-light') as HTMLInputElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#depart-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2400 - packingPresetPrice(madagascar, 'light'),
      journey: { destinationId: 'madagascar', food: 3, batteries: 2, gearIds: [] },
    });
    expect(compiled.querySelector('.journey-page')).not.toBeNull();
  });

  it('writes the macro-lens research bonus after a successful tiny-animal photo', async () => {
    const animal = normalizeGameAnimal({
      ...animalRecords[2],
      lengthMmMax: 20,
      skittishness: 'Low',
      dangerLevel: 'Harmless',
    });
    const fieldDay = {
      ...activeHighlandsFieldDay(),
      gearIds: ['headlamp', 'macro-lens'],
    };
    let successState: number | null = null;
    for (let randomState = 1; randomState <= 40 && successState === null; randomState += 1) {
      const journey = {
        ...fieldDay,
        expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState },
      };
      if (animal && resolveFieldEncounter(journey, animal, 'photo', 4).outcome.success) {
        successState = randomState;
      }
    }
    expect(animal).not.toBeNull();
    expect(successState).not.toBeNull();
    const expected = resolveFieldEncounter({
      ...fieldDay,
      expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState: successState! },
    }, animal!, 'photo', 4);
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState: successState } },
    }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (Array.from(compiled.querySelectorAll('.field-choice-card')).find((button) => button.textContent?.includes('Distant photo')) as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('.encounter-confirm-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(expected.outcome.points).toBe(3);
    expect(saved.fieldNotes['35']).toMatchObject({
      animalId: 35,
      points: 3,
      level: 'sighted',
      destinationId: 'scottish-highlands',
      methods: ['Distant photo'],
    });
    expect(saved.journey.expedition.researchPointsGained).toBe(3);
    expect(saved.journey.expedition.pendingEncounter).toBeNull();
    expect(saved.journey.batteries).toBe(fieldDay.batteries - 1);
  });

  it('writes the high-skittish wait bonus after a successful wait', async () => {
    const animal = normalizeGameAnimal({ ...animalRecords[2], skittishness: 'High', dangerLevel: 'Harmless' });
    const fieldDay = activeHighlandsFieldDay();
    let successState: number | null = null;
    for (let randomState = 1; randomState <= 40 && successState === null; randomState += 1) {
      const journey = {
        ...fieldDay,
        expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState },
      };
      if (animal && resolveFieldEncounter(journey, animal, 'wait', 4).outcome.success) {
        successState = randomState;
      }
    }
    expect(animal).not.toBeNull();
    expect(successState).not.toBeNull();
    const expected = resolveFieldEncounter({
      ...fieldDay,
      expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState: successState! },
    }, animal!, 'wait', 4);
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState: successState } },
    }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (Array.from(compiled.querySelectorAll('.field-choice-card')).find((button) => button.textContent?.includes('Wait and observe')) as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('.encounter-confirm-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(expected.outcome.points).toBe(5);
    expect(saved.fieldNotes['35']).toMatchObject({
      animalId: 35,
      points: 5,
      level: 'studied',
      destinationId: 'scottish-highlands',
      methods: ['Wait and observe'],
    });
    expect(saved.journey.expedition.researchPointsGained).toBe(5);
    expect(saved.journey.expedition.pendingEncounter).toBeNull();
    expect(saved.journey.expedition.hoursRemaining).toBe(expected.outcome.hoursRemaining);
  });

  it('ends the field day when a weather choice uses the last energy', async () => {
    const fieldDay = activeHighlandsFieldDay();
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, pendingWeather: 'rain', energy: 5 } },
    }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (Array.from(compiled.querySelectorAll('.weather-card button'))
      .find((button) => button.textContent?.includes('Continue through the rain')) as HTMLButtonElement).click();
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(saved.day).toBe(5);
    expect(saved.journey.expedition.status).toBe('summary');
    expect(saved.journey.expedition.pendingWeather).toBeNull();
    expect(saved.journey.energy).toBe(60);
    expect(compiled.querySelector('.field-summary-page')).not.toBeNull();
  });

  it('writes two research points after a successful distant photo', async () => {
    const animal = normalizeGameAnimal({ ...animalRecords[2], skittishness: 'Low', dangerLevel: 'Harmless' });
    const fieldDay = activeHighlandsFieldDay();
    let successState: number | null = null;
    for (let randomState = 1; randomState <= 40 && successState === null; randomState += 1) {
      const journey = {
        ...fieldDay,
        expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState },
      };
      if (animal && resolveFieldEncounter(journey, animal, 'photo', 4).outcome.success) {
        successState = randomState;
      }
    }
    expect(animal).not.toBeNull();
    expect(successState).not.toBeNull();
    const expected = resolveFieldEncounter({
      ...fieldDay,
      expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState: successState! },
    }, animal!, 'photo', 4);
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState: successState } },
    }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (Array.from(compiled.querySelectorAll('.field-choice-card')).find((button) => button.textContent?.includes('Distant photo')) as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('.encounter-confirm-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(expected.outcome.points).toBe(2);
    expect(saved.fieldNotes['35']).toMatchObject({
      animalId: 35,
      points: 2,
      level: 'sighted',
      destinationId: 'scottish-highlands',
      methods: ['Distant photo'],
    });
    expect(saved.journey.expedition.researchPointsGained).toBe(2);
    expect(saved.journey.expedition.pendingEncounter).toBeNull();
    expect(saved.journey.batteries).toBe(fieldDay.batteries - 1);
  });

  it('writes four research points and a studied note after a successful wait', async () => {
    const animal = normalizeGameAnimal({ ...animalRecords[2], skittishness: 'Low', dangerLevel: 'Harmless' });
    const fieldDay = activeHighlandsFieldDay();
    let successState: number | null = null;
    for (let randomState = 1; randomState <= 40 && successState === null; randomState += 1) {
      const journey = {
        ...fieldDay,
        expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState },
      };
      if (animal && resolveFieldEncounter(journey, animal, 'wait', 4).outcome.success) {
        successState = randomState;
      }
    }
    expect(animal).not.toBeNull();
    expect(successState).not.toBeNull();
    const expected = resolveFieldEncounter({
      ...fieldDay,
      expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState: successState! },
    }, animal!, 'wait', 4);
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState: successState } },
    }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (Array.from(compiled.querySelectorAll('.field-choice-card')).find((button) => button.textContent?.includes('Wait and observe')) as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('.encounter-confirm-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(expected.outcome.points).toBe(4);
    expect(saved.fieldNotes['35']).toMatchObject({
      animalId: 35,
      points: 4,
      level: 'studied',
      destinationId: 'scottish-highlands',
      methods: ['Wait and observe'],
    });
    expect(saved.journey.expedition.researchPointsGained).toBe(4);
    expect(saved.journey.expedition.pendingEncounter).toBeNull();
    expect(saved.journey.expedition.hoursRemaining).toBe(expected.outcome.hoursRemaining);
    expect(saved.journey.energy).toBe(expected.outcome.energyRemaining);
  });

  it('writes three research points after a successful slow approach', async () => {
    const animal = normalizeGameAnimal({ ...animalRecords[2], skittishness: 'Low', dangerLevel: 'Harmless' });
    const fieldDay = activeHighlandsFieldDay();
    let successState: number | null = null;
    for (let randomState = 1; randomState <= 40 && successState === null; randomState += 1) {
      const journey = {
        ...fieldDay,
        expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState },
      };
      if (animal && resolveFieldEncounter(journey, animal, 'approach', 4).outcome.success) {
        successState = randomState;
      }
    }
    expect(animal).not.toBeNull();
    expect(successState).not.toBeNull();
    const expected = resolveFieldEncounter({
      ...fieldDay,
      expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState: successState! },
    }, animal!, 'approach', 4);
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState: successState } },
    }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (Array.from(compiled.querySelectorAll('.field-choice-card')).find((button) => button.textContent?.includes('Approach slowly')) as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('.encounter-confirm-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(expected.outcome.points).toBe(3);
    expect(saved.fieldNotes['35']).toMatchObject({
      animalId: 35,
      points: 3,
      level: 'sighted',
      destinationId: 'scottish-highlands',
      methods: ['Approach slowly'],
    });
    expect(saved.journey.expedition.researchPointsGained).toBe(3);
    expect(saved.journey.expedition.pendingEncounter).toBeNull();
    expect(saved.journey.expedition.hoursRemaining).toBe(expected.outcome.hoursRemaining);
    expect(saved.journey.energy).toBe(expected.outcome.energyRemaining);
  });

  it('writes three research points after a successful careful examination', async () => {
    const animal = normalizeGameAnimal({
      ...animalRecords[2],
      handlingOk: true,
      dangerLevel: 'Harmless',
      skittishness: 'Low',
    });
    const fieldDay = activeHighlandsFieldDay();
    let successState: number | null = null;
    for (let randomState = 1; randomState <= 40 && successState === null; randomState += 1) {
      const journey = {
        ...fieldDay,
        expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState },
      };
      if (animal && resolveFieldEncounter(journey, animal, 'handle', 4).outcome.success) {
        successState = randomState;
      }
    }
    expect(animal).not.toBeNull();
    expect(successState).not.toBeNull();
    const expected = resolveFieldEncounter({
      ...fieldDay,
      expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState: successState! },
    }, animal!, 'handle', 4);
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      day: 4,
      journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, pendingEncounter: animal, randomState: successState } },
    }));
    localStorage.setItem(UI_PREFS_KEY, laterFieldDayPrefs());
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (Array.from(compiled.querySelectorAll('.field-choice-card')).find((button) => button.textContent?.includes('Handle with care')) as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('.encounter-confirm-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(expected.outcome.points).toBe(3);
    expect(saved.fieldNotes['35']).toMatchObject({
      animalId: 35,
      points: 3,
      level: 'sighted',
      destinationId: 'scottish-highlands',
      methods: ['Handle with care'],
    });
    expect(saved.journey.expedition.researchPointsGained).toBe(3);
    expect(saved.journey.expedition.pendingEncounter).toBeNull();
    expect(saved.journey.energy).toBe(expected.outcome.energyRemaining);
  });

  it('charges the Amazon return fare from base camp', async () => {
    const amazon = DESTINATIONS.find((destination) => destination.id === 'amazon')!;
    const camp = {
      ...createOutboundJourney(amazon, [], 0, 0, 123),
      stage: 'basecamp' as const,
      pendingEventId: null,
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      budget: 2400,
      journey: camp,
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (compiled.querySelector('#return-to-vienna-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
    expect(saved.budget).toBe(2400 - amazon.returnCost);
    expect(saved.journey).toMatchObject({ stage: 'returning', destinationId: 'amazon', currentLegIndex: 0 });
    expect(compiled.querySelector('.journey-page')).not.toBeNull();
  });

  it('charges a Long Madagascar departure and packs food for four field days', async () => {
    const madagascar = DESTINATIONS.find((destination) => destination.id === 'madagascar')!;
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    revealExpeditionCard(compiled, fixture, 'madagascar');
    (compiled.querySelector('#expedition-card-madagascar') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#packing-preset-long') as HTMLInputElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#depart-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2400 - packingPresetPrice(madagascar, 'long'),
      journey: { destinationId: 'madagascar', food: 6, batteries: 2, gearIds: [] },
    });
    expect(compiled.querySelector('.journey-page')).not.toBeNull();
  });

  it('charges a Long Borneo departure and packs food for four field days', async () => {
    const borneo = DESTINATIONS.find((destination) => destination.id === 'borneo')!;
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    revealExpeditionCard(compiled, fixture, 'borneo');
    (compiled.querySelector('#expedition-card-borneo') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#packing-preset-long') as HTMLInputElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#depart-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2400 - packingPresetPrice(borneo, 'long'),
      journey: { destinationId: 'borneo', food: 6, batteries: 2, gearIds: [] },
    });
    expect(compiled.querySelector('.journey-page')).not.toBeNull();
  });

  it('charges a Light Outback departure and packs food for one field day', async () => {
    const outback = DESTINATIONS.find((destination) => destination.id === 'australian-outback')!;
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    revealExpeditionCard(compiled, fixture, 'australian-outback');
    (compiled.querySelector('#expedition-card-australian-outback') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#packing-preset-light') as HTMLInputElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#depart-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2400 - packingPresetPrice(outback, 'light'),
      journey: { destinationId: 'australian-outback', food: 4, batteries: 2, gearIds: [] },
    });
    expect(compiled.querySelector('.journey-page')).not.toBeNull();
  });

  it('charges a Light Savanna departure and packs food for one field day', async () => {
    const savanna = DESTINATIONS.find((destination) => destination.id === 'east-african-savanna')!;
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    revealExpeditionCard(compiled, fixture, 'east-african-savanna');
    (compiled.querySelector('#expedition-card-east-african-savanna') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#packing-preset-light') as HTMLInputElement).click();
    fixture.detectChanges();
    (compiled.querySelector('#depart-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      budget: 2400 - packingPresetPrice(savanna, 'light'),
      journey: { destinationId: 'east-african-savanna', food: 4, batteries: 2, gearIds: [] },
    });
    expect(compiled.querySelector('.journey-page')).not.toBeNull();
  });

  it('starts a Borneo field day with wetland trail names', async () => {
    const borneo = DESTINATIONS.find((destination) => destination.id === 'borneo')!;
    const camp = {
      ...createOutboundJourney(borneo, [], 2, 2, 123),
      stage: 'basecamp' as const,
      pendingEventId: null,
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({ ...createInitialSave(), day: 4, journey: camp }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (compiled.querySelector('#start-field-day-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    const borneoTrailNames = [
      'Canopy crossing', 'Forest clearing', 'River bend', 'Liana thicket',
      'Forest edge', 'Shaded path', 'Mossy hollow', 'Fallen timber',
      'Marsh edge', 'Reed beds', 'Mudflat', 'Willow swamp',
      'Riverbank', 'Gravel bar', 'Backwater pool',
    ];
    const trailLabels = Array.from(compiled.querySelectorAll('.trail-map-node'), (node) => node.textContent ?? '');
    expect(compiled.querySelector('.expedition-page')).not.toBeNull();
    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null').journey.food).toBe(1);
    expect(trailLabels.some((label) => borneoTrailNames.some((name) => label.includes(name)))).toBe(true);
  });

  it('floors journey energy at zero when a choppy crossing spends more than remaining energy', async () => {
    const galapagos = DESTINATIONS.find((destination) => destination.id === 'galapagos')!;
    const journey = {
      ...createOutboundJourney(galapagos, [], 3, 2, 772),
      pendingEventId: 'seasick',
      energy: 3,
    };
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      journey,
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    const paceChoice = Array.from(compiled.querySelectorAll('.event-choices button'))
      .find((button) => button.textContent?.includes('Keep a steady pace')) as HTMLButtonElement;

    expect(paceChoice).toBeTruthy();
    paceChoice.click();
    fixture.detectChanges();

    expect(JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null')).toMatchObject({
      journey: { pendingEventId: null, lastEventId: 'seasick', food: 3, energy: 0, batteries: 2 },
    });
    expect(compiled.querySelector('.event-result-card')?.textContent).toContain('Decision made');
  });
});

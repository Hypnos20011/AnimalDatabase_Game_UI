import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { createInitialSave, SAVE_KEY } from './data/game-save.service';
import { DESTINATIONS, normalizeGameAnimal } from './data/game-data';
import { FieldNote } from './data/game.models';
import { createFieldDay } from './data/expedition-system';
import { createOutboundJourney, journeyLegCountForDestination } from './data/trip-system';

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

async function initializeApp(records: typeof animalRecords = animalRecords) {
  const fixture = TestBed.createComponent(App);
  fixture.detectChanges();
  TestBed.inject(HttpTestingController).expectOne('/api/animals').flush(records);
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture;
}

function basecampJourney(food: number) {
  return {
    ...createOutboundJourney(DESTINATIONS.find((destination) => destination.id === 'scottish-highlands')!, [], food, 0, 123),
    stage: 'basecamp' as const,
    pendingEventId: null,
  };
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
      .toEqual(['#icon-arrow-right', '#icon-arrow-right', '#icon-reset']);
  });

  it('opens the recommended map destination from the H1 bar action', async () => {
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (compiled.querySelector('.next-step-bar button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelector('.map-page h1')?.textContent).toBe('World map');
    expect(compiled.querySelector('.destination-panel h2')?.textContent).toBe('Scottish Highlands');
    expect(compiled.querySelector('#plan-trip-button')?.classList.contains('btn-primary')).toBe(true);
  });

  it('keeps the selected map destination and ready plan action as the only primary controls', async () => {
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (Array.from(compiled.querySelectorAll('.site-nav button'))
      .find((button) => button.textContent?.trim() === 'World map') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(Array.from(compiled.querySelectorAll('.btn-primary'), (button) => button.textContent?.trim()))
      .toEqual(['Plan trip']);
    (compiled.querySelector('.next-step-bar button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelector('.next-step-bar')?.textContent).toContain('Ready to go. Food covers');
    expect(Array.from(compiled.querySelectorAll('.btn-primary'), (button) => button.textContent?.trim()))
      .toEqual(['Depart for Amazon Rainforest']);
  });

  it('uses P1 and P2 bar shortcuts to update the existing permit and food controls', async () => {
    const reef = DESTINATIONS.find((destination) => destination.id === 'great-barrier-reef')!;
    const minimumRations = journeyLegCountForDestination(reef) + 1;
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;

    (Array.from(compiled.querySelectorAll('.site-nav button'))
      .find((button) => button.textContent?.trim() === 'World map') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('[aria-label="Select Great Barrier Reef"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('.next-step-bar button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelector('.next-step-bar')?.textContent).toContain('This site needs a protected area permit. Add it to continue.');
    (compiled.querySelector('.next-step-bar button') as HTMLButtonElement).click();
    fixture.detectChanges();
    await new Promise<void>((resolve) => window.setTimeout(resolve, 1));
    expect((compiled.querySelector('#permit-toggle') as HTMLInputElement).checked).toBe(true);
    expect(document.activeElement).toBe(compiled.querySelector('#permit-toggle'));

    const foodInput = compiled.querySelector('#food-count') as HTMLInputElement;
    foodInput.value = '0';
    foodInput.dispatchEvent(new Event('input', { bubbles: true }));
    fixture.detectChanges();
    expect(compiled.querySelector('.next-step-bar')?.textContent).toContain('Pack at least');
    (compiled.querySelector('.next-step-bar button') as HTMLButtonElement).click();
    fixture.detectChanges();
    await new Promise<void>((resolve) => window.setTimeout(resolve, 1));

    expect((compiled.querySelector('#food-count') as HTMLInputElement).value).toBe(String(minimumRations));
    expect(document.activeElement).toBe(compiled.querySelector('#food-count'));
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

    expect(compiled.querySelector('.stat-card strong')?.textContent?.trim()).toBe('€600');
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
    expect(Array.from(compiled.querySelectorAll('.btn-primary'), (button) => button.textContent?.trim()))
      .toEqual(['Publish paper']);
    (compiled.querySelector('.next-step-bar button') as HTMLButtonElement).click();
    fixture.detectChanges();
    await new Promise<void>((resolve) => window.setTimeout(resolve, 1));

    expect(document.activeElement).toBe(compiled.querySelector('#paper-section-title'));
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
      .toEqual(['Start expedition · use 1 food ration']);
    (compiled.querySelector('.next-step-bar button') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(compiled.querySelector('.expedition-page')).not.toBeNull();
  });

  it('keeps Start expedition disabled and makes Return to Vienna primary when base-camp food is empty', async () => {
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

    expect(compiled.querySelector('.map-canvas img')?.getAttribute('src')).toBe('assets/maps/world.svg');
  });

  it('uses an SVG line icon for the trip-plan back control', async () => {
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
    (compiled.querySelector('.site-nav button:nth-of-type(2)') as HTMLButtonElement).click();
    fixture.detectChanges();
    (compiled.querySelector('.plan-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(compiled.querySelector('.section-head .btn-secondary .inline-icon use')?.getAttribute('href'))
      .toBe('#icon-arrow-left');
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

  it('clears the previous paper result when starting a new game', async () => {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      ...createInitialSave(),
      fieldNotes: { '33': fieldNote(33, 'sighted') },
    }));
    const fixture = await initializeApp();
    const compiled = fixture.nativeElement as HTMLElement;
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
      (compiled.querySelector('.hub-footer button') as HTMLButtonElement).click();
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
    expect(summaryLists).toHaveLength(2);
    expect(summaryLists[0].querySelectorAll('li')).toHaveLength(2);
    expect(summaryLists[1].querySelectorAll('li')).toHaveLength(2);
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
    expect(costLinesFor('Yoink it')).toEqual(['3 energy']);
    expect(costFor('Yoink it').getAttribute('aria-label')).toBe('3 energy points');
    expect(costLinesFor('Leave it be')).toEqual(['No cost']);
    expect(costFor('Leave it be').getAttribute('aria-label')).toBe('No cost');

    expect(cardFor('Yoink it').disabled).toBe(true);
    expect(cardFor('Yoink it').querySelector('.choice-copy small')?.textContent).toBe('Not safe to handle');
    expect(costFor('Yoink it').classList.contains('is-muted')).toBe(true);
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
    expect(compiled.querySelector('.catalogue-summary-grid')?.textContent).toContain('€340');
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
});

import { describe, expect, it } from 'vitest';
import { normalizeGameAnimal, DESTINATIONS } from './game-data';
import { FieldNote, ResearchLevel } from './game.models';
import { PUBLISHING_CONFIG } from './publishing-data';
import { calculatePaperRewards, canPublishAtInstitute, createPaperResultText, createPublishedPaper, describePaper, hasNewFindings, paperAnimalNames, PaperSelection } from './publishing-system';
import { createOutboundJourney } from './trip-system';

const note = (animalId: number, level: ResearchLevel, publishedLevel: ResearchLevel | null = null): FieldNote => ({
  animalId,
  points: 10,
  level,
  firstDayMet: 2,
  lastResearchedDay: 4,
  destinationId: 'amazon',
  methods: ['Wait and observe'],
  publishedLevel,
});

const selection = (level: ResearchLevel, status: string | null = 'Least Concern', publishedLevel: ResearchLevel | null = null, animalId = 1): PaperSelection => ({
  note: note(animalId, level, publishedLevel),
  animal: normalizeGameAnimal({ id: animalId, commonName: `Animal ${animalId}`, iucnStatus: status }),
});

describe('publishing rules', () => {
  it('pays each research level and its configured reputation', () => {
    expect(calculatePaperRewards([selection('sighted')], 0)).toMatchObject({ grant: 40, reputation: 1 });
    expect(calculatePaperRewards([selection('studied')], 0)).toMatchObject({ grant: 120, reputation: 2 });
    expect(calculatePaperRewards([selection('fully documented')], 0)).toMatchObject({ grant: 300, reputation: 4 });
  });

  it('applies every configured IUCN multiplier, including unknown and unassessed records', () => {
    Object.entries(PUBLISHING_CONFIG.rarityMultipliers).forEach(([status, multiplier]) => {
      expect(calculatePaperRewards([selection('sighted', status)], 0).grant).toBe(Math.round(40 * multiplier));
    });
    expect(calculatePaperRewards([selection('sighted', null)], 0).grant).toBe(40);
    expect(calculatePaperRewards([{ note: note(1, 'sighted'), animal: null }], 0).grant).toBe(40);
    expect(calculatePaperRewards([selection('sighted', 'Endangered')], 0).grant)
      .toBe(calculatePaperRewards([selection('sighted', 'endangered')], 0).grant);
  });

  it('does not let a negative reputation increase the publication grant', () => {
    expect(calculatePaperRewards([selection('sighted')], -20)).toMatchObject({ grant: 40, reputationMultiplier: 1 });
  });

  it('applies the grant reputation bonus before publication, capped at fifty percent', () => {
    expect(calculatePaperRewards([selection('sighted')], 10).grant).toBe(44);
    expect(calculatePaperRewards([selection('sighted')], 100).grant).toBe(60);
  });

  it('adds the broader-study reputation bonus to papers with three or more animals', () => {
    const threeAnimals = [selection('sighted', 'Least Concern', null, 1), selection('sighted', 'Least Concern', null, 2), selection('sighted', 'Least Concern', null, 3)];
    const twoAnimals = threeAnimals.slice(0, 2);
    expect(calculatePaperRewards(twoAnimals, 0).reputation).toBe(2);
    expect(calculatePaperRewards(threeAnimals, 0).reputation).toBe(4);
  });

  it('rounds combined grants to whole euros', () => {
    expect(calculatePaperRewards([selection('studied', 'Vulnerable')], 1).grant).toBe(145);
  });

  it('pays only the newly reached level difference and rejects unchanged findings', () => {
    const advanced = selection('fully documented', 'Least Concern', 'studied');
    expect(calculatePaperRewards([advanced], 0)).toMatchObject({ grant: 180, reputation: 2 });
    expect(hasNewFindings(advanced.note)).toBe(true);
    expect(hasNewFindings(note(2, 'studied', 'studied'))).toBe(false);
    expect(() => calculatePaperRewards([selection('studied', 'Least Concern', 'studied')], 0))
      .toThrow(PUBLISHING_CONFIG.noNewFindingsMessage);
  });

  it('enforces paper size and unique animal selections', () => {
    expect(() => calculatePaperRewards([], 0)).toThrow(RangeError);
    expect(() => calculatePaperRewards(Array.from({ length: 6 }, (_, index) => selection('sighted', null, null, index + 1)), 0))
      .toThrow(RangeError);
    expect(calculatePaperRewards(Array.from({ length: 5 }, (_, index) => selection('sighted', null, null, index + 1)), 0))
      .toMatchObject({ grant: 200, reputation: 6 });
    expect(() => calculatePaperRewards([selection('sighted'), selection('studied')], 0)).toThrow('only appear once');
  });

  it('allows publication only when the journey is complete and formats a configured result', () => {
    expect(canPublishAtInstitute(null)).toBe(true);
    expect(canPublishAtInstitute(createOutboundJourney(DESTINATIONS[0], [], 1, 0, 14))).toBe(false);
    expect(canPublishAtInstitute({
      ...createOutboundJourney(DESTINATIONS[0], [], 1, 0, 14),
      stage: 'basecamp',
      pendingEventId: null,
    })).toBe(false);
    expect(canPublishAtInstitute({
      ...createOutboundJourney(DESTINATIONS[0], [], 1, 0, 14),
      stage: 'returning',
      pendingEventId: null,
    })).toBe(false);
    expect(canPublishAtInstitute({
      ...createOutboundJourney(DESTINATIONS[0], [], 1, 0, 14),
      stage: 'complete',
      pendingEventId: null,
    })).toBe(false);
    expect(createPaperResultText(['Bonin petrel'], 0)).toContain('Bonin petrel');
    expect(createPaperResultText(['Bonin petrel'], 0)).toContain('Journal of Field Zoology');
    expect(createPaperResultText(['Bonin petrel', 'Blue whale'], 1)).toContain('Bonin petrel and Blue whale');
    expect(createPaperResultText(['Bonin petrel'], 3)).toContain('Journal of Field Zoology');
  });

  it('keeps the findings recorded when a paper is published', () => {
    const published = createPublishedPaper([selection('studied')], 0, 4, 120, 2, 'Accepted.');
    expect(published.animals[0]).toMatchObject({
      animalId: 1,
      level: 'studied',
      destinationId: 'amazon',
      methods: ['Wait and observe'],
      points: 10,
      firstDayMet: 2,
    });
    const laterNote = { ...note(1, 'fully documented', 'studied'), methods: ['Photograph'], points: 12, destinationId: 'borneo' };
    const reading = describePaper(published, { '1': laterNote }, [selection('studied').animal!], DESTINATIONS);
    expect(reading.findings[0]).toMatchObject({
      levelLabel: 'Studied',
      destinationName: 'Amazon Rainforest',
      methods: ['Wait and observe'],
      points: 10,
      firstDayMet: 2,
    });
  });

  it('reads an older paper from the current field notes when no snapshot was saved', () => {
    const reading = describePaper(
      { id: 'paper-1', day: 7, grant: 100, reputation: 2, animals: [{ animalId: 1, level: 'studied' }] },
      { '1': note(1, 'studied', 'studied') },
      [selection('studied').animal!],
      DESTINATIONS,
    );
    expect(reading.acceptanceText).toContain('day 7');
    expect(reading.findings[0].methods).toEqual(['Wait and observe']);
    expect(reading.findings[0].destinationName).toBe('Amazon Rainforest');
  });

  it('fills only the missing snapshot fields from the current field notes', () => {
    const reading = describePaper(
      { id: 'paper-1', day: 7, grant: 100, reputation: 2, animals: [{ animalId: 1, level: 'studied', methods: ['Photograph'] }] },
      { '1': note(1, 'fully documented', 'studied') },
      [selection('studied').animal!],
      DESTINATIONS,
    );
    expect(reading.findings[0]).toMatchObject({
      methods: ['Photograph'],
      destinationName: 'Amazon Rainforest',
      points: 10,
      firstDayMet: 2,
    });
  });

  it('keeps a published paper readable when the animal record or notes are missing', () => {
    const paper = {
      id: 'paper-1',
      day: 7,
      grant: 100,
      reputation: 2,
      acceptanceText: 'Accepted by the Journal of Field Zoology.',
      animals: [{ animalId: 99, level: 'sighted' as const, destinationId: 'lost-valley' }],
    };
    const reading = describePaper(paper, {}, [], DESTINATIONS);
    expect(paperAnimalNames(paper, [])).toEqual(['Animal #99']);
    expect(reading.title).toBe('Field notes on Animal #99');
    expect(reading.acceptanceText).toBe('Accepted by the Journal of Field Zoology.');
    expect(reading.findings[0]).toMatchObject({
      commonName: 'Animal #99',
      scientificName: null,
      thumbnailUrl: null,
      destinationName: 'lost-valley',
      methods: [],
      points: null,
      firstDayMet: null,
    });
  });

  it('falls back to a generic field destination when neither the paper nor notes name a site', () => {
    const paper = { id: 'paper-1', day: 7, grant: 100, reputation: 2, animals: [{ animalId: 1, level: 'sighted' as const }] };
    const reading = describePaper(paper, {}, [], DESTINATIONS);

    expect(paperAnimalNames(paper, [])).toEqual(['Animal #1']);
    expect(reading.findings[0]).toMatchObject({
      destinationName: 'the field',
      methods: [],
      points: null,
      firstDayMet: null,
    });
  });

  it('lists every animal in a multi-animal paper title', () => {
    const paper = createPublishedPaper(
      [selection('sighted', 'Least Concern', null, 1), selection('studied', 'Least Concern', null, 2)],
      1,
      8,
      160,
      3,
      'Accepted.',
    );
    const reading = describePaper(
      paper,
      { '1': note(1, 'sighted'), '2': note(2, 'studied') },
      [selection('sighted').animal!, selection('studied', 'Least Concern', null, 2).animal!],
      DESTINATIONS,
    );
    expect(paper.id).toBe('paper-2');
    expect(reading.title).toBe('Field notes on Animal 1 and Animal 2');
    expect(reading.findings.map((finding) => finding.commonName)).toEqual(['Animal 1', 'Animal 2']);
  });

  it('copies published methods so later note edits cannot rewrite the paper', () => {
    const selected = selection('studied');
    const published = createPublishedPaper([selected], 0, 4, 120, 2, 'Accepted.');
    selected.note.methods.push('Photograph');
    expect(published.animals[0].methods).toEqual(['Wait and observe']);
  });

  it('keeps an empty published method list instead of falling back to later notes', () => {
    const reading = describePaper(
      { id: 'paper-1', day: 7, grant: 100, reputation: 2, animals: [{ animalId: 1, level: 'fully documented', methods: [] }] },
      { '1': note(1, 'fully documented', 'studied') },
      [selection('fully documented').animal!],
      DESTINATIONS,
    );

    expect(reading.findings[0].methods).toEqual([]);
    expect(reading.findings[0].levelLabel).toBe('Fully documented');
  });
});
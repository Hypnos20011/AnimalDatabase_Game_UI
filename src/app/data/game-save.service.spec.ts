import { describe, expect, it } from 'vitest';
import {
  createInitialSave,
  peekGameSave,
  readGameSave,
  resetGameSave,
  SAVE_KEY,
  SAVE_SCHEMA_VERSION,
  SaveStorage,
  writeGameSave,
} from './game-save.service';
import { DESTINATIONS, normalizeGameAnimal } from './game-data';
import { applyJourneyChoice, createOutboundJourney } from './trip-system';
import { createFieldDay } from './expedition-system';

class MemorySaveStorage implements SaveStorage {
  value: string | null = null;

  getItem(key: string): string | null {
    return key === SAVE_KEY ? this.value : null;
  }

  setItem(key: string, value: string): void {
    if (key === SAVE_KEY) {
      this.value = value;
    }
  }
}

class UnwritableSaveStorage implements SaveStorage {
  getItem(key: string): string | null {
    return key === SAVE_KEY ? '{not valid json' : null;
  }

  setItem(): void {
    throw new Error('quota');
  }
}

describe('game save persistence', () => {
  it('creates and stores a fresh save when no save exists', () => {
    const storage = new MemorySaveStorage();

    expect(readGameSave(storage)).toEqual(createInitialSave());
    expect(createInitialSave().reputation).toBe(0);
    expect(JSON.parse(storage.value ?? 'null')).toEqual(createInitialSave());
  });

  it('loads a valid save from the versioned key', () => {
    const storage = new MemorySaveStorage();
    const saved = { ...createInitialSave(), budget: 1875, day: 4, documentedAnimalIds: [17, 24] };
    writeGameSave(storage, saved);

    expect(readGameSave(storage)).toEqual(saved);
  });

  it('loads a published paper that has no finding snapshot', () => {
    const storage = new MemorySaveStorage();
    const saved = {
      ...createInitialSave(),
      papers: [{ id: 'paper-1', day: 7, grant: 100, reputation: 2, animals: [{ animalId: 33, level: 'studied' as const }] }],
    };
    storage.value = JSON.stringify(saved);
    expect(readGameSave(storage).papers).toEqual(saved.papers);
  });

  it('loads a published paper that stored its finding snapshot and acceptance text', () => {
    const storage = new MemorySaveStorage();
    const saved = {
      ...createInitialSave(),
      papers: [{
        id: 'paper-1',
        day: 7,
        grant: 100,
        reputation: 2,
        acceptanceText: 'Accepted by the Journal of Field Zoology.',
        animals: [{
          animalId: 33,
          level: 'studied' as const,
          destinationId: 'amazon',
          methods: ['Wait and observe'],
          points: 6,
          firstDayMet: 5,
        }],
      }],
    };
    storage.value = JSON.stringify(saved);
    expect(readGameSave(storage).papers).toEqual(saved.papers);
  });

  it('resets a save whose published paper snapshot fields are invalid', () => {
    const validAnimal = {
      animalId: 33,
      level: 'studied' as const,
      destinationId: 'amazon',
      methods: ['Wait and observe'],
      points: 6,
      firstDayMet: 5,
    };
    const invalidPapers = [
      { animals: [{ ...validAnimal, methods: 'Wait and observe' }] },
      { animals: [{ ...validAnimal, methods: [1] }] },
      { animals: [{ ...validAnimal, points: -1 }] },
      { animals: [{ ...validAnimal, firstDayMet: 0 }] },
      { animals: [{ ...validAnimal, destinationId: 12 }] },
      { acceptanceText: 12, animals: [validAnimal] },
    ];

    invalidPapers.forEach((paperPatch) => {
      const storage = new MemorySaveStorage();
      storage.value = JSON.stringify({
        ...createInitialSave(),
        papers: [{ id: 'paper-1', day: 7, grant: 100, reputation: 2, ...paperPatch }],
      });
      expect(readGameSave(storage)).toEqual(createInitialSave());
    });
  });

  it('loads a schema version 5 save unchanged without stipend state', () => {
    const storage = new MemorySaveStorage();
    const saved = { ...createInitialSave(), budget: 90, day: 32 };
    storage.value = JSON.stringify(saved);

    expect(SAVE_KEY).toBe('rexp.save.v1');
    expect(SAVE_SCHEMA_VERSION).toBe(5);
    expect(readGameSave(storage)).toEqual(saved);
    expect(JSON.parse(storage.value ?? 'null')).toEqual(saved);
  });

  it('round-trips an active field day and its pending encounter snapshot', () => {
    const storage = new MemorySaveStorage();
    const baseCamp = {
      ...createOutboundJourney(DESTINATIONS[0], ['headlamp'], 3, 2, 357),
      stage: 'basecamp' as const,
      pendingEventId: null,
    };
    const animal = normalizeGameAnimal({ id: 33, commonName: 'Saved encounter', habitatTypes: ['forest'] });
    const journey = createFieldDay(baseCamp, 12, 731);
    const saved = {
      ...createInitialSave(),
      day: 12,
      journey: {
        ...journey,
        expedition: { ...journey.expedition!, pendingEncounter: animal },
      },
    };
    writeGameSave(storage, saved);

    expect(readGameSave(storage)).toEqual(saved);
  });

  it('migrates a version 1 save without changing its funds, day or reputation', () => {
    const storage = new MemorySaveStorage();
    storage.value = JSON.stringify({
      schemaVersion: 1,
      instituteName: 'Vienna Field Institute',
      budget: 1730,
      reputation: 68,
      day: 9,
      documentedAnimalIds: [17],
    });

    expect(readGameSave(storage)).toMatchObject({
      schemaVersion: 5,
      budget: 1730,
      reputation: 68,
      day: 9,
      documentedAnimalIds: [17],
      ownedGearIds: [],
      journey: null,
      fieldNotes: {},
      papers: [],
      grantsEarned: 0,
    });
    expect(JSON.parse(storage.value ?? 'null').schemaVersion).toBe(5);
  });

  it('migrates a version 2 journey without losing resources or its pending event', () => {
    const storage = new MemorySaveStorage();
    const journey = createOutboundJourney(DESTINATIONS[0], ['headlamp'], 4, 2, 357);
    storage.value = JSON.stringify({
      schemaVersion: 2,
      instituteName: 'Vienna Field Institute',
      budget: 1730,
      reputation: 31,
      day: 9,
      documentedAnimalIds: [17],
      ownedGearIds: ['headlamp'],
      journey,
    });

    expect(readGameSave(storage)).toMatchObject({
      schemaVersion: 5,
      budget: 1730,
      reputation: 31,
      day: 9,
      documentedAnimalIds: [17],
      ownedGearIds: ['headlamp'],
      journey: { ...journey, expedition: null },
      fieldNotes: {},
      papers: [],
      grantsEarned: 0,
    });
  });

  it('migrates a version 3 save to version 5 without losing its expedition or field notes', () => {
    const storage = new MemorySaveStorage();
    const baseCamp = {
      ...createOutboundJourney(DESTINATIONS[0], ['headlamp'], 3, 2, 357),
      stage: 'basecamp' as const,
      pendingEventId: null,
    };
    const expedition = createFieldDay(baseCamp, 12, 731);
    const legacyNote = {
      animalId: 33,
      points: 8,
      level: 'fully documented',
      firstDayMet: 8,
      destinationId: 'amazon',
      methods: ['Wait and observe', 'Field sign'],
      status: 'unpublished',
    };
    storage.value = JSON.stringify({
      schemaVersion: 3,
      instituteName: 'Vienna Field Institute',
      budget: 1730,
      reputation: 31,
      day: 12,
      documentedAnimalIds: [17],
      ownedGearIds: ['headlamp'],
      journey: expedition,
      fieldNotes: { '33': legacyNote },
    });

    const migrated = readGameSave(storage);
    expect(migrated).toMatchObject({
      schemaVersion: 5,
      budget: 1730,
      reputation: 31,
      day: 12,
      documentedAnimalIds: [17],
      ownedGearIds: ['headlamp'],
      journey: expedition,
      papers: [],
      grantsEarned: 0,
      fieldNotes: {
        '33': {
          animalId: 33,
          points: 8,
          level: 'fully documented',
          firstDayMet: 8,
          lastResearchedDay: 8,
          destinationId: 'amazon',
          methods: ['Wait and observe', 'Field sign'],
          publishedLevel: null,
        },
      },
    });
    expect(JSON.parse(storage.value ?? 'null').schemaVersion).toBe(5);
  });

  it('migrates a version 4 field day with its route and canonical handling label', () => {
    const storage = new MemorySaveStorage();
    const baseCamp = {
      ...createOutboundJourney(DESTINATIONS[0], ['headlamp'], 3, 2, 357),
      stage: 'basecamp' as const,
      pendingEventId: null,
    };
    const journey = createFieldDay(baseCamp, 12, 731);
    const expedition = journey.expedition!;
    const currentNode = expedition.trail.rows[0][0];
    const { visitedNodeIds: _visitedNodeIds, ...legacyExpedition } = expedition;
    const versionFourJourney = {
      ...journey,
      expedition: {
        ...legacyExpedition,
        currentNodeId: currentNode.id,
        currentRow: currentNode.row,
        choicesMade: ['Gently yoink'],
      },
    };
    storage.value = JSON.stringify({
      ...createInitialSave(),
      schemaVersion: 4,
      day: 12,
      journey: versionFourJourney,
      fieldNotes: {
        '33': {
          animalId: 33,
          points: 1,
          level: 'sighted',
          firstDayMet: 12,
          lastResearchedDay: 12,
          destinationId: 'amazon',
          methods: ['Gently yoink'],
          publishedLevel: null,
        },
      },
    });

    const migrated = readGameSave(storage);

    expect(migrated.schemaVersion).toBe(5);
    expect(migrated.journey?.expedition?.visitedNodeIds).toEqual([expedition.trail.startNode.id, currentNode.id]);
    expect(migrated.journey?.expedition?.choicesMade).toEqual(['Handle with care']);
    expect(migrated.fieldNotes['33']?.methods).toEqual(['Handle with care']);
    expect(JSON.parse(storage.value ?? 'null').schemaVersion).toBe(5);
  });

  it('rewrites the previous handling label on a current schema save', () => {
    const storage = new MemorySaveStorage();
    const baseCamp = {
      ...createOutboundJourney(DESTINATIONS[0], ['headlamp'], 3, 2, 357),
      stage: 'basecamp' as const,
      pendingEventId: null,
    };
    const journey = createFieldDay(baseCamp, 12, 731);
    const expedition = journey.expedition!;
    storage.value = JSON.stringify({
      ...createInitialSave(),
      day: 12,
      journey: {
        ...journey,
        expedition: {
          ...expedition,
          choicesMade: ['Yoink it'],
          summary: {
            dayStarted: 12,
            animalsMet: [33],
            choicesMade: ['Yoink it'],
            researchPointsGained: 3,
            resourcesUsed: { food: 1, energy: 8, batteries: 0 },
            lastOutcome: null,
            returnMessage: 'You return to camp with the day’s observations ready to record.',
          },
        },
      },
      fieldNotes: {
        '33': {
          animalId: 33,
          points: 3,
          level: 'sighted',
          firstDayMet: 12,
          lastResearchedDay: 12,
          destinationId: 'amazon',
          methods: ['Yoink it'],
          publishedLevel: null,
        },
      },
    });

    const migrated = readGameSave(storage);

    expect(migrated.journey?.expedition?.choicesMade).toEqual(['Handle with care']);
    expect(migrated.journey?.expedition?.summary?.choicesMade).toEqual(['Handle with care']);
    expect(migrated.fieldNotes['33']?.methods).toEqual(['Handle with care']);
    expect(JSON.parse(storage.value ?? 'null').fieldNotes['33'].methods).toEqual(['Handle with care']);
  });

  it('loads a current journey that predates lastEventId and keeps a saved last event', () => {
    const storage = new MemorySaveStorage();
    const started = createOutboundJourney(DESTINATIONS[0], ['headlamp'], 5, 2, 357);
    const { lastEventId: _lastEventId, ...legacyJourney } = started;
    storage.value = JSON.stringify({ ...createInitialSave(), journey: legacyJourney });

    expect(readGameSave(storage).journey).toMatchObject({
      pendingEventId: started.pendingEventId,
      randomState: started.randomState,
    });

    const chosen = applyJourneyChoice(started, {
      id: started.pendingEventId!,
      title: 'Saved event',
      description: 'A saved event.',
      choices: [{ label: 'Continue', effect: {} }],
    }, 0, { budget: 2400, day: 1, reputation: 0 }).journey;
    writeGameSave(storage, { ...createInitialSave(), journey: chosen });

    expect(readGameSave(storage).journey?.lastEventId).toBe(started.pendingEventId);
  });

  it('persists a pending event and random state so an in-progress trip resumes unchanged', () => {
    const storage = new MemorySaveStorage();
    const journey = createOutboundJourney(DESTINATIONS[0], ['headlamp'], 5, 2, 357);
    const saved = { ...createInitialSave(), journey };
    writeGameSave(storage, saved);

    expect(readGameSave(storage)).toEqual(saved);
  });

  it('keeps in-progress schema version 2 journey legs from the previous build unchanged', () => {
    const storage = new MemorySaveStorage();
    const journey = {
      stage: 'outbound' as const,
      destinationId: 'amazon',
      legs: [
        { from: 'Vienna', to: 'Quito', days: 6, transportType: 'flight' },
        { from: 'Quito', to: 'Manaus', days: 6, transportType: 'flight' },
        { from: 'Manaus', to: 'Amazon Rainforest', days: 5, transportType: 'river crossing' },
      ],
      currentLegIndex: 1,
      pendingEventId: 'flight-delay',
      randomState: 357,
      food: 4,
      energy: 82,
      batteries: 2,
      gearIds: ['headlamp'],
      selectedEventEffect: null,
      expedition: null,
    };
    const saved = {
      ...createInitialSave(),
      budget: 1730,
      day: 9,
      reputation: 31,
      documentedAnimalIds: [17],
      ownedGearIds: ['headlamp'],
      journey,
    };
    writeGameSave(storage, saved);

    expect(readGameSave(storage)).toEqual(saved);
    expect(JSON.parse(storage.value ?? 'null').journey.legs.map((leg: { days: number }) => leg.days)).toEqual([6, 6, 5]);
  });

  it('writes a clean initial save when the player resets', () => {
    const storage = new MemorySaveStorage();
    writeGameSave(storage, { ...createInitialSave(), budget: 0, day: 8 });

    expect(resetGameSave(storage)).toEqual(createInitialSave());
    expect(JSON.parse(storage.value ?? 'null')).toEqual(createInitialSave());
  });

  it('resets and replaces a corrupt save instead of throwing', () => {
    const storage = new MemorySaveStorage();
    storage.value = '{not valid json';

    expect(readGameSave(storage)).toEqual(createInitialSave());
    expect(JSON.parse(storage.value ?? 'null')).toEqual(createInitialSave());
  });

  it('returns a fresh save when corrupt progress cannot be rewritten', () => {
    const storage = new UnwritableSaveStorage();

    expect(readGameSave(storage)).toEqual(createInitialSave());
    expect(resetGameSave(storage)).toEqual(createInitialSave());
  });

  it('resets saves with an unsupported schema version', () => {
    const storage = new MemorySaveStorage();
    storage.value = JSON.stringify({ ...createInitialSave(), schemaVersion: 6 });

    expect(readGameSave(storage)).toEqual(createInitialSave());
    expect(JSON.parse(storage.value ?? 'null')).toEqual(createInitialSave());
  });

  it('resets a save whose published paper structure is invalid', () => {
    const validAnimal = { animalId: 33, level: 'studied' as const };
    const invalidPapers = [
      { id: '', day: 7, grant: 100, reputation: 2, animals: [validAnimal] },
      { id: 'paper-1', day: 7, grant: 100, reputation: 2, animals: [] },
      { id: 'paper-1', day: 7, grant: 100, reputation: 2, animals: [validAnimal, { ...validAnimal }] },
      { id: 'paper-1', day: 7, grant: 100, reputation: 2, animals: [
        validAnimal,
        { animalId: 34, level: 'studied' as const },
        { animalId: 35, level: 'studied' as const },
        { animalId: 36, level: 'studied' as const },
        { animalId: 37, level: 'studied' as const },
        { animalId: 38, level: 'studied' as const },
      ] },
      { id: 'paper-1', day: 7, grant: 100, reputation: 2, animals: [{ animalId: 0, level: 'studied' as const }] },
      { id: 'paper-1', day: 0, grant: 100, reputation: 2, animals: [validAnimal] },
    ];

    invalidPapers.forEach((paper) => {
      const storage = new MemorySaveStorage();
      storage.value = JSON.stringify({ ...createInitialSave(), papers: [paper] });
      expect(readGameSave(storage)).toEqual(createInitialSave());
    });
  });

  it('resets a save whose field notes or reputation are out of range', () => {
    const validNote = {
      animalId: 33,
      points: 6,
      level: 'studied' as const,
      firstDayMet: 5,
      lastResearchedDay: 7,
      destinationId: 'amazon',
      methods: ['Wait and observe'],
      publishedLevel: null,
    };
    const invalidSaves = [
      { ...createInitialSave(), reputation: 101 },
      { ...createInitialSave(), fieldNotes: { '33': { ...validNote, lastResearchedDay: 4 } } },
      { ...createInitialSave(), fieldNotes: { '33': { ...validNote, firstDayMet: 0 } } },
      { ...createInitialSave(), fieldNotes: { '0': { ...validNote, animalId: 0 } } },
    ];

    invalidSaves.forEach((save) => {
      const storage = new MemorySaveStorage();
      storage.value = JSON.stringify(save);
      expect(readGameSave(storage)).toEqual(createInitialSave());
    });
  });

  it('peeks a valid save without rewriting storage and ignores a corrupt save', () => {
    const storage = new MemorySaveStorage();
    const saved = { ...createInitialSave(), budget: 1875, day: 4 };
    writeGameSave(storage, saved);

    expect(peekGameSave(storage)).toEqual(saved);
    expect(JSON.parse(storage.value ?? 'null')).toEqual(saved);

    storage.value = '{not valid json';
    expect(peekGameSave(storage)).toBeNull();
    expect(storage.value).toBe('{not valid json');
  });

  it('peeks a current save with the previous handling label without rewriting storage', () => {
    const storage = new MemorySaveStorage();
    storage.value = JSON.stringify({
      ...createInitialSave(),
      fieldNotes: {
        '33': {
          animalId: 33,
          points: 3,
          level: 'sighted',
          firstDayMet: 4,
          lastResearchedDay: 4,
          destinationId: 'scottish-highlands',
          methods: ['Yoink it'],
          publishedLevel: null,
        },
      },
    });

    expect(peekGameSave(storage)?.fieldNotes['33']?.methods).toEqual(['Handle with care']);
    expect(JSON.parse(storage.value ?? 'null').fieldNotes['33'].methods).toEqual(['Yoink it']);
  });

  it('resets a save whose paper level, grant, field-note publication, or budget is invalid', () => {
    const validNote = {
      animalId: 33,
      points: 6,
      level: 'studied' as const,
      firstDayMet: 5,
      lastResearchedDay: 7,
      destinationId: 'amazon',
      methods: ['Wait and observe'],
      publishedLevel: 'studied' as const,
    };
    const invalidSaves = [
      {
        ...createInitialSave(),
        papers: [{ id: 'paper-1', day: 7, grant: 100, reputation: 2, animals: [{ animalId: 33, level: 'draft' }] }],
      },
      {
        ...createInitialSave(),
        papers: [{ id: 'paper-1', day: 7, grant: 100.5, reputation: 2, animals: [{ animalId: 33, level: 'studied' as const }] }],
      },
      {
        ...createInitialSave(),
        papers: [{ id: 'paper-1', day: 7, grant: 100, reputation: 2.5, animals: [{ animalId: 33, level: 'studied' as const }] }],
      },
      { ...createInitialSave(), fieldNotes: { '33': { ...validNote, publishedLevel: 'draft' } } },
      { ...createInitialSave(), budget: -1 },
      {
        ...createInitialSave(),
        journey: { ...createOutboundJourney(DESTINATIONS[0], ['headlamp'], 4, 2, 357), stage: 'lost' },
      },
    ];

    invalidSaves.forEach((save) => {
      const storage = new MemorySaveStorage();
      storage.value = JSON.stringify(save);
      expect(readGameSave(storage)).toEqual(createInitialSave());
    });
  });

  it('loads a save at the reputation ceiling and resets remaining out-of-range progress fields', () => {
    const storage = new MemorySaveStorage();
    const valid = { ...createInitialSave(), reputation: 100, grantsEarned: 40, documentedAnimalIds: [33], ownedGearIds: ['headlamp'] };
    writeGameSave(storage, valid);
    expect(readGameSave(storage)).toEqual(valid);

    const validNote = {
      animalId: 33,
      points: 6,
      level: 'studied' as const,
      firstDayMet: 5,
      lastResearchedDay: 7,
      destinationId: 'amazon',
      methods: ['Wait and observe'],
      publishedLevel: null,
    };
    const journey = createOutboundJourney(DESTINATIONS[0], ['headlamp'], 4, 2, 357);
    const invalidSaves = [
      { ...createInitialSave(), grantsEarned: -1 },
      { ...createInitialSave(), grantsEarned: 1.5 },
      { ...createInitialSave(), documentedAnimalIds: [0] },
      { ...createInitialSave(), ownedGearIds: [12] },
      { ...createInitialSave(), day: 0 },
      { ...createInitialSave(), reputation: -1 },
      { ...createInitialSave(), fieldNotes: { '33': { ...validNote, animalId: 34 } } },
      { ...createInitialSave(), journey: { ...journey, currentLegIndex: journey.legs.length } },
    ];

    invalidSaves.forEach((save) => {
      const nextStorage = new MemorySaveStorage();
      nextStorage.value = JSON.stringify(save);
      expect(readGameSave(nextStorage)).toEqual(createInitialSave());
    });
  });

  it('resets a current field day that is missing its visited route', () => {
    const storage = new MemorySaveStorage();
    const baseCamp = {
      ...createOutboundJourney(DESTINATIONS[0], ['headlamp'], 3, 2, 357),
      stage: 'basecamp' as const,
      pendingEventId: null,
    };
    const journey = createFieldDay(baseCamp, 12, 731);
    const { visitedNodeIds: _visitedNodeIds, ...expeditionWithoutRoute } = journey.expedition!;
    storage.value = JSON.stringify({
      ...createInitialSave(),
      day: 12,
      journey: { ...journey, expedition: expeditionWithoutRoute },
    });

    expect(readGameSave(storage)).toEqual(createInitialSave());
  });

  it('peeks a migrated legacy save without rewriting storage and ignores an unsupported schema', () => {
    const storage = new MemorySaveStorage();
    const legacy = {
      schemaVersion: 1,
      instituteName: 'Vienna Field Institute',
      budget: 1730,
      reputation: 68,
      day: 9,
      documentedAnimalIds: [17],
    };
    storage.value = JSON.stringify(legacy);

    expect(peekGameSave(storage)).toMatchObject({
      schemaVersion: 5,
      budget: 1730,
      reputation: 68,
      day: 9,
      documentedAnimalIds: [17],
    });
    expect(JSON.parse(storage.value ?? 'null')).toEqual(legacy);

    storage.value = JSON.stringify({ ...createInitialSave(), schemaVersion: 6 });
    expect(peekGameSave(storage)).toBeNull();
    expect(JSON.parse(storage.value ?? 'null').schemaVersion).toBe(6);
  });

  it('resets a save whose journey resources, field-day animals, note methods, day, or paper grant are invalid', () => {
    const validNote = {
      animalId: 33,
      points: 6,
      level: 'studied' as const,
      firstDayMet: 5,
      lastResearchedDay: 7,
      destinationId: 'amazon',
      methods: ['Wait and observe'],
      publishedLevel: null,
    };
    const journey = createOutboundJourney(DESTINATIONS[0], ['headlamp'], 4, 2, 357);
    const baseCamp = { ...journey, stage: 'basecamp' as const, pendingEventId: null };
    const fieldDay = createFieldDay(baseCamp, 12, 731);
    const invalidSaves = [
      { ...createInitialSave(), journey: { ...journey, food: -1 } },
      { ...createInitialSave(), journey: { ...journey, energy: -1 } },
      { ...createInitialSave(), journey: { ...journey, batteries: -1 } },
      {
        ...createInitialSave(),
        day: 12,
        journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, seenAnimalIds: [0] } },
      },
      { ...createInitialSave(), fieldNotes: { '33': { ...validNote, methods: [1] } } },
      { ...createInitialSave(), day: 1.5 },
      {
        ...createInitialSave(),
        papers: [{ id: 'paper-1', day: 7, grant: -1, reputation: 2, animals: [{ animalId: 33, level: 'studied' as const }] }],
      },
    ];

    invalidSaves.forEach((save) => {
      const storage = new MemorySaveStorage();
      storage.value = JSON.stringify(save);
      expect(readGameSave(storage)).toEqual(createInitialSave());
    });

    const legacyStorage = new MemorySaveStorage();
    legacyStorage.value = JSON.stringify({
      schemaVersion: 1,
      instituteName: 'Vienna Field Institute',
      budget: 1730,
      reputation: 101,
      day: 9,
      documentedAnimalIds: [17],
    });
    expect(readGameSave(legacyStorage)).toEqual(createInitialSave());
  });

  it('resets a current field day whose status, hours, or animals met are invalid', () => {
    const baseCamp = {
      ...createOutboundJourney(DESTINATIONS[0], ['headlamp'], 3, 2, 357),
      stage: 'basecamp' as const,
      pendingEventId: null,
    };
    const journey = createFieldDay(baseCamp, 12, 731);
    const invalidSaves = [
      { ...createInitialSave(), day: 12, journey: { ...journey, expedition: { ...journey.expedition!, status: 'paused' } } },
      { ...createInitialSave(), day: 12, journey: { ...journey, expedition: { ...journey.expedition!, hoursRemaining: -1 } } },
      { ...createInitialSave(), day: 12, journey: { ...journey, expedition: { ...journey.expedition!, animalsMet: [0] } } },
    ];

    invalidSaves.forEach((save) => {
      const storage = new MemorySaveStorage();
      storage.value = JSON.stringify(save);
      expect(readGameSave(storage)).toEqual(createInitialSave());
    });
  });

  it('resets a field day whose pending encounter has no animal id', () => {
    const journey = createOutboundJourney(DESTINATIONS[0], ['headlamp'], 4, 2, 357);
    const baseCamp = { ...journey, stage: 'basecamp' as const, pendingEventId: null };
    const fieldDay = createFieldDay(baseCamp, 12, 731);
    const invalidSaves = [
      {
        ...createInitialSave(),
        day: 12,
        journey: { ...fieldDay, expedition: { ...fieldDay.expedition!, pendingEncounter: { commonName: 'Chamois' } } },
      },
      {
        ...createInitialSave(),
        journey: { ...journey, currentLegIndex: -1 },
      },
    ];

    invalidSaves.forEach((save) => {
      const storage = new MemorySaveStorage();
      storage.value = JSON.stringify(save);
      expect(readGameSave(storage)).toEqual(createInitialSave());
    });
  });

  it('resets a current field day whose trail, seed, weather, bonus, or energy is invalid', () => {
    const baseCamp = {
      ...createOutboundJourney(DESTINATIONS[0], ['headlamp'], 3, 2, 357),
      stage: 'basecamp' as const,
      pendingEventId: null,
    };
    const journey = createFieldDay(baseCamp, 12, 731);
    const expedition = journey.expedition!;
    const invalidSaves = [
      {
        ...createInitialSave(),
        day: 12,
        journey: {
          ...journey,
          expedition: {
            ...expedition,
            trail: { ...expedition.trail, startNode: { ...expedition.trail.startNode, phase: 'dawn' } },
          },
        },
      },
      { ...createInitialSave(), day: 12, journey: { ...journey, expedition: { ...expedition, seed: 1.5 } } },
      { ...createInitialSave(), day: 12, journey: { ...journey, expedition: { ...expedition, pendingWeather: 3 } } },
      { ...createInitialSave(), day: 12, journey: { ...journey, expedition: { ...expedition, quietSpotBonus: 'yes' } } },
      { ...createInitialSave(), day: 12, journey: { ...journey, expedition: { ...expedition, energy: -1 } } },
    ];

    invalidSaves.forEach((save) => {
      const storage = new MemorySaveStorage();
      storage.value = JSON.stringify(save);
      expect(readGameSave(storage)).toEqual(createInitialSave());
    });
  });

  it('resets a save whose field-day resources, note points, paper reputation, or journey generator state is invalid', () => {
    const validNote = {
      animalId: 33,
      points: 6,
      level: 'studied' as const,
      firstDayMet: 5,
      lastResearchedDay: 7,
      destinationId: 'amazon',
      methods: ['Wait and observe'],
      publishedLevel: null,
    };
    const journey = createOutboundJourney(DESTINATIONS[0], ['headlamp'], 4, 2, 357);
    const baseCamp = { ...journey, stage: 'basecamp' as const, pendingEventId: null };
    const fieldDay = createFieldDay(baseCamp, 12, 731);
    const expedition = fieldDay.expedition!;
    const invalidSaves = [
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, batteries: -1 } } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, researchPointsGained: -1 } } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, resourcesUsed: { ...expedition.resourcesUsed, food: -1 } } } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, dayStarted: 0 } } },
      { ...createInitialSave(), journey: { ...journey, randomState: 1.5 } },
      { ...createInitialSave(), fieldNotes: { '33': { ...validNote, points: -1 } } },
      { ...createInitialSave(), fieldNotes: { '33': { ...validNote, level: 'draft' } } },
      {
        ...createInitialSave(),
        papers: [{ id: 'paper-1', day: 7, grant: 100, reputation: -1, animals: [{ animalId: 33, level: 'studied' as const }] }],
      },
      {
        ...createInitialSave(),
        day: 12,
        journey: {
          ...fieldDay,
          expedition: {
            ...expedition,
            trail: { ...expedition.trail, startNode: { ...expedition.trail.startNode, connectsTo: [1] } },
          },
        },
      },
    ];

    invalidSaves.forEach((save) => {
      const storage = new MemorySaveStorage();
      storage.value = JSON.stringify(save);
      expect(readGameSave(storage)).toEqual(createInitialSave());
    });
  });

  it('resets a save whose journey legs, notes, papers, or field-day lists are invalid', () => {
    const journey = createOutboundJourney(DESTINATIONS[0], ['headlamp'], 4, 2, 357);
    const baseCamp = { ...journey, stage: 'basecamp' as const, pendingEventId: null };
    const fieldDay = createFieldDay(baseCamp, 12, 731);
    const expedition = fieldDay.expedition!;
    const invalidSaves = [
      { ...createInitialSave(), journey: { ...journey, legs: [{ ...journey.legs[0], to: 12 }] } },
      { ...createInitialSave(), journey: { ...journey, legs: [{ ...journey.legs[0], days: -1 }] } },
      { ...createInitialSave(), fieldNotes: null },
      { ...createInitialSave(), papers: { id: 'paper-1' } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, trail: { ...expedition.trail, rows: {} } } } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, lastOutcome: 'tired' } } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, summary: 'done' } } },
    ];

    invalidSaves.forEach((save) => {
      const storage = new MemorySaveStorage();
      storage.value = JSON.stringify(save);
      expect(readGameSave(storage)).toEqual(createInitialSave());
    });
  });

  it('resets invalid legacy saves instead of migrating corrupt progress', () => {
    const invalidLegacySaves = [
      {
        schemaVersion: 2,
        instituteName: 'Vienna Field Institute',
        budget: 1730,
        reputation: 31,
        day: 9,
        documentedAnimalIds: [17],
        ownedGearIds: ['headlamp'],
        journey: { ...createOutboundJourney(DESTINATIONS[0], ['headlamp'], 4, 2, 357), food: -1 },
      },
      {
        schemaVersion: 3,
        instituteName: 'Vienna Field Institute',
        budget: 1730,
        reputation: 31,
        day: 12,
        documentedAnimalIds: [17],
        ownedGearIds: ['headlamp'],
        journey: null,
        fieldNotes: {
          '33': {
            animalId: 33,
            points: 8,
            level: 'fully documented',
            firstDayMet: 8,
            destinationId: 'amazon',
            methods: ['Wait and observe'],
            status: 'published',
          },
        },
      },
      { ...createInitialSave(), schemaVersion: 4, reputation: 101 },
    ];

    invalidLegacySaves.forEach((save) => {
      const storage = new MemorySaveStorage();
      storage.value = JSON.stringify(save);
      expect(readGameSave(storage)).toEqual(createInitialSave());
    });
  });

  it('resets a save whose remaining journey, field-day, note, or institute fields are invalid', () => {
    const validNote = {
      animalId: 33,
      points: 6,
      level: 'studied' as const,
      firstDayMet: 5,
      lastResearchedDay: 7,
      destinationId: 'amazon',
      methods: ['Wait and observe'],
      publishedLevel: null,
    };
    const journey = createOutboundJourney(DESTINATIONS[0], ['headlamp'], 4, 2, 357);
    const baseCamp = { ...journey, stage: 'basecamp' as const, pendingEventId: null };
    const fieldDay = createFieldDay(baseCamp, 12, 731);
    const expedition = fieldDay.expedition!;
    const invalidSaves = [
      { ...createInitialSave(), instituteName: 12 },
      { ...createInitialSave(), fieldNotes: { '33': { ...validNote, destinationId: 12 } } },
      { ...createInitialSave(), journey: { ...journey, destinationId: 12 } },
      { ...createInitialSave(), journey: { ...journey, gearIds: [12] } },
      { ...createInitialSave(), journey: { ...journey, pendingEventId: 12 } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, randomState: 1.5 } } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, currentNodeId: 12 } } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, currentRow: 1.5 } } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, choicesMade: [1] } } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, seenAnimalIds: [-1] } } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, animalsMet: [-1] } } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, visitedNodeIds: [1] } } },
      {
        ...createInitialSave(),
        day: 12,
        journey: { ...fieldDay, expedition: { ...expedition, resourcesUsed: { ...expedition.resourcesUsed, energy: -1 } } },
      },
      {
        ...createInitialSave(),
        day: 12,
        journey: { ...fieldDay, expedition: { ...expedition, resourcesUsed: { ...expedition.resourcesUsed, batteries: -1 } } },
      },
      {
        ...createInitialSave(),
        day: 12,
        journey: { ...fieldDay, expedition: { ...expedition, pendingEncounter: { id: '33' } } },
      },
    ];

    invalidSaves.forEach((save) => {
      const storage = new MemorySaveStorage();
      storage.value = JSON.stringify(save);
      expect(readGameSave(storage)).toEqual(createInitialSave());
    });
  });

  it('resets a save whose remaining journey, list, or institute fields are invalid', () => {
    const journey = createOutboundJourney(DESTINATIONS[0], ['headlamp'], 4, 2, 357);
    const baseCamp = { ...journey, stage: 'basecamp' as const, pendingEventId: null };
    const fieldDay = createFieldDay(baseCamp, 12, 731);
    const expedition = fieldDay.expedition!;
    const { expedition: _expedition, ...journeyWithoutExpedition } = journey;
    const { papers: _papers, ...saveWithoutPapers } = createInitialSave();
    const { grantsEarned: _grantsEarned, ...saveWithoutGrants } = createInitialSave();
    const invalidSaves = [
      { ...createInitialSave(), journey: { ...journey, selectedEventEffect: 'delay' } },
      { ...createInitialSave(), journey: { ...journey, legs: null } },
      { ...createInitialSave(), journey: { ...journey, legs: [], currentLegIndex: 0 } },
      { ...createInitialSave(), journey: { ...journey, currentLegIndex: 1.5 } },
      { ...createInitialSave(), journey: journeyWithoutExpedition },
      { ...createInitialSave(), documentedAnimalIds: '17' },
      { ...createInitialSave(), ownedGearIds: 'headlamp' },
      { ...createInitialSave(), budget: null },
      saveWithoutPapers,
      saveWithoutGrants,
      {
        ...createInitialSave(),
        day: 12,
        journey: {
          ...fieldDay,
          expedition: {
            ...expedition,
            trail: { ...expedition.trail, backToCamp: { ...expedition.trail.backToCamp, phase: 'dawn' } },
          },
        },
      },
    ];

    invalidSaves.forEach((save) => {
      const storage = new MemorySaveStorage();
      storage.value = JSON.stringify(save);
      expect(readGameSave(storage)).toEqual(createInitialSave());
    });
  });

  it('resets a save whose remaining identity, list, paper, or infinite resource fields are invalid', () => {
    const validNote = {
      animalId: 33,
      points: 6,
      level: 'studied' as const,
      firstDayMet: 5,
      lastResearchedDay: 7,
      destinationId: 'amazon',
      methods: ['Wait and observe'],
      publishedLevel: null,
    };
    const journey = createOutboundJourney(DESTINATIONS[0], ['headlamp'], 4, 2, 357);
    const baseCamp = { ...journey, stage: 'basecamp' as const, pendingEventId: null };
    const fieldDay = createFieldDay(baseCamp, 12, 731);
    const expedition = fieldDay.expedition!;
    const { publishedLevel: _publishedLevel, ...noteWithoutPublishedLevel } = validNote;
    const { gearIds: _gearIds, ...journeyWithoutGear } = journey;
    const { pendingEventId: _pendingEventId, ...journeyWithoutPendingEvent } = journey;
    const { selectedEventEffect: _selectedEventEffect, ...journeyWithoutEffect } = journey;
    const { food: _food, ...journeyWithoutFood } = journey;
    const invalidSaves = [
      { ...createInitialSave(), documentedAnimalIds: [1.5] },
      { ...createInitialSave(), documentedAnimalIds: [-1] },
      { ...createInitialSave(), fieldNotes: { '33': { ...validNote, lastResearchedDay: 7.5 } } },
      { ...createInitialSave(), fieldNotes: { '33': { ...validNote, methods: 'Wait and observe' } } },
      { ...createInitialSave(), fieldNotes: { '33': noteWithoutPublishedLevel } },
      { ...createInitialSave(), papers: [{ id: 1, day: 7, grant: 100, reputation: 2, animals: [{ animalId: 33, level: 'studied' as const }] }] },
      { ...createInitialSave(), papers: [{ id: 'paper-1', day: 7.5, grant: 100, reputation: 2, animals: [{ animalId: 33, level: 'studied' as const }] }] },
      { ...createInitialSave(), papers: [{ id: 'paper-1', day: 7, grant: 100, reputation: 2, animals: { animalId: 33, level: 'studied' as const } }] },
      { ...createInitialSave(), journey: journeyWithoutGear },
      { ...createInitialSave(), journey: journeyWithoutPendingEvent },
      { ...createInitialSave(), journey: journeyWithoutEffect },
      { ...createInitialSave(), journey: journeyWithoutFood },
      { ...createInitialSave(), journey: { ...journey, legs: journey.legs.map(({ from: _from, ...leg }) => leg) } },
      {
        ...createInitialSave(),
        day: 12,
        journey: {
          ...fieldDay,
          expedition: {
            ...expedition,
            trail: { ...expedition.trail, startNode: { ...expedition.trail.startNode, id: 12 } },
          },
        },
      },
      {
        ...createInitialSave(),
        day: 12,
        journey: {
          ...fieldDay,
          expedition: {
            ...expedition,
            trail: { ...expedition.trail, startNode: { ...expedition.trail.startNode, label: 12 } },
          },
        },
      },
      {
        ...createInitialSave(),
        day: 12,
        journey: {
          ...fieldDay,
          expedition: {
            ...expedition,
            trail: { ...expedition.trail, startNode: { ...expedition.trail.startNode, row: 1.5 } },
          },
        },
      },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, choicesMade: 'wait' } } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, seenAnimalIds: 33 } } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, animalsMet: 33 } } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, visitedNodeIds: 'trailhead' } } },
    ];

    invalidSaves.forEach((save) => {
      const storage = new MemorySaveStorage();
      storage.value = JSON.stringify(save);
      expect(readGameSave(storage)).toEqual(createInitialSave());
    });

    const infiniteBudget = new MemorySaveStorage();
    infiniteBudget.value = JSON.stringify(createInitialSave()).replace('"budget":2400', '"budget":1e999');
    expect(readGameSave(infiniteBudget)).toEqual(createInitialSave());

    const infiniteReputation = new MemorySaveStorage();
    infiniteReputation.value = JSON.stringify(createInitialSave()).replace('"reputation":0', '"reputation":1e999');
    expect(readGameSave(infiniteReputation)).toEqual(createInitialSave());
  });

  it('resets a save whose paper animal ids, trail rows, or required progress fields are invalid', () => {
    const journey = createOutboundJourney(DESTINATIONS[0], ['headlamp'], 4, 2, 357);
    const baseCamp = { ...journey, stage: 'basecamp' as const, pendingEventId: null };
    const fieldDay = createFieldDay(baseCamp, 12, 731);
    const expedition = fieldDay.expedition!;
    const { instituteName: _instituteName, ...saveWithoutInstitute } = createInitialSave();
    const { budget: _budget, ...saveWithoutBudget } = createInitialSave();
    const { day: _day, ...saveWithoutDay } = createInitialSave();
    const { fieldNotes: _fieldNotes, ...saveWithoutNotes } = createInitialSave();
    const { ownedGearIds: _ownedGearIds, ...saveWithoutGear } = createInitialSave();
    const { documentedAnimalIds: _documentedAnimalIds, ...saveWithoutDocumented } = createInitialSave();
    const invalidSaves = [
      { ...createInitialSave(), papers: [{ id: 'paper-1', day: 7, grant: 100, reputation: 2, animals: [{ animalId: 1.5, level: 'studied' as const }] }] },
      { ...createInitialSave(), papers: [{ id: 'paper-1', day: 7, grant: 100, reputation: 2, animals: [{ animalId: -1, level: 'studied' as const }] }] },
      saveWithoutInstitute,
      saveWithoutBudget,
      saveWithoutDay,
      saveWithoutNotes,
      saveWithoutGear,
      saveWithoutDocumented,
      {
        ...createInitialSave(),
        day: 12,
        journey: {
          ...fieldDay,
          expedition: {
            ...expedition,
            trail: { ...expedition.trail, rows: expedition.trail.rows.map((row, index) => index === 0 ? [...row, { id: 12 }] : row) },
          },
        },
      },
      {
        ...createInitialSave(),
        day: 12,
        journey: {
          ...fieldDay,
          expedition: {
            ...expedition,
            trail: { ...expedition.trail, startNode: null },
          },
        },
      },
      {
        ...createInitialSave(),
        day: 12,
        journey: {
          ...fieldDay,
          expedition: { ...expedition, trail: null },
        },
      },
      { ...createInitialSave(), fieldNotes: { '33': { animalId: 33, points: 6, level: 'studied', firstDayMet: 5.5, lastResearchedDay: 7, destinationId: 'amazon', methods: ['Wait and observe'], publishedLevel: null } } },
      { ...createInitialSave(), papers: [{ id: 'paper-1', day: 7, grant: 100, reputation: 2, animals: [{ animalId: 33, level: 'studied' as const, firstDayMet: 5.5 }] }] },
      { ...createInitialSave(), journey: { ...journey, legs: journey.legs.map(({ transportType: _transportType, ...leg }) => leg) } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, pendingWeather: undefined } } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, resourcesUsed: undefined } } },
      {
        ...createInitialSave(),
        day: 12,
        journey: {
          ...fieldDay,
          expedition: {
            ...expedition,
            trail: { ...expedition.trail, startNode: { ...expedition.trail.startNode, type: undefined } },
          },
        },
      },
    ];

    invalidSaves.forEach((save) => {
      const storage = new MemorySaveStorage();
      storage.value = JSON.stringify(save);
      expect(readGameSave(storage)).toEqual(createInitialSave());
    });
  });

  it('resets a save whose remaining required journey, field-day, note, or paper fields are missing', () => {
    const validNote = {
      animalId: 33,
      points: 6,
      level: 'studied' as const,
      firstDayMet: 5,
      lastResearchedDay: 7,
      destinationId: 'amazon',
      methods: ['Wait and observe'],
      publishedLevel: null,
    };
    const journey = createOutboundJourney(DESTINATIONS[0], ['headlamp'], 4, 2, 357);
    const baseCamp = { ...journey, stage: 'basecamp' as const, pendingEventId: null };
    const fieldDay = createFieldDay(baseCamp, 12, 731);
    const expedition = fieldDay.expedition!;
    const { reputation: _reputation, ...saveWithoutReputation } = createInitialSave();
    const { journey: _journey, ...saveWithoutJourney } = createInitialSave();
    const { energy: _energy, ...journeyWithoutEnergy } = journey;
    const { batteries: _batteries, ...journeyWithoutBatteries } = journey;
    const { randomState: _randomState, ...journeyWithoutRandomState } = journey;
    const { lastResearchedDay: _lastResearchedDay, ...noteWithoutLastDay } = validNote;
    const { hoursRemaining: _hoursRemaining, ...expeditionWithoutHours } = expedition;
    const { pendingEncounter: _pendingEncounter, ...expeditionWithoutEncounter } = expedition;
    const { seenAnimalIds: _seenAnimalIds, ...expeditionWithoutSeen } = expedition;
    const { summary: _summary, ...expeditionWithoutSummary } = expedition;
    const { lastOutcome: _lastOutcome, ...expeditionWithoutOutcome } = expedition;
    const invalidSaves = [
      saveWithoutReputation,
      saveWithoutJourney,
      { ...createInitialSave(), journey: journeyWithoutEnergy },
      { ...createInitialSave(), journey: journeyWithoutBatteries },
      { ...createInitialSave(), journey: journeyWithoutRandomState },
      { ...createInitialSave(), fieldNotes: { '33': noteWithoutLastDay } },
      { ...createInitialSave(), papers: [{ id: 'paper-1', day: 7, reputation: 2, animals: [{ animalId: 33, level: 'studied' as const }] }] },
      { ...createInitialSave(), papers: [{ id: 'paper-1', day: 7, grant: 100, animals: [{ animalId: 33, level: 'studied' as const }] }] },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: expeditionWithoutHours } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: expeditionWithoutEncounter } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: expeditionWithoutSeen } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: expeditionWithoutSummary } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: expeditionWithoutOutcome } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, seenAnimalIds: [1.5] } } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, animalsMet: [1.5] } } },
    ];

    invalidSaves.forEach((save) => {
      const storage = new MemorySaveStorage();
      storage.value = JSON.stringify(save);
      expect(readGameSave(storage)).toEqual(createInitialSave());
    });
  });

  it('resets a save whose remaining required trail, note, paper, or progress fields are missing', () => {
    const validNote = {
      animalId: 33,
      points: 6,
      level: 'studied' as const,
      firstDayMet: 5,
      lastResearchedDay: 7,
      destinationId: 'amazon',
      methods: ['Wait and observe'],
      publishedLevel: null,
    };
    const journey = createOutboundJourney(DESTINATIONS[0], ['headlamp'], 4, 2, 357);
    const baseCamp = { ...journey, stage: 'basecamp' as const, pendingEventId: null };
    const fieldDay = createFieldDay(baseCamp, 12, 731);
    const expedition = fieldDay.expedition!;
    const { schemaVersion: _schemaVersion, ...saveWithoutSchema } = createInitialSave();
    const { stage: _stage, ...journeyWithoutStage } = journey;
    const { destinationId: _destinationId, ...journeyWithoutDestination } = journey;
    const { currentLegIndex: _currentLegIndex, ...journeyWithoutLegIndex } = journey;
    const { status: _status, ...expeditionWithoutStatus } = expedition;
    const { seed: _seed, ...expeditionWithoutSeed } = expedition;
    const { randomState: _expeditionRandomState, ...expeditionWithoutRandomState } = expedition;
    const { dayStarted: _dayStarted, ...expeditionWithoutDayStarted } = expedition;
    const { currentNodeId: _currentNodeId, ...expeditionWithoutCurrentNode } = expedition;
    const { currentRow: _currentRow, ...expeditionWithoutCurrentRow } = expedition;
    const { quietSpotBonus: _quietSpotBonus, ...expeditionWithoutBonus } = expedition;
    const { choicesMade: _choicesMade, ...expeditionWithoutChoices } = expedition;
    const { animalsMet: _animalsMet, ...expeditionWithoutAnimalsMet } = expedition;
    const { researchPointsGained: _researchPointsGained, ...expeditionWithoutResearch } = expedition;
    const { rows: _rows, ...trailWithoutRows } = expedition.trail;
    const { backToCamp: _backToCamp, ...trailWithoutCamp } = expedition.trail;
    const { connectsTo: _connectsTo, ...startWithoutLinks } = expedition.trail.startNode;
    const { animalId: _animalId, ...noteWithoutAnimalId } = validNote;
    const { points: _points, ...noteWithoutPoints } = validNote;
    const { level: _level, ...noteWithoutLevel } = validNote;
    const { firstDayMet: _firstDayMet, ...noteWithoutFirstDay } = validNote;
    const { destinationId: _noteDestinationId, ...noteWithoutDestination } = validNote;
    const { methods: _methods, ...noteWithoutMethods } = validNote;
    const remainingInvalidSaves = [
      saveWithoutSchema,
      { ...createInitialSave(), budget: '2400' },
      { ...createInitialSave(), reputation: '0' },
      { ...createInitialSave(), day: '1' },
      { ...createInitialSave(), journey: journeyWithoutStage },
      { ...createInitialSave(), journey: journeyWithoutDestination },
      { ...createInitialSave(), journey: journeyWithoutLegIndex },
      { ...createInitialSave(), journey: { ...journey, food: '4' } },
      { ...createInitialSave(), journey: { ...journey, energy: '100' } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: expeditionWithoutStatus } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: expeditionWithoutSeed } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: expeditionWithoutRandomState } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: expeditionWithoutDayStarted } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: expeditionWithoutCurrentNode } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: expeditionWithoutCurrentRow } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: expeditionWithoutBonus } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: expeditionWithoutChoices } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: expeditionWithoutAnimalsMet } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: expeditionWithoutResearch } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, resourcesUsed: { energy: 0, batteries: 0 } } } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, resourcesUsed: { food: 1, batteries: 0 } } } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, resourcesUsed: { food: 1, energy: 0 } } } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, trail: trailWithoutRows } } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, trail: trailWithoutCamp } } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, trail: { ...expedition.trail, startNode: startWithoutLinks } } } },
      { ...createInitialSave(), fieldNotes: { '33': noteWithoutAnimalId } },
      { ...createInitialSave(), fieldNotes: { '33': noteWithoutPoints } },
      { ...createInitialSave(), fieldNotes: { '33': noteWithoutLevel } },
      { ...createInitialSave(), fieldNotes: { '33': noteWithoutFirstDay } },
      { ...createInitialSave(), fieldNotes: { '33': noteWithoutDestination } },
      { ...createInitialSave(), fieldNotes: { '33': noteWithoutMethods } },
      { ...createInitialSave(), fieldNotes: { amazon: validNote } },
      { ...createInitialSave(), papers: [{ day: 7, grant: 100, reputation: 2, animals: [{ animalId: 33, level: 'studied' as const }] }] },
      { ...createInitialSave(), papers: [{ id: 'paper-1', grant: 100, reputation: 2, animals: [{ animalId: 33, level: 'studied' as const }] }] },
      { ...createInitialSave(), papers: [{ id: 'paper-1', day: 7, grant: 100, reputation: 2 }] },
      { ...createInitialSave(), papers: [{ id: 'paper-1', day: 7, grant: 100, reputation: 2, animals: [{ animalId: 33 }] }] },
      { ...createInitialSave(), papers: [{ id: 'paper-1', day: 7, grant: 100, reputation: 2, animals: [{ level: 'studied' as const }] }] },
    ];

    remainingInvalidSaves.forEach((save) => {
      const storage = new MemorySaveStorage();
      storage.value = JSON.stringify(save);
      expect(readGameSave(storage)).toEqual(createInitialSave());
    });
  });

  it('resets a save whose remaining journey legs, field-day resources, or trail identity fields are missing', () => {
    const journey = createOutboundJourney(DESTINATIONS[0], ['headlamp'], 4, 2, 357);
    const baseCamp = { ...journey, stage: 'basecamp' as const, pendingEventId: null };
    const fieldDay = createFieldDay(baseCamp, 12, 731);
    const expedition = fieldDay.expedition!;
    const { legs: _legs, ...journeyWithoutLegs } = journey;
    const { energy: _energy, ...expeditionWithoutEnergy } = expedition;
    const { batteries: _batteries, ...expeditionWithoutBatteries } = expedition;
    const { label: _label, ...startWithoutLabel } = expedition.trail.startNode;
    const { phase: _phase, ...startWithoutPhase } = expedition.trail.startNode;
    const { connectsTo: _connectsTo, ...campWithoutLinks } = expedition.trail.backToCamp;
    const { id: _campId, ...campWithoutId } = expedition.trail.backToCamp;
    const { type: _campType, ...campWithoutType } = expedition.trail.backToCamp;
    const { label: _campLabel, ...campWithoutLabel } = expedition.trail.backToCamp;
    const { row: _campRow, ...campWithoutRow } = expedition.trail.backToCamp;
    const { id: _startId, ...startWithoutId } = expedition.trail.startNode;
    const { phase: _campPhase, ...campWithoutPhase } = expedition.trail.backToCamp;
    const invalidSaves = [
      { ...createInitialSave(), journey: journeyWithoutLegs },
      { ...createInitialSave(), journey: { ...journey, legs: journey.legs.map(({ days: _days, ...leg }) => leg) } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: expeditionWithoutEnergy } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: expeditionWithoutBatteries } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, trail: { ...expedition.trail, startNode: startWithoutLabel } } } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, trail: { ...expedition.trail, startNode: startWithoutPhase } } } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, trail: { ...expedition.trail, backToCamp: campWithoutLinks } } } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, trail: { ...expedition.trail, backToCamp: campWithoutId } } } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, trail: { ...expedition.trail, backToCamp: campWithoutType } } } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, trail: { ...expedition.trail, backToCamp: campWithoutLabel } } } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, trail: { ...expedition.trail, backToCamp: campWithoutRow } } } },
      { ...createInitialSave(), papers: null },
      { ...createInitialSave(), fieldNotes: 'notes' },
      { ...createInitialSave(), journey: 'trip' },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: [] } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, pendingEncounter: [] } } },
      {
        ...createInitialSave(),
        day: 12,
        journey: {
          ...fieldDay,
          expedition: {
            ...expedition,
            trail: { ...expedition.trail, rows: expedition.trail.rows.map((row, index) => index === 0 ? { ...row } : row) },
          },
        },
      },
      {
        ...createInitialSave(),
        day: 12,
        journey: {
          ...fieldDay,
          expedition: {
            ...expedition,
            trail: {
              ...expedition.trail,
              rows: expedition.trail.rows.map((row, index) => {
                if (index !== 0) return row;
                const { connectsTo: _rowConnectsTo, ...nodeWithoutLinks } = row[0];
                return [nodeWithoutLinks, ...row.slice(1)];
              }),
            },
          },
        },
      },
      {
        ...createInitialSave(),
        day: 12,
        journey: {
          ...fieldDay,
          expedition: {
            ...expedition,
            trail: {
              ...expedition.trail,
              rows: expedition.trail.rows.map((row, index) => {
                if (index !== 0) return row;
                const { label: _rowLabel, ...nodeWithoutLabel } = row[0];
                return [nodeWithoutLabel, ...row.slice(1)];
              }),
            },
          },
        },
      },
      {
        ...createInitialSave(),
        day: 12,
        journey: {
          ...fieldDay,
          expedition: {
            ...expedition,
            trail: {
              ...expedition.trail,
              rows: expedition.trail.rows.map((row, index) => {
                if (index !== 0) return row;
                const { phase: _rowPhase, ...nodeWithoutPhase } = row[0];
                return [nodeWithoutPhase, ...row.slice(1)];
              }),
            },
          },
        },
      },
      { ...createInitialSave(), journey: { ...journey, batteries: '2' } },
      { ...createInitialSave(), journey: { ...journey, currentLegIndex: '0' } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, hoursRemaining: '12' } } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, energy: '100' } } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, batteries: '2' } } },
      {
        ...createInitialSave(),
        day: 12,
        journey: {
          ...fieldDay,
          expedition: {
            ...expedition,
            trail: { ...expedition.trail, startNode: startWithoutId },
          },
        },
      },
      {
        ...createInitialSave(),
        day: 12,
        journey: {
          ...fieldDay,
          expedition: {
            ...expedition,
            trail: { ...expedition.trail, backToCamp: campWithoutPhase },
          },
        },
      },
      {
        ...createInitialSave(),
        day: 12,
        journey: {
          ...fieldDay,
          expedition: {
            ...expedition,
            trail: {
              ...expedition.trail,
              rows: expedition.trail.rows.map((row, index) => {
                if (index !== 0) return row;
                const { id: _rowId, ...nodeWithoutId } = row[0];
                return [nodeWithoutId, ...row.slice(1)];
              }),
            },
          },
        },
      },
      {
        ...createInitialSave(),
        day: 12,
        journey: {
          ...fieldDay,
          expedition: {
            ...expedition,
            trail: {
              ...expedition.trail,
              rows: expedition.trail.rows.map((row, index) => {
                if (index !== 0) return row;
                const { type: _rowType, ...nodeWithoutType } = row[0];
                return [nodeWithoutType, ...row.slice(1)];
              }),
            },
          },
        },
      },
      {
        ...createInitialSave(),
        day: 12,
        journey: {
          ...fieldDay,
          expedition: {
            ...expedition,
            trail: {
              ...expedition.trail,
              rows: expedition.trail.rows.map((row, index) => {
                if (index !== 0) return row;
                const { row: _rowNumber, ...nodeWithoutRow } = row[0];
                return [nodeWithoutRow, ...row.slice(1)];
              }),
            },
          },
        },
      },
    ];

    invalidSaves.forEach((save) => {
      const storage = new MemorySaveStorage();
      storage.value = JSON.stringify(save);
      expect(readGameSave(storage)).toEqual(createInitialSave());
    });
  });

  it('resets a save whose remaining schema, grant, note, paper, or trail shapes are invalid', () => {
    const validNote = {
      animalId: 33,
      points: 6,
      level: 'studied' as const,
      firstDayMet: 5,
      lastResearchedDay: 7,
      destinationId: 'amazon',
      methods: ['Wait and observe'],
      publishedLevel: null,
    };
    const journey = createOutboundJourney(DESTINATIONS[0], ['headlamp'], 4, 2, 357);
    const baseCamp = { ...journey, stage: 'basecamp' as const, pendingEventId: null };
    const fieldDay = createFieldDay(baseCamp, 12, 731);
    const expedition = fieldDay.expedition!;
    const invalidSaves = [
      { ...createInitialSave(), schemaVersion: '5' },
      { ...createInitialSave(), grantsEarned: '0' },
      { ...createInitialSave(), fieldNotes: { '33': { ...validNote, points: '6' } } },
      {
        ...createInitialSave(),
        papers: [{ id: 'paper-1', day: 7, grant: '100', reputation: 2, animals: [{ animalId: 33, level: 'studied' as const }] }],
      },
      { ...createInitialSave(), journey: { ...journey, energy: null } },
      { ...createInitialSave(), journey: { ...journey, legs: [null] } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, dayStarted: 1.5 } } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, hoursRemaining: null } } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, pendingEncounter: 'chamois' } } },
      {
        ...createInitialSave(),
        day: 12,
        journey: { ...fieldDay, expedition: { ...expedition, trail: { ...expedition.trail, rows: [null] } } },
      },
      {
        ...createInitialSave(),
        day: 12,
        journey: {
          ...fieldDay,
          expedition: {
            ...expedition,
            trail: {
              ...expedition.trail,
              rows: expedition.trail.rows.map((row, index) => {
                if (index !== 0) return row;
                return [{ ...row[0], type: 12 }, ...row.slice(1)];
              }),
            },
          },
        },
      },
    ];

    invalidSaves.forEach((save) => {
      const storage = new MemorySaveStorage();
      storage.value = JSON.stringify(save);
      expect(readGameSave(storage)).toEqual(createInitialSave());
    });

    const arrayStorage = new MemorySaveStorage();
    arrayStorage.value = '[]';
    expect(readGameSave(arrayStorage)).toEqual(createInitialSave());
  });

  it('resets a save whose remaining bonus, encounter, grant, note, trail, or summary shapes are invalid', () => {
    const validNote = {
      animalId: 33,
      points: 6,
      level: 'studied' as const,
      firstDayMet: 5,
      lastResearchedDay: 7,
      destinationId: 'amazon',
      methods: ['Wait and observe'],
      publishedLevel: null,
    };
    const journey = createOutboundJourney(DESTINATIONS[0], ['headlamp'], 4, 2, 357);
    const baseCamp = { ...journey, stage: 'basecamp' as const, pendingEventId: null };
    const fieldDay = createFieldDay(baseCamp, 12, 731);
    const expedition = fieldDay.expedition!;
    const invalidSaves = [
      { ...createInitialSave(), grantsEarned: null },
      { ...createInitialSave(), day: Number.MAX_SAFE_INTEGER + 1 },
      { ...createInitialSave(), documentedAnimalIds: [Number.MAX_SAFE_INTEGER + 1] },
      { ...createInitialSave(), fieldNotes: { '33': { ...validNote, lastResearchedDay: '7' } } },
      { ...createInitialSave(), journey: { ...journey, legs: [{ ...journey.legs[0], from: 12 }] } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, quietSpotBonus: 1 } } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, pendingEncounter: {} } } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, summary: {} } } },
      {
        ...createInitialSave(),
        day: 12,
        journey: {
          ...fieldDay,
          expedition: {
            ...expedition,
            trail: { ...expedition.trail, startNode: { ...expedition.trail.startNode, phase: 'Night' } },
          },
        },
      },
      {
        ...createInitialSave(),
        day: 12,
        journey: {
          ...fieldDay,
          expedition: {
            ...expedition,
            trail: { ...expedition.trail, backToCamp: { ...expedition.trail.backToCamp, connectsTo: [1] } },
          },
        },
      },
      {
        ...createInitialSave(),
        day: 12,
        journey: {
          ...fieldDay,
          expedition: {
            ...expedition,
            trail: {
              ...expedition.trail,
              rows: expedition.trail.rows.map((row, index) => index === 0 ? [{ ...row[0], connectsTo: [1] }, ...row.slice(1)] : row),
            },
          },
        },
      },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, seenAnimalIds: [Number.MAX_SAFE_INTEGER + 1] } } },
      { ...createInitialSave(), day: 12, journey: { ...fieldDay, expedition: { ...expedition, animalsMet: [Number.MAX_SAFE_INTEGER + 1] } } },
      {
        ...createInitialSave(),
        day: 12,
        journey: {
          ...fieldDay,
          expedition: {
            ...expedition,
            trail: { rows: expedition.trail.rows, backToCamp: expedition.trail.backToCamp },
          },
        },
      },
      { ...createInitialSave(), journey: { ...journey, legs: [{ ...journey.legs[0], transportType: 12 }] } },
      { ...createInitialSave(), journey: { ...journey, legs: [{ ...journey.legs[0], days: '1' }] } },
    ];

    invalidSaves.forEach((save) => {
      const storage = new MemorySaveStorage();
      storage.value = JSON.stringify(save);
      expect(readGameSave(storage)).toEqual(createInitialSave());
    });
  });
});

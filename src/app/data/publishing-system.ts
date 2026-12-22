import { Destination, FieldNote, GameAnimal, JourneyState, ResearchLevel, ResearchPaper } from './game.models';
import { researchLevelWords } from './onboarding-copy';
import { PUBLISHING_CONFIG } from './publishing-data';

export interface PaperSelection {
  note: FieldNote;
  animal: GameAnimal | null;
}

export interface PaperRewardPreview {
  grant: number;
  reputation: number;
  reputationMultiplier: number;
}

const levelIndex = (level: ResearchLevel): number => PUBLISHING_CONFIG.levelOrder.indexOf(level);

export function hasNewFindings(note: FieldNote): boolean {
  return note.publishedLevel === null || levelIndex(note.level) > levelIndex(note.publishedLevel);
}

export function canPublishAtInstitute(journey: JourneyState | null): boolean {
  return journey === null;
}

function levelDifference(level: ResearchLevel, publishedLevel: ResearchLevel | null): number {
  return PUBLISHING_CONFIG.grantsByLevel[level]
    - (publishedLevel ? PUBLISHING_CONFIG.grantsByLevel[publishedLevel] : 0);
}

function reputationDifference(level: ResearchLevel, publishedLevel: ResearchLevel | null): number {
  return PUBLISHING_CONFIG.reputationByLevel[level]
    - (publishedLevel ? PUBLISHING_CONFIG.reputationByLevel[publishedLevel] : 0);
}

function rarityMultiplier(status: string | null): number {
  const normalizedStatus = status?.trim().toLocaleLowerCase('en') || 'unknown';
  return PUBLISHING_CONFIG.rarityMultipliers[normalizedStatus as keyof typeof PUBLISHING_CONFIG.rarityMultipliers] ?? 1;
}

export function calculatePaperRewards(selection: PaperSelection[], reputation: number): PaperRewardPreview {
  if (selection.length < PUBLISHING_CONFIG.paperSize.minimum || selection.length > PUBLISHING_CONFIG.paperSize.maximum) {
    throw new RangeError(`A paper must include ${PUBLISHING_CONFIG.paperSize.minimum} to ${PUBLISHING_CONFIG.paperSize.maximum} animals.`);
  }
  if (new Set(selection.map(({ note }) => note.animalId)).size !== selection.length) {
    throw new RangeError('An animal can only appear once in a paper.');
  }
  if (selection.some(({ note }) => !hasNewFindings(note))) {
    throw new RangeError(PUBLISHING_CONFIG.noNewFindingsMessage);
  }

  const reputationMultiplier = 1 + Math.min(
    Math.max(0, reputation) * PUBLISHING_CONFIG.reputationGrantBonus.perPoint,
    PUBLISHING_CONFIG.reputationGrantBonus.maximum,
  );
  const grantBeforeRounding = selection.reduce((total, { note, animal }) => (
    total + levelDifference(note.level, note.publishedLevel) * rarityMultiplier(animal?.iucnStatus ?? null) * reputationMultiplier
  ), 0);
  const baseReputation = selection.reduce((total, { note }) => (
    total + reputationDifference(note.level, note.publishedLevel)
  ), 0);
  const broadPaperReputation = selection.length >= PUBLISHING_CONFIG.broadPaper.minimumAnimals
    ? PUBLISHING_CONFIG.broadPaper.reputation
    : 0;

  return {
    grant: Math.round(grantBeforeRounding),
    reputation: baseReputation + broadPaperReputation,
    reputationMultiplier,
  };
}

export function createPaperResultText(animalNames: string[], paperCount: number): string {
  const animals = new Intl.ListFormat('en', { style: 'long', type: 'conjunction' }).format(animalNames);
  const resultText = PUBLISHING_CONFIG.paperResultTexts[paperCount % PUBLISHING_CONFIG.paperResultTexts.length];
  return resultText.replace('{animals}', animals);
}

export interface PaperFinding {
  animalId: number;
  commonName: string;
  scientificName: string | null;
  thumbnailUrl: string | null;
  levelLabel: string;
  destinationName: string;
  methods: string[];
  points: number | null;
  firstDayMet: number | null;
}

export interface PaperReading {
  paper: ResearchPaper;
  title: string;
  acceptanceText: string;
  findings: PaperFinding[];
}

export function createPublishedPaper(
  selection: PaperSelection[],
  paperCount: number,
  day: number,
  grant: number,
  reputation: number,
  acceptanceText: string,
): ResearchPaper {
  return {
    id: `paper-${paperCount + 1}`,
    day,
    animals: selection.map(({ note }) => ({
      animalId: note.animalId,
      level: note.level,
      destinationId: note.destinationId,
      methods: [...note.methods],
      points: note.points,
      firstDayMet: note.firstDayMet,
    })),
    grant,
    reputation,
    acceptanceText,
  };
}

export function paperAnimalNames(
  paper: ResearchPaper,
  animals: readonly GameAnimal[],
): string[] {
  return paper.animals.map((published) => (
    animals.find((animal) => animal.id === published.animalId)?.commonName ?? `Animal #${published.animalId}`
  ));
}

export function describePaper(
  paper: ResearchPaper,
  notes: Record<string, FieldNote>,
  animals: readonly GameAnimal[],
  destinations: readonly Destination[],
): PaperReading {
  const names = paperAnimalNames(paper, animals);
  const listedNames = new Intl.ListFormat('en', { style: 'long', type: 'conjunction' }).format(names);
  return {
    paper,
    title: `Field notes on ${listedNames}`,
    acceptanceText: paper.acceptanceText ?? `This paper on ${listedNames} was accepted on day ${paper.day}.`,
    findings: paper.animals.map((published) => {
      const animal = animals.find((item) => item.id === published.animalId) ?? null;
      const note = notes[String(published.animalId)];
      const destinationId = published.destinationId ?? note?.destinationId;
      const destinationName = destinations.find((destination) => destination.id === destinationId)?.name
        ?? destinationId
        ?? 'the field';
      return {
        animalId: published.animalId,
        commonName: animal?.commonName ?? `Animal #${published.animalId}`,
        scientificName: animal?.scientificName ?? null,
        thumbnailUrl: animal?.thumbnailUrl ?? null,
        levelLabel: researchLevelWords(published.level),
        destinationName,
        methods: published.methods ?? note?.methods ?? [],
        points: published.points ?? note?.points ?? null,
        firstDayMet: published.firstDayMet ?? note?.firstDayMet ?? null,
      };
    }),
  };
}
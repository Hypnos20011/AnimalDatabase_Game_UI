import { FieldNote, GameAnimal, JourneyState, ResearchLevel } from './game.models';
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
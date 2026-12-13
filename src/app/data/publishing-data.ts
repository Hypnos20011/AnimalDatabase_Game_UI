import { ResearchLevel } from './game.models';

export const PUBLISHING_CONFIG = {
  paperSize: { minimum: 1, maximum: 5 },
  levelOrder: ['sighted', 'studied', 'fully documented'] as const,
  grantsByLevel: {
    sighted: 40,
    studied: 120,
    'fully documented': 300,
  } satisfies Record<ResearchLevel, number>,
  reputationByLevel: {
    sighted: 1,
    studied: 2,
    'fully documented': 4,
  } satisfies Record<ResearchLevel, number>,
  rarityMultipliers: {
    'near threatened': 1.2,
    vulnerable: 1.2,
    endangered: 1.5,
    'critically endangered': 2,
    'data deficient': 1.25,
    'not evaluated': 1.25,
    'least concern': 1,
    unknown: 1,
  },
  reputationGrantBonus: { perPoint: 0.01, maximum: 0.5 },
  broadPaper: { minimumAnimals: 3, reputation: 1 },
  reputationMaximum: 100,
  noNewFindingsMessage: 'No new findings since your last paper',
  paperResultTexts: [
    'Your paper on {animals} is accepted by the Journal of Field Zoology.',
    'Your paper on {animals} is accepted by the Vienna Natural History Review.',
    'Your paper on {animals} is accepted by Studies in Wild Places.',
  ],
} as const;
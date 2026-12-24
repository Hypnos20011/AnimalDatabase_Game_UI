export type DangerLevel = 'Harmless' | 'Mild' | 'Venomous' | 'Dangerous';
export type ActivityPattern = 'Diurnal' | 'Nocturnal' | 'Crepuscular' | 'Cathemeral';
export type Skittishness = 'Low' | 'Medium' | 'High';
export type DayPart = 'morning' | 'midday' | 'dusk' | 'night';
export type FieldNodeType = 'encounter' | 'quiet-spot' | 'rest' | 'weather' | 'field-sign' | 'mishap' | 'return';
export type ResearchLevel = 'sighted' | 'studied' | 'fully documented';

export interface GameAnimal {
  id: number;
  commonName: string;
  scientificName: string | null;
  kind: string | null;
  habitat: string | null;
  habitatTypes: string[];
  rangeRegion: string | null;
  rangeAreas: string[];
  dangerLevel: DangerLevel;
  activityPattern: ActivityPattern;
  skittishness: Skittishness;
  handlingOk: boolean;
  iucnStatus: string | null;
  lengthMmMax: number | null;
  thumbnailUrl: string | null;
  isEndemic: boolean;
  endemicTo: string | null;
  family?: string | null;
  profile?: string | null;
  lengthMmMin?: number | null;
  weightGramsMin?: number | null;
  weightGramsMax?: number | null;
  lifespanMonthsMin?: number | null;
  lifespanMonthsMax?: number | null;
  heightMmMin?: number | null;
  heightMmMax?: number | null;
  wingspanMmMin?: number | null;
  wingspanMmMax?: number | null;
  activityPatternKnown?: ActivityPattern | null;
}

export interface Destination {
  id: string;
  name: string;
  areas: string[];
  areaType: 'continent' | 'ocean';
  mapX: number;
  mapY: number;
  habitatTypes: string[];
  oceanPathRequiresAnyHabitat?: string[];
  travelCost: number;
  endemicAliases?: string[];
  isIsland: boolean;
  permitPrice?: number;
  returnCost: number;
  transitHubs: string[];
  arrivalHub?: string;
  transportTypes: string[];
}

export interface GearItem {
  id: string;
  name: string;
  price: number;
  description: string;
  effects: string[];
}

export interface SupplyItem {
  id: 'food' | 'batteries';
  name: string;
  unitPrice: number;
}

export interface EventEffect {
  money?: number;
  days?: number;
  food?: number;
  energy?: number;
  batteries?: number;
  reputation?: number;
  hours?: number;
  research?: number;
}

export interface JourneyChoice {
  label: string;
  effect: EventEffect;
}

export interface JourneyEvent {
  id: string;
  title: string;
  description: string;
  destinationIds?: string[];
  transportTypes?: string[];
  choices: JourneyChoice[];
}

export interface JourneyLeg {
  from: string;
  to: string;
  days: number;
  transportType: string;
}

export interface JourneyState {
  stage: 'outbound' | 'basecamp' | 'returning' | 'complete';
  destinationId: string;
  legs: JourneyLeg[];
  currentLegIndex: number;
  pendingEventId: string | null;
  lastEventId?: string | null;
  randomState: number;
  food: number;
  energy: number;
  batteries: number;
  gearIds: string[];
  selectedEventEffect: EventEffect | null;
  expedition: FieldExpedition | null;
}

export interface TrailNode {
  id: string;
  type: FieldNodeType | 'trailhead';
  label: string;
  row: number;
  phase: DayPart;
  connectsTo: string[];
}

export interface ExpeditionTrail {
  startNode: TrailNode;
  rows: TrailNode[][];
  backToCamp: TrailNode;
}

export interface DayResourcesUsed {
  food: number;
  energy: number;
  batteries: number;
}

export interface FieldDaySummary {
  dayStarted: number;
  animalsMet: number[];
  choicesMade: string[];
  researchPointsGained: number;
  resourcesUsed: DayResourcesUsed;
  lastOutcome: FieldOutcome | null;
  returnMessage: string;
}

export interface FieldOutcome {
  text: string;
  effects: EventEffect;
}

export interface FieldExpedition {
  status: 'active' | 'summary';
  seed: number;
  randomState: number;
  dayStarted: number;
  trail: ExpeditionTrail;
  currentNodeId: string;
  currentRow: number;
  visitedNodeIds: string[];
  hoursRemaining: number;
  energy: number;
  batteries: number;
  pendingEncounter: GameAnimal | null;
  seenAnimalIds: number[];
  quietSpotBonus: boolean;
  pendingWeather: string | null;
  choicesMade: string[];
  animalsMet: number[];
  researchPointsGained: number;
  resourcesUsed: DayResourcesUsed;
  lastOutcome: FieldOutcome | null;
  summary: FieldDaySummary | null;
}

export interface FieldNote {
  animalId: number;
  points: number;
  level: ResearchLevel;
  firstDayMet: number;
  lastResearchedDay: number;
  destinationId: string;
  methods: string[];
  publishedLevel: ResearchLevel | null;
}

export interface PublishedAnimal {
  animalId: number;
  level: ResearchLevel;
  destinationId?: string;
  methods?: string[];
  points?: number;
  firstDayMet?: number;
}

export interface ResearchPaper {
  id: string;
  day: number;
  animals: PublishedAnimal[];
  grant: number;
  reputation: number;
  acceptanceText?: string;
}
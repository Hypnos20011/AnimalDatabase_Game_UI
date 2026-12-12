export type DangerLevel = 'Harmless' | 'Mild' | 'Venomous' | 'Dangerous';
export type ActivityPattern = 'Diurnal' | 'Nocturnal' | 'Crepuscular' | 'Cathemeral';
export type Skittishness = 'Low' | 'Medium' | 'High';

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
  isEndemic: boolean;
  endemicTo: string | null;
}

export interface Destination {
  id: string;
  name: string;
  areas: string[];
  areaType: 'continent' | 'ocean';
  mapX: number;
  mapY: number;
  habitatTypes: string[];
  travelCost: number;
  travelDays: number;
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
  randomState: number;
  food: number;
  energy: number;
  batteries: number;
  gearIds: string[];
  selectedEventEffect: EventEffect | null;
}
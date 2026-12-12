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
}
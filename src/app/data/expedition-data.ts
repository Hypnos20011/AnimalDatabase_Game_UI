import { ActivityPattern, DayPart, FieldNodeType, Skittishness } from './game.models';

type SelectableNodeType = Exclude<FieldNodeType, 'return'>;

interface WeatherChoiceRule {
  id: string;
  label: string;
  hours: number;
  energy: number;
  text: string;
}

interface ExpeditionOutcomeTexts {
  approach: Record<'success' | 'failure' | 'venomousFailure', string>;
  photo: Record<'success' | 'failure', string>;
  wait: Record<'success' | 'failure', string>;
  handle: Record<'success' | 'failure', string>;
  leave: { respectful: string };
  nodes: {
    quiet: string;
    rest: string;
    fieldSign: string;
    emptyFallback: string;
    camp: string;
    mishaps: Record<string, string>;
  };
}

interface FieldNodeDefinition {
  label: string;
  hours: number;
  weight: number;
  description: string;
  effects: { energy?: number; research?: number; quietSpotBonus?: boolean };
}

interface ExpeditionConfig {
  trail: {
    rowCount: number;
    minNodesPerRow: number;
    maxNodesPerRow: number;
    rowPhases: readonly DayPart[];
    returnLabel: string;
    nodeNamesByHabitat: Record<string, readonly string[]>;
    genericNodeNames: readonly string[];
  };
  daylight: {
    totalHours: number;
    morningEnds: number;
    middayEnds: number;
    duskEnds: number;
    movementHours: number;
    noHeadlampEndsAt: number;
  };
  fieldDay: {
    foodCost: number;
    dayAdvance: number;
  };
  reputation: {
    maximum: number;
  };
  energy: {
    maximum: number;
    movementCost: number;
    approachCost: number;
    waitCost: number;
    handlingCost: number;
    venomousMishapLoss: number;
    firstAidRemainder: number;
    nightRecovery: number;
  };
  nodes: Record<SelectableNodeType, FieldNodeDefinition>;
  encounter: {
    approachHours: number;
    waitHours: readonly [number, number];
    photoBatteryCost: number;
    choicePoints: Record<'approach' | 'photo' | 'wait' | 'handle', number>;
    highSkittishWaitBonus: number;
    tinyLengthMm: number;
    macroChanceBonus: number;
    macroResearchBonus: number;
    binocularChanceBonus: number;
    fieldGuideResearchBonus: number;
    approachChance: Record<Skittishness, number>;
    photoChance: number;
    waitChance: Record<Skittishness, number>;
    handlingChance: Record<Skittishness, number>;
    venomousFailureLoss: number;
    chanceCeiling: number;
    choiceLabels: Record<'approach' | 'photo' | 'wait' | 'handle' | 'leave', string>;
  };
  selection: {
    minimumEncounterPool: number;
    iucnWeights: Record<string, number>;
    iucnAliases: Record<string, string>;
    rareIucnStatuses: readonly string[];
    defaultIucnWeight: number;
    waterHabitats: readonly string[];
    activePatterns: Record<DayPart, readonly ActivityPattern[]>;
    quietHighSkittishnessMultiplier: number;
    quietRareAnimalMultiplier: number;
  };
  research: {
    thresholds: { sighted: number; studied: number; fullyDocumented: number };
  };
  weather: {
    types: readonly string[];
    choices: Record<string, readonly [WeatherChoiceRule, WeatherChoiceRule]>;
    rainGearDamageRemainder: number;
  };
  mishaps: {
    types: readonly string[];
  };
  text: {
    hints: { dangerous: string; venomous: string; skittish: string; tiny: string; default: string };
    outcomes: ExpeditionOutcomeTexts;
  };
}

export const EXPEDITION_CONFIG = {
  trail: {
    rowCount: 6,
    minNodesPerRow: 2,
    maxNodesPerRow: 3,
    rowPhases: ['morning', 'morning', 'midday', 'midday', 'dusk', 'night'],
    returnLabel: 'Back to camp',
    nodeNamesByHabitat: {
      savanna: ['Acacia shade', 'Termite mounds', 'Dry riverbed', 'Lone baobab'],
      grassland: ['Open grassland', 'Wildflower meadow', 'Tallgrass ridge', 'Grazing plain'],
      ocean: ['Coral shelf', 'Lagoon edge', 'Kelp forest', 'Tide pools'],
      'tropical rainforest': ['Canopy crossing', 'Forest clearing', 'River bend', 'Liana thicket'],
      forest: ['Forest edge', 'Shaded path', 'Mossy hollow', 'Fallen timber'],
      mountains: ['Heather slope', 'Rocky scree', 'Alpine meadow', 'Misty ridge'],
      freshwater: ['Riverbank', 'Reed beds', 'Gravel bar', 'Backwater pool'],
      wetland: ['Marsh edge', 'Reed beds', 'Mudflat', 'Willow swamp'],
      desert: ['Red dunes', 'Dry wash', 'Salt flat', 'Rocky wadi', 'Spinifex flats', 'Claypan edge', 'Mulga ridge', 'Gibber plain', 'Rust-red escarpment'],
      scrubland: ['Mallee thicket', 'Saltbush plain', 'Bluebush rise', 'Gidgee grove', 'Wattle scrub', 'Mulga scrub', 'Dry creekline', 'Acacia scrub', 'Emu-bush heath'],
    },
    genericNodeNames: ['Open trail', 'Quiet glade', 'Rocky outcrop', 'Shaded hollow'],
  },
  daylight: {
    totalHours: 12,
    morningEnds: 3,
    middayEnds: 7,
    duskEnds: 10,
    movementHours: 1,
    noHeadlampEndsAt: 10,
  },
  fieldDay: {
    foodCost: 1,
    dayAdvance: 1,
  },
  reputation: {
    maximum: 100,
  },
  energy: {
    maximum: 100,
    movementCost: 4,
    approachCost: 8,
    waitCost: 3,
    handlingCost: 3,
    venomousMishapLoss: 8,
    firstAidRemainder: 0.5,
    nightRecovery: 60,
  },
  nodes: {
    encounter: {
      label: 'Animal encounter', hours: 1, weight: 42, description: 'An animal may be nearby.', effects: {},
    },
    'quiet-spot': {
      label: 'Quiet spot', hours: 1, weight: 12, description: 'A sheltered place to wait quietly.', effects: { quietSpotBonus: true },
    },
    rest: {
      label: 'Rest point', hours: 1, weight: 12, description: 'A safe place to catch your breath.', effects: { energy: 35 },
    },
    weather: {
      label: 'Weather change', hours: 1, weight: 12, description: 'Conditions are changing along the trail.', effects: {},
    },
    'field-sign': {
      label: 'Field sign', hours: 1, weight: 12, description: 'Look for tracks, feathers, shed skin or droppings.', effects: { research: 1 },
    },
    mishap: {
      label: 'Field mishap', hours: 1, weight: 10, description: 'The path is uneven here.', effects: { energy: -18 },
    },
  },
  encounter: {
    approachHours: 1,
    waitHours: [2, 3],
    photoBatteryCost: 1,
    choicePoints: { approach: 3, photo: 2, wait: 4, handle: 3 },
    highSkittishWaitBonus: 1,
    tinyLengthMm: 30,
    macroChanceBonus: 0.12,
    macroResearchBonus: 1,
    binocularChanceBonus: 0.1,
    fieldGuideResearchBonus: 1,
    approachChance: { Low: 0.88, Medium: 0.65, High: 0.38 },
    photoChance: 0.86,
    waitChance: { Low: 0.78, Medium: 0.9, High: 0.97 },
    handlingChance: { Low: 0.92, Medium: 0.8, High: 0.58 },
    venomousFailureLoss: 8,
    chanceCeiling: 0.98,
    choiceLabels: {
      approach: 'Approach slowly',
      photo: 'Distant photo',
      wait: 'Wait and observe',
      handle: 'Handle with care',
      leave: 'Leave it be',
    },
  },
  selection: {
    minimumEncounterPool: 2,
    iucnWeights: {
      'Least Concern': 100,
      'Not Evaluated': 100,
      'Data Deficient': 100,
      'Near Threatened': 70,
      Vulnerable: 50,
      Endangered: 25,
      'Critically Endangered': 10,
    },
    iucnAliases: {
      LC: 'Least Concern',
      NE: 'Not Evaluated',
      DD: 'Data Deficient',
      NT: 'Near Threatened',
      VU: 'Vulnerable',
      EN: 'Endangered',
      CR: 'Critically Endangered',
    },
    rareIucnStatuses: ['Endangered', 'Critically Endangered'],
    defaultIucnWeight: 100,
    waterHabitats: ['freshwater', 'ocean', 'deep sea'],
    activePatterns: {
      morning: ['Diurnal', 'Cathemeral'],
      midday: ['Diurnal', 'Cathemeral'],
      dusk: ['Crepuscular', 'Cathemeral'],
      night: ['Nocturnal', 'Cathemeral'],
    },
    quietHighSkittishnessMultiplier: 1.8,
    quietRareAnimalMultiplier: 1.8,
  },
  research: {
    thresholds: { sighted: 1, studied: 4, fullyDocumented: 8 },
  },
  weather: {
    types: ['rain', 'heat', 'wind'],
    choices: {
      rain: [
        { id: 'shelter', label: 'Wait beneath the canopy', hours: 1, energy: 2, text: 'The canopy keeps the worst of the shower off your notes.' },
        { id: 'press-on', label: 'Continue through the rain', hours: 0, energy: -10, text: 'The rain slows your steps, but your notes stay safe.' },
      ],
      heat: [
        { id: 'shade', label: 'Rest in the shade', hours: 1, energy: 3, text: 'A shaded pause makes the heat easier to bear.' },
        { id: 'steady-pace', label: 'Keep a steady pace', hours: 0, energy: -9, text: 'You move steadily through the warmth.' },
      ],
      wind: [
        { id: 'wait-gusts', label: 'Wait for calmer gusts', hours: 1, energy: 1, text: 'The gusts settle before you continue.' },
        { id: 'sheltered-route', label: 'Take the sheltered route', hours: 0, energy: -6, text: 'The sheltered path keeps your footing steady.' },
      ],
    },
    rainGearDamageRemainder: 0.5,
  },
  mishaps: {
    types: ['slip', 'sting'],
  },
  text: {
    hints: {
      dangerous: 'Observe from a safe distance and give this animal plenty of room.',
      venomous: 'Bright warning colours. Keep your distance.',
      skittish: 'It freezes and watches you closely.',
      tiny: 'So small you nearly missed it.',
      default: 'A quiet moment reveals details that are easy to miss.',
    },
    outcomes: {
      approach: {
        success: 'A patient approach lets you record a clear set of field observations.',
        failure: 'The animal slips away before you can record anything.',
        venomousFailure: 'It darts away, and a nearby sting calls for a brief pause.',
      },
      photo: {
        success: 'The distant photograph captures useful details without disturbing the animal.',
        failure: 'The animal moves before the photograph is clear enough to use.',
      },
      wait: {
        success: 'Time and patience reveal a rich sequence of natural behaviour.',
        failure: 'The animal stays hidden, but the quiet wait leaves its space undisturbed.',
      },
      handle: {
        success: 'A brief, careful examination adds useful details to your notes.',
        failure: 'It wriggles free and moves away without harm.',
      },
      leave: { respectful: 'You leave the animal undisturbed and note the respectful field decision.' },
      nodes: {
        quiet: 'You pause quietly; the next encounter may reveal a shy or rarely seen animal.',
        rest: 'A short rest restores your energy before the next stretch of trail.',
        fieldSign: 'The sign is recent, though its maker is nowhere in sight.',
        emptyFallback: 'No matching animal records are available here; you find a quiet place to wait.',
        camp: 'You return to camp as daylight fades and make the most of a night’s rest.',
        mishaps: {
          slip: 'You slip on the uneven path and take a moment to recover.',
          sting: 'A small sting interrupts your notes, but your first-aid kit softens the setback.',
          stingWithoutKit: 'A small sting interrupts your notes and slows the rest of the walk.',
        },
      },
    },
  },
} as const satisfies ExpeditionConfig;
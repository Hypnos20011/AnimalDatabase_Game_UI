import { GearItem, JourneyEvent, SupplyItem } from './game.models';

export const GEAR: GearItem[] = [
  { id: 'headlamp', name: 'Headlamp', price: 45, description: 'Hands-free light for evening fieldwork.', effects: ['night'] },
  { id: 'snorkel', name: 'Snorkel', price: 80, description: 'A clear view beneath the surface.', effects: ['water'] },
  { id: 'macro-lens', name: 'Macro lens', price: 140, description: 'Capture the smallest details.', effects: ['tiny'] },
  { id: 'rain-gear', name: 'Rain gear', price: 70, description: 'Stay comfortable in wet weather.', effects: ['rain'] },
  { id: 'first-aid-kit', name: 'First aid kit', price: 65, description: 'A little care for minor field mishaps.', effects: ['injury'] },
  { id: 'binoculars', name: 'Binoculars', price: 95, description: 'Observe wildlife from a respectful distance.', effects: ['distance'] },
  { id: 'field-guide', name: 'Field guide', price: 35, description: 'Identify unfamiliar species in the field.', effects: ['identify'] },
];

export const SUPPLIES: SupplyItem[] = [
  { id: 'food', name: 'Food rations', unitPrice: 18 },
  { id: 'batteries', name: 'Camera batteries', unitPrice: 12 },
];

export const JOURNEY_EVENTS: JourneyEvent[] = [
  {
    id: 'flight-delay', title: 'A delayed departure', description: 'A connection is running behind schedule.', transportTypes: ['flight'],
    choices: [
      { label: 'Wait patiently for the next flight', effect: { days: 1, energy: 2 } },
      { label: 'Book the earlier alternative', effect: { money: -30 } },
    ],
  },
  {
    id: 'lost-luggage', title: 'A bag takes a detour', description: 'Your checked bag is not on the carousel yet.', transportTypes: ['flight'],
    choices: [
      { label: 'Ask the desk to forward it', effect: { money: -20 } },
      { label: 'Continue with your backpack', effect: { reputation: 1 } },
    ],
  },
  {
    id: 'local-guide', title: 'A local guide offers help', description: 'A licensed guide knows the route ahead.',
    choices: [
      { label: 'Hire the guide', effect: { money: -35, reputation: 2 } },
      { label: 'Thank them and continue together briefly', effect: { reputation: 1 } },
    ],
  },
  {
    id: 'storm', title: 'Weather moves in', description: 'A storm is passing through the region.',
    choices: [
      { label: 'Take shelter and wait', effect: { days: 1, energy: 5 } },
      { label: 'Use the sheltered alternative route', effect: { money: -20 } },
    ],
  },
  {
    id: 'market', title: 'A small market', description: 'A nearby stall has fresh provisions at a good price.',
    choices: [
      { label: 'Buy two food rations', effect: { money: -18, food: 2 } },
      { label: 'Save your funds and move on', effect: { reputation: 1 } },
    ],
  },
  {
    id: 'customs', title: 'A customs check', description: 'An officer asks to see your research permits.', destinationIds: ['galapagos', 'great-barrier-reef'],
    choices: [
      { label: 'Present your permit and explain the visit', effect: { reputation: 2 } },
      { label: 'Ask for a patient review', effect: { days: 1 } },
    ],
  },
  {
    id: 'researcher', title: 'A fellow researcher', description: 'Another field researcher shares a few useful notes.',
    choices: [
      { label: 'Exchange observations', effect: { reputation: 2, batteries: 1 } },
      { label: 'Share a meal and compare notes', effect: { food: -1, reputation: 3 } },
    ],
  },
  {
    id: 'seasick', title: 'A choppy crossing', description: 'The water is unsettled on this crossing.', transportTypes: ['ferry', 'river crossing', 'boat crossing'],
    choices: [
      { label: 'Rest on deck', effect: { days: 1, energy: 8 } },
      { label: 'Keep a steady pace', effect: { energy: -5 } },
    ],
  },
  {
    id: 'route-closure', title: 'A route closure', description: 'A section of the route is temporarily closed.',
    choices: [
      { label: 'Take the marked detour', effect: { days: 1 } },
      { label: 'Use the alternate connection', effect: { money: -25 } },
    ],
  },
  {
    id: 'train-platform', title: 'A quiet platform', description: 'A local traveler points out a calmer connection.', destinationIds: ['scottish-highlands'], transportTypes: ['train'],
    choices: [
      { label: 'Take the local connection', effect: { days: 1, reputation: 1 } },
      { label: 'Keep your booked seat', effect: { energy: 3 } },
    ],
  },
  {
    id: 'camera-check', title: 'A camera check', description: 'There is time to check your equipment before moving on.',
    choices: [
      { label: 'Carefully conserve a battery', effect: { batteries: 1 } },
      { label: 'Take a short rest', effect: { energy: 6 } },
    ],
  },
  {
    id: 'river-weather', title: 'River conditions', description: 'A boat operator recommends waiting for safer conditions.', destinationIds: ['amazon'], transportTypes: ['river crossing'],
    choices: [
      { label: 'Wait for calmer water', effect: { days: 1, energy: 4 } },
      { label: 'Join the next guided crossing', effect: { money: -15, reputation: 1 } },
    ],
  },
];
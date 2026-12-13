import { EXPEDITION_CONFIG } from './expedition-data';
import { DayPart } from './game.models';

export type FieldTimeIcon = 'sun' | 'setting-sun' | 'moon';

export function fieldTimeIcon(dayPart: DayPart): FieldTimeIcon {
  if (dayPart === 'dusk') return 'setting-sun';
  if (dayPart === 'night') return 'moon';
  return 'sun';
}

export function daylightHoursRemaining(hoursRemaining: number): number {
  const elapsedHours = EXPEDITION_CONFIG.daylight.totalHours - hoursRemaining;
  const remainingDaylight = EXPEDITION_CONFIG.daylight.noHeadlampEndsAt - elapsedHours;
  return Math.max(0, Math.min(hoursRemaining, remainingDaylight));
}
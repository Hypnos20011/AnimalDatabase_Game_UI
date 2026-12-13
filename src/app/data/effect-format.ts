import { EventEffect } from './game.models';

const EFFECT_LABELS: Record<keyof EventEffect, [string, string]> = {
  money: ['fund', 'funds'],
  days: ['day', 'days'],
  food: ['ration', 'rations'],
  energy: ['energy point', 'energy points'],
  batteries: ['battery', 'batteries'],
  reputation: ['reputation point', 'reputation points'],
  hours: ['hour', 'hours'],
  research: ['research point', 'research points'],
};

const USAGE_LABELS: Partial<Record<keyof EventEffect, [string, string]>> = {
  food: ['food', 'food'],
  energy: ['energy', 'energy'],
  batteries: ['battery', 'batteries'],
};

export function formatCount(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

export function formatEffectSummary(effect: EventEffect, presentation: 'effect' | 'usage' = 'effect'): string {
  const labels = presentation === 'usage' ? USAGE_LABELS : EFFECT_LABELS;
  const keys = presentation === 'usage' ? Object.keys(USAGE_LABELS) as (keyof EventEffect)[] : Object.keys(EFFECT_LABELS) as (keyof EventEffect)[];
  const changes = keys
    .filter((key) => (effect[key] ?? 0) !== 0)
    .map((key) => {
      const amount = effect[key] ?? 0;
      const [singular, plural] = labels[key] ?? EFFECT_LABELS[key];
      const sign = presentation === 'effect' ? amount > 0 ? '+' : amount < 0 ? '-' : '' : '';
      return `${sign}${formatCount(Math.abs(amount), singular, plural)}`;
    });
  return changes.length > 0 ? changes.join(' · ') : presentation === 'usage' ? 'No resources used' : 'No resource change';
}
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

export function formatEffectSummary(effect: EventEffect): string {
  const changes = (Object.keys(EFFECT_LABELS) as (keyof EventEffect)[])
    .filter((key) => (effect[key] ?? 0) !== 0)
    .map((key) => {
      const amount = effect[key] ?? 0;
      const [singular, plural] = EFFECT_LABELS[key];
      return `${amount > 0 ? '+' : ''}${amount} ${Math.abs(amount) === 1 ? singular : plural}`;
    });
  return changes.length > 0 ? changes.join(' · ') : 'No resource change';
}
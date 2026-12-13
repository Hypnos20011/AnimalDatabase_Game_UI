import { describe, expect, it } from 'vitest';
import { formatCount, formatEffectSummary } from './effect-format';

describe('effect formatting', () => {
  it('formats zero, singular, and plural counts', () => {
    expect(formatCount(0, 'animal')).toBe('0 animals');
    expect(formatCount(1, 'day')).toBe('1 day');
    expect(formatCount(2, 'point')).toBe('2 points');
    expect(formatCount(1, 'paper')).toBe('1 paper');
    expect(formatCount(2, 'battery', 'batteries')).toBe('2 batteries');
  });
  it('formats resources used with singular and plural labels', () => {
    expect(formatEffectSummary({ food: 1, energy: 12, batteries: 1 }, 'usage'))
      .toBe('1 food · 12 energy · 1 battery');
    expect(formatEffectSummary({ food: 2, energy: 1, batteries: 3 }, 'usage'))
      .toBe('2 food · 1 energy · 3 batteries');
    expect(formatEffectSummary({ food: 0, energy: 0, batteries: 0 }, 'usage'))
      .toBe('No resources used');
  });
});
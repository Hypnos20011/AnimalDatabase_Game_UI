import { describe, expect, it } from 'vitest';
import { daylightHoursRemaining, fieldTimeIcon } from './field-time';

describe('field time display', () => {
  it('uses the sun for morning and midday, a setting sun for dusk, and a moon at night', () => {
    expect(fieldTimeIcon('morning')).toBe('sun');
    expect(fieldTimeIcon('midday')).toBe('sun');
    expect(fieldTimeIcon('dusk')).toBe('setting-sun');
    expect(fieldTimeIcon('night')).toBe('moon');
  });

  it('formats the daylight remaining without going below zero', () => {
    expect(daylightHoursRemaining(12)).toBe(10);
    expect(daylightHoursRemaining(3)).toBe(1);
    expect(daylightHoursRemaining(2)).toBe(0);
    expect(daylightHoursRemaining(0)).toBe(0);
  });
});
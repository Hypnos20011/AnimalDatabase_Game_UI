import { describe, expect, it } from 'vitest';
import { researchProgressLine } from './onboarding-copy';

describe('research hints', () => {
  it('names the new level when research moves the animal up', () => {
    expect(researchProgressLine('Chamois', null, 'sighted')).toBe('Chamois: now Sighted.');
    expect(researchProgressLine('Chamois', 'sighted', 'studied')).toBe('Chamois: now Studied.');
    expect(researchProgressLine('Chamois', 'studied', 'fully documented')).toBe('Chamois: now Fully documented.');
  });

  it('says the animal is closer when research does not change the level', () => {
    expect(researchProgressLine('Chamois', 'sighted', 'sighted')).toBe('Chamois: closer to Studied.');
    expect(researchProgressLine('Chamois', 'studied', 'studied')).toBe('Chamois: closer to Fully documented.');
  });

  it('says a fully documented animal is fully documented, without points or a count', () => {
    const line = researchProgressLine('Chamois', 'fully documented', 'fully documented');
    expect(line).toBe('Chamois: fully documented.');
    expect(line).not.toMatch(/\d|%|point| of /i);
  });
});

import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { NextStep } from '../../data/guidance';
import { NextStepBarComponent } from './next-step-bar.component';

function step(id: string, stuck: boolean): NextStep {
  return {
    id,
    label: 'Next step',
    text: 'Full guidance text',
    actionLabel: 'Do the thing',
    target: { action: 'open-world-map', destinationId: null },
    stuck,
  };
}

describe('next step bar hints', () => {
  it('hides ordinary guidance when fewer hints is on and keeps stuck guidance', async () => {
    const fixture = TestBed.createComponent(NextStepBarComponent);
    fixture.componentRef.setInput('step', step('H1', false));
    fixture.componentRef.setInput('compact', true);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Next step');
    expect(fixture.nativeElement.textContent).toContain('Do the thing');
    expect(fixture.nativeElement.textContent).not.toContain('Full guidance text');

    for (const id of ['B2', 'B3', 'H3', 'N1']) {
      fixture.componentRef.setInput('step', step(id, true));
      fixture.detectChanges();
      expect(fixture.nativeElement.textContent).toContain('Full guidance text');
    }
  });

  it('hides the action button when the page already has the matching control', async () => {
    const fixture = TestBed.createComponent(NextStepBarComponent);
    fixture.componentRef.setInput('step', step('N2', false));
    fixture.componentRef.setInput('showAction', false);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Full guidance text');
    expect(fixture.nativeElement.textContent).not.toContain('Do the thing');
    expect(fixture.nativeElement.querySelector('#next-step-bar-action')).toBeNull();
  });
});

import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { DESTINATIONS } from '../../data/game-data';
import { PackingPresetPickerComponent } from './packing-preset-picker.component';

describe('packing preset picker lock', () => {
  it('locks preset, extra, and depart controls without emitting selections', () => {
    const fixture = TestBed.createComponent(PackingPresetPickerComponent);
    const destination = DESTINATIONS.find((item) => item.id === 'scottish-highlands')!;
    fixture.componentRef.setInput('destination', destination);
    fixture.componentRef.setInput('selectedPreset', 'standard');
    fixture.componentRef.setInput('selectedGearIds', ['binoculars']);
    fixture.componentRef.setInput('ownedGearIds', []);
    fixture.componentRef.setInput('budget', 2400);
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const picker = compiled.querySelector('section.packing-preset-picker');
    expect(picker?.classList.contains('is-locked')).toBe(true);

    const radios = Array.from(compiled.querySelectorAll('input[name="packing-preset"]')) as HTMLInputElement[];
    expect(radios.length).toBe(3);
    expect(radios.every((input) => input.disabled)).toBe(true);
    expect(Array.from(compiled.querySelectorAll('.packing-preset-option')).every((option) => option.classList.contains('is-disabled'))).toBe(true);

    const extras = Array.from(compiled.querySelectorAll('.packing-extra-option')) as HTMLButtonElement[];
    expect(extras.length).toBeGreaterThan(0);
    expect(extras.every((button) => button.disabled)).toBe(true);

    const depart = compiled.querySelector('#depart-button') as HTMLButtonElement;
    expect(depart.disabled).toBe(true);

    let presetEvents = 0;
    let extraEvents = 0;
    let departEvents = 0;
    fixture.componentInstance.presetSelected.subscribe(() => { presetEvents += 1; });
    fixture.componentInstance.extraToggled.subscribe(() => { extraEvents += 1; });
    fixture.componentInstance.departRequested.subscribe(() => { departEvents += 1; });

    radios[0].click();
    extras[0].click();
    depart.click();
    fixture.detectChanges();

    expect(presetEvents).toBe(0);
    expect(extraEvents).toBe(0);
    expect(departEvents).toBe(0);
  });

  it('keeps ordinary planning unlocked and still emits preset, extra, and depart actions', () => {
    const fixture = TestBed.createComponent(PackingPresetPickerComponent);
    const destination = DESTINATIONS.find((item) => item.id === 'scottish-highlands')!;
    fixture.componentRef.setInput('destination', destination);
    fixture.componentRef.setInput('selectedPreset', 'standard');
    fixture.componentRef.setInput('selectedGearIds', []);
    fixture.componentRef.setInput('ownedGearIds', []);
    fixture.componentRef.setInput('budget', 2400);
    fixture.componentRef.setInput('disabled', false);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('section.packing-preset-picker')?.classList.contains('is-locked')).toBe(false);
    expect((compiled.querySelector('#packing-preset-group') as HTMLFieldSetElement).disabled).toBe(false);

    const selectedPresets: string[] = [];
    const toggledExtras: string[] = [];
    let departEvents = 0;
    fixture.componentInstance.presetSelected.subscribe((preset) => { selectedPresets.push(preset); });
    fixture.componentInstance.extraToggled.subscribe((id) => { toggledExtras.push(id); });
    fixture.componentInstance.departRequested.subscribe(() => { departEvents += 1; });

    (compiled.querySelector('#packing-preset-light') as HTMLInputElement).click();
    (compiled.querySelector('.packing-extra-option') as HTMLButtonElement).click();
    (compiled.querySelector('#depart-button') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(selectedPresets).toEqual(['light']);
    expect(toggledExtras).toHaveLength(1);
    expect(departEvents).toBe(1);
  });

  it('does not mark the packing picker locked when Depart is unavailable or the extra cap is reached', () => {
    const fixture = TestBed.createComponent(PackingPresetPickerComponent);
    const destination = DESTINATIONS.find((item) => item.id === 'scottish-highlands')!;
    fixture.componentRef.setInput('destination', destination);
    fixture.componentRef.setInput('selectedPreset', null);
    fixture.componentRef.setInput('selectedGearIds', []);
    fixture.componentRef.setInput('ownedGearIds', []);
    fixture.componentRef.setInput('budget', 2400);
    fixture.componentRef.setInput('disabled', false);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('section.packing-preset-picker')?.classList.contains('is-locked')).toBe(false);
    expect((compiled.querySelector('#depart-button') as HTMLButtonElement).disabled).toBe(true);

    fixture.componentRef.setInput('selectedPreset', 'standard');
    fixture.componentRef.setInput('selectedGearIds', ['binoculars', 'field-guide', 'headlamp', 'rain-gear']);
    fixture.detectChanges();

    const extras = Array.from(compiled.querySelectorAll('.packing-extra-option')) as HTMLButtonElement[];
    expect(compiled.querySelector('section.packing-preset-picker')?.classList.contains('is-locked')).toBe(false);
    expect(extras.some((button) => button.disabled)).toBe(true);
    expect(extras.some((button) => !button.disabled)).toBe(true);
  });
});

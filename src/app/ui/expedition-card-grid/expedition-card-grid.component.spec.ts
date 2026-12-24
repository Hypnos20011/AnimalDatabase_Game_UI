import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { DESTINATIONS } from '../../data/game-data';
import { ExpeditionCardGridComponent, ExpeditionCardView } from './expedition-card-grid.component';

const highlandsCard = (): ExpeditionCardView => ({
  destination: DESTINATIONS.find((item) => item.id === 'scottish-highlands')!,
  imageAnimal: null,
  wildlifeLabel: 'mountains and forest',
  lightPrice: 400,
  visited: false,
  suggested: true,
  selected: true,
  unaffordable: false,
});

describe('expedition card grid lock', () => {
  it('does not emit a destination while the cards are disabled', () => {
    const fixture = TestBed.createComponent(ExpeditionCardGridComponent);
    fixture.componentRef.setInput('cards', [highlandsCard()]);
    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const card = compiled.querySelector('#expedition-card-scottish-highlands') as HTMLButtonElement;
    expect(card.disabled).toBe(true);

    const selected: string[] = [];
    fixture.componentInstance.destinationSelected.subscribe((id) => { selected.push(id); });
    card.click();
    fixture.detectChanges();

    expect(selected).toEqual([]);
  });

  it('emits the destination when the cards are unlocked', () => {
    const fixture = TestBed.createComponent(ExpeditionCardGridComponent);
    fixture.componentRef.setInput('cards', [highlandsCard()]);
    fixture.componentRef.setInput('disabled', false);
    fixture.detectChanges();

    const compiled = fixture.nativeElement as HTMLElement;
    const card = compiled.querySelector('#expedition-card-scottish-highlands') as HTMLButtonElement;
    expect(card.disabled).toBe(false);

    const selected: string[] = [];
    fixture.componentInstance.destinationSelected.subscribe((id) => { selected.push(id); });
    card.click();
    fixture.detectChanges();

    expect(selected).toEqual(['scottish-highlands']);
  });
});

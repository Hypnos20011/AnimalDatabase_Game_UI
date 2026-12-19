import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { HandwrittenNoteComponent } from './handwritten-note.component';
import { IndexCardComponent } from './index-card.component';
import { InkStampComponent } from './ink-stamp.component';
import { ResourceTabComponent } from './resource-tab.component';
import { RibbonBannerComponent } from './ribbon-banner.component';
import { SectionLabelComponent } from './section-label.component';
import { StampButtonDirective } from './stamp-button.directive';
import { StickyNoteComponent } from './sticky-note.component';
import { TapedPhotoComponent } from './taped-photo.component';

@Component({
  imports: [StampButtonDirective],
  template: '<button appStampButton type="button">Publish paper</button>',
})
class StampHost {}

@Component({
  imports: [RibbonBannerComponent],
  template: '<app-ribbon-banner><p>Keep going</p></app-ribbon-banner>',
})
class RibbonHost {}

@Component({
  imports: [StickyNoteComponent],
  template: '<app-sticky-note><p>Pinned</p></app-sticky-note>',
})
class StickyHost {}

describe('journal components', () => {
  it('renders stamp, photo, card, note, and label inputs', () => {
    const stamp = TestBed.createComponent(InkStampComponent);
    stamp.componentRef.setInput('title', 'Paper accepted');
    stamp.componentRef.setInput('detail', 'Journal of Field Zoology');
    stamp.detectChanges();
    expect(stamp.nativeElement.textContent).toContain('Paper accepted');
    expect(stamp.nativeElement.textContent).toContain('Journal of Field Zoology');

    const photo = TestBed.createComponent(TapedPhotoComponent);
    photo.componentRef.setInput('src', '');
    photo.componentRef.setInput('alt', 'Pyrenean chamois');
    photo.componentRef.setInput('caption', 'Pyrenean chamois');
    photo.componentRef.setInput('label', 'Sighted');
    photo.detectChanges();
    expect(photo.nativeElement.querySelector('img')).toBeNull();
    expect(photo.nativeElement.textContent).toContain('Pyrenean chamois');
    expect(photo.nativeElement.textContent).toContain('Sighted');

    const card = TestBed.createComponent(IndexCardComponent);
    card.componentRef.setInput('title', 'Travel');
    card.componentRef.setInput('icon', '#icon-budget');
    card.componentRef.setInput('cost', '€120');
    card.detectChanges();
    expect(card.nativeElement.textContent).toContain('Travel');
    expect(card.nativeElement.textContent).toContain('€120');
    expect(card.nativeElement.querySelector('use')?.getAttribute('href')).toBe('#icon-budget');

    const note = TestBed.createComponent(HandwrittenNoteComponent);
    note.componentRef.setInput('text', 'A fresh page');
    note.detectChanges();
    expect(note.nativeElement.querySelector('p')?.textContent).toBe('A fresh page');

    const label = TestBed.createComponent(SectionLabelComponent);
    label.componentRef.setInput('text', 'Where next?');
    label.detectChanges();
    expect(label.nativeElement.textContent).toContain('Where next?');
  });

  it('keeps the stamp control as a button and renders resource values', () => {
    const host = TestBed.createComponent(StampHost);
    host.detectChanges();
    const button = host.nativeElement.querySelector('button');
    expect(button?.tagName).toBe('BUTTON');
    expect(button?.textContent).toContain('Publish paper');

    const resource = TestBed.createComponent(ResourceTabComponent);
    resource.componentRef.setInput('icon', '#icon-calendar');
    resource.componentRef.setInput('label', 'Current day');
    resource.componentRef.setInput('value', '1 day');
    resource.detectChanges();
    expect(resource.nativeElement.textContent).toContain('Current day');
    expect(resource.nativeElement.textContent).toContain('1 day');
    expect(resource.nativeElement.querySelector('.stat-icon use')?.getAttribute('href')).toBe('#icon-calendar');
  });

  it('projects ribbon and sticky content', () => {
    const ribbon = TestBed.createComponent(RibbonHost);
    ribbon.detectChanges();
    expect(ribbon.nativeElement.textContent).toContain('Next step');
    expect(ribbon.nativeElement.textContent).toContain('Keep going');

    const sticky = TestBed.createComponent(StickyHost);
    sticky.detectChanges();
    expect(sticky.nativeElement.textContent).toContain('Pinned');
  });
});

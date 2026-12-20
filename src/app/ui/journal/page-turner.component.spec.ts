import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { PageTurnerComponent } from './page-turner.component';

@Component({
  imports: [PageTurnerComponent],
  template: `
    <app-page-turner [page]="page" [pageCount]="3" (pageChange)="page = $event">
      <label>Search animals<input type="search" /></label>
      <p>Spread</p>
    </app-page-turner>
  `,
})
class PageHost {
  page = 1;
}

describe('page turner', () => {
  it('turns pages, disables the ends, and never shows an X of N counter', () => {
    const fixture = TestBed.createComponent(PageHost);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    const previous = compiled.querySelector('[aria-label="Previous page"]') as HTMLButtonElement;
    const next = compiled.querySelector('[aria-label="Next page"]') as HTMLButtonElement;

    expect(previous.disabled).toBe(true);
    expect(next.disabled).toBe(false);
    expect(compiled.querySelector('.page-turner-label')?.textContent?.trim()).toBe('Page 1');
    expect(compiled.textContent).not.toMatch(/\bof\b|\d\s*\/\s*\d/);

    next.click();
    fixture.detectChanges();
    expect(compiled.querySelector('.page-turner-label')?.textContent?.trim()).toBe('Page 2');
    expect((compiled.querySelector('[aria-label="Previous page"]') as HTMLButtonElement).disabled).toBe(false);

    next.click();
    fixture.detectChanges();
    expect(compiled.querySelector('.page-turner-label')?.textContent?.trim()).toBe('Page 3');
    expect((compiled.querySelector('[aria-label="Next page"]') as HTMLButtonElement).disabled).toBe(true);
    expect(compiled.textContent).not.toContain('of 3');

    previous.click();
    fixture.detectChanges();
    expect(compiled.querySelector('.page-turner-label')?.textContent?.trim()).toBe('Page 2');
  });

  it('turns with arrow keys on the page controls and leaves text fields alone', () => {
    const fixture = TestBed.createComponent(PageHost);
    fixture.detectChanges();
    const compiled = fixture.nativeElement as HTMLElement;
    const next = compiled.querySelector('[aria-label="Next page"]') as HTMLButtonElement;
    next.focus();
    next.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();
    expect(compiled.querySelector('.page-turner-label')?.textContent?.trim()).toBe('Page 2');

    const field = compiled.querySelector('input') as HTMLInputElement;
    field.focus();
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();
    expect(compiled.querySelector('.page-turner-label')?.textContent?.trim()).toBe('Page 2');
  });

  it('hides the footer when there is only one page', () => {
    const fixture = TestBed.createComponent(PageTurnerComponent);
    fixture.componentRef.setInput('page', 1);
    fixture.componentRef.setInput('pageCount', 1);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.page-turner-footer')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toMatch(/Page\s+\d+\s+of/);
  });
});

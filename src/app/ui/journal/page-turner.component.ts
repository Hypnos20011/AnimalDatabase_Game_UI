import { Component, EventEmitter, HostListener, Input, OnChanges, Output } from '@angular/core';

@Component({
  selector: 'app-page-turner',
  standalone: true,
  templateUrl: './page-turner.component.html',
  styleUrl: './page-turner.component.css',
})
export class PageTurnerComponent implements OnChanges {
  @Input() page = 1;
  @Input() pageCount = 1;
  @Output() pageChange = new EventEmitter<number>();

  protected motion = 'journal-page-turn';

  ngOnChanges(): void {
    this.motion = this.motion === 'journal-page-turn' ? 'journal-page-turn-alt' : 'journal-page-turn';
  }

  protected get dots(): number[] {
    return Array.from({ length: Math.max(this.pageCount, 0) }, (_, index) => index + 1);
  }

  protected turn(page: number): void {
    const next = Math.min(Math.max(page, 1), Math.max(this.pageCount, 1));
    if (next !== this.page) this.pageChange.emit(next);
  }

  @HostListener('keydown', ['$event'])
  protected onKey(event: KeyboardEvent): void {
    if (this.pageCount < 2 || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
    const target = event.target instanceof HTMLElement ? event.target : null;
    if (!target) return;
    if (target.closest('input, textarea, select, [contenteditable="true"], [role="radio"], [role="radiogroup"]')) return;
    if (target.closest('button, a, [role="button"]') && !target.closest('.page-turner-footer')) return;
    event.preventDefault();
    event.stopPropagation();
    this.turn(this.page + (event.key === 'ArrowRight' ? 1 : -1));
  }
}

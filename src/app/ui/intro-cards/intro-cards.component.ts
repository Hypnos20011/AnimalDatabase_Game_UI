import { AfterViewInit, Component, ElementRef, EventEmitter, HostListener, Input, OnDestroy, OnInit, Output, ViewChild, signal } from '@angular/core';
import { INTRO_CARD_ONE, INTRO_CARD_TWO, INTRO_NEXT, INTRO_SKIP, INTRO_START, introFinalCard } from '../../data/onboarding-copy';

@Component({
  selector: 'app-intro-cards',
  standalone: true,
  templateUrl: './intro-cards.component.html',
  styleUrl: './intro-cards.component.css',
})
export class IntroCardsComponent implements OnInit, AfterViewInit, OnDestroy {
  @Input({ required: true }) destinationName = '';
  @Output() finished = new EventEmitter<void>();
  @Output() skipped = new EventEmitter<void>();
  @ViewChild('dialog') private dialog?: ElementRef<HTMLElement>;
  @ViewChild('primaryAction') private primaryAction?: ElementRef<HTMLButtonElement>;

  protected readonly index = signal(0);
  protected readonly skipLabel = INTRO_SKIP;
  protected readonly nextLabel = INTRO_NEXT;
  protected readonly startLabel = INTRO_START;
  private previouslyFocused: HTMLElement | null = null;

  ngOnInit(): void {
    this.previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }

  ngAfterViewInit(): void {
    this.focusPrimary();
  }

  ngOnDestroy(): void {
    this.previouslyFocused?.focus();
  }

  protected cardText(): string {
    if (this.index() === 0) return INTRO_CARD_ONE;
    if (this.index() === 1) return INTRO_CARD_TWO;
    return introFinalCard(this.destinationName);
  }

  protected isLast(): boolean {
    return this.index() === 2;
  }

  protected advance(): void {
    if (this.isLast()) {
      this.finished.emit();
      return;
    }
    this.index.update((value) => value + 1);
    this.focusPrimary();
  }

  protected skip(): void {
    this.skipped.emit();
  }

  @HostListener('document:keydown', ['$event'])
  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.skip();
      return;
    }
    if (event.key !== 'Tab') return;
    const dialog = this.dialog?.nativeElement;
    if (!dialog) return;
    const focusable = [...dialog.querySelectorAll<HTMLElement>('button:not([disabled])')];
    if (focusable.length === 0) return;
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    const active = document.activeElement;
    if (event.shiftKey && (active === first || !dialog.contains(active))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && active === last) {
      event.preventDefault();
      first.focus();
    }
  }

  private focusPrimary(): void {
    setTimeout(() => this.primaryAction?.nativeElement.focus(), 0);
  }
}

import { AfterViewInit, Component, ElementRef, EventEmitter, HostListener, Input, OnDestroy, OnInit, Output, ViewChild } from '@angular/core';
import { StampButtonDirective } from '../journal/stamp-button.directive';
import {
  TRIP_CLOSE,
  TRIP_EXPLORE,
  TRIP_FINDINGS,
  TRIP_KICKER,
  TRIP_NO_ANIMALS,
  TRIP_NO_FINDINGS,
  TRIP_PLAN,
  TRIP_TITLE,
  TRIP_WRITE_PAPER,
  daysAwayLine,
  fundsSpentLine,
  tripDayLine,
} from '../../data/onboarding-copy';

export interface TripSummaryAnimal {
  id: number;
  commonName: string;
  scientificName: string | null;
  thumbnailUrl: string | null;
  levelLabel: string | null;
}

@Component({
  selector: 'app-trip-summary',
  standalone: true,
  imports: [StampButtonDirective],
  templateUrl: './trip-summary.component.html',
  styleUrl: './trip-summary.component.css',
})
export class TripSummaryComponent implements OnInit, AfterViewInit, OnDestroy {
  @Input({ required: true }) destinationName = '';
  @Input() startDay: number | null = null;
  @Input() endDay = 1;
  @Input() daysAway: number | null = null;
  @Input() fundsSpent: number | null = null;
  @Input() animals: readonly TripSummaryAnimal[] = [];
  @Input() hasNewFindings = false;
  @Output() writePaper = new EventEmitter<void>();
  @Output() explore = new EventEmitter<void>();
  @Output() planTrip = new EventEmitter<void>();
  @Output() closed = new EventEmitter<void>();
  @ViewChild('dialog') private dialog?: ElementRef<HTMLElement>;
  @ViewChild('primaryAction') private primaryAction?: ElementRef<HTMLButtonElement>;

  protected readonly kicker = TRIP_KICKER;
  protected readonly title = TRIP_TITLE;
  protected readonly noAnimals = TRIP_NO_ANIMALS;
  protected readonly findings = TRIP_FINDINGS;
  protected readonly writePaperLabel = TRIP_WRITE_PAPER;
  protected readonly exploreLabel = TRIP_EXPLORE;
  protected readonly noFindings = TRIP_NO_FINDINGS;
  protected readonly planLabel = TRIP_PLAN;
  protected readonly closeLabel = TRIP_CLOSE;
  private previouslyFocused: HTMLElement | null = null;

  ngOnInit(): void {
    this.previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
  }

  ngAfterViewInit(): void {
    setTimeout(() => this.primaryAction?.nativeElement.focus(), 0);
  }

  ngOnDestroy(): void {
    this.previouslyFocused?.focus();
  }

  protected dayLine(): string {
    return this.startDay === null ? this.destinationName : tripDayLine(this.destinationName, this.startDay, this.endDay);
  }

  protected daysAwayText(): string | null {
    return this.daysAway === null ? null : daysAwayLine(this.daysAway);
  }

  protected fundsText(): string | null {
    return this.fundsSpent === null ? null : fundsSpentLine(this.fundsSpent);
  }

  @HostListener('document:keydown', ['$event'])
  protected onKeydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.closed.emit();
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
}

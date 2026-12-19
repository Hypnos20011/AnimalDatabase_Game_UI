import { Component, ElementRef, EventEmitter, HostListener, Input, Output, ViewChild } from '@angular/core';
import { SETTINGS_FEWER_HINTS, SETTINGS_LABEL, SETTINGS_RESET, SETTINGS_SHOW_INTRO } from '../../data/onboarding-copy';

@Component({
  selector: 'app-settings-menu',
  standalone: true,
  templateUrl: './settings-menu.component.html',
  styleUrl: './settings-menu.component.css',
})
export class SettingsMenuComponent {
  @Input() hintsCompact = false;
  @Output() showIntro = new EventEmitter<void>();
  @Output() hintsCompactChange = new EventEmitter<boolean>();
  @Output() resetGame = new EventEmitter<void>();
  @ViewChild('menuButton') private menuButton?: ElementRef<HTMLButtonElement>;
  @ViewChild('firstItem') private firstItem?: ElementRef<HTMLButtonElement>;

  protected readonly label = SETTINGS_LABEL;
  protected readonly showIntroLabel = SETTINGS_SHOW_INTRO;
  protected readonly fewerHintsLabel = SETTINGS_FEWER_HINTS;
  protected readonly resetLabel = SETTINGS_RESET;
  protected open = false;
  protected panelRight = 8;
  protected panelTop = 64;

  protected toggle(): void {
    if (this.open) {
      this.close();
      return;
    }
    const rect = this.menuButton?.nativeElement.getBoundingClientRect();
    const panelWidth = Math.min(256, window.innerWidth - 16);
    const preferredRight = rect ? window.innerWidth - rect.right : 8;
    this.panelRight = Math.min(Math.max(8, preferredRight), Math.max(8, window.innerWidth - panelWidth - 8));
    this.panelTop = rect ? rect.bottom + 6 : 64;
    this.open = true;
    setTimeout(() => this.firstItem?.nativeElement.focus(), 0);
  }

  protected close(): void {
    if (!this.open) return;
    this.open = false;
    this.menuButton?.nativeElement.focus();
  }

  protected replayIntro(): void {
    this.open = false;
    this.showIntro.emit();
  }

  protected toggleHints(): void {
    this.hintsCompactChange.emit(!this.hintsCompact);
  }

  protected requestReset(): void {
    this.open = false;
    this.resetGame.emit();
  }

  @HostListener('document:keydown', ['$event'])
  protected onKeydown(event: KeyboardEvent): void {
    if (!this.open || event.key !== 'Escape') return;
    event.preventDefault();
    this.close();
  }

  @HostListener('document:click', ['$event'])
  protected onDocumentClick(event: MouseEvent): void {
    if (!this.open) return;
    if (!this.host.nativeElement.contains(event.target as Node)) this.close();
  }

  constructor(private readonly host: ElementRef<HTMLElement>) {}
}

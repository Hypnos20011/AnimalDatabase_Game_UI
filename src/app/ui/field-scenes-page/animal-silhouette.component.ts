import { Component, Input } from '@angular/core';
import { animalKind } from '../../data/notebook-scenes';
import { GameAnimal } from '../../data/game.models';

@Component({
  selector: 'app-animal-silhouette',
  standalone: true,
  template: `
    <svg viewBox="0 0 64 48" aria-hidden="true" focusable="false">
      @switch (shape) {
        @case ('bird') {
          <path d="M10 28c8-2 12-10 18-10 4 0 7 3 10 3 6 0 10-6 16-8-2 6-2 10 0 14-6 1-10 4-14 8-4-6-10-8-16-7-5 1-10 4-14 0Z"></path>
          <path d="M28 18c1-5 5-8 9-8"></path>
        }
        @case ('mammal') {
          <path d="M12 30c2-8 8-14 16-14 4 0 7 2 10 2 6 0 10-4 14-2 2 6 0 12-4 16H18c-4 0-7-1-6-2Z"></path>
          <path d="M18 32v8M28 32v8M40 32v8M48 32v6"></path>
          <path d="M50 16c4-6 8-6 10-2"></path>
        }
        @case ('reptile') {
          <path d="M8 28c10-2 16-10 26-10 8 0 14 4 20 4 4 8-2 14-12 14H18c-8 0-12-4-10-8Z"></path>
          <path d="M16 34v6M28 34v6M40 34v6"></path>
        }
        @case ('amphibian') {
          <path d="M16 26c4-8 12-12 20-10 8 2 12 8 12 14 0 6-6 10-14 10s-16-4-18-8c-6 2-10 0-8-4 2-3 5-3 8-2Z"></path>
          <circle cx="28" cy="22" r="2"></circle>
          <circle cx="38" cy="22" r="2"></circle>
        }
        @case ('fish') {
          <path d="M8 24c8-10 22-12 32-8 6 2 10 6 12 8-2 2-6 6-12 8-10 4-24 2-32-8Z"></path>
          <path d="M52 24 60 16v16Z"></path>
        }
        @case ('invertebrate') {
          <ellipse cx="32" cy="26" rx="10" ry="8"></ellipse>
          <path d="M22 22 12 14M22 26H10M22 30 12 38M42 22l10-8M42 26h12M42 30l10 8"></path>
        }
        @default {
          <ellipse cx="32" cy="26" rx="16" ry="10"></ellipse>
        }
      }
    </svg>
  `,
})
export class AnimalSilhouetteComponent {
  @Input() animal: GameAnimal | null = null;

  protected get shape(): string {
    return this.animal ? animalKind(this.animal) : 'generic';
  }
}

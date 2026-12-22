import { Injectable, signal } from '@angular/core';

@Injectable({ providedIn: 'root' })
export class FieldSessionService {
  readonly researchHint = signal<string | null>(null);
  readonly selectedEncounterChoice = signal<'approach' | 'photo' | 'wait' | 'handle' | 'leave' | null>(null);
  readonly showTrailLegend = signal(false);

  reset(): void {
    this.researchHint.set(null);
    this.selectedEncounterChoice.set(null);
    this.showTrailLegend.set(false);
  }
}

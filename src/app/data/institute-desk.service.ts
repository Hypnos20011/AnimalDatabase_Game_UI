import { Injectable, signal } from '@angular/core';
import { ResearchPaper } from './game.models';

@Injectable({ providedIn: 'root' })
export class InstituteDeskService {
  readonly paperPage = signal(1);
  readonly selectedPaperAnimalIds = signal<number[]>([]);
  readonly paperResult = signal<{ text: string; paper: ResearchPaper } | null>(null);
  readonly baseStipendReceived = signal(false);

  reset(): void {
    this.paperPage.set(1);
    this.selectedPaperAnimalIds.set([]);
    this.paperResult.set(null);
    this.baseStipendReceived.set(false);
  }
}

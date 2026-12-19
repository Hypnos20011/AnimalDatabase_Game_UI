import { Component, Input } from '@angular/core';
import { OBSERVE_AGAIN } from '../../data/onboarding-copy';

@Component({
  selector: 'app-research-hint',
  standalone: true,
  templateUrl: './research-hint.component.html',
  styleUrl: './research-hint.component.css',
})
export class ResearchHintComponent {
  @Input() line: string | null = null;
  @Input() encourage = false;
  protected readonly encourageText = OBSERVE_AGAIN;
}

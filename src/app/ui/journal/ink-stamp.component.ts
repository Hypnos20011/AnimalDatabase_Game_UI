import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-ink-stamp',
  standalone: true,
  templateUrl: './ink-stamp.component.html',
  styleUrl: './ink-stamp.component.css',
})
export class InkStampComponent {
  @Input({ required: true }) title = '';
  @Input() detail = '';
  @Input() ink: 'red' | 'navy' | 'sage' = 'red';
  @Input() shape: 'round' | 'rect' = 'round';
}

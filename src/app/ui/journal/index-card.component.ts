import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-index-card',
  standalone: true,
  templateUrl: './index-card.component.html',
  styleUrl: './index-card.component.css',
})
export class IndexCardComponent {
  @Input({ required: true }) title = '';
  @Input() icon = '';
  @Input() cost = '';
}

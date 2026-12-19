import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-resource-tab',
  standalone: true,
  templateUrl: './resource-tab.component.html',
  styleUrl: './resource-tab.component.css',
})
export class ResourceTabComponent {
  @Input({ required: true }) icon = '';
  @Input({ required: true }) label = '';
  @Input({ required: true }) value = '';
}

import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-handwritten-note',
  standalone: true,
  templateUrl: './handwritten-note.component.html',
  styleUrl: './handwritten-note.component.css',
})
export class HandwrittenNoteComponent {
  @Input({ required: true }) text = '';
  @Input() tone: 'navy' | 'terracotta' = 'navy';
}

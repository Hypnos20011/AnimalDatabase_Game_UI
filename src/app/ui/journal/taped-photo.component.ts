import { Component, Input } from '@angular/core';

@Component({
  selector: 'app-taped-photo',
  standalone: true,
  templateUrl: './taped-photo.component.html',
  styleUrl: './taped-photo.component.css',
})
export class TapedPhotoComponent {
  @Input() src = '';
  @Input() alt = '';
  @Input() caption = '';
  @Input() label = '';
  @Input() tilt: 'left' | 'right' | 'none' = 'none';
  @Input() wide = false;
}

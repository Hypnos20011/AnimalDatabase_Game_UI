import { Directive } from '@angular/core';

@Directive({
  selector: 'button[appStampButton]',
  standalone: true,
  host: { class: 'stamp-button' },
})
export class StampButtonDirective {}

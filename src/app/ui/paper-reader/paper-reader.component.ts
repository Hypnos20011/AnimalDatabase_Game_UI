import { Component, EventEmitter, Input, Output } from '@angular/core';
import { formatCount } from '../../data/effect-format';
import { PaperReading } from '../../data/publishing-system';
import { SectionLabelComponent } from '../journal/section-label.component';
import { TapedPhotoComponent } from '../journal/taped-photo.component';

@Component({
  selector: 'app-paper-reader',
  standalone: true,
  imports: [SectionLabelComponent, TapedPhotoComponent],
  templateUrl: './paper-reader.component.html',
})
export class PaperReaderComponent {
  @Input({ required: true }) reading!: PaperReading;
  @Input({ required: true }) backLabel!: string;
  @Output() closed = new EventEmitter<void>();

  protected money(amount: number): string {
    return `EUR ${amount}`;
  }

  protected formatCount(count: number, singular: string, plural?: string): string {
    return formatCount(count, singular, plural);
  }
}

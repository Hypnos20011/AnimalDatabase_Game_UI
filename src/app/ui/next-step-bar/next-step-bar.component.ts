import { NgTemplateOutlet } from '@angular/common';
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { NextStep, NextStepTarget } from '../../data/guidance';
import { RibbonBannerComponent } from '../journal/ribbon-banner.component';
import { StampButtonDirective } from '../journal/stamp-button.directive';
import { StickyNoteComponent } from '../journal/sticky-note.component';

@Component({
  selector: 'app-next-step-bar',
  standalone: true,
  imports: [NgTemplateOutlet, RibbonBannerComponent, StampButtonDirective, StickyNoteComponent],
  templateUrl: './next-step-bar.component.html',
  styleUrl: './next-step-bar.component.css',
})
export class NextStepBarComponent {
  @Input({ required: true }) step!: NextStep;
  @Input() compact = false;
  @Input() variant: 'sticky' | 'ribbon' = 'ribbon';
  @Input() showAction = true;
  @Output() stepAction = new EventEmitter<NextStepTarget>();

  protected get actionIsPrimary(): boolean {
    return this.step.id === 'T5' || this.step.id === 'D1';
  }

  protected emitAction(): void {
    if (this.step.target) this.stepAction.emit(this.step.target);
  }
}

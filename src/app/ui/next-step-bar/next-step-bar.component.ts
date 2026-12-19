import { Component, EventEmitter, Input, Output } from '@angular/core';
import { NextStep, NextStepTarget } from '../../data/guidance';

@Component({
  selector: 'app-next-step-bar',
  standalone: true,
  templateUrl: './next-step-bar.component.html',
  styleUrl: './next-step-bar.component.css',
})
export class NextStepBarComponent {
  @Input({ required: true }) step!: NextStep;
  @Input() compact = false;
  @Output() stepAction = new EventEmitter<NextStepTarget>();

  protected get actionIsPrimary(): boolean {
    return this.step.id === 'T5';
  }

  protected emitAction(): void {
    if (this.step.target) this.stepAction.emit(this.step.target);
  }
}
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { Destination, GameAnimal } from '../../data/game.models';

export interface ExpeditionCardView {
  destination: Destination;
  imageAnimal: GameAnimal | null;
  wildlifeLabel: string;
  lightPrice: number;
  visited: boolean;
  suggested: boolean;
  selected: boolean;
  unaffordable: boolean;
}

@Component({
  selector: 'app-expedition-card-grid',
  standalone: true,
  templateUrl: './expedition-card-grid.component.html',
  styleUrl: './expedition-card-grid.component.css',
})
export class ExpeditionCardGridComponent {
  @Input({ required: true }) cards: readonly ExpeditionCardView[] = [];
  @Input() disabled = false;
  @Output() destinationSelected = new EventEmitter<string>();
}
import { Component, EventEmitter, Input, Output } from '@angular/core';
import { Destination, GearItem } from '../../data/game.models';
import { PACKING_PRESETS, PackingPresetId, outboundTravelStepCount, packingPresetPrice } from '../../data/packing-presets';
import { GEAR, SUPPLIES } from '../../data/trip-data';
import { travelDaysForDestination } from '../../data/trip-system';
import { SectionLabelComponent } from '../journal/section-label.component';
import { StampButtonDirective } from '../journal/stamp-button.directive';

@Component({
  selector: 'app-packing-preset-picker',
  standalone: true,
  imports: [SectionLabelComponent, StampButtonDirective],
  templateUrl: './packing-preset-picker.component.html',
  styleUrl: './packing-preset-picker.component.css',
})
export class PackingPresetPickerComponent {
  @Input({ required: true }) destination!: Destination;
  @Input() selectedPreset: PackingPresetId | null = null;
  @Input() selectedGearIds: readonly string[] = [];
  @Input() ownedGearIds: readonly string[] = [];
  @Input() budget = 0;
  @Input() disabled = false;
  @Output() presetSelected = new EventEmitter<PackingPresetId>();
  @Output() extraToggled = new EventEmitter<string>();
  @Output() departRequested = new EventEmitter<void>();

  protected readonly presets = PACKING_PRESETS;

  protected get gearChoices(): GearItem[] {
    const waterSite = this.destination.habitatTypes.some((habitat) => habitat === 'ocean' || habitat === 'freshwater' || habitat === 'deep sea');
    return [...GEAR].sort((left, right) => {
      if (!waterSite) return 0;
      if (left.id === 'snorkel') return -1;
      if (right.id === 'snorkel') return 1;
      return 0;
    });
  }

  protected get extrasTip(): string {
    return this.destination.habitatTypes.some((habitat) => habitat === 'ocean' || habitat === 'freshwater' || habitat === 'deep sea')
      ? 'Snorkel: enable encounters with water-only animals. Pack up to four extras.'
      : 'Each extra lists what it helps with. Pack up to four extras.';
  }

  protected gearEffect(item: GearItem): string {
    switch (item.id) {
      case 'headlamp': return 'Keeps the trail open after dark.';
      case 'snorkel': return 'Lets you meet animals that stay underwater.';
      case 'macro-lens': return 'Helps with very small animals.';
      case 'rain-gear': return 'Softens wet weather on the trail.';
      case 'first-aid-kit': return 'Eases the setback from a sting.';
      case 'binoculars': return 'Observe wildlife from a respectful distance.';
      case 'field-guide': return 'Adds detail when you identify a species.';
      default: return item.description;
    }
  }

  protected extraDisabled(item: GearItem): boolean {
    return this.disabled || (!this.isSelected(item) && this.selectedGearIds.length >= 4);
  }

  protected get travelDays(): number {
    return travelDaysForDestination(this.destination);
  }

  protected get travelSteps(): number {
    return outboundTravelStepCount(this.destination);
  }

  protected get foodPrice(): number {
    return SUPPLIES.find((item) => item.id === 'food')?.unitPrice ?? 0;
  }

  protected get batteryPrice(): number {
    return SUPPLIES.find((item) => item.id === 'batteries')?.unitPrice ?? 0;
  }

  protected fieldDaysFor(presetId: PackingPresetId): number {
    return PACKING_PRESETS.find((preset) => preset.id === presetId)!.fieldDays;
  }

  protected selectedPresetName(): string {
    return this.presets.find((preset) => preset.id === this.selectedPreset)?.name ?? '';
  }

  protected presetPrice(presetId: PackingPresetId): number {
    return packingPresetPrice(this.destination, presetId);
  }

  protected totalPrice(): number | null {
    return this.selectedPreset
      ? packingPresetPrice(this.destination, this.selectedPreset, this.selectedGearIds, this.ownedGearIds)
      : null;
  }

  protected extrasPrice(): number {
    return this.selectedGearIds
      .filter((id) => !this.ownedGearIds.includes(id))
      .reduce((total, id) => total + (GEAR.find((item) => item.id === id)?.price ?? 0), 0);
  }

  protected extraPrice(item: GearItem): number {
    return this.ownedGearIds.includes(item.id) ? 0 : item.price;
  }

  protected isSelected(item: GearItem): boolean {
    return this.selectedGearIds.includes(item.id);
  }

  protected isOwned(item: GearItem): boolean {
    return this.ownedGearIds.includes(item.id);
  }

  protected totalLabel(): string {
    const presetName = this.presets.find((preset) => preset.id === this.selectedPreset)?.name ?? '';
    const extraNames = this.selectedGearIds
      .map((id) => this.gearChoices.find((item) => item.id === id)?.name)
      .filter((name): name is string => Boolean(name));
    return `${presetName}${extraNames.length ? ` + ${extraNames.join(', ')}` : ''}`;
  }

  protected remainingAfterTrip(): number {
    return this.budget - (this.totalPrice() ?? 0) - this.destination.returnCost;
  }

  protected canDepart(): boolean {
    const total = this.totalPrice();
    return !this.disabled && total !== null && total <= this.budget;
  }

  protected formatExtraLabel(item: GearItem): string {
    const action = this.isSelected(item) ? 'Remove' : 'Add';
    const ownership = this.isOwned(item) ? 'owned, EUR 0' : `EUR ${item.price}`;
    return `${action} ${item.name} as an extra, ${ownership}`;
  }

  protected fundsLabel(): string {
    return `EUR ${this.budget}`;
  }

  protected gearIcon(id: string): string {
    return `#icon-gear-${id}`;
  }

  protected tinCount(count: number): number[] {
    return Array.from({ length: count }, (_, index) => index);
  }

  protected presetOverBudget(presetId: PackingPresetId): boolean {
    return this.presetPrice(presetId) > this.budget;
  }
}
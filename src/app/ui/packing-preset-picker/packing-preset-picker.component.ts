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
    const gearIds = this.destination.id === 'great-barrier-reef'
      ? ['snorkel', 'binoculars', 'headlamp']
      : ['binoculars', 'field-guide', 'headlamp'];
    return gearIds.map((id) => GEAR.find((item) => item.id === id)!).filter(Boolean);
  }

  protected get extrasTip(): string {
    return this.destination.id === 'great-barrier-reef'
      ? 'Snorkel: enable encounters with water-only animals.'
      : 'Binoculars: observe wildlife from a respectful distance.';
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
    return this.budget - (this.totalPrice() ?? 0);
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
    return new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(this.budget);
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
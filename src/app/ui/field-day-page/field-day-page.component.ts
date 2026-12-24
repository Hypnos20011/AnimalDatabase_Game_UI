import { Component, computed, EventEmitter, inject, Input, Output } from '@angular/core';
import { AnimalApiService } from '../../data/animal-api.service';
import { EXPEDITION_CONFIG } from '../../data/expedition-data';
import {
  addFieldNote,
  currentDayPart,
  enterTrailNode,
  getAnimalHint,
  getEncounterChoices,
  getWeatherChoices,
  nextTrailNodes,
  ResearchAward,
  resolveFieldEncounter,
  resolveWeatherChoice,
} from '../../data/expedition-system';
import { formatCount } from '../../data/effect-format';
import { daylightHoursRemaining, fieldTimeIcon, FieldTimeIcon } from '../../data/field-time';
import { FieldSessionService } from '../../data/field-session.service';
import { animalsForDestination, DESTINATIONS } from '../../data/game-data';
import { EventEffect, FieldExpedition, FieldNote, GameAnimal, JourneyState, TrailNode } from '../../data/game.models';
import { GameSaveService } from '../../data/game-save.service';
import { NextStep, NextStepTarget } from '../../data/guidance';
import { researchProgressLine } from '../../data/onboarding-copy';
import { createTrailMapLayout, TrailMapNodeView } from '../../data/trail-map';
import { effectSummary } from '../../data/trip-system';
import { UiPrefsService } from '../../data/ui-prefs.service';
import { InkStampComponent } from '../journal/ink-stamp.component';
import { StampButtonDirective } from '../journal/stamp-button.directive';
import { ResourceTabComponent } from '../journal/resource-tab.component';
import { TapedPhotoComponent } from '../journal/taped-photo.component';
import { NextStepBarComponent } from '../next-step-bar/next-step-bar.component';
import { ResearchHintComponent } from '../research-hint/research-hint.component';

@Component({
  selector: 'app-field-day-page',
  standalone: true,
  imports: [
    InkStampComponent,
    NextStepBarComponent,
    ResearchHintComponent,
    ResourceTabComponent,
    StampButtonDirective,
    TapedPhotoComponent,
  ],
  templateUrl: './field-day-page.component.html',
})
export class FieldDayPageComponent {
  private readonly animalApi = inject(AnimalApiService);
  private readonly gameSave = inject(GameSaveService);
  private readonly uiPrefs = inject(UiPrefsService);
  private readonly fieldSession = inject(FieldSessionService);

  @Input() nextStep: NextStep | null = null;
  @Input() hintsCompact = false;
  @Output() nextStepAction = new EventEmitter<NextStepTarget>();
  @Output() fieldDayFinished = new EventEmitter<void>();

  protected readonly save = this.gameSave.save;
  protected readonly animals = this.animalApi.animals;
  protected readonly researchHint = this.fieldSession.researchHint;
  protected readonly selectedEncounterChoice = this.fieldSession.selectedEncounterChoice;
  protected readonly showTrailLegend = this.fieldSession.showTrailLegend;

  protected readonly currentTrip = computed(() => this.save().journey);
  protected readonly currentFieldDay = computed<FieldExpedition | null>(() => this.currentTrip()?.expedition ?? null);
  protected readonly budgetLabel = computed(() => `EUR ${this.save().budget}`);
  protected readonly tripDestination = computed(() => {
    const journey = this.currentTrip();
    return journey ? DESTINATIONS.find((destination) => destination.id === journey.destinationId) ?? null : null;
  });
  protected readonly availableTrailNodes = computed(() => {
    const expedition = this.currentFieldDay();
    return expedition?.status === 'active' && !expedition.pendingEncounter && !expedition.pendingWeather
      ? nextTrailNodes(expedition)
      : [];
  });
  protected readonly trailMapLayout = computed(() => {
    const expedition = this.currentFieldDay();
    return expedition ? createTrailMapLayout(expedition, this.availableTrailNodes().map((node) => node.id)) : null;
  });
  protected readonly animalsSeenToday = computed(() => (this.currentFieldDay()?.animalsMet ?? []).map((id) => this.animalPhoto(id)));
  protected readonly currentFieldDayPart = computed(() => {
    const expedition = this.currentFieldDay();
    return expedition ? currentDayPart(expedition.hoursRemaining) : 'morning';
  });
  protected readonly encounterChoices = computed(() => {
    const expedition = this.currentFieldDay();
    const animal = expedition?.pendingEncounter;
    return expedition && animal
      ? getEncounterChoices(animal, {
        dayPart: currentDayPart(expedition.hoursRemaining),
        hoursRemaining: expedition.hoursRemaining,
        energy: expedition.energy,
        batteries: expedition.batteries,
        reputation: this.save().reputation,
        gearIds: this.currentTrip()?.gearIds ?? [],
      })
      : [];
  });
  protected readonly weatherChoices = computed(() => {
    const expedition = this.currentFieldDay();
    const hasHeadlamp = this.currentTrip()?.gearIds.includes('headlamp') ?? false;
    return expedition?.pendingWeather ? getWeatherChoices(expedition.pendingWeather, expedition.hoursRemaining, hasHeadlamp) : [];
  });

  constructor() {
    this.scrollCurrentTrailNodeIntoView();
    this.scrollToFieldEventOnMobile();
  }

  protected fieldPhaseLabel(): string {
    const phase = this.currentFieldDayPart();
    return phase[0].toUpperCase() + phase.slice(1);
  }

  protected fieldHoursNote(): string {
    return 'A field day lasts 12 field hours. Without a headlamp, work ends after 10 hours of daylight.';
  }

  protected formatCount(count: number, singular: string, plural?: string): string {
    return formatCount(count, singular, plural);
  }

  protected daylightHoursLeft(expedition: FieldExpedition): number {
    return daylightHoursRemaining(expedition.hoursRemaining);
  }

  protected phaseLabel(phase: string): string {
    return phase[0].toUpperCase() + phase.slice(1);
  }

  protected timeIconId(): string {
    const icon: FieldTimeIcon = fieldTimeIcon(this.currentFieldDayPart());
    return `#icon-time-${icon}`;
  }

  protected toggleTrailLegend(): void {
    this.fieldSession.showTrailLegend.update((isOpen) => !isOpen);
  }

  protected trailShowsHabitat(kind: 'trees' | 'river' | 'path'): boolean {
    const habitats = (this.tripDestination()?.habitatTypes ?? []).map((habitat) => habitat.toLowerCase());
    const matches = (needles: readonly string[]) => habitats.some((habitat) => needles.some((needle) => habitat.includes(needle)));
    if (kind === 'trees') return matches(['forest', 'woodland', 'jungle', 'mangrove']);
    if (kind === 'river') return matches(['freshwater', 'wetland', 'river', 'lake', 'swamp', 'stream', 'mangrove']);
    return matches(['grassland', 'savanna', 'scrub', 'desert', 'mountain', 'forest', 'trail', 'path', 'woodland']);
  }

  protected trailDecorPath(layout: { nodes: { node: TrailNode; x: number; y: number }[] }): string {
    const start = layout.nodes.find((node) => node.node.type === 'trailhead');
    const camp = layout.nodes.find((node) => node.node.type === 'return');
    if (!start || !camp) return '';
    const midY = (start.y + camp.y) / 2;
    return `M ${start.x} ${start.y} C ${start.x} ${midY}, ${camp.x} ${midY}, ${camp.x} ${camp.y}`;
  }

  protected trailIconId(type: TrailNode['type']): string {
    switch (type) {
      case 'trailhead': return '#icon-trailhead';
      case 'return': return '#icon-camp';
      case 'encounter': return '#icon-animal';
      case 'field-sign': return '#icon-field-sign';
      case 'rest': return '#icon-rest';
      case 'weather': return '#icon-weather';
      case 'mishap': return '#icon-rocky-ground';
      case 'quiet-spot': return '#icon-quiet-spot';
    }
    return '#icon-field-sign';
  }

  protected selectTrailMapNode(node: TrailMapNodeView): void {
    if (node.state === 'reachable' && this.availableTrailNodes().some((item) => item.id === node.node.id)) {
      this.chooseTrailNode(node.node.id);
    }
  }

  protected handleTrailMapNodeKeydown(event: KeyboardEvent, node: TrailMapNodeView): void {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.selectTrailMapNode(node);
    }
  }

  protected trailMarginNotes(): string[] {
    const layout = this.trailMapLayout();
    if (!layout) return [];
    const notes: string[] = [];
    const current = layout.nodes.find((node) => node.state === 'current');
    if (current) {
      notes.push(current.node.label);
      const description = current.node.type === 'trailhead' || current.node.type === 'return'
        ? null
        : EXPEDITION_CONFIG.nodes[current.node.type].description;
      if (description) notes.push(description);
      else notes.push(this.phaseLabel(current.node.phase));
    }
    if (layout.nodes.some((node) => node.node.type === 'return')) notes.push('back before dark');
    return notes.slice(0, 3);
  }

  protected animalPhoto(animalId: number): { id: number; name: string; src: string } {
    const animal = this.animals().find((item) => item.id === animalId) ?? null;
    return { id: animalId, name: animal?.commonName ?? `Animal #${animalId}`, src: animal?.thumbnailUrl ?? '' };
  }

  protected fieldPanelOpen(): boolean {
    const expedition = this.currentFieldDay();
    return Boolean(expedition && (expedition.pendingEncounter || expedition.pendingWeather || expedition.lastOutcome));
  }

  protected encounterCaption(): string {
    const habitat = this.tripDestination()?.habitatTypes[0] ?? '';
    const time = this.phaseLabel(this.currentFieldDayPart());
    return [habitat, time].filter((part) => part.length > 0).join(' · ');
  }

  protected encounterResearchLabel(animal: GameAnimal): string | null {
    const note = this.save().fieldNotes[String(animal.id)];
    return note ? note.level[0].toUpperCase() + note.level.slice(1) : null;
  }

  protected animalHint(animal: GameAnimal): string {
    return getAnimalHint(animal);
  }

  protected encounterAnnotations(animal: GameAnimal): string[] {
    const notes: string[] = [];
    if (animal.activityPattern === 'Nocturnal') notes.push('active at night');
    else if (animal.activityPattern === 'Diurnal') notes.push('active by day');
    else if (animal.activityPattern === 'Crepuscular') notes.push('active at dusk');
    else if (animal.activityPattern === 'Cathemeral') notes.push('active day and night');
    notes.push(`Skittishness: ${animal.skittishness}`);
    const habitat = animal.habitatTypes[0] ?? animal.habitat;
    if (habitat) notes.push(habitat);
    return notes;
  }

  protected selectEncounterChoice(choiceId: 'approach' | 'photo' | 'wait' | 'handle' | 'leave'): void {
    if (this.encounterChoices().some((choice) => choice.id === choiceId && choice.enabled)) {
      this.fieldSession.selectedEncounterChoice.set(choiceId);
    }
  }

  protected encounterChoiceDescription(choiceId: 'approach' | 'photo' | 'wait' | 'handle' | 'leave'): string {
    switch (choiceId) {
      case 'approach': return 'Move closer to observe from a short distance.';
      case 'photo': return 'Take a photograph from a respectful distance.';
      case 'wait': return 'Stay still and watch quietly.';
      case 'handle': return 'Handle the animal with care.';
      case 'leave': return 'Step away without disturbing it.';
    }
  }

  protected encounterIconId(choiceId: 'approach' | 'photo' | 'wait' | 'handle' | 'leave'): string {
    return `#icon-${choiceId}`;
  }

  protected encounterChoiceCostLines(choiceId: 'approach' | 'photo' | 'wait' | 'handle' | 'leave'): string[] {
    const energy = EXPEDITION_CONFIG.energy;
    const encounter = EXPEDITION_CONFIG.encounter;
    switch (choiceId) {
      case 'approach':
        return [`${encounter.approachHours} h`, `${energy.approachCost} energy`];
      case 'photo':
        return [formatCount(encounter.photoBatteryCost, 'battery', 'batteries')];
      case 'wait':
        return [`${encounter.waitHours[0]}-${encounter.waitHours[1]} h`, `${energy.waitCost} energy`];
      case 'handle':
        return [`${energy.handlingCost} energy`];
      case 'leave':
        return ['No cost'];
    }
  }

  protected encounterChoiceCostAriaLabel(choiceId: 'approach' | 'photo' | 'wait' | 'handle' | 'leave'): string {
    const energy = EXPEDITION_CONFIG.energy;
    const encounter = EXPEDITION_CONFIG.encounter;
    switch (choiceId) {
      case 'approach':
        return `${formatCount(encounter.approachHours, 'hour')} · ${formatCount(energy.approachCost, 'energy point', 'energy points')}`;
      case 'photo':
        return formatCount(encounter.photoBatteryCost, 'battery', 'batteries');
      case 'wait':
        return `${encounter.waitHours[0]}-${encounter.waitHours[1]} hours · ${formatCount(energy.waitCost, 'energy point', 'energy points')}`;
      case 'handle':
        return formatCount(energy.handlingCost, 'energy point', 'energy points');
      case 'leave':
        return 'No cost';
    }
  }

  protected observeSelectedEncounter(): void {
    const choiceId = this.fieldSession.selectedEncounterChoice();
    if (choiceId) this.chooseEncounterAction(choiceId);
  }

  protected chooseWeatherAction(choiceId: string): void {
    const journey = this.currentTrip();
    if (!journey) return;
    const result = resolveWeatherChoice(journey, choiceId, this.save().day);
    this.applyFieldTransition({ ...result, award: null });
  }

  protected weatherLabel(weather: string): string {
    return this.phaseLabel(weather);
  }

  protected fieldEffectLabel(effect: EventEffect): string {
    return effectSummary(effect);
  }

  private chooseTrailNode(nodeId: string): void {
    const journey = this.currentTrip();
    const destination = this.tripDestination();
    if (!journey || !destination) return;
    const pool = animalsForDestination(this.animals(), destination);
    this.applyFieldTransition(enterTrailNode(journey, nodeId, pool, this.save().day));
  }

  private chooseEncounterAction(choiceId: 'approach' | 'photo' | 'wait' | 'handle' | 'leave'): void {
    const journey = this.currentTrip();
    const expedition = this.currentFieldDay();
    const animal = expedition?.pendingEncounter;
    if (!journey || !expedition || !animal) return;
    const result = resolveFieldEncounter(journey, animal, choiceId, this.save().day, this.save().reputation);
    this.applyFieldTransition(result.transition, result.outcome.effects.reputation ?? 0);
    this.fieldSession.selectedEncounterChoice.set(null);
  }

  private applyFieldTransition(transition: { journey: JourneyState; day: number; award: ResearchAward | null }, reputationChange = 0): void {
    const award = transition.award;
    const previous = award ? this.save().fieldNotes[String(award.animal.id)] : undefined;
    this.fieldSession.researchHint.set(award
      ? researchProgressLine(award.animal.commonName, previous?.level ?? null, addFieldNote(previous, award, this.save().day, transition.journey.destinationId).level)
      : null);
    this.gameSave.update((save) => {
      let fieldNotes = save.fieldNotes;
      if (award) {
        const animalId = String(award.animal.id);
        const note: FieldNote = addFieldNote(save.fieldNotes[animalId], award, save.day, transition.journey.destinationId);
        fieldNotes = { ...save.fieldNotes, [animalId]: note };
      }
      return {
        ...save,
        day: transition.day,
        reputation: Math.max(0, Math.min(EXPEDITION_CONFIG.reputation.maximum, save.reputation + reputationChange)),
        fieldNotes,
        journey: transition.journey,
      };
    });
    const met = transition.journey.expedition?.summary?.animalsMet ?? transition.journey.expedition?.animalsMet ?? [];
    this.uiPrefs.recordObservedAnimals(award ? [...met, award.animal.id] : met);
    if (transition.journey.expedition?.status === 'summary') {
      this.uiPrefs.markFirstFieldDayDone();
      this.fieldDayFinished.emit();
      return;
    }
    if (transition.journey.expedition?.status === 'active') {
      this.scrollCurrentTrailNodeIntoView();
    }
    if (transition.journey.expedition?.pendingEncounter || transition.journey.expedition?.pendingWeather) {
      this.scrollToFieldEventOnMobile();
    }
  }

  private scrollCurrentTrailNodeIntoView(): void {
    if (typeof document === 'undefined' || navigator.userAgent.includes('jsdom')) return;
    const reveal = () => {
      const nodeId = this.currentFieldDay()?.currentNodeId;
      const node = nodeId ? document.getElementById(`trail-map-node-${nodeId}`) : null;
      const scroller = node?.closest('.trail-map-scroll');
      if (!node || !(scroller instanceof HTMLElement)) return;
      const nodeBox = node.getBoundingClientRect();
      const scrollBox = scroller.getBoundingClientRect();
      scroller.scrollTop += nodeBox.top - scrollBox.top - (scrollBox.height / 2) + (nodeBox.height / 2);
      if (this.fieldEventNeedsMobileScroll()) return;
      const page = scroller.closest('.journal-page');
      const visibleNode = node.getBoundingClientRect();
      if (page instanceof HTMLElement && page.scrollHeight > page.clientHeight + 4) {
        const pageBox = page.getBoundingClientRect();
        if (visibleNode.top < pageBox.top + 8 || visibleNode.bottom > pageBox.bottom - 8) {
          page.scrollTop += visibleNode.top - pageBox.top - (pageBox.height / 2) + (visibleNode.height / 2);
        }
      }
      const placed = node.getBoundingClientRect();
      if (placed.top < 8 || placed.bottom > window.innerHeight - 8) {
        node.scrollIntoView({ block: 'center', inline: 'nearest' });
      }
    };
    window.requestAnimationFrame(() => window.requestAnimationFrame(reveal));
  }

  private fieldEventNeedsMobileScroll(): boolean {
    const expedition = this.currentFieldDay();
    return typeof window !== 'undefined'
      && window.innerWidth <= 600
      && Boolean(expedition && (expedition.pendingEncounter || expedition.pendingWeather));
  }

  private scrollToFieldEventOnMobile(): void {
    if (!this.fieldEventNeedsMobileScroll()) return;
    window.requestAnimationFrame(() => window.requestAnimationFrame(() => {
      document.getElementById('field-event-panel')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }));
  }
}

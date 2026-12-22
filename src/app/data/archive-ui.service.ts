import { Injectable, signal } from '@angular/core';
import { ResearchLevel } from './game.models';

@Injectable({ providedIn: 'root' })
export class ArchiveUiService {
  readonly cataloguePage = signal(1);
  readonly catalogueSearch = signal('');
  readonly catalogueLevelFilter = signal<'all' | ResearchLevel>('all');
  readonly cataloguePublicationFilter = signal<'all' | 'published' | 'unpublished'>('all');
  readonly catalogueDestinationFilter = signal('all');
  readonly catalogueSort = signal<'name' | 'recent'>('name');

  reset(): void {
    this.cataloguePage.set(1);
    this.catalogueSearch.set('');
    this.catalogueLevelFilter.set('all');
    this.cataloguePublicationFilter.set('all');
    this.catalogueDestinationFilter.set('all');
    this.catalogueSort.set('name');
  }
}

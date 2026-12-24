import { Component, input } from '@angular/core';

@Component({
  selector: 'app-coral-reef-scene',
  standalone: true,
  template: `
    @if (layer() === 'back') {
    <svg class="habitat-scene habitat-scene-back" viewBox="0 0 640 480" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <rect width="640" height="480" fill="#7fb7c4"></rect>
      <path d="M0 0h640v90c-70 18-130-8-210 6-90 16-150-12-250 8C90 122 40 96 0 110Z" fill="#9fd0d8"></path>
      <path d="M80 0 150 180H110Z" fill="#d7f1f4" opacity="0.28"></path>
      <path d="M240 0 330 210H280Z" fill="#e7f7f8" opacity="0.22"></path>
      <path d="M430 0 520 190H470Z" fill="#d7f1f4" opacity="0.25"></path>
      <ellipse cx="180" cy="300" rx="70" ry="48" fill="#d9846a"></ellipse>
      <ellipse cx="180" cy="292" rx="48" ry="30" fill="#c96b58"></ellipse>
      <path d="M300 340c8-70 18-110 28-150 10 40 22 86 26 150Z" fill="#e08a62"></path>
      <path d="M328 200c18 10 28 8 40-6-6 24-4 46 8 64" fill="none" stroke="#c45d48" stroke-width="8"></path>
      <path d="M430 360c-10-80 10-140 40-180 8 50 20 110 8 180Z" fill="#6aa37a"></path>
      <path d="M470 200c24-30 50-28 62-8-22 8-36 28-40 56" fill="#5b946c"></path>
      <path d="M90 390c18-70 8-120 28-160 12 40 8 100 20 160Z" fill="#4f8a62"></path>
      <path d="M0 400c90-16 150 8 240 10 100 4 170-14 250-4 70 8 110 2 150 8v66H0Z" fill="#e2d2a6"></path>
      <ellipse cx="500" cy="390" rx="54" ry="22" fill="#c4b48a"></ellipse>
    </svg>
    } @else {
    <svg class="habitat-scene habitat-scene-front" viewBox="0 0 640 480" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <ellipse cx="176" cy="268" rx="36" ry="22" fill="#b85a4a" opacity="0.9"></ellipse>
      <path d="M360 250c16 18 18 40 8 62-20-10-30-28-24-50Z" fill="#5b946c" opacity="0.92"></path>
      <ellipse cx="492" cy="330" rx="28" ry="18" fill="#b9a57a" opacity="0.9"></ellipse>
      <path d="M250 400c40-8 80-6 120 4-36 12-84 12-120-4Z" fill="#d8c79a" opacity="0.7"></path>
      <path d="M70 360c16-20 30-18 42-4-16 10-28 18-42 4Z" fill="#4f8a62" opacity="0.9"></path>
    </svg>
    }
  `,
})
export class CoralReefSceneComponent {
  readonly layer = input<'back' | 'front'>('back');
}

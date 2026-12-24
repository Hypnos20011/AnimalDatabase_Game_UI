import { Component, input } from '@angular/core';

@Component({
  selector: 'app-desert-scrub-scene',
  standalone: true,
  template: `
    @if (layer() === 'back') {
    <svg class="habitat-scene habitat-scene-back" viewBox="0 0 640 480" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <rect width="640" height="480" fill="#f0dfb8"></rect>
      <path d="M0 0h640v160c-80 10-140-16-220 0-90 18-160-12-250 6C90 184 40 160 0 174Z" fill="#f6e7c4"></path>
      <ellipse cx="520" cy="70" rx="70" ry="24" fill="#f8efd4" opacity="0.8"></ellipse>
      <path d="M40 250 140 120l70 130Z" fill="#c98458"></path>
      <path d="M150 250 250 108l90 142Z" fill="#d49262"></path>
      <path d="M430 260 530 140l90 120Z" fill="#c47a4e"></path>
      <path d="M0 330c80-30 140-10 220 0 90 12 150-18 240-4 80 12 120-8 180 4v150H0Z" fill="#e2c48a"></path>
      <path d="M0 390c100-18 180 6 270 8 110 2 180-16 370 8v74H0Z" fill="#d7b476"></path>
      <path d="M148 250c8-40 4-70 18-96 8 28 6 64 14 96Z" fill="#6b4a32"></path>
      <ellipse cx="176" cy="148" rx="46" ry="28" fill="#6d8a4a"></ellipse>
      <ellipse cx="150" cy="168" rx="28" ry="18" fill="#5d7a40"></ellipse>
      <ellipse cx="200" cy="250" rx="36" ry="16" fill="#7a8f4e"></ellipse>
      <ellipse cx="390" cy="268" rx="30" ry="14" fill="#6f8446"></ellipse>
      <path d="M300 360c8-18 6-28 14-40 6 14 4 26 10 40" fill="none" stroke="#8a9a52" stroke-width="4"></path>
      <path d="M470 372c6-16 4-26 12-36 6 12 4 24 10 36" fill="none" stroke="#8a9a52" stroke-width="4"></path>
      <ellipse cx="250" cy="392" rx="18" ry="10" fill="#b08958"></ellipse>
    </svg>
    } @else {
    <svg class="habitat-scene habitat-scene-front" viewBox="0 0 640 480" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <ellipse cx="168" cy="188" rx="34" ry="16" fill="#5d7a40" opacity="0.92"></ellipse>
      <path d="M390 250c24 8 40 4 54-10-8 22-6 40 6 54-22-6-38-4-56 8 4-18 4-36-4-52Z" fill="#c98458" opacity="0.92"></path>
      <ellipse cx="248" cy="368" rx="28" ry="12" fill="#c4a066" opacity="0.9"></ellipse>
      <ellipse cx="500" cy="376" rx="40" ry="12" fill="#c9a86c" opacity="0.88"></ellipse>
      <ellipse cx="318" cy="332" rx="22" ry="10" fill="#7a8f4e" opacity="0.9"></ellipse>
    </svg>
    }
  `,
})
export class DesertScrubSceneComponent {
  readonly layer = input<'back' | 'front'>('back');
}

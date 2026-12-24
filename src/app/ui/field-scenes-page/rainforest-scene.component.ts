import { Component, input } from '@angular/core';

@Component({
  selector: 'app-rainforest-scene',
  standalone: true,
  template: `
    @if (layer() === 'back') {
    <svg class="habitat-scene habitat-scene-back" viewBox="0 0 640 480" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <rect width="640" height="480" fill="#cfe0b8"></rect>
      <path d="M0 0h640v168c-70 18-150-16-230 4-96 24-168-20-250 2C86 196 40 168 0 184Z" fill="#b9d4ea"></path>
      <ellipse cx="118" cy="62" rx="96" ry="26" fill="#e8f2cc" opacity="0.75"></ellipse>
      <ellipse cx="508" cy="48" rx="118" ry="28" fill="#f3f7d8" opacity="0.7"></ellipse>
      <path d="M-10 210c18-86 78-132 136-112 22-54 92-74 138-32 34-48 112-44 138 12 46-26 112-8 128 46 42-12 86 22 92 64v40H-10Z" fill="#5b8a4c" stroke="#2c4a32" stroke-width="2"></path>
      <path d="M20 214c20-62 70-96 118-82 24-42 84-56 122-20 32-36 98-34 122 10 36-20 88 0 104 38v54H20Z" fill="#3f7040"></path>
      <path d="M70 228c28-28 62-24 84-4 18-30 58-36 82-10 20-24 58-22 74 4 24-16 58-8 70 16v40H70Z" fill="#2f5c34" opacity="0.9"></path>
      <path d="M154 168c-6 70-4 140 2 210" stroke="#5a3c28" stroke-width="18" fill="none" stroke-linecap="round"></path>
      <path d="M328 150c-4 78 0 156 4 228" stroke="#4c3222" stroke-width="22" fill="none" stroke-linecap="round"></path>
      <path d="M486 176c-2 64 2 128 4 196" stroke="#614430" stroke-width="16" fill="none" stroke-linecap="round"></path>
      <path d="M168 214c-36 46-34 104-12 148" fill="none" stroke="#355e34" stroke-width="5"></path>
      <path d="M338 196c32 52 26 114 8 168" fill="none" stroke="#3d6840" stroke-width="5"></path>
      <ellipse cx="214" cy="308" rx="78" ry="34" fill="#5d8a4a" opacity="0.88"></ellipse>
      <ellipse cx="430" cy="300" rx="86" ry="32" fill="#4d7a42" opacity="0.84"></ellipse>
      <path d="M0 378c86-28 150-8 226 6 96 18 162-12 246 2 86 14 140-10 168 6v88H0Z" fill="#7aa36a"></path>
      <path d="M0 424c96-20 168 8 262 10 116 4 180-18 378 8v38H0Z" fill="#6b8fbe"></path>
      <path d="M0 446c108-12 190 10 292 8 126-4 200-14 348 6v20H0Z" fill="#5878a6" opacity="0.72"></path>
    </svg>
    } @else {
    <svg class="habitat-scene habitat-scene-front" viewBox="0 0 640 480" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
      <ellipse cx="168" cy="128" rx="54" ry="22" fill="#3f6d3a" opacity="0.92"></ellipse>
      <ellipse cx="214" cy="150" rx="46" ry="18" fill="#345f32" opacity="0.9"></ellipse>
      <ellipse cx="300" cy="250" rx="40" ry="16" fill="#3c6840" opacity="0.88"></ellipse>
      <ellipse cx="128" cy="292" rx="48" ry="20" fill="#4a7844" opacity="0.9"></ellipse>
      <ellipse cx="392" cy="348" rx="44" ry="16" fill="#3f6a3c" opacity="0.88"></ellipse>
      <ellipse cx="250" cy="418" rx="70" ry="14" fill="#6f93c4" opacity="0.55"></ellipse>
      <path d="M470 250c20 8 36 6 50-8-8 22-8 40 4 56-24-8-40-6-58 8 6-20 8-38 4-56Z" fill="#3a6438" opacity="0.9"></path>
    </svg>
    }
  `,
})
export class RainforestSceneComponent {
  readonly layer = input<'back' | 'front'>('back');
}

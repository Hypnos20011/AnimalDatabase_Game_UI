import { Component } from '@angular/core';

@Component({
  selector: 'app-rainforest-scene',
  standalone: true,
  template: `
    <svg class="habitat-scene habitat-scene-back" viewBox="0 0 640 480" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">
      <rect width="640" height="480" fill="#d7e4c8"></rect>
      <path d="M0 0h640v150c-80 20-140-10-210 8-90 22-150-16-240 6C110 184 50 150 0 168Z" fill="#c5ddf0"></path>
      <ellipse cx="120" cy="70" rx="90" ry="28" fill="#e7f1c9" opacity="0.7"></ellipse>
      <ellipse cx="500" cy="54" rx="110" ry="30" fill="#eef6d4" opacity="0.65"></ellipse>
      <path d="M40 168c20-70 70-110 120-96 18-46 78-62 118-28 30-40 96-36 118 10 40-20 96-4 108 40 36-8 70 18 76 52H40Z" fill="#4f7a45"></path>
      <path d="M70 180c16-50 58-78 100-68 20-36 70-48 102-18 28-30 84-28 104 8 30-16 74 0 86 32H70Z" fill="#3d6b3c"></path>
      <rect x="148" y="168" width="22" height="190" rx="8" fill="#6a4a32"></rect>
      <rect x="318" y="150" width="26" height="210" rx="8" fill="#5b3d28"></rect>
      <rect x="468" y="176" width="20" height="176" rx="7" fill="#6e4c34"></rect>
      <path d="M160 210c-30 40-28 90-10 130" fill="none" stroke="#3f6a38" stroke-width="6"></path>
      <path d="M332 190c28 46 22 100 8 150" fill="none" stroke="#456f3c" stroke-width="5"></path>
      <ellipse cx="200" cy="300" rx="70" ry="36" fill="#5d8a4a" opacity="0.85"></ellipse>
      <ellipse cx="420" cy="292" rx="80" ry="34" fill="#4f7d43" opacity="0.8"></ellipse>
      <path d="M0 390c80-24 140-8 210 4 90 16 150-10 230 2 80 12 130-8 200 6v78H0Z" fill="#7aa36a"></path>
      <path d="M0 430c90-18 160 6 250 8 110 4 170-16 250-4 70 10 100 4 140 10v36H0Z" fill="#6b8fbe"></path>
      <path d="M0 448c100-10 180 8 280 6 120-4 190-12 360 4v22H0Z" fill="#5d7eae" opacity="0.7"></path>
    </svg>
    <svg class="habitat-scene habitat-scene-front" viewBox="0 0 640 480" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">
      <ellipse cx="168" cy="128" rx="54" ry="22" fill="#3f6d3a" opacity="0.92"></ellipse>
      <ellipse cx="214" cy="150" rx="46" ry="18" fill="#345f32" opacity="0.9"></ellipse>
      <ellipse cx="300" cy="250" rx="40" ry="16" fill="#3c6840" opacity="0.88"></ellipse>
      <ellipse cx="128" cy="292" rx="48" ry="20" fill="#4a7844" opacity="0.9"></ellipse>
      <ellipse cx="392" cy="348" rx="44" ry="16" fill="#3f6a3c" opacity="0.88"></ellipse>
      <ellipse cx="250" cy="418" rx="70" ry="14" fill="#6f93c4" opacity="0.55"></ellipse>
      <path d="M470 250c20 8 36 6 50-8-8 22-8 40 4 56-24-8-40-6-58 8 6-20 8-38 4-56Z" fill="#3a6438" opacity="0.9"></path>
    </svg>
  `,
})
export class RainforestSceneComponent {}

import { Component, input } from '@angular/core';

export type IconName = 'layout-dashboard' | 'shield-check' | 'users' | 'receipt' |
  'user-cog' | 'user-check' | 'alert-circle' | 'wallet' | 'layers';

@Component({
  selector: 'app-icon',
  standalone: true,
  host: { 'aria-hidden': 'true', class: 'inline-flex shrink-0 items-center justify-center' },
  template: `
    <svg class="size-5" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"
      fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round">
      @switch (name()) {
        @case ('layout-dashboard') {
          <rect x="3" y="3" width="7" height="9" rx="1" />
          <rect x="14" y="3" width="7" height="5" rx="1" />
          <rect x="14" y="12" width="7" height="9" rx="1" />
          <rect x="3" y="16" width="7" height="5" rx="1" />
        }
        @case ('shield-check') {
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" />
          <path d="m9 12 2 2 4-4" />
        }
        @case ('users') {
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
        }
        @case ('receipt') {
          <path d="M4 2v20l4-2 4 2 4-2 4 2V2l-4 2-4-2-4 2-4-2Z" />
          <path d="M8 10h8M8 14h6" />
        }
        @case ('user-cog') {
          <circle cx="8" cy="8" r="4" />
          <path d="M2 21v-2a6 6 0 0 1 6-6h2" />
          <circle cx="18" cy="18" r="3" />
          <path d="M18 13v2m0 6v2m-5-5h2m6 0h2m-6.5-1.5 1.4 1.4m4.2 4.2 1.4 1.4m0-7-1.4 1.4m-4.2 4.2-1.4 1.4" />
        }
        @case ('user-check') {
          <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
          <circle cx="9" cy="7" r="4" />
          <path d="m16 10 2 2 4-4" />
        }
        @case ('alert-circle') {
          <circle cx="12" cy="12" r="10" />
          <path d="M12 8v4M12 16h.01" />
        }
        @case ('wallet') {
          <path d="M20 7V5a2 2 0 0 0-2-2H5a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3h15a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2H5a3 3 0 0 1 0-6" />
          <path d="M22 12h-5a2 2 0 0 0 0 4h5" />
        }
        @case ('layers') {
          <path d="m12 2 9 5-9 5-9-5 9-5ZM3 12l9 5 9-5M3 17l9 5 9-5" />
        }
      }
    </svg>
  `,
})
export class IconComponent {
  readonly name = input.required<IconName>();
}

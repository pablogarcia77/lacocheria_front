import { computed, inject, Injectable, signal } from '@angular/core';
import { Router } from '@angular/router';
import { map, tap } from 'rxjs';
import { ApiService } from './api.service';
import type { AuthResponse, Role } from './models';

interface Session { token: string; username: string; role: Role; expiresAt: number; }
const STORAGE_KEY = 'lacocheria.session';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = inject(ApiService);
  private readonly router = inject(Router);
  private readonly state = signal<Session | null>(this.restore());
  private expiryTimer?: number;
  readonly session = computed(() => {
    const session = this.state();
    if (session && session.expiresAt <= Date.now()) {
      sessionStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return session;
  });
  readonly authenticated = computed(() => !!this.session());
  constructor() {
    this.scheduleExpiry(this.state());
  }

  login(username: string, password: string) {
    return this.api.post<AuthResponse>('/auth/login', { username, password }).pipe(
      tap(response => {
        const session: Session = {
          token: response.token, username: response.username, role: response.role,
          expiresAt: Date.now() + response.expiresIn * 1000,
        };
        sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
        this.state.set(session);
        this.scheduleExpiry(session);
      }),
      map(() => void 0),
    );
  }

  can(roles: Role[]): boolean {
    const role = this.session()?.role;
    return !!role && roles.includes(role);
  }

  logout(): void {
    clearTimeout(this.expiryTimer);
    sessionStorage.removeItem(STORAGE_KEY);
    this.state.set(null);
    void this.router.navigateByUrl('/login');
  }

  private scheduleExpiry(session: Session | null): void {
    clearTimeout(this.expiryTimer);
    if (!session) return;
    const remaining = session.expiresAt - Date.now();
    if (remaining <= 0) {
      this.logout();
      return;
    }
    this.expiryTimer = window.setTimeout(() => this.logout(), remaining);
  }

  private restore(): Session | null {
    try {
      const value = sessionStorage.getItem(STORAGE_KEY);
      if (!value) return null;
      const session = JSON.parse(value) as Session;
      if (!session.token || !session.role || !session.username || session.expiresAt <= Date.now()) {
        sessionStorage.removeItem(STORAGE_KEY);
        return null;
      }
      return session;
    } catch {
      sessionStorage.removeItem(STORAGE_KEY);
      return null;
    }
  }
}

import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

interface AppConfig { apiUrl: string; receiptFormat?: 'ticket80' | 'a4'; }
declare global { interface Window { __LACOCHERIA_CONFIG__?: AppConfig; } }

@Injectable({ providedIn: 'root' })
export class ApiService {
  private readonly http = inject(HttpClient);
  readonly baseUrl = (window.__LACOCHERIA_CONFIG__?.apiUrl || '/api').replace(/\/$/, '');
  readonly receiptFormat = window.__LACOCHERIA_CONFIG__?.receiptFormat === 'a4' ? 'a4' : 'ticket80';

  get<T>(path: string): Observable<T> { return this.http.get<T>(this.baseUrl + path); }
  post<T>(path: string, body: unknown): Observable<T> { return this.http.post<T>(this.baseUrl + path, body); }
  put<T>(path: string, body: unknown): Observable<T> { return this.http.put<T>(this.baseUrl + path, body); }
  delete(path: string): Observable<void> { return this.http.delete<void>(this.baseUrl + path); }
}

export function apiError(error: unknown): string {
  if (!(error instanceof HttpErrorResponse)) return 'No se pudo completar la operación.';
  if (error.status === 0) return 'No se pudo conectar con el servidor. Revisá la URL de la API.';
  const message = typeof error.error === 'object' && error.error !== null
    ? (error.error.detail || error.error.message) : null;
  if (message) return String(message);
  switch (error.status) {
    case 400: return 'Los datos ingresados no son válidos. Revisá el formulario.';
    case 401: return 'La sesión expiró. Iniciá sesión nuevamente.';
    case 403: return 'No tenés permiso para realizar esta operación.';
    case 404: return 'No se encontró el registro solicitado.';
    case 409: return 'La operación entra en conflicto con datos existentes o pagos registrados.';
    default: return `Ocurrió un error (${error.status}). Intentá nuevamente.`;
  }
}

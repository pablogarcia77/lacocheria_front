import { inject } from '@angular/core';
import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { catchError, throwError } from 'rxjs';
import { AuthService } from './auth.service';
import { ApiService } from './api.service';

export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const auth = inject(AuthService);
  const api = inject(ApiService);
  const token = auth.session()?.token;
  const outgoing = token && request.url.startsWith(api.baseUrl + '/')
    ? request.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : request;
  return next(outgoing).pipe(catchError(error => {
    if (error instanceof HttpErrorResponse && error.status === 401 && !request.url.endsWith('/auth/login')) {
      auth.logout();
    }
    return throwError(() => error);
  }));
};

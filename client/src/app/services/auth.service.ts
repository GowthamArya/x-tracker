import { Injectable } from '@angular/core';
import { HttpClient, HttpContext } from '@angular/common/http';
import { Capacitor } from '@capacitor/core';
import { Observable, catchError, map, of, switchMap, tap } from 'rxjs';
import { environment } from '../../environments/environment';
import { SKIP_LOADING } from '../interceptors/api-interceptor';

export interface CurrentUser {
  id: string;
  name: string;
  email: string;
  photoUrl?: string | null;
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {

  private readonly apiUrl = environment.apiUrl;
  private currentUser: CurrentUser | null = null;

  constructor(
    private readonly http: HttpClient
  ) {}

  getCurrentUser(options?: { skipLoader?: boolean }): Observable<CurrentUser | null> {
    const httpOptions = {
      withCredentials: true,
      ...(options?.skipLoader ? { context: new HttpContext().set(SKIP_LOADING, true) } : {}),
    };
    return this.http
      .get<CurrentUser>(`${this.apiUrl}/auth/me`, httpOptions)
      .pipe(
        tap(user => {
          this.currentUser = user;
        }),
        catchError(error => {
          if (error?.status === 401 && Capacitor.isNativePlatform()) {
            return this.refreshNativeSession().pipe(
              switchMap(() => this.http.get<CurrentUser>(`${this.apiUrl}/auth/me`, { withCredentials: true })),
              tap(user => this.currentUser = user),
              catchError(refreshError => {
                if (refreshError?.status === 401) {
                  localStorage.removeItem('xtracker_token');
                  this.currentUser = null;
                } else {
                  this.currentUser = this.readNativeUser();
                }
                return of(this.currentUser);
              })
            );
          }

          if (Capacitor.isNativePlatform()) {
            this.currentUser = this.readNativeUser();
          } else {
            this.currentUser = null;
          }

          console.warn('Unable to restore the X-Tracker session.', {
            status: error?.status,
            url: error?.url,
          });

          return of(this.currentUser);
        })
      );
  }

  isLoggedIn(): Observable<boolean> {
    return this.getCurrentUser().pipe(
      map(user => user !== null)
    );
  }

  getUser(): CurrentUser | null {
    return this.currentUser;
  }

  updateProfile(name: string, photoUrl?: string | null): Observable<CurrentUser> {
    const body: { name: string; photoUrl?: string } = { name };
    if (photoUrl !== undefined) body.photoUrl = photoUrl ?? '';
    return this.http.put<CurrentUser>(
      `${this.apiUrl}/auth/me`,
      body,
      { withCredentials: true }
    ).pipe(tap(user => this.currentUser = user));
  }

  exchangeNativeCode(code: string): Observable<{ token: string }> {
    return this.http.post<{ token: string }>(
      `${this.apiUrl}/auth/exchange`,
      { code },
      { withCredentials: true }
    ).pipe(tap(({ token }) => localStorage.setItem('xtracker_token', token)));
  }

  private refreshNativeSession(): Observable<{ token: string }> {
    return this.http.post<{ token: string }>(
      `${this.apiUrl}/auth/refresh`,
      {},
      { withCredentials: true }
    ).pipe(tap(({ token }) => localStorage.setItem('xtracker_token', token)));
  }

  logout(): Observable<void> {
    return this.http
      .post<void>(
        `${this.apiUrl}/auth/logout`,
        {},
        {
          withCredentials: true
        }
      )
      .pipe(
        tap(() => {
          this.currentUser = null;
          localStorage.removeItem('xtracker_token');
        })
      );
  }

  deleteAccount(): Observable<void> {
    return this.http
      .delete<void>(`${this.apiUrl}/auth/me`, {
        withCredentials: true
      })
      .pipe(
        tap(() => {
          this.currentUser = null;
          localStorage.removeItem('xtracker_token');
        })
      );
  }

  private readNativeUser(): CurrentUser | null {
    const token = localStorage.getItem('xtracker_token');
    if (!token) return null;

    try {
      const encodedPayload = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
      const payload = JSON.parse(atob(encodedPayload.padEnd(Math.ceil(encodedPayload.length / 4) * 4, '=')));
      const id = payload.nameid ?? payload.sub ?? payload['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/nameidentifier'];
      const name = payload.unique_name ?? payload.name ?? payload['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/name'];
      const email = payload.email ?? payload['http://schemas.xmlsoap.org/ws/2005/05/identity/claims/emailaddress'];
      if (!id || !email) return null;
      return { id: String(id), name: String(name ?? email), email: String(email) };
    } catch {
      return null;
    }
  }
}

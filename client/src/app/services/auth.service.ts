import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, map, of, tap } from 'rxjs';
import { environment } from '../../environments/environment';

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

  getCurrentUser(): Observable<CurrentUser | null> {
    return this.http
      .get<CurrentUser>(`${this.apiUrl}/auth/me`, {
        withCredentials: true
      })
      .pipe(
        tap(user => {
          this.currentUser = user;
        }),
        catchError(error => {
          this.currentUser = null;

          // Keep authentication failures visible while diagnosing deployed
          // environments. The route guard still safely returns to login.
          console.warn('Unable to restore the X-Tracker session.', {
            status: error?.status,
            url: error?.url,
          });

          return of(null);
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

  exchangeNativeCode(code: string): Observable<{ token: string }> {
    return this.http.post<{ token: string }>(
      `${this.apiUrl}/auth/exchange`,
      { code },
      { withCredentials: true }
    );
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
}

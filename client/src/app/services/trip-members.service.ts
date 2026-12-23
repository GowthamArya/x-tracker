import { Injectable } from '@angular/core';
import { HttpClient, HttpContext } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { TripMember } from '../models/trip-member.model';
import { SKIP_LOADING } from '../interceptors/api-interceptor';

@Injectable({ providedIn: 'root' })
export class TripMembersService {
  private readonly apiBase = environment.apiUrl;

  constructor(private readonly http: HttpClient) {}

  getMembers(tripId: number, options?: { skipLoader?: boolean }): Observable<TripMember[]> {
    const requestOptions = {
      withCredentials: true,
      ...(options?.skipLoader ? { context: new HttpContext().set(SKIP_LOADING, true) } : {}),
    };
    return this.http.get<TripMember[]>(`${this.apiBase}/trips/${tripId}/members`, requestOptions);
  }

  addMember(tripId: number, userId: number) {
    return this.http.post<TripMember>(`${this.apiBase}/trips/${tripId}/members`, userId, { withCredentials: true });
  }

  addGuestMember(tripId: number, name: string, email?: string) {
    return this.http.post<TripMember>(`${this.apiBase}/trips/${tripId}/members/guest`, { name, email }, { withCredentials: true });
  }

  removeMember(tripId: number, memberId: number): Observable<void> {
    return this.http.delete<void>(`${this.apiBase}/trips/${tripId}/members/${memberId}`, { withCredentials: true });
  }
}

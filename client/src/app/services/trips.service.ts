import { Injectable } from '@angular/core';
import { HttpClient, HttpContext } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { Trip } from '../models/trip.model';
import { TripBalancesSummary } from '../models/trip-member-balance.model';
import { MemberSuggestion } from '../models/trip-member.model';
import { SKIP_LOADING } from '../interceptors/api-interceptor';

export interface CreateTripRequest {
  name: string;
  description?: string;
  startDate?: string;
  endDate?: string;
  coverImageUrl?: string;
}

@Injectable({
  providedIn: 'root'
})
export class TripsService {
  private readonly apiUrl = environment.apiUrl + '/Trips';

  constructor(private readonly http: HttpClient) {}

  getTrips(options?: { skipLoader?: boolean }): Observable<Trip[]> {
    const requestOptions = {
      withCredentials: true,
      ...(options?.skipLoader ? { context: new HttpContext().set(SKIP_LOADING, true) } : {}),
    };
    return this.http.get<Trip[]>(this.apiUrl, requestOptions);
  }

  createTrip(request: CreateTripRequest) {
    return this.http.post<Trip>(this.apiUrl, request, { withCredentials: true });
  }

  /** People from my other trips, each person once. */
  getMemberSuggestions(): Observable<MemberSuggestion[]> {
    return this.http.get<MemberSuggestion[]>(`${this.apiUrl}/member-suggestions`, {
      withCredentials: true,
      context: new HttpContext().set(SKIP_LOADING, true),
    });
  }

  getTrip(id: number, options?: { skipLoader?: boolean }) {
    const requestOptions = {
      withCredentials: true,
      ...(options?.skipLoader ? { context: new HttpContext().set(SKIP_LOADING, true) } : {}),
    };
    return this.http.get<Trip>(`${this.apiUrl}/${id}`, requestOptions);
  }

  updateCover(tripId: number, coverImageUrl: string): Observable<Trip> {
    return this.http.put<Trip>(`${this.apiUrl}/${tripId}/cover`, { coverImageUrl }, { withCredentials: true });
  }

  deleteTrip(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`, { withCredentials: true });
  }
    
  getBalances(tripId: number, options?: { skipLoader?: boolean }): Observable<TripBalancesSummary> {
    const requestOptions = {
      withCredentials: true,
      ...(options?.skipLoader ? { context: new HttpContext().set(SKIP_LOADING, true) } : {}),
    };
    return this.http.get<TripBalancesSummary>(`${this.apiUrl}/${tripId}/balances`, requestOptions);
  }

  updateStatus(tripId: number, isActive: boolean): Observable<Trip> {
    return this.http.post<Trip>(`${this.apiUrl}/${tripId}/status`, { isActive }, { withCredentials: true });
  }
}

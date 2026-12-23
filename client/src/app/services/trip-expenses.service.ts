import { Injectable } from '@angular/core';
import { HttpClient, HttpContext } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { TripExpenseRequest } from '../models/trip-expense-request.model';
import { TripExpense } from '../models/trip-expense.model';
import { SKIP_LOADING } from '../interceptors/api-interceptor';

@Injectable({ providedIn: 'root' })
export class TripExpensesService {
  private readonly apiBase = environment.apiUrl;

  constructor(private readonly http: HttpClient) {}

  getExpenses(tripId: number, options?: { skipLoader?: boolean }): Observable<TripExpense[]> {
    const requestOptions = {
      withCredentials: true,
      ...(options?.skipLoader ? { context: new HttpContext().set(SKIP_LOADING, true) } : {}),
    };
    return this.http.get<TripExpense[]>(`${this.apiBase}/trips/${tripId}/expenses`, requestOptions);
  }

  getExpense(tripId: number, id: number, options?: { skipLoader?: boolean }) {
    const requestOptions = {
      withCredentials: true,
      ...(options?.skipLoader ? { context: new HttpContext().set(SKIP_LOADING, true) } : {}),
    };
    return this.http.get<TripExpense>(`${this.apiBase}/trips/${tripId}/expenses/${id}`, requestOptions);
  }

  addExpense(tripId: number, request: TripExpenseRequest) {
    return this.http.post<TripExpense>(`${this.apiBase}/trips/${tripId}/expenses`, request, { withCredentials: true });
  }

  updateExpense(tripId: number, id: number, request: TripExpenseRequest) {
    return this.http.put<TripExpense>(`${this.apiBase}/trips/${tripId}/expenses/${id}`, request, { withCredentials: true });
  }

  deleteExpense(tripId: number, id: number) {
    return this.http.delete(`${this.apiBase}/trips/${tripId}/expenses/${id}`, { withCredentials: true });
  }
}

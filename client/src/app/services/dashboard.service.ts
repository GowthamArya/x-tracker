import { Injectable } from '@angular/core';
import { HttpClient, HttpContext } from '@angular/common/http';
import { Observable } from 'rxjs';

import { Transaction } from '../models/transaction.model';
import { environment } from '../../environments/environment';
import { SKIP_LOADING } from '../interceptors/api-interceptor';

export interface DashboardCategory {
  name: string;
  amount: number;
  percentage: number;
}

export interface DashboardSummary {
  recent: Transaction[];
  monthIncome: number;
  monthExpenses: number;
  monthTransactionCount: number;
  monthLabel: string;
  topCategories: DashboardCategory[];
}

@Injectable({
  providedIn: 'root',
})
export class DashboardService {
  private readonly summaryUrl =
    environment.apiUrl + '/Transactions/summary';

  constructor(
    private readonly http: HttpClient
  ) {}

  /**
   * This month totals and recent rows. The server does the maths,
   * so the page does not download the full history.
   */
  getSummary(): Observable<DashboardSummary> {
    return this.http.get<DashboardSummary>(this.summaryUrl, {
      context: new HttpContext().set(SKIP_LOADING, true)
    });
  }
}

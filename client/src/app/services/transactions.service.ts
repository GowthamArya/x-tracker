import { Injectable } from '@angular/core';
import { HttpClient, HttpContext } from '@angular/common/http';
import { Observable, shareReplay, tap } from 'rxjs';

import { Transaction } from '../models/transaction.model';
import { TransactionRequest } from '../models/transaction-request.model';
import { environment } from '../../environments/environment';
import { SKIP_LOADING } from '../interceptors/api-interceptor';

@Injectable({
  providedIn: 'root',
})
export class TransactionsService {
  private readonly apiUrl =
    environment.apiUrl + '/Transactions';
  private transactionsCache$: Observable<Transaction[]> | null = null;

  constructor(
    private readonly http: HttpClient
  ) {}

  getTransactions(options?: { skipLoader?: boolean }): Observable<Transaction[]> {
    if (!this.transactionsCache$) {
      const requestOptions = options?.skipLoader
        ? { context: new HttpContext().set(SKIP_LOADING, true) }
        : {};
      this.transactionsCache$ = this.http.get<Transaction[]>(this.apiUrl, requestOptions).pipe(shareReplay({ bufferSize: 1, refCount: true }));
    }
    return this.transactionsCache$;
  }

  getTransactionById(
    id: number,
    options?: { skipLoader?: boolean }
  ): Observable<Transaction> {
    const requestOptions = options?.skipLoader
      ? { context: new HttpContext().set(SKIP_LOADING, true) }
      : {};
    return this.http.get<Transaction>(
      `${this.apiUrl}/${id}`,
      requestOptions
    );
  }

  addTransaction(
    request: TransactionRequest
  ): Observable<Transaction> {
    return this.http.post<Transaction>(
      this.apiUrl,
      request
    ).pipe(tap(() => this.invalidateCache()));
  }

  updateTransaction(
    id: number,
    request: TransactionRequest
  ): Observable<Transaction> {
    return this.http.put<Transaction>(
      `${this.apiUrl}/${id}`,
      request
    ).pipe(tap(() => this.invalidateCache()));
  }

  deleteTransaction(
    id: number
  ): Observable<void> {
    return this.http.delete<void>(
      `${this.apiUrl}/${id}`
    ).pipe(tap(() => this.invalidateCache()));
  }

  private invalidateCache(): void { this.transactionsCache$ = null; }
}

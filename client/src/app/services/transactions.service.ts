import { Injectable } from '@angular/core';
import { HttpClient, HttpContext, HttpParams } from '@angular/common/http';
import { Observable, shareReplay, tap } from 'rxjs';

import { Transaction } from '../models/transaction.model';
import { TransactionRequest } from '../models/transaction-request.model';
import { environment } from '../../environments/environment';
import { SKIP_LOADING } from '../interceptors/api-interceptor';

export interface TransactionQuery {
  from?: string | null;
  to?: string | null;
  type?: string | null;
  search?: string | null;
  categoryId?: number | null;
  categoryName?: string | null;
  accountId?: number | null;
  skip?: number | null;
  take?: number | null;
}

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

  /**
   * Get transactions. The API does the filtering, so only the
   * matching rows travel over the network.
   */
  getTransactions(options?: { skipLoader?: boolean; query?: TransactionQuery }): Observable<Transaction[]> {
    const context = options?.skipLoader
      ? new HttpContext().set(SKIP_LOADING, true)
      : undefined;

    const params = this.buildParams(options?.query);

    // Filtered calls are not cached, because the result depends on the filter.
    if (params.keys().length > 0) {
      return this.http.get<Transaction[]>(
        this.apiUrl,
        context ? { params, context } : { params }
      );
    }

    if (!this.transactionsCache$) {
      const requestOptions = context ? { context } : {};
      this.transactionsCache$ = this.http.get<Transaction[]>(this.apiUrl, requestOptions).pipe(shareReplay({ bufferSize: 1, refCount: true }));
    }
    return this.transactionsCache$;
  }


  private buildParams(query?: TransactionQuery): HttpParams {
    let params = new HttpParams();
    if (!query) return params;

    if (query.from) params = params.set('from', query.from);
    if (query.to) params = params.set('to', query.to);
    if (query.type) params = params.set('type', query.type);
    if (query.search) params = params.set('search', query.search);
    if (query.categoryId != null) params = params.set('categoryId', String(query.categoryId));
    if (query.categoryName) params = params.set('categoryName', query.categoryName);
    if (query.accountId != null) params = params.set('accountId', String(query.accountId));
    if (query.skip != null) params = params.set('skip', String(query.skip));
    if (query.take != null) params = params.set('take', String(query.take));

    return params;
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
      `${this.apiUrl}/${id}`,
      { context: new HttpContext().set(SKIP_LOADING, true) }
    ).pipe(tap(() => {
      this.invalidateCache();
      this.deletedIds.add(id);
    }));
  }

  /** Ids deleted from another page, so the list can drop them without a full reload. */
  private readonly deletedIds = new Set<number>();

  markDeleted(id: number): void {
    this.deletedIds.add(id);
  }

  consumeDeletedIds(): number[] {
    const ids = [...this.deletedIds];
    this.deletedIds.clear();
    return ids;
  }

  private invalidateCache(): void { this.transactionsCache$ = null; }
}

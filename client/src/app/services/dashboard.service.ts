import { Injectable } from '@angular/core';
import { Observable, map } from 'rxjs';

import { Transaction } from '../models/transaction.model';
import { TransactionsService } from './transactions.service';

export interface DashboardCategory {
  name: string;
  amount: number;
  percentage: number;
  count: number;
}

export interface DashboardSummary {
  recent: Transaction[];
  income: number;
  expenses: number;
  balance: number;
  transactionCount: number;
  monthIncome: number;
  monthExpenses: number;
  monthLabel: string;
  topCategories: DashboardCategory[];
}

@Injectable({
  providedIn: 'root',
})
export class DashboardService {
  constructor(
    private readonly transactionsService: TransactionsService
  ) {}

  getSummary(): Observable<DashboardSummary> {
    return this.transactionsService.getTransactions({ skipLoader: true }).pipe(map(transactions => {
      const income = transactions.filter(tx => tx.type === 'income').reduce((sum, tx) => sum + tx.amount, 0);
      const expenses = transactions.filter(tx => tx.type === 'expense').reduce((sum, tx) => sum + tx.amount, 0);

      const now = new Date();
      const monthKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
      const monthTransactions = transactions.filter(tx => (tx.transactionDate || '').slice(0, 7) === monthKey);
      const monthIncome = monthTransactions.filter(tx => tx.type === 'income').reduce((sum, tx) => sum + tx.amount, 0);
      const monthExpenses = monthTransactions.filter(tx => tx.type === 'expense').reduce((sum, tx) => sum + tx.amount, 0);

      const categoryMap = new Map<string, { amount: number; count: number }>();
      for (const tx of monthTransactions) {
        if (tx.type !== 'expense') continue;
        const name = tx.categoryName?.trim() || 'Uncategorized';
        const entry = categoryMap.get(name) ?? { amount: 0, count: 0 };
        entry.amount += tx.amount;
        entry.count += 1;
        categoryMap.set(name, entry);
      }
      const topCategories: DashboardCategory[] = [...categoryMap.entries()]
        .map(([name, value]) => ({
          name,
          amount: value.amount,
          count: value.count,
          percentage: monthExpenses > 0 ? Math.round((value.amount * 100) / monthExpenses) : 0,
        }))
        .sort((a, b) => b.amount - a.amount)
        .slice(0, 5);

      return {
        recent: transactions.slice(0, 5),
        income,
        expenses,
        balance: income - expenses,
        transactionCount: transactions.length,
        monthIncome,
        monthExpenses,
        monthLabel: now.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }),
        topCategories,
      };
    }));
  }

  getRecentTransactions(): Observable<Transaction[]> {
    return this.transactionsService
      .getTransactions()
      .pipe(
        map((transactions) =>
          transactions.slice(0, 5)
        )
      );
  }

  getTotalIncome(): Observable<number> {
    return this.transactionsService
      .getTransactions()
      .pipe(
        map((transactions) =>
          transactions
            .filter(
              (transaction) =>
                transaction.type === 'income'
            )
            .reduce(
              (total, transaction) =>
                total + transaction.amount,
              0
            )
        )
      );
  }

  getTotalExpenses(): Observable<number> {
    return this.transactionsService
      .getTransactions()
      .pipe(
        map((transactions) =>
          transactions
            .filter(
              (transaction) =>
                transaction.type === 'expense'
            )
            .reduce(
              (total, transaction) =>
                total + transaction.amount,
              0
            )
        )
      );
  }

  getBalance(): Observable<number> {
    return this.transactionsService
      .getTransactions()
      .pipe(
        map((transactions) => {
          const income = transactions
            .filter(
              (transaction) =>
                transaction.type === 'income'
            )
            .reduce(
              (total, transaction) =>
                total + transaction.amount,
              0
            );

          const expenses = transactions
            .filter(
              (transaction) =>
                transaction.type === 'expense'
            )
            .reduce(
              (total, transaction) =>
                total + transaction.amount,
              0
            );

          return income - expenses;
        })
      );
  }
}

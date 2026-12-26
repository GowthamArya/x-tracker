import { Injectable, signal } from '@angular/core';

export const CURRENCY_OPTIONS = [
  { symbol: '₹', code: 'INR' },
  { symbol: '$', code: 'USD' },
  { symbol: '€', code: 'EUR' },
  { symbol: '£', code: 'GBP' }
] as const;

export const DEFAULT_CURRENCY = '₹';

/**
 * Holds the currency symbol that the user picks in Settings.
 * Every money value in the app reads the symbol from here.
 */
@Injectable({ providedIn: 'root' })
export class CurrencyService {
  private readonly storageKey = 'xtracker-currency';
  private readonly current = signal(this.read());

  readonly symbol = this.current.asReadonly();

  setSymbol(symbol: string): void {
    const next = symbol || DEFAULT_CURRENCY;
    this.current.set(next);

    try {
      localStorage.setItem(this.storageKey, next);
    } catch {
      // Restricted storage must not block the choice for this session.
    }
  }

  private read(): string {
    try {
      return localStorage.getItem(this.storageKey) || DEFAULT_CURRENCY;
    } catch {
      return DEFAULT_CURRENCY;
    }
  }
}

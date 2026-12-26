import { inject, Pipe, PipeTransform } from '@angular/core';

import { CurrencyService } from '../services/currency.service';

/**
 * Prints an amount with the currency the user chose in Settings.
 *
 *   {{ 1200 | money:'1.0-0' }}  ->  ₹1,200
 *   {{ null | money }}          ->  ₹   (symbol only)
 *
 * The pipe is impure because the symbol can change while a page stays open.
 */
@Pipe({ name: 'money', pure: false })
export class MoneyPipe implements PipeTransform {
  private readonly currency = inject(CurrencyService);
  private readonly formats = new Map<string, Intl.NumberFormat>();

  transform(value: number | string | null | undefined, digits = '1.0-2'): string {
    const symbol = this.currency.symbol();
    if (value === null || value === undefined || value === '') return symbol;

    const amount = typeof value === 'number' ? value : Number(value);
    if (!Number.isFinite(amount)) return symbol;

    return symbol + this.formatter(digits).format(amount);
  }

  private formatter(digits: string): Intl.NumberFormat {
    const cached = this.formats.get(digits);
    if (cached) return cached;

    const [minPart, maxPart] = digits.split('-');
    const minimumFractionDigits = fractionDigits(minPart, 0);
    const maximumFractionDigits = maxPart ? fractionDigits(maxPart, minimumFractionDigits) : minimumFractionDigits;

    const format = new Intl.NumberFormat('en-US', {
      minimumFractionDigits,
      maximumFractionDigits: Math.max(maximumFractionDigits, minimumFractionDigits)
    });

    this.formats.set(digits, format);
    return format;
  }
}

/** Turns a number-pipe part such as "1.0" or "2" into a fraction count. */
function fractionDigits(part: string, fallback: number): number {
  const dot = part.indexOf('.');
  if (dot === -1) return fallback;
  const value = Number(part.slice(dot + 1));
  return Number.isFinite(value) ? value : fallback;
}

import { Injectable } from '@angular/core';
import { HttpClient, HttpContext } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { SKIP_LOADING } from '../interceptors/api-interceptor';

export interface GoldPrice {
  updatedAt: string;
  price18K: number;
  price22K: number;
  price24K: number;
  priceSilverPerGram: number;
  rateSource: string;
  isBenchmarkReference: boolean;
  isSpotReference: boolean;
  silverIsSpotReference: boolean;
  historyIsSpotReference: boolean;
  history: GoldRatePoint[];
}

export interface GoldRatePoint { date: string; price24K: number; priceSilverPerKg?: number; }

@Injectable({ providedIn: 'root' })
export class GoldPriceService {
  constructor(private readonly http: HttpClient) {}

  getSpotPrice(): Observable<GoldPrice> {
    // Rates load in the background. They must not block the app start.
    return this.http.get<GoldPrice>(`${environment.apiUrl}/gold-rates/hyderabad`, {
      context: new HttpContext().set(SKIP_LOADING, true)
    });
  }
}

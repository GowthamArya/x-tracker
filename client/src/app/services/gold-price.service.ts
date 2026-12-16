import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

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
    return this.http.get<GoldPrice>(`${environment.apiUrl}/gold-rates/hyderabad`);
  }
}

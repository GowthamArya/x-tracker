import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export type ShortcutRuleField = 'title' | 'body';
export type ShortcutRuleOperator = 'contains' | 'not contains' | 'regex';

export interface ShortcutMatchRule {
  field: ShortcutRuleField;
  operator: ShortcutRuleOperator;
  value: string;
}

export interface ShortcutRules {
  sources: string[];
  rules: ShortcutMatchRule[];
}

export interface ShortcutTokenStatus {
  valid: boolean;
  expiresAt: string | null;
}

export interface ShortcutTokenCreated {
  token: string;
  expiresAt: string;
}

export interface ShortcutNotificationPreferences {
  emailEnabled: boolean;
}

export interface ShortcutIngestRequest {
  source: string;
  title: string;
  body?: string;
  amount?: number;
  timestamp?: string;
}

export interface ShortcutIngestResult {
  accepted: boolean;
  duplicate: boolean;
  reason?: string | null;
  id?: number | null;
  message?: string | null;
}

@Injectable({ providedIn: 'root' })
export class ShortcutService {
  private readonly baseUrl = `${environment.apiUrl}/shortcut`;
  readonly ingestEndpoint = `${this.baseUrl}/ingest`;

  constructor(private readonly http: HttpClient) {}

  getRules(): Observable<ShortcutRules> {
    return this.http.get<ShortcutRules>(`${this.baseUrl}/rules`);
  }

  saveRules(rules: ShortcutRules): Observable<ShortcutRules> {
    return this.http.put<ShortcutRules>(`${this.baseUrl}/rules`, rules);
  }

  getTokenStatus(): Observable<ShortcutTokenStatus> {
    return this.http.get<ShortcutTokenStatus>(`${this.baseUrl}/token/status`);
  }

  refreshToken(): Observable<ShortcutTokenCreated> {
    return this.http.post<ShortcutTokenCreated>(`${this.baseUrl}/token/refresh`, {});
  }

  refreshAndroidToken(): Observable<ShortcutTokenCreated> {
    return this.http.post<ShortcutTokenCreated>(`${this.baseUrl}/android/token/refresh`, {});
  }

  revokeAndroidToken(): Observable<void> {
    return this.http.post<void>(`${this.baseUrl}/android/token/revoke`, {});
  }

  getNotificationPreferences(): Observable<ShortcutNotificationPreferences> {
    return this.http.get<ShortcutNotificationPreferences>(`${this.baseUrl}/notifications`);
  }

  saveNotificationPreferences(preferences: ShortcutNotificationPreferences): Observable<ShortcutNotificationPreferences> {
    return this.http.put<ShortcutNotificationPreferences>(`${this.baseUrl}/notifications`, preferences);
  }

  ingest(request: ShortcutIngestRequest): Observable<ShortcutIngestResult> {
    return this.http.post<ShortcutIngestResult>(`${this.baseUrl}/ingest`, request);
  }
}

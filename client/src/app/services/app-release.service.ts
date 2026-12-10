import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';

export interface AppRelease {
  versionName: string;
  versionCode: number;
  releaseNotes: string;
  apkDownloadUrl: string;
  apkSizeBytes: number;
  sha256Checksum: string;
  minimumSupportedVersionCode: number;
  isMandatory: boolean;
  publishedAt: string;
}

export interface AppReleaseCheck {
  updateAvailable: boolean;
  isMandatory: boolean;
  currentVersionCode: number;
  latest: AppRelease;
}

@Injectable({ providedIn: 'root' })
export class AppReleaseService {
  private readonly baseUrl = `${environment.apiUrl}/app/releases`;

  constructor(private readonly http: HttpClient) {}

  getLatest(): Observable<AppRelease> {
    return this.http.get<AppRelease>(`${this.baseUrl}/latest`);
  }

  check(versionCode: number): Observable<AppReleaseCheck> {
    return this.http.get<AppReleaseCheck>(
      `${this.baseUrl}/check`,
      { params: { versionCode } }
    );
  }
}

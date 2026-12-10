import { Injectable } from '@angular/core';
import { App } from '@capacitor/app';
import { registerPlugin } from '@capacitor/core';
import { firstValueFrom } from 'rxjs';
import { AppRelease, AppReleaseCheck, AppReleaseService } from './app-release.service';
import { PlatformService } from './platform.service';

interface AppUpdatePlugin {
  downloadAndInstall(options: {
    url: string;
    checksum: string;
    fileName: string;
  }): Promise<{ installed: boolean }>;
}

const AppUpdate = registerPlugin<AppUpdatePlugin>('AppUpdate');

@Injectable({ providedIn: 'root' })
export class AppUpdateService {
  private release: AppRelease | null = null;

  constructor(
    private readonly platform: PlatformService,
    private readonly releaseService: AppReleaseService
  ) {}

  async load(): Promise<AppReleaseCheck | AppRelease | null> {
    if (this.platform.isAndroidApp) {
      const info = await App.getInfo();
      const result = await firstValueFrom(
        this.releaseService.check(Number(info.build))
      );
      this.release = result.latest;
      return result;
    }

    if (this.platform.showAndroidInstall) {
      this.release = await firstValueFrom(this.releaseService.getLatest());
      return this.release;
    }

    return null;
  }

  async installUpdate(release: AppRelease): Promise<void> {
    if (!this.platform.isAndroidApp) {
      window.location.assign(release.apkDownloadUrl);
      return;
    }

    await AppUpdate.downloadAndInstall({
      url: release.apkDownloadUrl,
      checksum: release.sha256Checksum,
      fileName: `x-tracker-${release.versionName}.apk`
    });
  }

  get currentRelease(): AppRelease | null {
    return this.release;
  }
}

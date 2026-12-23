import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';

export type AppPlatform =
  | 'android-browser'
  | 'android-pwa'
  | 'android-app'
  | 'ios-browser'
  | 'ios-pwa'
  | 'desktop';

@Injectable({ providedIn: 'root' })
export class PlatformService {
  readonly isNativeApp = Capacitor.isNativePlatform();
  readonly isAndroidApp = this.isNativeApp && Capacitor.getPlatform() === 'android';
  readonly isIosApp = this.isNativeApp && Capacitor.getPlatform() === 'ios';
  readonly isInstalledPwa = this.detectInstalledPwa();
  readonly isAndroidBrowser =
    !this.isNativeApp &&
    /Android/i.test(navigator.userAgent) &&
    !this.isInstalledPwa;
  readonly isAndroidPwa =
    !this.isNativeApp &&
    /Android/i.test(navigator.userAgent) &&
    this.isInstalledPwa;
  readonly isIosBrowser = !this.isNativeApp && this.detectIos();
  readonly isIosInstalledPwa = this.isIosBrowser && this.isInstalledPwa;
  readonly isIos = this.isIosBrowser || this.isIosApp;
  readonly isAndroid = this.isAndroidApp || this.isAndroidBrowser || this.isAndroidPwa;
  readonly isDesktop = !this.isAndroidApp &&
    !this.isAndroidBrowser &&
    !this.isIos &&
    !this.isNativeApp;
  readonly platform: AppPlatform = this.resolvePlatform();

  get showAndroidInstall(): boolean {
    return this.platform === 'android-browser';
  }

  private detectIos(): boolean {
    return /iPad|iPhone|iPod/i.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  private detectInstalledPwa(): boolean {
    return window.matchMedia('(display-mode: standalone)').matches ||
      ('standalone' in navigator && Boolean((navigator as Navigator & { standalone?: boolean }).standalone));
  }

  private resolvePlatform(): AppPlatform {
    if (this.isAndroidApp) return 'android-app';
    if (this.isAndroidBrowser) return 'android-browser';
    if (this.isAndroidPwa) return 'android-pwa';
    if (this.isIosInstalledPwa) return 'ios-pwa';
    if (this.isIosBrowser) return 'ios-browser';
    return 'desktop';
  }
}

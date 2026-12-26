import { Injectable } from '@angular/core';
import { Capacitor } from '@capacitor/core';
import { Haptics, ImpactStyle, NotificationType } from '@capacitor/haptics';

/**
 * Short vibration feedback for actions that change data.
 * It does nothing in a browser, so the web build stays quiet.
 */
@Injectable({ providedIn: 'root' })
export class HapticsService {
  tap(): void {
    this.impact(ImpactStyle.Light);
  }

  success(): void {
    this.notify(NotificationType.Success);
  }

  error(): void {
    this.notify(NotificationType.Error);
  }

  private get enabled(): boolean {
    return Capacitor.isNativePlatform();
  }

  private impact(style: ImpactStyle): void {
    if (!this.enabled) return;
    void Haptics.impact({ style }).catch(() => undefined);
  }

  private notify(type: NotificationType): void {
    if (!this.enabled) return;
    void Haptics.notification({ type }).catch(() => undefined);
  }
}

import { ApplicationRef, Component } from '@angular/core';
import { AsyncPipe } from '@angular/common';
import { NavigationCancel, NavigationEnd, NavigationError, NavigationStart, Router } from '@angular/router';
import { IonApp, IonRouterOutlet, IonSpinner } from '@ionic/angular/standalone';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import { addIcons } from 'ionicons';
import { refreshOutline } from 'ionicons/icons';
import { filter, firstValueFrom, take, timeout } from 'rxjs';
import { LoadingService } from './services/loading.service';
import { PlatformService } from './services/platform.service';
import { AndroidSmsService } from './services/android-sms.service';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  styleUrls: ['./app.component.scss'],
  imports: [AsyncPipe, IonApp, IonRouterOutlet, IonSpinner],
})
export class AppComponent {
  readonly loading$ = this.loading.loading$;
  navigating = false;

  constructor(
    private readonly loading: LoadingService,
    private readonly platform: PlatformService,
    private readonly router: Router,
    private readonly appRef: ApplicationRef,
    private readonly androidSms: AndroidSmsService
  ) {
    addIcons({ refreshOutline });
    this.router.events.subscribe(event => {
      if (event instanceof NavigationStart) {
        this.navigating = true;
      } else if (
        event instanceof NavigationEnd ||
        event instanceof NavigationCancel ||
        event instanceof NavigationError
      ) {
        this.navigating = false;
      }
    });
    this.loading.start();
    void this.releaseInitialLoading();
    if (this.platform.isAndroidApp) {
      window.addEventListener('xtracker-sms-shared', () => void this.consumeSharedSms());
      window.addEventListener('xtracker-edit-transaction', () => void this.openTrackedTransaction());
    }
    void this.initializeNative();
  }

  reload(): void {
    window.location.reload();
  }

  private async releaseInitialLoading(): Promise<void> {
    // Stop the boot overlay as soon as the first route is ready. Do not wait for
    // page data requests, so pages can show their own loading states.
    await firstValueFrom(
      this.router.events.pipe(
        filter(event => event instanceof NavigationEnd || event instanceof NavigationCancel || event instanceof NavigationError),
        take(1),
        timeout(4000)
      )
    ).catch(() => undefined);
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
    this.loading.stop();
  }

  private async initializeNative(): Promise<void> {
    if (!this.platform.isNativeApp) return;

    try {
      await StatusBar.setOverlaysWebView({ overlay: false });
      await StatusBar.setBackgroundColor({ color: '#9f5b61' });
      await StatusBar.setStyle({ style: Style.Light });

      await App.addListener('appUrlOpen', ({ url }) => {
        this.handleOAuthCallback(url);
      });

      const launchUrl = await App.getLaunchUrl();
      if (launchUrl?.url) {
        this.handleOAuthCallback(launchUrl.url);
      }
      if (this.platform.isAndroidApp) void this.openTrackedTransaction();
    } catch (error) {
      console.error('Failed to initialize native app integration', error);
    } finally {
      await firstValueFrom(
        this.appRef.isStable.pipe(filter(Boolean), take(1), timeout(4000))
      ).catch(() => undefined);
      await SplashScreen.hide();
      if (this.platform.isAndroidApp) void this.consumeSharedSms();
    }
  }

  private async consumeSharedSms(): Promise<void> {
    const message = await this.androidSms.consumeSharedMessage();
    if (!message) return;
    sessionStorage.setItem('xtracker_pending_sms', message);
    localStorage.setItem('xtracker_post_login_path', '/sms-import');
    await this.router.navigateByUrl('/sms-import');
  }

  private handleOAuthCallback(url: string): void {
    try {
      const callback = new URL(url);
      if (
        callback.protocol === 'com.gowthamarya.xtracker:' &&
        callback.hostname === 'oauth' &&
        callback.pathname === '/callback'
      ) {
        void Browser.close();
        void this.router.navigate(['/auth/callback'], {
          queryParams: { code: callback.searchParams.get('code') },
        });
        return;
      }
      if (callback.protocol === 'https:' && callback.hostname === 'x-tracker.runasp.net' &&
          callback.pathname.startsWith('/tabs/transactions/')) {
        void this.router.navigateByUrl(`${callback.pathname}${callback.search}${callback.hash}`);
      }
    } catch (error) {
      console.error('Unable to process OAuth callback URL', error);
    }
  }

  private async openTrackedTransaction(): Promise<void> {
    try {
      const { transactionId } = await this.androidSms.consumePendingTransactionEdit();
      if (transactionId) {
        await this.router.navigate(['/tabs/add-transaction'], { queryParams: { edit: transactionId } });
      }
    } catch (error) {
      console.error('Unable to open the tracked transaction for review', error);
    }
  }
}

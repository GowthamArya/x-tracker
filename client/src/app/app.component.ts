import { Component } from '@angular/core';
import { AsyncPipe } from '@angular/common';
import { Router } from '@angular/router';
import { IonApp, IonRouterOutlet, IonSpinner } from '@ionic/angular/standalone';
import { App } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import { SplashScreen } from '@capacitor/splash-screen';
import { StatusBar, Style } from '@capacitor/status-bar';
import { addIcons } from 'ionicons';
import { refreshOutline } from 'ionicons/icons';
import { LoadingService } from './services/loading.service';
import { PlatformService } from './services/platform.service';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  imports: [AsyncPipe, IonApp, IonRouterOutlet, IonSpinner],
})
export class AppComponent {
  readonly loading$ = this.loading.loading$;

  constructor(
    private readonly loading: LoadingService,
    private readonly platform: PlatformService,
    private readonly router: Router
  ) {
    addIcons({ refreshOutline });
    void this.initializeNative();
  }

  reload(): void {
    window.location.reload();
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
    } catch (error) {
      console.error('Failed to initialize native app integration', error);
    } finally {
      await SplashScreen.hide();
    }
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
      }
    } catch (error) {
      console.error('Unable to process OAuth callback URL', error);
    }
  }
}

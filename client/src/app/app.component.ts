import { Component } from '@angular/core';
import { AsyncPipe } from '@angular/common';
import { Router } from '@angular/router';
import { IonApp, IonRouterOutlet, IonSpinner } from '@ionic/angular/standalone';
import { App } from '@capacitor/app';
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
        if (url.startsWith('com.gowthamarya.xtracker://oauth/callback')) {
          void this.router.navigate(['/tabs/dashboard']);
        }
      });

      const launchUrl = await App.getLaunchUrl();
      if (launchUrl?.url.startsWith('com.gowthamarya.xtracker://oauth/callback')) {
        await this.router.navigate(['/tabs/dashboard']);
      }
    } catch (error) {
      console.error('Failed to initialize native app integration', error);
    } finally {
      await SplashScreen.hide();
    }
  }
}

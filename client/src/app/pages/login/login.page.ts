import { Component } from '@angular/core';
import { IonButton, IonContent, IonIcon, IonTabButton, IonLabel, IonText, IonCard, IonCardContent } from '@ionic/angular/standalone';
import { RouterLink } from '@angular/router';
import { Browser } from '@capacitor/browser';
import { addIcons } from 'ionicons';

import {
  logoGoogle,
  walletOutline,
  shieldCheckmarkOutline,
  checkmarkCircleOutline,
  lockClosedOutline,
  flashOutline
} from 'ionicons/icons';
import { environment } from '../../../environments/environment';
import { PlatformService } from '../../services/platform.service';
@Component({
  selector: 'app-login',
  templateUrl: './login.page.html',
  styleUrls: ['./login.page.scss'],
  imports: [
    IonButton,
    IonContent,
    IonIcon,
    IonText,
    IonCard,
    IonCardContent,
    RouterLink
],
})
export class LoginPage {
  loginError = '';

  constructor(private readonly platform: PlatformService) {
    addIcons({
      'logo-google': logoGoogle,
      'wallet-outline': walletOutline,
      'shield-checkmark-outline': shieldCheckmarkOutline,
      'checkmark-circle-outline': checkmarkCircleOutline,
      'lock-closed-outline': lockClosedOutline,
      'flash-outline': flashOutline
    });
  }

  async loginWithGoogle(): Promise<void> {
    this.loginError = '';
    const params = new URLSearchParams(window.location.search);
    const requestedReturnUrl = params.get('returnUrl');
    let returnUrl = this.platform.isNativeApp
      ? environment.oauthCallbackUrl
      : `${window.location.origin}/tabs/dashboard`;

    if (requestedReturnUrl) {
      try {
        const target = new URL(requestedReturnUrl, window.location.origin);

        // Only resume navigation within this installed/web app. This prevents a
        // stale or hostile query parameter from redirecting a signed-in user away.
        if (target.origin === window.location.origin) {
          if (this.platform.isNativeApp) {
            localStorage.setItem('xtracker_post_login_path', `${target.pathname}${target.search}${target.hash}`);
          } else {
            returnUrl = target.toString();
          }
        }
      } catch {
        // A malformed return URL should never prevent sign-in.
      }
    }

    localStorage.setItem('xtracker_return_url', returnUrl);
    const url = `${environment.apiUrl}/auth/google?returnUrl=${encodeURIComponent(returnUrl)}`;

    if (this.platform.isNativeApp) {
      try {
        await Browser.open({ url });
      } catch (error) {
        console.warn('Unable to open the native sign-in browser.', error);
        this.loginError = 'Could not open sign-in. Update Chrome or your browser app, then try again.';
      }
      return;
    }

    window.location.assign(url);
  }
}

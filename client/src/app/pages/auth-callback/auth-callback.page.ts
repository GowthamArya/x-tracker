import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { IonButton, IonContent, IonSpinner } from '@ionic/angular/standalone';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-auth-callback',
  templateUrl: './auth-callback.page.html',
  styleUrls: ['./auth-callback.page.scss'],
  imports: [
    IonContent,
    IonSpinner,
    IonButton,
    RouterLink,
  ],
})
export class AuthCallbackPage implements OnInit {
  errorMessage = '';

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly auth: AuthService
  ) {}

  ngOnInit(): void {
    const code = this.route.snapshot.queryParamMap.get('code');
    const providerError = this.route.snapshot.queryParamMap.get('error');

    if (!code) {
      console.warn('Native OAuth callback did not include an authorization code.', {
        providerError,
        queryKeys: [...this.route.snapshot.queryParamMap.keys],
      });
      this.errorMessage = providerError
        ? 'Google sign-in was not completed. Please try again.'
        : 'The sign-in server returned to the app without an authorization code. The server update may be missing; please try again after it is deployed.';
      return;
    }

    this.auth.exchangeNativeCode(code).subscribe({
      next: ({ token }) => {
        localStorage.setItem('xtracker_token', token);
        localStorage.removeItem('xtracker_return_url');
        const returnPath = localStorage.getItem('xtracker_post_login_path');
        localStorage.removeItem('xtracker_post_login_path');
        void this.router.navigateByUrl(returnPath?.startsWith('/') && !returnPath.startsWith('//')
          ? returnPath
          : '/tabs/dashboard');
      },
      error: (error) => {
        console.warn('Native sign-in code exchange failed.', {
          status: error?.status,
          url: error?.url,
        });
        localStorage.removeItem('xtracker_return_url');
        this.errorMessage = 'X-Tracker could not finish signing you in. Please try again.' + (error?.message ? `Error - ${error.message}` : '');
      },
    });
  }
}

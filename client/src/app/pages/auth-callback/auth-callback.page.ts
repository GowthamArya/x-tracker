import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { IonContent, IonSpinner } from '@ionic/angular/standalone';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-auth-callback',
  templateUrl: './auth-callback.page.html',
  styleUrls: ['./auth-callback.page.scss'],
  imports: [
    IonContent,
    IonSpinner,
  ],
})
export class AuthCallbackPage implements OnInit {

  constructor(
    private readonly router: Router,
    private readonly auth: AuthService
  ) {}

  ngOnInit(): void {
    const code = new URLSearchParams(window.location.search).get('code');

    if (!code) {
      void this.router.navigate(['/login']);
      return;
    }

    this.auth.exchangeNativeCode(code).subscribe({
      next: ({ token }) => {
        localStorage.setItem('xtracker_token', token);
        localStorage.removeItem('xtracker_return_url');
        void this.router.navigate(['/tabs/dashboard']);
      },
      error: () => {
        localStorage.removeItem('xtracker_return_url');
        void this.router.navigate(['/login']);
      },
    });
  }
}

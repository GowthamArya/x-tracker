import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { TripInvitesService } from '../../services/trip-invites.service';
import { AuthService } from '../../services/auth.service';
import { CommonModule } from '@angular/common';
import { IonBackButton, IonButtons, IonContent, IonButton, IonHeader, IonIcon, IonLabel, IonSpinner, IonTitle, IonToolbar, IonList, IonItem } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { airplaneOutline, arrowForwardOutline, peopleOutline, shieldCheckmarkOutline } from 'ionicons/icons';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-join-trip',
  templateUrl: './join-trip.page.html',
  styleUrls: ['./join-trip.page.scss'],
  imports: [CommonModule, FormsModule, IonContent, IonButton, IonSpinner, IonHeader, IonToolbar, IonTitle, IonButtons, IonBackButton, IonIcon]
})
export class JoinTripPage implements OnInit {
  token = '';
  invite: any = null;
  loading = true;
  error = '';
  isLoggedIn = false;
  joining = false;
  selectedGuestMemberId: number | null = null;
  userEmail = '';
  matchingGuestId: number | null = null;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly invites: TripInvitesService,
    private readonly auth: AuthService
  ) {
    addIcons({ airplaneOutline, arrowForwardOutline, peopleOutline, shieldCheckmarkOutline });
  }

  ngOnInit(): void {
    this.token = this.route.snapshot.paramMap.get('token') ?? '';
    if (!this.token) {
      this.error = 'Invalid invite token.';
      this.loading = false;
      return;
    }

    this.invites.getInvite(this.token).subscribe({
      next: (i) => {
        this.invite = i;
        if (i.isCurrentUserMember) {
          void this.router.navigate(['/tabs/trips', i.tripId]);
          return;
        }
        this.checkAuth();
      },
      error: (err) => {
        this.error = 'Invite not found or expired.';
        this.loading = false;
      }
    });
  }

  private checkAuth(): void {
    this.auth.getCurrentUser({ skipLoader: true }).subscribe({
      next: (user) => {
        this.isLoggedIn = user !== null;
        this.userEmail = (user?.email ?? '').trim().toLowerCase();
        this.matchingGuestId = this.findMatchingGuestId();
        if (this.matchingGuestId !== null) {
          this.selectedGuestMemberId = this.matchingGuestId;
        }
        this.loading = false;
      },
      error: () => {
        this.isLoggedIn = false;
        this.loading = false;
      }
    });
  }

  private findMatchingGuestId(): number | null {
    if (!this.userEmail) return null;
    const options: Array<{ id: number; email?: string | null }> = this.invite?.guestOptions ?? [];
    const match = options.find(g => (g.email ?? '').trim().toLowerCase() === this.userEmail);
    return match ? match.id : null;
  }

  isMatchingGuest(guest: { id: number }): boolean {
    return this.matchingGuestId !== null && guest.id === this.matchingGuestId;
  }

  isGuestDisabled(guest: { id: number }): boolean {
    return this.matchingGuestId !== null && guest.id !== this.matchingGuestId;
  }

  login(): void {
    const returnUrl = window.location.href;
    void this.router.navigate(['/login'], { queryParams: { returnUrl } });
  }

  join(): void {
    this.joining = true;
    this.error = '';
    this.invites.joinInvite(this.token, this.selectedGuestMemberId ?? undefined).subscribe({
      next: () => this.router.navigate([`/tabs/trips/${this.invite.tripId}`]),
      error: (e) => {
        console.error(e);
        this.error = 'Unable to join the trip. Please try again.';
        this.joining = false;
      }
    });
  }
}

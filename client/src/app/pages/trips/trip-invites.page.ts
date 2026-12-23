import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import {
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonModal,
  IonSkeletonText,
  IonSpinner,
  IonTitle,
  IonToolbar,
  ToastController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  addOutline,
  alertCircleOutline,
  airplaneOutline,
  checkmarkCircleOutline,
  closeOutline,
  copyOutline,
  linkOutline,
  qrCodeOutline,
  refreshOutline,
  shareOutline,
  trashOutline
} from 'ionicons/icons';
import { TripInvitesService } from '../../services/trip-invites.service';
import { TripInvite } from '../../models/trip-invite.model';
import { ShareService } from '../../services/share.service';
import { PageRefresherComponent } from '../../components/page-refresher/page-refresher.component';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-trip-invites',
  templateUrl: './trip-invites.page.html',
  styleUrls: ['./trip-invites.page.scss'],
  imports: [
    CommonModule,
    IonContent,
    IonButton,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonBackButton,
    IonIcon,
    IonModal,
    IonSkeletonText,
    IonSpinner,
    PageRefresherComponent
  ]
})
export class TripInvitesPage implements OnInit {
  tripId = 0;
  invite: TripInvite | null = null;
  inviteUrl = '';
  qrUrl = '';
  qrOpen = false;
  loading = true;
  loadError = '';
  creating = false;
  revoking = false;
  copying = false;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly invites: TripInvitesService,
    private readonly toastCtrl: ToastController,
    private readonly shareService: ShareService
  ) {
    addIcons({
      addOutline,
      alertCircleOutline,
      airplaneOutline,
      checkmarkCircleOutline,
      closeOutline,
      copyOutline,
      linkOutline,
      qrCodeOutline,
      refreshOutline,
      shareOutline,
      trashOutline
    });
  }

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!Number.isFinite(id) || id <= 0) {
      void this.router.navigate(['/tabs/trips']);
      return;
    }
    this.tripId = id;
    this.loadInvite();
  }

  loadInvite(): void {
    this.loading = true;
    this.loadError = '';
    this.invites.getInviteForTrip(this.tripId).subscribe({
      next: (invite) => {
        this.setInvite(invite);
        this.loading = false;
      },
      error: (err) => {
        this.loading = false;
        if (err?.status === 404) {
          this.invite = null;
          this.inviteUrl = '';
          this.qrUrl = '';
          return;
        }
        console.error('Failed to load trip invite', err);
        this.loadError = 'Could not load the invite link. Check your connection and try again.';
      }
    });
  }

  create(): void {
    if (this.creating) return;
    this.creating = true;
    this.invites.createInvite(this.tripId).subscribe({
      next: async (invite) => {
        this.creating = false;
        this.setInvite(invite);
        await this.showToast('Invite link is ready.', 'success');
      },
      error: async (err) => {
        console.error(err);
        this.creating = false;
        await this.showToast('Unable to create an invite link.', 'danger');
      }
    });
  }

  private setInvite(invite: TripInvite): void {
    this.invite = invite;
    this.inviteUrl = `${environment.appUrl}/join/trip/${invite.token}`;
    this.qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=320x320&data=${encodeURIComponent(this.inviteUrl)}`;
  }

  get isActive(): boolean {
    if (!this.invite) return false;
    if (!this.invite.isActive) return false;
    if (this.invite.expiresAt && new Date(this.invite.expiresAt).getTime() < Date.now()) return false;
    return true;
  }

  async copy(): Promise<void> {
    if (!this.inviteUrl || this.copying) return;
    this.copying = true;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(this.inviteUrl);
      } else {
        const input = document.createElement('textarea');
        input.value = this.inviteUrl;
        input.style.position = 'fixed';
        input.style.opacity = '0';
        document.body.appendChild(input);
        input.select();
        document.execCommand('copy');
        input.remove();
      }
      await this.showToast('Invite link copied.', 'success');
    } catch (error) {
      console.error(error);
      await this.showToast('Unable to copy the invite link.', 'danger');
    } finally {
      this.copying = false;
    }
  }

  share(): void {
    if (!this.inviteUrl) return;
    this.shareService.shareOrCopy(this.inviteUrl, 'Join my trip on X-Tracker', 'Join my trip on X-Tracker.')
      .then(async result => {
        if (result === 'shared') {
          await this.showToast('Share sheet opened.', 'success');
        }
      })
      .catch(async (error) => {
        if (error?.name === 'AbortError') return;
        await this.copy();
      });
  }

  async revoke(): Promise<void> {
    if (!this.invite || this.revoking) return;
    this.revoking = true;
    this.invites.revokeInvite(this.invite.token).subscribe({
      next: async () => {
        this.revoking = false;
        this.invite = null;
        this.inviteUrl = '';
        this.qrUrl = '';
        await this.showToast('Invite link revoked.', 'success');
      },
      error: async (err) => {
        console.error(err);
        this.revoking = false;
        const message = typeof err?.error === 'string' ? err.error : 'Unable to revoke the invite link.';
        await this.showToast(message, 'danger');
      }
    });
  }

  async showToast(message: string, color?: string): Promise<void> {
    const toast = await this.toastCtrl.create({ message, duration: 1800, color, position: 'bottom' });
    await toast.present();
  }
}

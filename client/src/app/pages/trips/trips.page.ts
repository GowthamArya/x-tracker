import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MoneyPipe } from '../../pipes/money.pipe';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonTitle,
  IonToolbar,
  IonSearchbar,
  IonRefresher,
  IonRefresherContent,
  IonBackButton,
  IonFab,
  IonFabButton,
  IonSkeletonText,
  ToastController,
  AlertController,
  RefresherCustomEvent
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { environment } from '../../../environments/environment';
import {
  addOutline,
  airplaneOutline,
  alertCircleOutline,
  arrowForwardOutline,
  peopleOutline,
  shareOutline,
  searchOutline,
  calendarOutline,
  receiptOutline,
  trashOutline,
  checkmarkDoneOutline,
  refreshOutline
} from 'ionicons/icons';

import { Trip } from '../../models/trip.model';
import { TripsService } from '../../services/trips.service';
import { TripInvitesService } from '../../services/trip-invites.service';
import { ShareService } from '../../services/share.service';
import { AuthService } from '../../services/auth.service';
import { tripCoverFallback, tripThemeClass } from '../../utils/trip-theme';

@Component({
  selector: 'app-trips',
  templateUrl: './trips.page.html',
  styleUrls: ['./trips.page.scss'],
  imports: [
    CommonModule,
    FormsModule,
    IonContent,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonButton,
    IonIcon,
    IonSearchbar,
    IonRefresher,
    IonRefresherContent,
    IonBackButton,
    IonFab,
    IonFabButton,
    IonSkeletonText,
    MoneyPipe
  ]
})
export class TripsPage implements OnInit {
  trips: Trip[] = [];
  filteredTrips: Trip[] = [];
  searchQuery = '';
  statusFilter: 'all' | 'active' | 'completed' = 'active';
  loading = true;
  loadError = '';
  deletingId: number | null = null;
  updatingStatusId: number | null = null;
  currentUserId: number | null = null;

  constructor(
    private readonly tripsService: TripsService,
    private readonly invitesService: TripInvitesService,
    private readonly router: Router,
    private readonly toastCtrl: ToastController,
    private readonly alertCtrl: AlertController,
    private readonly shareService: ShareService,
    private readonly authService: AuthService
  ) {
    addIcons({
      addOutline,
      airplaneOutline,
      alertCircleOutline,
      arrowForwardOutline,
      peopleOutline,
      shareOutline,
      searchOutline,
      calendarOutline,
      receiptOutline,
      trashOutline,
      checkmarkDoneOutline,
      refreshOutline
    });
  }

  ngOnInit(): void {
    this.authService.getCurrentUser({ skipLoader: true }).subscribe(user => {
      const parsed = Number(user?.id);
      this.currentUserId = Number.isFinite(parsed) && parsed > 0 ? parsed : null;
    });
  }

  ionViewWillEnter(): void {
    this.loadTrips();
  }

  loadTrips(event?: RefresherCustomEvent): void {
    this.loading = true;
    this.loadError = '';

    this.tripsService.getTrips({ skipLoader: true }).subscribe({
      next: (trips) => {
        this.trips = trips;
        this.applyFilter();
        this.loading = false;
        event?.target.complete();
      },
      error: (err) => {
        console.error('Failed to load trips', err);
        this.loading = false;
        this.loadError = 'Could not load your trips. Check your connection and try again.';
        event?.target.complete();
      }
    });
  }

  applyFilter(): void {
    const q = this.searchQuery.toLowerCase().trim();
    this.filteredTrips = this.trips.filter(trip => {
      const matchesStatus = this.statusFilter === 'all'
        || (this.statusFilter === 'active' && trip.isActive !== false)
        || (this.statusFilter === 'completed' && trip.isActive === false);
      const matchesSearch = !q
        || trip.name.toLowerCase().includes(q)
        || (trip.description?.toLowerCase().includes(q) ?? false);
      return matchesStatus && matchesSearch;
    });
  }

  createTrip(): void {
    void this.router.navigate(['/tabs/trips/create']);
  }

  openTrip(trip: Trip): void {
    void this.router.navigate(['/tabs/trips', trip.id]);
  }

  async deleteTrip(trip: Trip): Promise<void> {
    const alert = await this.alertCtrl.create({
      header: 'Delete trip?',
      message: `Delete “${trip.name}” and its shared expenses? This cannot be undone.`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Delete',
          role: 'destructive',
          handler: () => {
            this.deletingId = trip.id;
            this.tripsService.deleteTrip(trip.id).subscribe({
              next: () => {
                this.deletingId = null;
                this.trips = this.trips.filter(item => item.id !== trip.id);
                this.applyFilter();
                void this.showToast('Trip deleted.', 'success');
              },
              error: () => {
                this.deletingId = null;
                void this.showToast('Unable to delete this trip.', 'danger');
              }
            });
          }
        }
      ]
    });
    await alert.present();
  }

  async shareTrip(trip: Trip): Promise<void> {
    try {
      this.invitesService.createInvite(trip.id).subscribe({
        next: async (invite) => {
          const joinUrl = `${environment.appUrl}/join/trip/${invite.token}`;
          await this.shareService.shareOrCopy(joinUrl, 'Join my trip on X-Tracker', `Join ${trip.name} on X-Tracker.`);
          void this.showToast(`Invite link for "${trip.name}" copied to clipboard!`, 'success', 2500);
        },
        error: async () => {
          const joinUrl = `${environment.appUrl}/tabs/trips/${trip.id}`;
          await this.shareService.shareOrCopy(joinUrl, 'Join my trip on X-Tracker', `Join ${trip.name} on X-Tracker.`);
          void this.showToast('Trip link copied to clipboard', undefined, 2000);
        }
      });
    } catch {
      void this.showToast('Unable to copy link', 'warning', 1500);
    }
  }

  tripThemeClass(name?: string | null): string {
    return tripThemeClass(name);
  }

  coverImage(trip: Trip): string {
    return trip.coverImageUrl?.trim() || tripCoverFallback(trip.name);
  }

  getAvatarColor(index: number): string {
    const gradients = [
      'linear-gradient(135deg, #9f5b61 0%, #c86b6b 100%)',
      'linear-gradient(135deg, #a94a52 0%, #d97b7b 100%)',
      'linear-gradient(135deg, #8f555c 0%, #c86b6b 100%)',
      'linear-gradient(135deg, #b25a5f 0%, #e08b8b 100%)',
      'linear-gradient(135deg, #a65a67 0%, #cf7b7b 100%)'
    ];
    return gradients[index % gradients.length];
  }

  setStatusFilter(filter: 'all' | 'active' | 'completed'): void {
    this.statusFilter = filter;
    this.applyFilter();
  }

  clearSearch(): void {
    this.searchQuery = '';
    this.applyFilter();
  }

  get hasFilters(): boolean {
    return this.searchQuery.trim().length > 0;
  }

  get activeTripsCount(): number {
    return this.trips.filter(t => t.isActive !== false).length;
  }

  get completedTripsCount(): number {
    return this.trips.filter(t => t.isActive === false).length;
  }

  isTripOwner(trip: Trip): boolean {
    return this.currentUserId !== null && trip.createdByUserId === this.currentUserId;
  }

  async toggleTripStatus(trip: Trip): Promise<void> {
    const nextIsActive = trip.isActive === false;
    if (!nextIsActive) {
      const alert = await this.alertCtrl.create({
        header: 'Mark trip completed?',
        message: `Move “${trip.name}” to Completed? You can view it anytime under Completed trips or reactivate it later.`,
        buttons: [
          { text: 'Cancel', role: 'cancel' },
          {
            text: 'Complete trip',
            role: 'confirm',
            handler: () => this.applyTripStatus(trip, false)
          }
        ]
      });
      await alert.present();
      return;
    }

    this.applyTripStatus(trip, true);
  }

  private applyTripStatus(trip: Trip, isActive: boolean): void {
    this.updatingStatusId = trip.id;
    this.tripsService.updateStatus(trip.id, isActive).subscribe({
      next: updated => {
        this.updatingStatusId = null;
        this.trips = this.trips.map(t => (t.id === updated.id ? updated : t));
        this.applyFilter();
        void this.showToast(isActive ? 'Trip moved back to Active.' : 'Trip marked as completed.', 'success');
      },
      error: error => {
        this.updatingStatusId = null;
        const message = typeof error?.error === 'string' ? error.error : 'Unable to update trip status.';
        void this.showToast(message, 'danger', 2200);
      }
    });
  }

  private async showToast(message: string, color?: string, duration = 1800): Promise<void> {
    const toast = await this.toastCtrl.create({ message, duration, color, position: 'bottom' });
    await toast.present();
  }
}

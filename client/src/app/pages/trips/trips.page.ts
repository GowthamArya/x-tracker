import { CommonModule } from '@angular/common';
import { Component, OnInit } from '@angular/core';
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
  IonBadge,
  IonChip,
  IonRefresher,
  IonRefresherContent,
  ToastController,
  AlertController,
  IonBackButton
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { environment } from '../../../environments/environment';
import {
  addOutline,
  airplaneOutline,
  arrowForwardOutline,
  chevronForwardOutline,
  peopleOutline,
  shareOutline,
  searchOutline,
  walletOutline,
  cashOutline,
  swapHorizontalOutline,
  sparklesOutline,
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
    IonBadge,
    IonChip,
    IonRefresher,
    IonRefresherContent,
    IonBackButton
  ]
})
export class TripsPage implements OnInit {
  trips: Trip[] = [];
  filteredTrips: Trip[] = [];
  searchQuery = '';
  statusFilter: 'all' | 'active' | 'completed' = 'active';
  loading = false;
  totalExpensesCount = 0;
  totalMembersCount = 0;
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
      arrowForwardOutline,
      chevronForwardOutline,
      peopleOutline,
      shareOutline,
      searchOutline,
      walletOutline,
      cashOutline,
      swapHorizontalOutline,
      sparklesOutline,
      calendarOutline,
      receiptOutline,
      trashOutline,
      checkmarkDoneOutline,
      refreshOutline
    });
  }

  ngOnInit(): void {
    this.authService.getCurrentUser().subscribe(user => {
      const parsed = Number(user?.id);
      this.currentUserId = Number.isFinite(parsed) && parsed > 0 ? parsed : null;
    });
    this.loadTrips();
  }

  ionViewWillEnter(): void {
    this.loadTrips();
  }

  loadTrips(event?: any): void {
    this.loading = true;
    this.tripsService.getTrips().subscribe({
      next: (trips) => {
        this.trips = trips;
        this.applyFilter();
        this.calculateStats();
        this.loading = false;
        if (event) event.target.complete();
      },
      error: (err) => {
        console.error('Failed to load trips', err);
        this.loading = false;
        if (event) event.target.complete();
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

  private calculateStats(): void {
    this.totalExpensesCount = this.trips.reduce((acc, t) => acc + (t.expenseCount || 0), 0);
    this.totalMembersCount = this.trips.reduce((acc, t) => acc + (t.memberCount || 0), 0);
  }

  createTrip(): void {
    this.router.navigate(['/tabs/trips/create']);
  }

  openTrip(trip: Trip): void {
    this.router.navigate(['/tabs/trips', trip.id]);
  }

  async deleteTrip(trip: Trip): Promise<void> {
    const alert = await this.alertCtrl.create({
      header: 'Delete trip?',
      message: `Delete “${trip.name}” and its shared expenses? This cannot be undone.`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        { text: 'Delete', role: 'destructive', handler: () => {
          this.tripsService.deleteTrip(trip.id).subscribe({
            next: () => {
              this.trips = this.trips.filter(item => item.id !== trip.id);
              this.applyFilter();
              this.calculateStats();
            },
            error: async () => {
              const toast = await this.toastCtrl.create({ message: 'Unable to delete this trip.', duration: 1800, color: 'danger' });
              await toast.present();
            }
          });
        }}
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
          const toast = await this.toastCtrl.create({
            message: `Invite link for "${trip.name}" copied to clipboard!`,
            duration: 2500,
            color: 'success',
            position: 'bottom'
          });
          await toast.present();
        },
        error: async () => {
          const joinUrl = `${environment.appUrl}/tabs/trips/${trip.id}`;
          await this.shareService.shareOrCopy(joinUrl, 'Join my trip on X-Tracker', `Join ${trip.name} on X-Tracker.`);
          const toast = await this.toastCtrl.create({
            message: `Trip link copied to clipboard`,
            duration: 2000,
            position: 'bottom'
          });
          await toast.present();
        }
      });
    } catch {
      const toast = await this.toastCtrl.create({
        message: 'Unable to copy link',
        duration: 1500,
        color: 'warning',
        position: 'bottom'
      });
      await toast.present();
    }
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
    this.tripsService.updateStatus(trip.id, isActive).subscribe({
      next: async updated => {
        this.trips = this.trips.map(t => (t.id === updated.id ? updated : t));
        this.applyFilter();
        const toast = await this.toastCtrl.create({
          message: isActive ? 'Trip moved back to Active.' : 'Trip marked as completed.',
          duration: 1800,
          color: 'success'
        });
        await toast.present();
      },
      error: async error => {
        const message = typeof error?.error === 'string' ? error.error : 'Unable to update trip status.';
        const toast = await this.toastCtrl.create({ message, duration: 2200, color: 'danger' });
        await toast.present();
      }
    });
  }
}

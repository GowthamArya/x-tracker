import { Component, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  AlertController,
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonInput,
  IonSkeletonText,
  IonSpinner,
  IonTitle,
  IonToolbar,
  ToastController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  alertCircleOutline,
  arrowForwardOutline,
  checkmarkCircleOutline,
  linkOutline,
  personAddOutline,
  trashOutline
} from 'ionicons/icons';
import { TripMembersService } from '../../services/trip-members.service';
import { TripMember } from '../../models/trip-member.model';
import { AuthService, CurrentUser } from '../../services/auth.service';
import { PageRefresherComponent } from '../../components/page-refresher/page-refresher.component';
import { TitleCaseDirective } from '../../directives/title-case.directive';
import { resolveAvatar } from '../../utils/avatar';

@Component({
  selector: 'app-trip-members',
  templateUrl: './members.page.html',
  styleUrls: ['./members.page.scss'],
  imports: [
    CommonModule,
    FormsModule,
    IonContent,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonBackButton,
    IonButtons,
    IonInput,
    IonButton,
    IonIcon,
    IonSkeletonText,
    IonSpinner,
    PageRefresherComponent,
    TitleCaseDirective
  ]
})
export class MembersPage implements OnInit {
  tripId = 0;
  members: TripMember[] = [];
  currentUser: CurrentUser | null = null;
  guestName = '';
  guestEmail = '';
  userIdToAdd: number | null = null;
  loading = true;
  loadError = '';
  addingGuest = false;
  addingUser = false;
  removingId: number | null = null;
  formError = '';

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly membersService: TripMembersService,
    private readonly toastCtrl: ToastController,
    private readonly alerts: AlertController,
    private readonly auth: AuthService
  ) {
    addIcons({
      alertCircleOutline,
      arrowForwardOutline,
      checkmarkCircleOutline,
      linkOutline,
      personAddOutline,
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
    this.auth.getCurrentUser({ skipLoader: true }).subscribe({
      next: user => this.currentUser = user,
      error: () => this.currentUser = null
    });
    this.load();
  }

  load(): void {
    if (this.members.length === 0) {
      this.loading = true;
    }
    this.loadError = '';
    this.membersService.getMembers(this.tripId, { skipLoader: true }).subscribe({
      next: (members) => {
        this.members = members;
        this.loading = false;
      },
      error: (err) => {
        console.error('Failed to load members', err);
        this.loading = false;
        this.loadError = 'Could not load trip members. Check your connection and try again.';
      }
    });
  }

  addGuest(): void {
    if (this.addingGuest) return;
    this.formError = '';
    const name = this.guestName.trim();
    const email = this.guestEmail.trim();
    if (!name) {
      this.formError = 'Enter the guest name.';
      return;
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      this.formError = 'Enter a valid email address or leave it empty.';
      return;
    }

    this.addingGuest = true;
    this.membersService.addGuestMember(this.tripId, name, email || undefined).subscribe({
      next: () => {
        this.addingGuest = false;
        this.guestName = '';
        this.guestEmail = '';
        void this.showToast(`Added guest "${name}".`, 'success');
        this.load();
      },
      error: (err) => {
        this.addingGuest = false;
        this.formError = typeof err?.error === 'string' ? err.error : 'Unable to add the guest member.';
      }
    });
  }

  addExistingUser(): void {
    if (this.addingUser) return;
    this.formError = '';
    if (this.userIdToAdd === null || !Number.isFinite(Number(this.userIdToAdd)) || Number(this.userIdToAdd) <= 0) {
      this.formError = 'Enter a valid user ID.';
      return;
    }

    this.addingUser = true;
    this.membersService.addMember(this.tripId, Number(this.userIdToAdd)).subscribe({
      next: () => {
        this.addingUser = false;
        this.userIdToAdd = null;
        void this.showToast('Member added.', 'success');
        this.load();
      },
      error: (err) => {
        this.addingUser = false;
        this.formError = typeof err?.error === 'string' ? err.error : 'Unable to add this user.';
      }
    });
  }

  avatarFor(member: TripMember): string {
    return resolveAvatar(member.photoUrl, member.name || member.email || String(member.id));
  }

  canRemove(member: TripMember): boolean {
    return this.isOrganizer && !member.isOwner;
  }

  get isOrganizer(): boolean {
    const uid = Number(this.currentUser?.id);
    return Boolean(uid) && (
      this.members.some(member => member.isOwner && member.userId === uid)
    );
  }

  async confirmRemove(member: TripMember): Promise<void> {
    if (this.removingId !== null) return;
    const alert = await this.alerts.create({
      header: 'Remove member?',
      message: `Remove ${member.name} from this trip? Remove or update their expenses first.`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        { text: 'Remove', role: 'destructive', handler: () => this.removeMember(member) }
      ]
    });
    await alert.present();
  }

  private removeMember(member: TripMember): void {
    this.removingId = member.id;
    this.membersService.removeMember(this.tripId, member.id).subscribe({
      next: () => {
        this.removingId = null;
        this.members = this.members.filter(item => item.id !== member.id);
        void this.showToast(`${member.name} was removed.`, 'success');
      },
      error: (error) => {
        this.removingId = null;
        void this.showToast(
          typeof error?.error === 'string' ? error.error : 'Unable to remove this member.',
          'danger'
        );
      }
    });
  }

  openInvites(): void {
    void this.router.navigate([`/tabs/trips/${this.tripId}/invites`]);
  }

  openTrip(): void {
    void this.router.navigate([`/tabs/trips/${this.tripId}`]);
  }

  private async showToast(message: string, color?: string): Promise<void> {
    const toast = await this.toastCtrl.create({ message, duration: 1800, color, position: 'bottom' });
    await toast.present();
  }
}

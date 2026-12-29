import { Component, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import { forkJoin, Observable } from 'rxjs';
import { IonBackButton, IonButtons, IonButton, IonContent, IonHeader, IonIcon, IonInput, IonLabel, IonSpinner, IonTextarea, IonTitle, IonToolbar } from '@ionic/angular/standalone';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { addIcons } from 'ionicons';
import { airplaneOutline, checkmarkOutline } from 'ionicons/icons';
import { TripsService } from '../../services/trips.service';
import { TripMembersService } from '../../services/trip-members.service';
import { MemberSuggestion } from '../../models/trip-member.model';
import { appUserSuggestions, memberSuggestionKey } from '../../utils/member-suggestions';
import { TitleCaseDirective } from '../../directives/title-case.directive';
import { resolveAvatar } from '../../utils/avatar';

@Component({
  selector: 'app-create-trip',
  templateUrl: './create-trip.page.html',
  styleUrls: ['./create-trip.page.scss'],
  imports: [CommonModule, FormsModule, IonContent, IonButton, IonInput, IonTextarea, IonLabel, IonHeader, IonToolbar, IonTitle, IonButtons, IonBackButton, IonIcon, IonSpinner, TitleCaseDirective]
})
export class CreateTripPage implements OnInit {
  name = '';
  description = '';

  /** App users from my other trips. Each person appears once. */
  suggestions: MemberSuggestion[] = [];
  private readonly selected = new Set<string>();
  loadingSuggestions = true;

  guestName = '';
  guestEmail = '';

  creating = false;
  error = '';

  constructor(
    private readonly tripsService: TripsService,
    private readonly membersService: TripMembersService,
    private readonly router: Router
  ) {
    addIcons({ airplaneOutline, checkmarkOutline });
  }

  ngOnInit(): void {
    this.tripsService.getMemberSuggestions().subscribe({
      next: members => {
        this.suggestions = appUserSuggestions(members ?? []);
        this.loadingSuggestions = false;
      },
      error: error => {
        console.error('Failed to load member suggestions', error);
        this.suggestions = [];
        this.loadingSuggestions = false;
      }
    });
  }

  keyOf(member: MemberSuggestion): string {
    return memberSuggestionKey(member);
  }

  avatarFor(member: MemberSuggestion): string {
    return resolveAvatar(member.photoUrl, member.name || member.email || String(member.userId));
  }

  isSelected(member: MemberSuggestion): boolean {
    return this.selected.has(this.keyOf(member));
  }

  toggle(member: MemberSuggestion): void {
    const key = this.keyOf(member);
    if (this.selected.has(key)) {
      this.selected.delete(key);
    } else {
      this.selected.add(key);
    }
  }

  create(): void {
    const payload = { name: this.name.trim(), description: this.description.trim() };

    if (!payload.name || this.creating) {
      return;
    }

    this.creating = true;
    this.error = '';
    this.tripsService.createTrip(payload).subscribe({
      next: trip => this.addSelectedPeople(trip.id),
      error: error => {
        console.error('Failed to create trip', error);
        this.creating = false;
        this.error = 'Could not create the trip. Check your connection and try again.';
      }
    });
  }

  /** Adds the picked people and the new guest, then opens the trip list. */
  private addSelectedPeople(tripId: number): void {
    const requests: Observable<unknown>[] = [];

    for (const member of this.suggestions) {
      if (!this.isSelected(member)) {
        continue;
      }

      if (member.userId != null) {
        requests.push(this.membersService.addMember(tripId, member.userId));
      }
    }

    const guestName = this.guestName.trim();
    if (guestName) {
      requests.push(this.membersService.addGuestMember(tripId, guestName, this.guestEmail.trim() || undefined));
    }

    if (requests.length === 0) {
      this.goToTrips();
      return;
    }

    forkJoin(requests).subscribe({
      next: () => this.goToTrips(),
      error: error => {
        console.error('Some members were not added', error);
        this.goToTrips();
      }
    });
  }

  private goToTrips(): void {
    this.creating = false;
    void this.router.navigate(['/tabs/trips']);
  }

  cancel(): void {
    void this.router.navigate(['/tabs/trips']);
  }
}

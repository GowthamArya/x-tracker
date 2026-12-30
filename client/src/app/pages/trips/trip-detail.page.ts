import { Component, inject, OnInit } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { MoneyPipe } from '../../pipes/money.pipe';
import { CurrencyService } from '../../services/currency.service';
import { FormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import {
  IonContent,
  IonHeader,
  IonToolbar,
  IonTitle,
  IonButtons,
  IonButton,
  IonIcon,
  IonBadge,
  IonSearchbar,
  IonModal,
  IonInput,
  IonSelect,
  IonSelectOption,
  IonProgressBar,
  IonBackButton,
  IonRefresher,
  IonRefresherContent,
  IonFab,
  IonFabButton,
  IonSkeletonText,
  IonSpinner,
  ToastController,
  AlertController,
  RefresherCustomEvent
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  addOutline,
  shareOutline,
  pencilOutline,
  personAddOutline,
  swapHorizontalOutline,
  cashOutline,
  walletOutline,
  receiptOutline,
  peopleOutline,
  pieChartOutline,
  checkmarkCircleOutline,
  checkmarkDoneOutline,
  arrowForwardOutline,
  trashOutline,
  checkmarkOutline,
  chevronDownOutline,
  chevronUpOutline,
  restaurantOutline,
  carOutline,
  bedOutline,
  ticketOutline,
  bagHandleOutline,
  cartOutline,
  linkOutline,
  closeOutline,
  alertCircleOutline,
  refreshOutline,
  searchOutline,
  imageOutline,
  calendarOutline
} from 'ionicons/icons';

import { TripsService } from '../../services/trips.service';
import { TripExpensesService } from '../../services/trip-expenses.service';
import { TripMembersService } from '../../services/trip-members.service';
import { Trip } from '../../models/trip.model';
import { TripExpense } from '../../models/trip-expense.model';
import { MemberSuggestion, TripMember } from '../../models/trip-member.model';
import { TripMemberBalance, TripDebt } from '../../models/trip-member-balance.model';
import { AuthService, CurrentUser } from '../../services/auth.service';
import { ShareService } from '../../services/share.service';
import { TitleCaseDirective } from '../../directives/title-case.directive';
import { appUserSuggestions, memberSuggestionKey } from '../../utils/member-suggestions';
import { isValidPhotoUrl, resolveAvatar } from '../../utils/avatar';
import { TRIP_COVER_PRESETS, TripCoverPreset, tripCoverFallback, tripThemeClass as tripThemeClassFor } from '../../utils/trip-theme';

export interface CategoryAnalytic {
  name: string;
  icon: string;
  totalAmount: number;
  percentage: number;
}

interface CategoryFilterOption {
  value: string;
  label: string;
}

const CATEGORY_META: Record<number, { name: string; icon: string }> = {
  1: { name: 'Food & Dining', icon: 'restaurant-outline' },
  2: { name: 'Transport', icon: 'car-outline' },
  3: { name: 'Accommodation', icon: 'bed-outline' },
  4: { name: 'Activities', icon: 'ticket-outline' },
  5: { name: 'Shopping', icon: 'bag-handle-outline' },
  6: { name: 'General', icon: 'cart-outline' }
};

@Component({
  selector: 'app-trip-detail',
  templateUrl: './trip-detail.page.html',
  styleUrls: ['./trip-detail.page.scss'],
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
    IonBadge,
    IonSearchbar,
    IonModal,
    IonInput,
    IonSelect,
    IonSelectOption,
    IonProgressBar,
    IonBackButton,
    IonRefresher,
    IonRefresherContent,
    IonFab,
    IonFabButton,
    IonSkeletonText,
    IonSpinner,
    TitleCaseDirective,
    MoneyPipe
  ]
})
export class TripDetailPage implements OnInit {
  private readonly currency = inject(CurrencyService);
  tripId = 0;
  trip: Trip | null = null;
  expenses: TripExpense[] = [];
  filteredExpenses: TripExpense[] = [];
  searchExpenseQuery = '';
  selectedCategoryFilter = 'all';

  members: TripMember[] = [];
  currentUser: CurrentUser | null = null;
  balances: TripMemberBalance[] = [];
  debts: TripDebt[] = [];
  myBalance: TripMemberBalance | null = null;

  activeSegment: 'expenses' | 'balances' | 'members' | 'analytics' = 'expenses';
  totalTripExpense = 0;
  categoryAnalytics: CategoryAnalytic[] = [];

  loading = true;
  loadError = '';
  deletingExpenseId: number | null = null;
  removingMemberId: number | null = null;
  statusUpdating = false;

  /** Balance sheet members whose expense list is open. */
  private readonly expandedBreakdowns = new Set<number>();

  // Modals state
  isSettleUpModalOpen = false;
  settlePayerMemberId: number | null = null;
  settleReceiverMemberId: number | null = null;
  settleAmount: number | null = null;
  settleNotes = '';
  settleError = '';
  savingSettlement = false;

  isAddGuestModalOpen = false;
  guestName = '';
  guestEmail = '';
  guestError = '';
  savingGuest = false;

  /** App users from my other trips, offered when I add people to this trip. */
  isAddPeopleModalOpen = false;
  peopleSuggestions: MemberSuggestion[] = [];
  loadingPeople = false;
  peopleError = '';
  savingPeople = false;
  private readonly pickedPeople = new Set<string>();

  /** Trip cover editor: suggested photo or custom image URL. */
  coverModalOpen = false;
  coverUrlInput = '';
  coverError = '';
  savingCover = false;
  readonly coverPresets: TripCoverPreset[] = TRIP_COVER_PRESETS;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly tripsService: TripsService,
    private readonly expensesService: TripExpensesService,
    private readonly membersService: TripMembersService,
    private readonly toastCtrl: ToastController,
    private readonly alertCtrl: AlertController,
    private readonly authService: AuthService,
    private readonly shareService: ShareService
  ) {
    addIcons({
      addOutline,
      shareOutline,
      pencilOutline,
      personAddOutline,
      swapHorizontalOutline,
      cashOutline,
      walletOutline,
      receiptOutline,
      peopleOutline,
      pieChartOutline,
      checkmarkCircleOutline,
      checkmarkDoneOutline,
      arrowForwardOutline,
      trashOutline,
      checkmarkOutline,
      chevronDownOutline,
      chevronUpOutline,
      restaurantOutline,
      carOutline,
      bedOutline,
      ticketOutline,
      bagHandleOutline,
      cartOutline,
      linkOutline,
      closeOutline,
      alertCircleOutline,
      refreshOutline,
      searchOutline,
      imageOutline,
      calendarOutline
    });
  }

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!Number.isFinite(id) || id <= 0) {
      void this.router.navigate(['/tabs/trips']);
      return;
    }
    this.tripId = id;
    this.authService.getCurrentUser({ skipLoader: true }).subscribe({
      next: user => this.currentUser = user,
      error: () => this.currentUser = null
    });
  }

  ionViewWillEnter(): void {
    if (this.tripId > 0) {
      this.load();
    }
  }

  load(event?: RefresherCustomEvent): void {
    if (!this.trip) {
      this.loading = true;
    }
    this.loadError = '';

    forkJoin({
      trip: this.tripsService.getTrip(this.tripId, { skipLoader: true }),
      expenses: this.expensesService.getExpenses(this.tripId, { skipLoader: true }),
      members: this.membersService.getMembers(this.tripId, { skipLoader: true }),
      balances: this.tripsService.getBalances(this.tripId, { skipLoader: true })
    }).subscribe({
      next: ({ trip, expenses, members, balances }) => {
        this.trip = trip;
        this.expenses = expenses;
        this.members = members;
        this.balances = balances.balances || [];
        this.debts = balances.debts || [];
        this.myBalance = this.balances.find(x => x.isCurrentUser) ?? null;
        this.applyExpenseFilters();
        this.calculateAnalytics();
        this.loading = false;
        event?.target.complete();
      },
      error: (err) => {
        console.error('Failed to load trip', err);
        this.loading = false;
        this.loadError = 'Could not load this trip. Check your connection and try again.';
        event?.target.complete();
      }
    });
  }

  get categoryFilterOptions(): CategoryFilterOption[] {
    const options: CategoryFilterOption[] = [{ value: 'all', label: 'All' }];
    const seen = new Set<number>();
    for (const expense of this.expenses) {
      if (expense.isSettlement) continue;
      if (expense.categoryId != null && !seen.has(expense.categoryId)) {
        seen.add(expense.categoryId);
        options.push({
          value: String(expense.categoryId),
          label: this.categoryName(expense.categoryId)
        });
      }
    }
    if (this.expenses.some(e => e.isSettlement)) {
      options.push({ value: 'settlement', label: 'Settlements' });
    }
    return options;
  }

  get hasExpenseFilters(): boolean {
    return this.searchExpenseQuery.trim().length > 0 || this.selectedCategoryFilter !== 'all';
  }

  get yourShare(): number {
    return this.myBalance?.totalShare ?? 0;
  }

  get realExpenseCount(): number {
    return this.expenses.filter(e => !e.isSettlement).length;
  }

  setCategoryFilter(value: string): void {
    this.selectedCategoryFilter = value;
    this.applyExpenseFilters();
  }

  clearExpenseFilters(): void {
    this.searchExpenseQuery = '';
    this.selectedCategoryFilter = 'all';
    this.applyExpenseFilters();
  }

  applyExpenseFilters(): void {
    let result = [...this.expenses];

    if (this.selectedCategoryFilter !== 'all') {
      if (this.selectedCategoryFilter === 'settlement') {
        result = result.filter(e => e.isSettlement);
      } else {
        result = result.filter(e => e.categoryId === Number(this.selectedCategoryFilter));
      }
    }

    const q = this.searchExpenseQuery.toLowerCase().trim();
    if (q) {
      result = result.filter(e =>
        e.description.toLowerCase().includes(q) ||
        (e.paidByMemberName && e.paidByMemberName.toLowerCase().includes(q)) ||
        (e.notes && e.notes.toLowerCase().includes(q))
      );
    }

    this.filteredExpenses = result;
  }

  private categoryName(categoryId: number | null | undefined): string {
    return categoryId != null ? (CATEGORY_META[categoryId]?.name ?? 'General') : 'General';
  }

  private calculateAnalytics(): void {
    this.totalTripExpense = this.expenses
      .filter(e => !e.isSettlement)
      .reduce((sum, e) => sum + e.amount, 0);

    if (this.totalTripExpense === 0) {
      this.categoryAnalytics = [];
      return;
    }

    const totals = new Map<string, { name: string; icon: string; amount: number }>();
    const ensure = (name: string, icon: string) => {
      if (!totals.has(name)) totals.set(name, { name, icon, amount: 0 });
      return totals.get(name)!;
    };

    for (const expense of this.expenses) {
      if (expense.isSettlement) continue;
      let bucket: { name: string; icon: string; amount: number };
      if (expense.categoryId != null && CATEGORY_META[expense.categoryId]) {
        const meta = CATEGORY_META[expense.categoryId];
        bucket = ensure(meta.name, meta.icon);
      } else {
        const desc = (expense.description || '').toLowerCase();
        if (/(food|dinner|lunch|breakfast|restaurant|tea|coffee|snack)/.test(desc)) {
          bucket = ensure('Food & Dining', 'restaurant-outline');
        } else if (/(cab|taxi|fuel|petrol|flight|train|auto|bus)/.test(desc)) {
          bucket = ensure('Transport', 'car-outline');
        } else if (/(hotel|stay|airbnb|resort|room)/.test(desc)) {
          bucket = ensure('Accommodation', 'bed-outline');
        } else if (/(ticket|movie|park|event)/.test(desc)) {
          bucket = ensure('Activities', 'ticket-outline');
        } else if (/(shop|buy|gift)/.test(desc)) {
          bucket = ensure('Shopping', 'bag-handle-outline');
        } else {
          bucket = ensure('General', 'cart-outline');
        }
      }
      bucket.amount += expense.amount;
    }

    this.categoryAnalytics = [...totals.values()]
      .filter(c => c.amount > 0)
      .map(c => ({
        ...c,
        totalAmount: c.amount,
        percentage: Math.max(1, Math.round((c.amount / this.totalTripExpense) * 100))
      }))
      .sort((a, b) => b.totalAmount - a.totalAmount);
  }

  addExpense(): void {
    if (this.trip?.isActive === false) {
      void this.showToast('This trip is completed. Reactivate it to add expenses.', 'warning');
      return;
    }
    void this.router.navigate([`/tabs/trips/${this.tripId}/expenses/add`]);
  }

  editExpense(expenseId: number): void {
    void this.router.navigate([`/tabs/trips/${this.tripId}/expenses/${expenseId}`]);
  }

  openInvites(): void {
    void this.router.navigate([`/tabs/trips/${this.tripId}/invites`]);
  }

  async deleteExpense(expense: TripExpense): Promise<void> {
    if (this.deletingExpenseId !== null) return;
    const alert = await this.alertCtrl.create({
      header: 'Delete expense?',
      message: `Delete "${expense.description}"? This cannot be undone.`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Delete',
          role: 'destructive',
          handler: () => {
            this.deletingExpenseId = expense.id;
            this.expensesService.deleteExpense(this.tripId, expense.id).subscribe({
              next: () => {
                this.deletingExpenseId = null;
                void this.showToast('Expense deleted.', 'success');
                this.load();
              },
              error: (err) => {
                console.error(err);
                this.deletingExpenseId = null;
                void this.showToast('Unable to delete this expense.', 'danger');
              }
            });
          }
        }
      ]
    });
    await alert.present();
  }

  canRemoveMember(member: TripMember): boolean {
    return this.isOrganizer && !member.isOwner;
  }

  /** Profile photo of a trip member, or an animal avatar when the member has no photo. */
  memberPhoto(memberId: number): string {
    const member = this.members.find(item => item.id === memberId);
    return resolveAvatar(member?.photoUrl, member?.name || String(memberId));
  }

  hasMemberPhoto(memberId: number): boolean {
    return Boolean(this.members.find(item => item.id === memberId)?.photoUrl?.trim());
  }

  avatarFor(member: TripMember): string {
    return resolveAvatar(member.photoUrl, member.name || member.email || String(member.id));
  }

  suggestionAvatarFor(member: MemberSuggestion): string {
    return resolveAvatar(member.photoUrl, member.name || member.email || String(member.userId));
  }

  isBreakdownOpen(memberId: number): boolean {
    return this.expandedBreakdowns.has(memberId);
  }

  toggleBreakdown(memberId: number): void {
    if (this.expandedBreakdowns.has(memberId)) {
      this.expandedBreakdowns.delete(memberId);
    } else {
      this.expandedBreakdowns.add(memberId);
    }
  }

  get isOrganizer(): boolean {
    const uid = Number(this.currentUser?.id);
    return Boolean(uid) && (
      this.trip?.createdByUserId === uid ||
      this.members.some(member => member.isOwner && member.userId === uid)
    );
  }

  async confirmRemoveMember(member: TripMember): Promise<void> {
    if (this.removingMemberId !== null) return;
    const alert = await this.alertCtrl.create({
      header: 'Remove member?',
      message: `Remove ${member.name} from this trip? Remove or update their expenses first.`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Remove',
          role: 'destructive',
          handler: () => this.removeMember(member)
        }
      ]
    });
    await alert.present();
  }

  private removeMember(member: TripMember): void {
    this.removingMemberId = member.id;
    this.membersService.removeMember(this.tripId, member.id).subscribe({
      next: () => {
        this.removingMemberId = null;
        void this.showToast(`${member.name} was removed.`, 'success');
        this.load();
      },
      error: error => {
        this.removingMemberId = null;
        void this.showToast(
          typeof error?.error === 'string' ? error.error : 'Unable to remove this member.',
          'danger'
        );
      }
    });
  }

  // Settle up flow
  openSettleUp(debt?: TripDebt): void {
    this.settleError = '';
    if (debt) {
      this.settlePayerMemberId = debt.fromTripMemberId;
      this.settleReceiverMemberId = debt.toTripMemberId;
      this.settleAmount = debt.amount;
    } else {
      const currentMember = this.members.find(m => m.userId != null && m.userId === Number(this.currentUser?.id));
      this.settlePayerMemberId = currentMember?.id ?? this.members[0]?.id ?? null;
      this.settleReceiverMemberId = this.members.find(m => m.id !== this.settlePayerMemberId)?.id ?? null;
      this.settleAmount = null;
    }
    this.settleNotes = 'Settlement repayment';
    this.isSettleUpModalOpen = true;
  }

  closeSettleUpModal(): void {
    if (this.savingSettlement) return;
    this.isSettleUpModalOpen = false;
    this.settleError = '';
  }

  saveSettlement(): void {
    if (this.savingSettlement) return;
    this.settleError = '';

    if (!this.settlePayerMemberId) {
      this.settleError = 'Select who paid.';
      return;
    }
    if (!this.settleReceiverMemberId) {
      this.settleError = 'Select who received the money.';
      return;
    }
    if (this.settlePayerMemberId === this.settleReceiverMemberId) {
      this.settleError = 'Payer and recipient must be different people.';
      return;
    }
    if (!this.settleAmount || this.settleAmount <= 0) {
      this.settleError = 'Enter an amount greater than 0.';
      return;
    }

    const payer = this.members.find(m => m.id === this.settlePayerMemberId);
    const receiver = this.members.find(m => m.id === this.settleReceiverMemberId);

    const desc = `Settlement: ${payer?.name ?? 'Member'} paid ${receiver?.name ?? 'Member'}`;

    this.savingSettlement = true;
    this.expensesService.addExpense(this.tripId, {
      paidByTripMemberId: this.settlePayerMemberId,
      description: desc,
      amount: this.settleAmount,
      expenseDate: new Date().toISOString().split('T')[0],
      notes: this.settleNotes.trim() || 'Settlement payment',
      isSettlement: true,
      participantTripMemberIds: [this.settleReceiverMemberId],
      participantShares: [
        { tripMemberId: this.settleReceiverMemberId, shareAmount: this.settleAmount }
      ]
    }).subscribe({
      next: () => {
        this.savingSettlement = false;
        this.isSettleUpModalOpen = false;
        void this.showToast('Settlement recorded.', 'success');
        this.load();
      },
      error: (err) => {
        console.error(err);
        this.savingSettlement = false;
        this.settleError = typeof err?.error === 'string'
          ? err.error
          : 'Failed to record the settlement. Try again.';
      }
    });
  }

  // Trip cover
  tripThemeClass(title?: string | null): string {
    return tripThemeClassFor(title);
  }

  get hasCoverImage(): boolean {
    return Boolean(this.trip?.coverImageUrl?.trim());
  }

  get showCustomPreview(): boolean {
    const url = this.coverUrlInput.trim();
    if (!url) return false;
    return !this.coverPresets.some(preset => preset.url === url);
  }

  get heroCoverImage(): string {
    return this.trip?.coverImageUrl?.trim() || tripCoverFallback(this.trip?.name);
  }

  openCoverModal(): void {
    this.coverUrlInput = this.trip?.coverImageUrl?.trim() ?? '';
    this.coverError = '';
    this.coverModalOpen = true;
  }

  closeCoverModal(): void {
    if (this.savingCover) return;
    this.coverModalOpen = false;
    this.coverError = '';
  }

  chooseCoverPreset(url: string): void {
    this.coverUrlInput = url;
    this.coverError = '';
  }

  removeCover(): void {
    this.coverUrlInput = '';
    this.coverError = '';
    this.saveCover();
  }

  saveCover(): void {
    if (this.savingCover) return;
    const url = this.coverUrlInput.trim();
    if (url && (!isValidPhotoUrl(url) || url.length > 500)) {
      this.coverError = 'Pick a suggested cover, or enter an image URL that starts with http:// or https://.';
      return;
    }

    this.savingCover = true;
    this.coverError = '';
    this.tripsService.updateCover(this.tripId, url).subscribe({
      next: updated => {
        this.savingCover = false;
        this.coverModalOpen = false;
        this.trip = { ...(this.trip as Trip), ...updated };
        void this.showToast(url ? 'Trip cover updated.' : 'Trip cover removed.', 'success');
      },
      error: error => {
        this.savingCover = false;
        this.coverError = typeof error?.error === 'string'
          ? error.error
          : 'Unable to update the cover. Check the URL and try again.';
      }
    });
  }

  // Add app users from my other trips
  openAddPeopleModal(): void {
    this.peopleError = '';
    this.pickedPeople.clear();
    this.peopleSuggestions = [];
    this.isAddPeopleModalOpen = true;
    this.loadPeopleSuggestions();
  }

  closeAddPeopleModal(): void {
    if (this.savingPeople) return;
    this.isAddPeopleModalOpen = false;
    this.peopleError = '';
  }

  private loadPeopleSuggestions(): void {
    this.loadingPeople = true;
    this.tripsService.getMemberSuggestions().subscribe({
      next: members => {
        const taken = this.members
          .map(member => member.userId)
          .filter((id): id is number => id != null);
        this.peopleSuggestions = appUserSuggestions(members ?? [], taken);
        this.loadingPeople = false;
      },
      error: error => {
        console.error('Failed to load people from other trips', error);
        this.peopleSuggestions = [];
        this.peopleError = 'Could not load people from your other trips. Try again.';
        this.loadingPeople = false;
      }
    });
  }

  isPersonSelected(member: MemberSuggestion): boolean {
    return this.pickedPeople.has(memberSuggestionKey(member));
  }

  togglePerson(member: MemberSuggestion): void {
    const key = memberSuggestionKey(member);
    if (this.pickedPeople.has(key)) {
      this.pickedPeople.delete(key);
    } else {
      this.pickedPeople.add(key);
    }
  }

  get pickedPeopleCount(): number {
    return this.pickedPeople.size;
  }

  savePickedPeople(): void {
    if (this.savingPeople) return;
    this.peopleError = '';

    const requests = this.peopleSuggestions
      .filter(member => this.isPersonSelected(member) && member.userId != null)
      .map(member => this.membersService.addMember(this.tripId, member.userId!));

    if (requests.length === 0) {
      this.peopleError = 'Pick at least one person.';
      return;
    }

    this.savingPeople = true;
    forkJoin(requests).subscribe({
      next: () => {
        this.savingPeople = false;
        this.isAddPeopleModalOpen = false;
        void this.showToast('Members added.', 'success');
        this.load();
      },
      error: error => {
        console.error('Some members were not added', error);
        this.savingPeople = false;
        this.peopleError = typeof error?.error === 'string'
          ? error.error
          : 'Some people were not added. Reload the trip to see who joined.';
        this.load();
      }
    });
  }

  // Add guest flow
  openAddGuestModal(): void {
    this.guestName = '';
    this.guestEmail = '';
    this.guestError = '';
    this.isAddGuestModalOpen = true;
  }

  closeAddGuestModal(): void {
    if (this.savingGuest) return;
    this.isAddGuestModalOpen = false;
    this.guestError = '';
  }

  saveGuestMember(): void {
    if (this.savingGuest) return;
    this.guestError = '';

    const name = this.guestName.trim();
    const email = this.guestEmail.trim();
    if (!name) {
      this.guestError = 'Enter the member name.';
      return;
    }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      this.guestError = 'Enter a valid email address or leave it empty.';
      return;
    }

    this.savingGuest = true;
    this.membersService.addGuestMember(this.tripId, name, email || undefined).subscribe({
      next: () => {
        this.savingGuest = false;
        this.isAddGuestModalOpen = false;
        void this.showToast(`Added member "${name}".`, 'success');
        this.load();
      },
      error: (err) => {
        console.error(err);
        this.savingGuest = false;
        this.guestError = typeof err?.error === 'string' ? err.error : 'Failed to add the member. Try again.';
      }
    });
  }

  async shareExpenseSummary(): Promise<void> {
    if (!this.trip) return;
    const money = (amount: number) => `${this.currency.symbol()}${amount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
    const lines = [
      `${this.trip.name} · Expense summary`,
      '',
      ...this.balances.map(balance =>
        `${balance.name}: paid ${money(balance.totalPaid)}, share ${money(balance.totalShare)}, ` +
        (balance.balance > 0.01 ? `gets back ${money(balance.balance)}` : balance.balance < -0.01 ? `owes ${money(-balance.balance)}` : 'settled')),
      '',
      'Suggested settlements:',
      ...(this.debts.length
        ? this.debts.map(debt => `${debt.fromTripMemberName} pays ${debt.toTripMemberName} ${money(debt.amount)}`)
        : ['Everyone is settled.'])
    ];
    try {
      await this.shareService.shareText(`${this.trip.name} expense summary`, lines.join('\n'));
      void this.showToast('Expense summary shared.', 'success');
    } catch {
      void this.showToast('Unable to share the expense summary.', 'warning');
    }
  }

  getMemberName(memberId: number): string {
    const m = this.members.find(x => x.id === memberId);
    return m ? m.name : `Member #${memberId}`;
  }

  getCategoryIcon(categoryId?: number | null, desc?: string): string {
    if (desc && desc.toLowerCase().startsWith('settlement')) return 'swap-horizontal-outline';
    if (categoryId != null && CATEGORY_META[categoryId]) return CATEGORY_META[categoryId].icon;
    const d = (desc ?? '').toLowerCase();
    if (/(food|dinner|lunch|breakfast|tea|coffee|snack)/.test(d)) return 'restaurant-outline';
    if (/(cab|fuel|taxi|travel|flight|train|bus)/.test(d)) return 'car-outline';
    if (/(hotel|stay|room|resort)/.test(d)) return 'bed-outline';
    if (/(ticket|movie|park|event)/.test(d)) return 'ticket-outline';
    if (/(shop|buy|gift)/.test(d)) return 'bag-handle-outline';
    return 'receipt-outline';
  }

  async markTripCompleted(): Promise<void> {
    if (!this.trip || !this.isOrganizer || this.statusUpdating) return;

    const message = this.debts.length > 0
      ? `There are still ${this.debts.length} outstanding ${this.debts.length === 1 ? 'balance' : 'balances'} in "${this.trip.name}". Mark it completed anyway? You can reactivate it anytime.`
      : `All balances in "${this.trip.name}" are settled. Move this trip to Completed? You can still view it anytime.`;

    const alert = await this.alertCtrl.create({
      header: 'Mark trip completed?',
      message,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        { text: 'Complete trip', role: 'confirm', handler: () => this.applyStatus(false) }
      ]
    });
    await alert.present();
  }

  async reactivateTrip(): Promise<void> {
    if (!this.trip || !this.isOrganizer || this.statusUpdating) return;
    this.applyStatus(true);
  }

  private applyStatus(isActive: boolean): void {
    this.statusUpdating = true;
    this.tripsService.updateStatus(this.tripId, isActive).subscribe({
      next: trip => {
        this.statusUpdating = false;
        this.trip = trip;
        void this.showToast(isActive ? 'Trip moved back to Active.' : 'Trip marked as completed.', 'success');
        this.load();
      },
      error: error => {
        this.statusUpdating = false;
        void this.showToast(
          typeof error?.error === 'string' ? error.error : 'Unable to update this trip.',
          'danger'
        );
      }
    });
  }

  private async showToast(message: string, color?: string, duration = 2000): Promise<void> {
    const toast = await this.toastCtrl.create({ message, duration, color, position: 'bottom' });
    await toast.present();
  }
}

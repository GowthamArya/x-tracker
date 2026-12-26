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
  IonLabel,
  IonInput,
  IonSelect,
  IonSelectOption,
  IonSegment,
  IonSegmentButton,
  IonIcon,
  IonCheckbox,
  IonSpinner,
  IonSkeletonText,
  ToastController,
  AlertController,
  IonBackButton
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  saveOutline,
  trashOutline,
  closeOutline,
  calculatorOutline,
  peopleOutline,
  restaurantOutline,
  carOutline,
  bedOutline,
  ticketOutline,
  bagHandleOutline,
  cartOutline,
  swapHorizontalOutline,
  checkmarkOutline,
  alertCircleOutline,
  walletOutline
} from 'ionicons/icons';

import { TripExpensesService } from '../../services/trip-expenses.service';
import { TripMembersService } from '../../services/trip-members.service';
import { AuthService } from '../../services/auth.service';
import { TripExpenseRequest, ParticipantShareRequest } from '../../models/trip-expense-request.model';
import { TripMember } from '../../models/trip-member.model';
import { TripExpense } from '../../models/trip-expense.model';
import { TitleCaseDirective } from '../../directives/title-case.directive';

export interface ParticipantShareInput {
  memberId: number;
  memberName: string;
  selected: boolean;
  amount: number | null;
}

const DEFAULT_DESCRIPTIONS = [
  'Breakfast',
  'Lunch',
  'Dinner',
  'Snacks',
  'Tea / Coffee',
  'Taxi',
  'Fuel',
  'Hotel stay',
  'Entry tickets',
  'Shopping'
];

@Component({
  selector: 'app-expense-form',
  templateUrl: './expense-form.page.html',
  styleUrls: ['./expense-form.page.scss'],
  imports: [
    CommonModule,
    FormsModule,
    IonContent,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonButton,
    IonLabel,
    IonInput,
    IonSelect,
    IonSelectOption,
    IonSegment,
    IonSegmentButton,
    IonIcon,
    IonCheckbox,
    IonSpinner,
    IonSkeletonText,
    IonBackButton,
    TitleCaseDirective,
    MoneyPipe
  ]
})
export class ExpenseFormPage implements OnInit {
  private readonly currency = inject(CurrencyService);
  tripId = 0;
  expenseId: number | null = null;

  description = '';
  amount: number | null = null;
  categoryId: number | null = null;
  paidByTripMemberId: number | null = null;
  expenseDate = new Date().toISOString().split('T')[0];
  notes = '';
  isSettlement = false;

  splitMode: 'equal' | 'custom' = 'equal';
  members: TripMember[] = [];
  participantInputs: ParticipantShareInput[] = [];

  loading = true;
  loadError = '';
  saving = false;
  deleting = false;
  saveError = '';

  recentDescriptions: string[] = [];
  recentNotes: string[] = [];

  categories = [
    { id: 1, name: 'Food & Dining', icon: 'restaurant-outline' },
    { id: 2, name: 'Transport', icon: 'car-outline' },
    { id: 3, name: 'Accommodation', icon: 'bed-outline' },
    { id: 4, name: 'Activities', icon: 'ticket-outline' },
    { id: 5, name: 'Shopping', icon: 'bag-handle-outline' },
    { id: 6, name: 'General', icon: 'cart-outline' }
  ];

  constructor(
    private readonly route: ActivatedRoute,
    private readonly router: Router,
    private readonly expensesService: TripExpensesService,
    private readonly membersService: TripMembersService,
    private readonly authService: AuthService,
    private readonly toastCtrl: ToastController,
    private readonly alertCtrl: AlertController
  ) {
    addIcons({
      saveOutline,
      trashOutline,
      closeOutline,
      calculatorOutline,
      peopleOutline,
      restaurantOutline,
      carOutline,
      bedOutline,
      ticketOutline,
      bagHandleOutline,
      cartOutline,
      swapHorizontalOutline,
      checkmarkOutline,
      alertCircleOutline,
      walletOutline
    });
  }

  ngOnInit(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (Number.isNaN(id)) {
      void this.router.navigate(['/tabs/trips']);
      return;
    }
    this.tripId = id;

    const expenseParam = this.route.snapshot.paramMap.get('expenseId');
    if (expenseParam) {
      const parsed = Number(expenseParam);
      if (Number.isFinite(parsed) && parsed > 0) {
        this.expenseId = parsed;
      }
    }

    this.loadForm();
  }

  private loadForm(): void {
    this.loading = true;
    this.loadError = '';

    const members$ = this.membersService.getMembers(this.tripId, { skipLoader: true });
    const expenses$ = this.expensesService.getExpenses(this.tripId, { skipLoader: true });
    const expense$ = this.expenseId !== null
      ? this.expensesService.getExpense(this.tripId, this.expenseId, { skipLoader: true })
      : null;
    const user$ = this.authService.getCurrentUser({ skipLoader: true });

    const request$ = expense$
      ? forkJoin({ members: members$, expenses: expenses$, expense: expense$, user: user$ })
      : forkJoin({ members: members$, expenses: expenses$, user: user$ }) as any;

    request$.subscribe({
      next: (result: any) => {
        this.members = result.members ?? [];
        this.buildSuggestions(result.expenses ?? []);
        this.initializeParticipantInputs();

        const currentUserId = Number(result.user?.id);
        const defaultPayer = this.members.find(m => m.userId != null && m.userId === currentUserId)
          ?? this.members.find(m => m.userId != null)
          ?? this.members[0];
        this.paidByTripMemberId = defaultPayer?.id ?? null;

        if (result.expense) {
          this.applyExpense(result.expense);
        }

        this.loading = false;
      },
      error: (err: unknown) => {
        console.error('Failed to load expense form', err);
        this.loading = false;
        this.loadError = 'Could not load this trip. Check your connection and try again.';
      }
    });
  }

  private buildSuggestions(expenses: TripExpense[]): void {
    const descriptions = new Map<string, string>();
    const notes = new Map<string, string>();

    for (const expense of expenses) {
      if (expense.isSettlement) continue;
      const description = (expense.description || '').trim();
      if (description) {
        const key = description.toLowerCase();
        if (!descriptions.has(key)) descriptions.set(key, description);
      }
      const note = (expense.notes || '').trim();
      if (note && !/settlement/i.test(note)) {
        const key = note.toLowerCase();
        if (!notes.has(key)) notes.set(key, note);
      }
    }

    this.recentDescriptions = [...descriptions.values()].slice(0, 8);
    this.recentNotes = [...notes.values()].slice(0, 6);
  }

  get descriptionSuggestions(): string[] {
    const query = this.description.trim().toLowerCase();
    const seen = new Set<string>();
    const pool: string[] = [];

    for (const item of [...this.recentDescriptions, ...DEFAULT_DESCRIPTIONS]) {
      const key = item.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      pool.push(item);
    }

    const matching = query
      ? pool.filter(item => item.toLowerCase().includes(query) && item.toLowerCase() !== query)
      : pool;

    return matching.slice(0, 6);
  }

  get noteSuggestions(): string[] {
    const query = this.notes.trim().toLowerCase();
    return this.recentNotes
      .filter(note => note.toLowerCase() !== query)
      .filter(note => !query || note.toLowerCase().includes(query))
      .slice(0, 4);
  }

  pickDescription(value: string): void {
    this.description = value;
  }

  pickNote(value: string): void {
    this.notes = value;
  }

  private initializeParticipantInputs(): void {
    this.participantInputs = this.members.map((m) => ({
      memberId: m.id,
      memberName: m.name,
      selected: true,
      amount: null
    }));
  }

  private applyExpense(e: TripExpense): void {
    this.description = e.description;
    this.amount = e.amount;
    this.categoryId = e.categoryId ?? null;
    this.paidByTripMemberId = e.paidByTripMemberId;
    this.expenseDate = e.expenseDate ? e.expenseDate.split('T')[0] : new Date().toISOString().split('T')[0];
    this.notes = e.notes ?? '';
    this.isSettlement = !!e.isSettlement;

    if (e.participants && e.participants.length > 0) {
      const hasExplicitShares = e.participants.some(p => p.shareAmount && p.shareAmount > 0)
        && !this.participantsAreEqual(e);
      this.splitMode = hasExplicitShares ? 'custom' : 'equal';
      this.participantInputs.forEach(pi => {
        const p = e.participants?.find(x => x.tripMemberId === pi.memberId);
        if (p) {
          pi.selected = true;
          pi.amount = hasExplicitShares ? (p.shareAmount || null) : null;
        } else {
          pi.selected = false;
          pi.amount = null;
        }
      });
    }
  }

  private participantsAreEqual(e: TripExpense): boolean {
    const list = e.participants ?? [];
    if (list.length === 0 || !e.amount) return true;
    const expected = Math.round((e.amount / list.length) * 100) / 100;
    return list.every(p => Math.abs((p.shareAmount ?? 0) - expected) < 0.05);
  }

  selectAllParticipants(): void {
    this.participantInputs.forEach(p => p.selected = true);
  }

  deselectAllParticipants(): void {
    this.participantInputs.forEach(p => p.selected = false);
  }

  distributeEqually(): void {
    if (!this.amount || this.amount <= 0) return;
    const selected = this.participantInputs.filter(p => p.selected);
    if (selected.length === 0) return;
    const perPerson = Math.round((this.amount / selected.length) * 100) / 100;
    selected.forEach(p => p.amount = perPerson);
  }

  get customTotal(): number {
    return this.participantInputs
      .filter(p => p.selected)
      .reduce((sum, p) => sum + (p.amount || 0), 0);
  }

  get customDifference(): number {
    return Math.round((this.customTotal - (this.amount || 0)) * 100) / 100;
  }

  get customMismatch(): boolean {
    return this.splitMode === 'custom' && Math.abs(this.customDifference) > 0.5;
  }

  get selectedParticipantCount(): number {
    return this.participantInputs.filter(p => p.selected).length;
  }

  get equalSharePreview(): number {
    if (!this.amount || this.amount <= 0 || this.selectedParticipantCount === 0) return 0;
    return Math.round((this.amount / this.selectedParticipantCount) * 100) / 100;
  }

  async save(): Promise<void> {
    if (this.saving || this.loading) return;
    this.saveError = '';

    if (!this.description.trim()) {
      this.saveError = 'Enter a description for this expense.';
      return;
    }
    if (!this.amount || this.amount <= 0) {
      this.saveError = 'Enter an amount greater than 0.';
      return;
    }
    if (!this.paidByTripMemberId) {
      this.saveError = 'Select who paid for this expense.';
      return;
    }
    if (!this.expenseDate) {
      this.saveError = 'Select an expense date.';
      return;
    }

    const selectedParts = this.participantInputs.filter((p) => p.selected);
    if (selectedParts.length === 0) {
      this.saveError = 'Select at least one person to split with.';
      return;
    }

    if (this.splitMode === 'custom') {
      if (selectedParts.some(p => !p.amount || p.amount <= 0)) {
        this.saveError = 'Give each selected member a share above ' + this.currency.symbol() + '0.';
        return;
      }
    }

    const request: TripExpenseRequest = {
      categoryId: this.categoryId ?? undefined,
      paidByTripMemberId: this.paidByTripMemberId,
      description: this.description.trim(),
      amount: this.amount,
      expenseDate: this.expenseDate,
      notes: this.notes.trim() || undefined,
      isSettlement: this.isSettlement,
      participantTripMemberIds: selectedParts.map((p) => p.memberId)
    };

    if (this.splitMode === 'custom') {
      const customShares: ParticipantShareRequest[] = selectedParts.map((p) => ({
        tripMemberId: p.memberId,
        shareAmount: p.amount as number
      }));

      if (this.customMismatch) {
        const confirm = await this.alertCtrl.create({
          header: 'Shares do not match total',
          message: `The sum of shares (${this.currency.symbol()}${this.customTotal.toFixed(2)}) does not match the amount (${this.currency.symbol()}${this.amount.toFixed(2)}). Save anyway?`,
          buttons: [
            { text: 'Adjust shares', role: 'cancel' },
            { text: 'Save anyway', role: 'confirm' }
          ]
        });
        await confirm.present();
        const { role } = await confirm.onDidDismiss();
        if (role !== 'confirm') return;
      }

      request.participantShares = customShares;
    }

    this.saving = true;

    const save$ = this.expenseId
      ? this.expensesService.updateExpense(this.tripId, this.expenseId, request)
      : this.expensesService.addExpense(this.tripId, request);

    save$.subscribe({
      next: async () => {
        this.saving = false;
        await this.showToast(this.expenseId ? 'Expense updated.' : 'Expense added.', 'success');
        void this.router.navigate([`/tabs/trips/${this.tripId}`]);
      },
      error: (err) => {
        console.error(err);
        this.saving = false;
        this.saveError = typeof err?.error === 'string'
          ? err.error
          : 'Could not save the expense. Check the details and try again.';
      }
    });
  }

  async delete(): Promise<void> {
    if (!this.expenseId || this.deleting) return;

    const alert = await this.alertCtrl.create({
      header: 'Delete expense?',
      message: `Delete "${this.description || 'this expense'}"? This cannot be undone.`,
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Delete',
          role: 'destructive',
          handler: () => {
            this.deleting = true;
            this.expensesService.deleteExpense(this.tripId, this.expenseId as number).subscribe({
              next: async () => {
                this.deleting = false;
                await this.showToast('Expense deleted.', 'success');
                void this.router.navigate([`/tabs/trips/${this.tripId}`]);
              },
              error: async (err) => {
                console.error(err);
                this.deleting = false;
                await this.showToast('Unable to delete this expense.', 'danger');
              }
            });
          }
        }
      ]
    });
    await alert.present();
  }

  cancel(): void {
    void this.router.navigate([`/tabs/trips/${this.tripId}`]);
  }

  retry(): void {
    this.loadForm();
  }

  private async showToast(message: string, color: 'success' | 'danger' | 'warning' = 'success'): Promise<void> {
    const toast = await this.toastCtrl.create({
      message,
      duration: 2000,
      color,
      position: 'bottom'
    });
    await toast.present();
  }
}

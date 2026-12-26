import { Component, DestroyRef, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { MoneyPipe } from '../../pipes/money.pipe';
import { HapticsService } from '../../services/haptics.service';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { distinctUntilChanged, map } from 'rxjs';

import {
  IonBackButton,
  IonButtons,
  IonButton,
  IonContent,
  IonHeader,
  IonInput,
  IonLabel,
  IonSelect,
  IonSelectOption,
  IonTextarea,
  IonTitle,
  IonToolbar,
  IonSegment,
  IonSegmentButton,
  IonIcon,
  IonSpinner,
  IonSkeletonText,
} from '@ionic/angular/standalone';

import { Transaction, TransactionType } from '../../models/transaction.model';
import { TransactionRequest } from '../../models/transaction-request.model';
import { Account } from '../../models/account.model';
import { Category } from '../../models/category.model';
import { CategoriesService } from '../../services/categories.service';
import { AccountsService } from '../../services/accounts.service';
import { TransactionsService } from '../../services/transactions.service';
import { PageRefresherComponent } from '../../components/page-refresher/page-refresher.component';
import { TitleCaseDirective } from '../../directives/title-case.directive';
import { addIcons } from 'ionicons';
import {
  alertCircleOutline,
  calendarOutline,
  cashOutline,
  createOutline,
  documentTextOutline,
  pricetagOutline,
  swapHorizontalOutline,
  walletOutline
} from 'ionicons/icons';

@Component({
  selector: 'app-add-transaction',
  templateUrl: './add-transaction.page.html',
  styleUrls: ['./add-transaction.page.scss'],
  imports: [
    CommonModule,
    FormsModule,
    IonBackButton,
    IonButtons,
    IonButton,
    IonContent,
    IonHeader,
    IonInput,
    IonLabel,
    IonSelect,
    IonSelectOption,
    IonTextarea,
    IonTitle,
    IonToolbar,
    IonSegment,
    IonSegmentButton,
    IonIcon,
    IonSpinner,
    IonSkeletonText,
    PageRefresherComponent,
    TitleCaseDirective,
    MoneyPipe,
  ],
})
export class AddTransactionPage implements OnInit {
  private readonly haptics = inject(HapticsService);
  transactionType: TransactionType = 'expense';

  amount: number | null = null;

  title = '';

  categoryId: number | null = null;

  accountId: number | null = null;

  date = this.getToday();

  notes = '';

  submitted = false;

  saving = false;

  loadingTransaction = false;

  saveError = '';

  categoryError = '';

  accountError = '';

  isEditMode = false;

  editingTransactionId: number | null = null;

  accounts: Account[] = [];

  categories: Category[] = [];

  pastTransactions: Transaction[] = [];

  private static readonly DEFAULT_TITLES: Record<TransactionType, string[]> = {
    expense: ['Groceries', 'Food', 'Rent', 'Fuel', 'Transport', 'Bills', 'Shopping', 'Medicine'],
    income: ['Salary', 'Freelance', 'Refund', 'Interest', 'Gift'],
  };

  showCategoryInput = false;

  newCategoryName = '';

  showAccountInput = false;

  newAccountName = '';

  newAccountOpeningBalance = 0;

  private readonly destroyRef = inject(DestroyRef);

  constructor(
    private readonly transactionsService: TransactionsService,
    private readonly accountsService: AccountsService,
    private readonly categoriesService: CategoriesService,
    private readonly router: Router,
    private readonly route: ActivatedRoute
  ) {
    addIcons({
      alertCircleOutline,
      calendarOutline,
      cashOutline,
      createOutline,
      documentTextOutline,
      pricetagOutline,
      swapHorizontalOutline,
      walletOutline
    });
  }

  ngOnInit(): void {
    this.loadAccounts();
    this.loadPastTransactions();

    this.route.queryParams
      .pipe(
        map(params => params['edit'] ?? null),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(editId => this.handleEditParam(editId));
  }

  private loadPastTransactions(): void {
    this.transactionsService.getTransactions({ skipLoader: true }).subscribe({
      next: (transactions) => {
        this.pastTransactions = transactions;
      },
      error: () => {
        this.pastTransactions = [];
      },
    });
  }

  get titleSuggestions(): string[] {
    const query = this.title.trim().toLowerCase();
    const seen = new Set<string>();
    const pool: string[] = [];

    const pastTitles = this.pastTransactions
      .filter(t => t.type === this.transactionType)
      .sort((a, b) => new Date(b.transactionDate).getTime() - new Date(a.transactionDate).getTime())
      .map(t => (t.title ?? '').trim())
      .filter(Boolean);

    for (const item of [...pastTitles, ...AddTransactionPage.DEFAULT_TITLES[this.transactionType]]) {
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

  get amountSuggestions(): number[] {
    const title = this.title.trim().toLowerCase();
    const sameType = this.pastTransactions
      .filter(t => t.type === this.transactionType && t.amount > 0)
      .sort((a, b) => new Date(b.transactionDate).getTime() - new Date(a.transactionDate).getTime());
    const matchingTitle = title
      ? sameType.filter(t => (t.title ?? '').trim().toLowerCase() === title)
      : [];

    const seen = new Set<number>();
    const amounts: number[] = [];
    for (const item of [...matchingTitle, ...sameType]) {
      if (seen.has(item.amount) || item.amount === this.amount) continue;
      seen.add(item.amount);
      amounts.push(item.amount);
      if (amounts.length >= 4) break;
    }
    return amounts;
  }

  pickTitle(value: string): void {
    this.title = value;
  }

  pickAmount(value: number): void {
    this.amount = value;
  }

  onTransactionTypeChange(): void {
    this.categoryId = null;
    this.loadCategories();
  }

  toggleCategoryInput(): void {
    this.showCategoryInput = !this.showCategoryInput;
    this.categoryError = '';
  }

  saveNewCategory(): void {
    const name = this.newCategoryName.trim();

    if (!name) {
      return;
    }

    this.categoryError = '';

    this.categoriesService
      .createCategory({
        type: this.transactionType,
        name,
      })
      .subscribe({
        next: (category) => {
          this.categories = [category, ...this.categories];
          this.categoryId = category.id;
          this.newCategoryName = '';
          this.showCategoryInput = false;
        },
        error: (error) => {
          console.error('Failed to create category', error);
          this.categoryError = 'Could not create the category. Try again.';
        },
      });
  }

  private loadAccounts(): void {
    this.accountsService
      .getAccounts()
      .subscribe({
        next: (accounts) => {
          this.accounts = accounts;
        },

        error: (error) => {
          console.error(
            'Failed to load accounts',
            error
          );
        },
      });
  }

  private loadCategories(): void {
    this.categoriesService
      .getCategories(null, this.transactionType)
      .subscribe({
        next: (categories) => {
          this.categories = categories;
        },

        error: (error) => {
          console.error(
            'Failed to load categories',
            error
          );
        },
      });
  }

  toggleAccountInput(): void {
    this.showAccountInput = !this.showAccountInput;
    this.accountError = '';
  }

  saveNewAccount(): void {
    const name = this.newAccountName.trim();

    if (!name) {
      return;
    }

    this.accountError = '';

    const account: Account = {
      id: 0,
      name,
      openingBalance: this.newAccountOpeningBalance || 0,
      accountType: 'personal',
    };

    this.accountsService
      .addAccount(account)
      .subscribe({
        next: (createdAccount) => {
          this.accounts = [
            createdAccount,
            ...this.accounts,
          ];

          this.accountId = createdAccount.id;

          this.newAccountName = '';
          this.newAccountOpeningBalance = 0;
          this.showAccountInput = false;
        },

        error: (error) => {
          console.error(
            'Failed to create account',
            error
          );
          this.accountError = 'Could not create the account. Try again.';
        },
      });
  }

  private handleEditParam(editId: string | null): void {
    this.clearForm();

    const id = editId ? Number(editId) : null;

    if (id === null || Number.isNaN(id)) {
      this.loadCategories();
      return;
    }

    this.loadingTransaction = true;

    this.transactionsService.getTransactionById(id).subscribe({
      next: (transaction) => {
        this.loadingTransaction = false;
        this.isEditMode = true;
        this.editingTransactionId = transaction.id;
        this.transactionType = transaction.type;
        this.amount = transaction.amount;
        this.title = transaction.title;
        this.categoryId = transaction.categoryId;
        this.accountId = transaction.accountId;
        this.date = this.formatDateTimeLocal(transaction.transactionDate);
        this.notes = transaction.notes ?? '';

        this.loadCategoriesPreservingSelection();
      },
      error: (error) => {
        console.error('Failed to load transaction', error);
        this.loadingTransaction = false;
        this.clearForm();
        void this.router.navigate(['/tabs/transactions']);
      }
    });
  }

  saveTransaction(): void {
    this.submitted = true;
    this.saveError = '';

    if (!this.isFormValid() || this.saving) {
      return;
    }

    if (this.isEditMode) {
      this.updateTransaction();
      return;
    }

    this.addTransaction();
  }

  private addTransaction(): void {
    const request: TransactionRequest = {
      accountId: this.accountId!,
      categoryId: this.categoryId!,
      title: this.title.trim(),
      amount: this.amount!,
      type: this.transactionType,
      transactionDate: this.date,
      notes: this.notes.trim() || undefined,
    };

    this.saving = true;

    this.transactionsService
      .addTransaction(request)
      .subscribe({
        next: () => {
          this.saving = false;
          this.haptics.success();
          this.clearForm();

          void this.router.navigate([
            '/tabs/transactions',
          ]);
        },

        error: (error) => {
          this.saving = false;
          console.error(
            'Failed to add transaction',
            error
          );
          this.haptics.error();
          this.saveError = 'Could not save the transaction. Check the fields and try again.';
        },
      });
  }

  private updateTransaction(): void {
    if (
      this.editingTransactionId === null
    ) {
      return;
    }

    const request: TransactionRequest = {
      accountId: this.accountId!,
      categoryId: this.categoryId!,
      title: this.title.trim(),
      amount: this.amount!,
      type: this.transactionType,
      transactionDate: this.date,
      notes: this.notes.trim() || undefined,
    };

    this.saving = true;

    this.transactionsService
      .updateTransaction(
        this.editingTransactionId,
        request
      )
      .subscribe({
        next: () => {
          this.saving = false;
          this.haptics.success();
          this.clearForm();

          void this.router.navigate([
            '/tabs/transactions',
          ]);
        },

        error: (error) => {
          this.saving = false;
          console.error(
            'Failed to update transaction',
            error
          );
          this.haptics.error();
          this.saveError = 'Could not update the transaction. Check the fields and try again.';
        },
      });
  }

  private isFormValid(): boolean {
    return (
      this.amount !== null &&
      this.amount > 0 &&
      this.title.trim().length > 0 &&
      this.categoryId !== null &&
      this.accountId !== null &&
      this.date.length > 0
    );
  }

  private clearForm(): void {
    this.transactionType = 'expense';

    this.amount = null;

    this.title = '';

    this.categoryId = null;

    this.accountId = null;

    this.date = this.getToday();

    this.notes = '';

    this.submitted = false;

    this.saveError = '';

    this.isEditMode = false;

    this.editingTransactionId = null;
  }

  private getToday(): string {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
  }

  private formatDateTimeLocal(value: string): string {
    const date = new Date(value);

    const pad = (n: number) => String(n).padStart(2, '0');

    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  }

  private loadCategoriesPreservingSelection(): void {
    const keepId = this.categoryId;
    this.categoriesService.getCategories(null, this.transactionType).subscribe({
      next: (cats) => {
        this.categories = cats;
        this.categoryId = cats.some(c => c.id === keepId) ? keepId : null;
      },
      error: e => console.error('Failed to load categories', e),
    });
  }

}

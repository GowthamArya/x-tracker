import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { distinctUntilChanged, map, switchMap, of, catchError } from 'rxjs';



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
} from '@ionic/angular/standalone';

import {
  TransactionType,
} from '../../models/transaction.model';

import { TransactionRequest } from '../../models/transaction-request.model';

import { Account } from '../../models/account.model';

import {
  CategoriesService,
} from '../../services/categories.service';

import { AccountsService } from '../../services/accounts.service';

import { TransactionsService } from '../../services/transactions.service';
import { PageRefresherComponent } from '../../components/page-refresher/page-refresher.component';
import { Category } from '../../models/category.model';
import { addIcons } from 'ionicons';
import { calendarOutline, cashOutline, createOutline, documentTextOutline, pricetagOutline, swapHorizontalOutline, walletOutline } from 'ionicons/icons';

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
    PageRefresherComponent,
  ],
})
export class AddTransactionPage implements OnInit {
  transactionType: TransactionType = 'expense';

  amount: number | null = null;

  title = '';

  categoryId: number | null = null;

  accountId: number | null = null;

  date = this.getToday();

  notes = '';

  submitted = false;

  isEditMode = false;

  editingTransactionId: number | null = null;

  accounts: Account[] = [];

  categories: Category[] = [];
  showCategoryInput = false;
  newCategoryName = '';

  showAccountInput = false;
  newAccountName = '';
  newAccountOpeningBalance = 0;

  constructor(
    private readonly transactionsService: TransactionsService,
    private readonly accountsService: AccountsService,
    private readonly categoriesService: CategoriesService,
    private readonly router: Router,
    private readonly route: ActivatedRoute
  ) {
    addIcons({ calendarOutline, cashOutline, createOutline, documentTextOutline, pricetagOutline, swapHorizontalOutline, walletOutline });
  }

  private readonly destroyRef = inject(DestroyRef);
  ngOnInit(): void {
    this.loadAccounts();
    this.loadCategories();
    this.loadEditTransaction();
    this.route.queryParams
    .pipe(
      map(p => p['edit'] ?? null),
      distinctUntilChanged(),
      takeUntilDestroyed(this.destroyRef)
    )
    .subscribe(editId => this.handleEditParam(editId));
  }

  onTransactionTypeChange(): void {
    this.categoryId = null;
    this.loadCategories();
  }

  toggleCategoryInput(): void {
    this.showCategoryInput = !this.showCategoryInput;
  }

  saveNewCategory(): void {
    const name = this.newCategoryName.trim();

    if (!name) {
      return;
    }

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
  }

  saveNewAccount(): void {
    const name = this.newAccountName.trim();

    if (!name) {
      return;
    }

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

          // Automatically select the newly created account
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
        },
      });
  }

  private loadEditTransaction(): void {
    const editId =
      this.route.snapshot.queryParamMap.get(
        'edit'
      );

    if (!editId) {
      return;
    }

    const transactionId = Number(editId);

    if (Number.isNaN(transactionId)) {
      return;
    }

    this.transactionsService
      .getTransactionById(transactionId)
      .subscribe({
        next: (transaction) => {
          this.isEditMode = true;

          this.editingTransactionId =
            transaction.id;

          this.transactionType = transaction.type;
          this.loadCategories();

          this.amount = transaction.amount;
          this.title = transaction.title;
          this.categoryId = transaction.categoryId;

          this.accountId =
            transaction.accountId;

          this.date = this.formatDateTimeLocal(transaction.transactionDate);
          this.notes =
            transaction.notes ?? '';
        },

        error: (error) => {
          console.error(
            'Failed to load transaction',
            error
          );

          this.router.navigate([
            '/tabs/transactions',
          ]);
        },
      });
  }

  saveTransaction(): void {
    this.submitted = true;

    if (!this.isFormValid()) {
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

    this.transactionsService
      .addTransaction(request)
      .subscribe({
        next: () => {
          this.clearForm();

          this.router.navigate([
            '/tabs/transactions',
          ]);
        },

        error: (error) => {
          console.error(
            'Failed to add transaction',
            error
          );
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

    this.transactionsService
      .updateTransaction(
        this.editingTransactionId,
        request
      )
      .subscribe({
        next: () => {
          this.clearForm();

          this.router.navigate([
            '/tabs/transactions',
          ]);
        },

        error: (error) => {
          console.error(
            'Failed to update transaction',
            error
          );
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

    this.isEditMode = false;

    this.editingTransactionId = null;
  }

  private getToday(): string {
    const now = new Date();
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
  }
  private handleEditParam(editId: string | null): void {
    this.clearForm();

    const id = editId ? Number(editId) : null;

    if (id === null || Number.isNaN(id)) {
      this.loadCategories();
      return;
    }

    // 2. fetch transaction, THEN set type + categories + categoryId in order
    this.transactionsService.getTransactionById(id).subscribe({
      next: (t) => {
        this.isEditMode = true;
        this.editingTransactionId = t.id;
        this.transactionType = t.type;

        // set fields first…
        this.amount = t.amount;
        this.title = t.title;
        this.categoryId = t.categoryId;
        this.accountId = t.accountId;
        this.date = this.formatDateTimeLocal(t.transactionDate);
        this.notes = t.notes ?? '';

        // …then load categories WITHOUT clearing categoryId
        this.loadCategoriesPreservingSelection();
      },
      error: () => {
        this.clearForm();
        this.router.navigate(['/tabs/transactions']);
      }
    });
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

  formatTitle(): void {
    this.title = this.title.replace(/\b\w/g, (char: string) =>
      char.toUpperCase()
    );
  }
}

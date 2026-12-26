import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { IonContent } from '@ionic/angular/standalone';
import { Account } from '../../models/account.model';
import { Category, CategoryType } from '../../models/category.model';
import { TransactionRequest } from '../../models/transaction-request.model';
import { TransactionType } from '../../models/transaction.model';
import { AccountsService } from '../../services/accounts.service';
import { CategoriesService } from '../../services/categories.service';
import { TransactionsService } from '../../services/transactions.service';
import { MoneyPipe } from '../../pipes/money.pipe';

@Component({
  selector: 'app-add-transaction-form',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, IonContent, MoneyPipe],
  templateUrl: './add-transaction.component.html',
  styleUrl: './add-transaction.component.scss',
})
export class AddTransactionComponent implements OnInit, OnDestroy {
  title = '';
  amount: number | null = null;
  type: TransactionType = 'expense';
  date = '';
  notes = '';
  accountId: number | null = null;
  categoryId: number | null = null;
  accounts: Account[] = [];
  categories: Category[] = [];
  loading = true;
  saving = false;
  submitted = false;
  errorMessage = '';
  redirectTimer: number | null = null;

  constructor(
    private readonly route: ActivatedRoute,
    private readonly accountsService: AccountsService,
    private readonly categoriesService: CategoriesService,
    private readonly transactionsService: TransactionsService,
  ) {}

  ngOnInit(): void {
    const params = this.route.snapshot.queryParamMap;
    this.title = params.get('title') ?? '';
    const amountParam = Number(params.get('amount'));
    this.amount = Number.isFinite(amountParam) && amountParam > 0 ? amountParam : null;
    const requestedType = params.get('type')?.toLowerCase();
    this.type = requestedType === 'income' ? 'income' : 'expense';
    this.date = new Date().toISOString().slice(0, 10);
    this.loadAccounts();
    this.loadCategories();
  }

  ngOnDestroy(): void {
    if (this.redirectTimer !== null) window.clearTimeout(this.redirectTimer);
  }

  onTypeChange(): void {
    this.categoryId = null;
    this.loadCategories();
  }

  submit(): void {
    this.submitted = true;
    this.errorMessage = '';
    if (!this.title.trim() || !this.amount || this.amount <= 0 ||
        this.accountId === null || this.categoryId === null) {
      return;
    }

    const request: TransactionRequest = {
      accountId: this.accountId,
      categoryId: this.categoryId,
      title: this.title.trim(),
      amount: this.amount,
      type: this.type,
      transactionDate: this.date ? new Date(`${this.date}T12:00:00`).toISOString() : new Date().toISOString(),
      notes: this.notes.trim() || undefined,
    };

    this.saving = true;
    this.transactionsService.addTransaction(request).subscribe({
      next: () => {
        this.saving = false;
        window.location.href = 'webapp://x-tracker.runasp.net';
        this.redirectTimer = window.setTimeout(() => {
          window.location.assign('https://x-tracker.runasp.net/dashboard');
        }, 1400);
      },
      error: error => {
        this.saving = false;
        this.errorMessage = error?.error?.message || 'The transaction could not be saved. Please try again.';
      },
    });
  }

  private loadAccounts(): void {
    this.accountsService.getAccounts().subscribe({
      next: accounts => {
        this.accounts = accounts;
        this.accountId = accounts[0]?.id ?? null;
        this.finishLoading();
      },
      error: () => {
        this.errorMessage = 'Could not load your accounts. Refresh the page and try again.';
        this.finishLoading();
      },
    });
  }

  private loadCategories(): void {
    this.categoriesService.getCategories(undefined, this.type as CategoryType).subscribe({
      next: categories => {
        this.categories = categories;
        this.categoryId = categories[0]?.id ?? null;
        this.finishLoading();
      },
      error: () => {
        this.errorMessage = 'Could not load transaction categories. Refresh the page and try again.';
        this.finishLoading();
      },
    });
  }

  private finishLoading(): void {
    this.loading = false;
  }
}

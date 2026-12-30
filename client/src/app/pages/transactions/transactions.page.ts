import { Component, OnInit } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { FormsModule } from '@angular/forms';

import {
  IonAlert,
  IonButton,
  IonContent,
  IonHeader,
  IonToolbar,
  IonTitle,
  IonButtons,
  IonSearchbar,
  IonModal,
  IonIcon,
  IonSegmentButton,
  IonLabel,
  IonSegment,
  IonBackButton,
  IonSkeletonText,
  IonSpinner,
  IonInfiniteScroll,
  IonInfiniteScrollContent,
  IonToast
} from '@ionic/angular/standalone';

import type { InfiniteScrollCustomEvent, SegmentCustomEvent } from '@ionic/angular';

import {
  addOutline,
  optionsOutline,
  checkmarkOutline,
  pencilOutline,
  trashOutline,
  chevronForwardOutline,
  receiptOutline,
  alertCircleOutline
} from 'ionicons/icons';

import { addIcons } from 'ionicons';

import { TransactionsService } from '../../services/transactions.service';
import { HapticsService } from '../../services/haptics.service';
import { Transaction } from '../../models/transaction.model';
import { TransactionRequest } from '../../models/transaction-request.model';
import { FilterValue } from '../../models/filter.model';
import { FilterPage } from '../filters/filters.page';
import { PageRefresherComponent } from '../../components/page-refresher/page-refresher.component';
import { MoneyPipe } from '../../pipes/money.pipe';
import { transactionIcon } from '../../utils/transaction-icon';
import { resolveAvatar } from '../../utils/avatar';


type TransactionFilter = 'all' | 'income' | 'expense';

interface TransactionGroup {
  key: string;
  label: string;
  items: Transaction[];
  net: number;
}

interface ToastButton {
  text: string;
  handler?: () => void;
}


@Component({
  selector: 'app-transactions',
  templateUrl: './transactions.page.html',
  styleUrls: ['./transactions.page.scss'],

  imports: [
    IonAlert,
    IonButton,
    IonContent,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonButtons,
    IonSearchbar,
    IonModal,
    IonIcon,
    IonSegment,
    IonSegmentButton,
    IonLabel,
    FormsModule,
    RouterLink,
    FilterPage,
    PageRefresherComponent,
    IonBackButton,
    IonSkeletonText,
    IonSpinner,
    IonToast,
    IonInfiniteScroll,
    IonInfiniteScrollContent,
    MoneyPipe
  ]
})
export class TransactionsPage implements OnInit {

  /** Rows per request. "Load more" asks for the next page. */
  readonly pageSize = 50;

  filteredTransactions: Transaction[] = [];

  groupedTransactions: TransactionGroup[] = [];

  activeFilter: TransactionFilter = 'all';

  searchQuery = '';

  filter: FilterValue = this.restoreFilter();

  private searchTimer: ReturnType<typeof setTimeout> | null = null;

  private readonly filterKey = 'xtracker-transactions-filter';

  filtersOpen = false;

  loading = true;

  loadingMore = false;

  canLoadMore = false;

  loadError = '';

  deletingId: number | null = null;

  openingId: number | null = null;

  toastOpen = false;

  toastMessage = '';

  toastButtons: ToastButton[] = [];

  private restoreTarget: Transaction | null = null;

  /** The scroll event that waits for the next page. */
  private infiniteEvent: InfiniteScrollCustomEvent | null = null;

  deleteAlertOpen = false;

  transactionToDelete: Transaction | null = null;


  /**
   * Delete confirmation buttons
   */
  deleteAlertButtons = [
    {
      text: 'Cancel',
      role: 'cancel'
    },
    {
      text: 'Delete',
      role: 'destructive',
      handler: () => {
        this.confirmDelete();
      }
    }
  ];


  constructor(
    private readonly transactionsService: TransactionsService,
    private readonly router: Router,
    private readonly haptics: HapticsService
  ) {
    addIcons({
      addOutline,
      optionsOutline,
      checkmarkOutline,
      pencilOutline,
      trashOutline,
      chevronForwardOutline,
      receiptOutline,
      alertCircleOutline
    });
  }


  ngOnInit(): void {
    // The first load runs in ionViewWillEnter, which fires right after this.
  }


  ionViewWillEnter(): void {
    this.openingId = null;
    const removed = this.transactionsService.consumeDeletedIds();
    if (removed.length > 0 && this.filteredTransactions.length > 0) {
      const removedIds = new Set(removed);
      this.filteredTransactions = this.filteredTransactions.filter(t => !removedIds.has(t.id));
      this.groupedTransactions = this.buildGroups(this.filteredTransactions);
      return;
    }
    this.loadTransactions();
  }


  get hasActiveFilters(): boolean {
    return this.activeFilter !== 'all' ||
      this.searchQuery.trim().length > 0 ||
      this.filter.categoryId !== null ||
      this.filter.accountId != null ||
      this.filter.preset !== 'thisMonth';
  }


  /**
   * Default date range: the current month.
   */
  private thisMonthFilter(): FilterValue {
    const now = new Date();
    return {
      preset: 'thisMonth',
      dateRange: {
        from: new Date(now.getFullYear(), now.getMonth(), 1).toISOString(),
        to: new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59).toISOString()
      },
      categoryId: null,
      categoryName: null,
      categoryType: null,
      accountId: null,
      accountName: null
    };
  }


  /**
   * The last filter the user picked stays after a reload.
   */
  private restoreFilter(): FilterValue {
    try {
      const raw = localStorage.getItem('xtracker-transactions-filter');
      if (!raw) return this.thisMonthFilter();

      const saved = JSON.parse(raw) as { filter?: FilterValue; activeFilter?: TransactionFilter };

      if (saved.activeFilter === 'income' || saved.activeFilter === 'expense' || saved.activeFilter === 'all') {
        this.activeFilter = saved.activeFilter;
      }

      if (saved.filter?.dateRange?.from && saved.filter?.dateRange?.to) {
        return saved.filter;
      }
    } catch {
      // A broken entry must not block the page.
    }

    return this.thisMonthFilter();
  }


  private saveFilter(): void {
    try {
      localStorage.setItem(this.filterKey, JSON.stringify({
        filter: this.filter,
        activeFilter: this.activeFilter
      }));
    } catch {
      // Restricted storage: the filter still works for this session.
    }
  }


  /**
   * Group the visible transactions by day, newest first.
   */
  private buildGroups(transactions: Transaction[]): TransactionGroup[] {
    const groups = new Map<string, TransactionGroup>();

    for (const transaction of transactions) {
      const date = new Date(transaction.transactionDate);
      const key = `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;

      let group = groups.get(key);
      if (!group) {
        group = {
          key,
          label: this.formatGroupLabel(date),
          items: [],
          net: 0
        };
        groups.set(key, group);
      }

      group.items.push(transaction);
      group.net += transaction.type === 'income' ? transaction.amount : -transaction.amount;
    }

    return [...groups.values()];
  }


  /**
   * Load the first page of transactions from the API.
   */
  loadTransactions(): void {

    this.loading = true;
    this.loadError = '';
    this.canLoadMore = false;

    this.fetchPage(0);
  }


  /**
   * Load the next page when the user scrolls near the end of the list.
   */
  onInfiniteScroll(event: InfiniteScrollCustomEvent): void {

    this.infiniteEvent = event;

    if (!this.canLoadMore) {
      event.target.complete();
      return;
    }

    this.loadingMore = true;
    this.fetchPage(this.filteredTransactions.length);
  }


  private fetchPage(skip: number): void {

    this.transactionsService
      .getTransactions({
        skipLoader: true,
        query: {
          from: this.filter.dateRange.from,
          to: this.filter.dateRange.to,
          type: this.activeFilter === 'all' ? null : this.activeFilter,
          search: this.searchQuery.trim() || null,
          categoryId: this.filter.categoryId,
          categoryName: this.filter.categoryName ?? null,
          accountId: this.filter.accountId ?? null,
          skip,
          take: this.pageSize
        }
      })
      .subscribe({

        next: (transactions) => {

          const rows = skip > 0
            ? [...this.filteredTransactions, ...transactions]
            : transactions;

          this.loading = false;
          this.loadingMore = false;
          this.canLoadMore = transactions.length === this.pageSize;
          this.filteredTransactions = rows;
          this.groupedTransactions = this.buildGroups(rows);
          this.completeInfiniteScroll();
        },

        error: (error) => {

          console.error(
            'Failed to load transactions',
            error
          );

          this.loading = false;
          this.loadingMore = false;
          this.loadError = 'Could not load your transactions. Check your connection and try again.';
          this.completeInfiniteScroll();
        }

      });
  }


  private completeInfiniteScroll(): void {

    this.infiniteEvent?.target.complete();
    this.infiniteEvent = null;
  }


  /**
   * A picture that shows what the transaction was for.
   */
  categoryIcon(transaction: Transaction): string {
    return transactionIcon(transaction.categoryName, transaction.title, transaction.type);
  }

  addedByAvatar(transaction: Transaction): string {
    return resolveAvatar(transaction.addedByPhotoUrl, transaction.addedByName || 'member');
  }


  /**
   * Handle All / Income / Expenses segment
   */
  onSegmentChange(
    event: SegmentCustomEvent
  ): void {

    const value = event.detail.value;

    if (
      value === 'all' ||
      value === 'income' ||
      value === 'expense'
    ) {

      this.activeFilter = value;

      this.saveFilter();
      this.haptics.tap();
      this.loadTransactions();
    }
  }


  /**
   * Handle advanced filter changes
   */
  onFilterChange(
    filter: FilterValue
  ): void {

    this.filter = filter;

    this.saveFilter();
    this.loadTransactions();
  }


  /**
   * Search typing is debounced, then sent to the API.
   */
  onSearchInput(): void {

    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
    }

    this.searchTimer = setTimeout(() => {
      this.searchTimer = null;
      this.loadTransactions();
    }, 300);
  }


  /**
   * Open filter modal
   */
  openFilters(): void {
    this.filtersOpen = true;
  }


  /**
   * Reset search, type and advanced filters.
   */
  clearFilters(): void {
    this.searchQuery = '';
    this.activeFilter = 'all';
    this.filter = this.thisMonthFilter();

    try {
      localStorage.removeItem(this.filterKey);
    } catch {
      // Nothing to clear.
    }

    this.loadTransactions();
  }


  /**
   * Navigate to edit transaction
   */
  editTransaction(
    transaction: Transaction
  ): void {

    void this.router.navigate(
      ['/tabs/add-transaction'],
      {
        queryParams: {
          edit: transaction.id
        }
      }
    );
  }


  viewTransaction(transaction: Transaction, event?: MouseEvent): void {
    if (event && (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey)) {
      return;
    }
    event?.preventDefault();
    if (this.openingId !== null) return;
    this.openingId = transaction.id;
    void this.router.navigate(['/tabs/transactions', transaction.id]).then(opened => {
      if (!opened) this.openingId = null;
    });
  }


  /**
   * Open delete confirmation
   */
  deleteTransaction(
    transaction: Transaction
  ): void {

    this.transactionToDelete = transaction;

    this.deleteAlertOpen = true;
  }


  /**
   * Actually delete the transaction
   */
  confirmDelete(): void {

    if (!this.transactionToDelete) {
      return;
    }

    const transaction =
      this.transactionToDelete;

    this.deleteAlertOpen = false;

    this.transactionToDelete = null;

    this.deletingId = transaction.id;

    this.transactionsService
      .deleteTransaction(transaction.id)
      .subscribe({

        next: () => {
          this.deletingId = null;
          this.transactionsService.consumeDeletedIds();
          this.haptics.success();
          this.restoreTarget = transaction;
          // Drop the row right away. A full reload would make the page feel slow.
          this.filteredTransactions = this.filteredTransactions.filter(t => t.id !== transaction.id);
          this.groupedTransactions = this.buildGroups(this.filteredTransactions);
          this.showToast('Transaction deleted', 'Undo');
        },

        error: (error) => {
          this.deletingId = null;
          console.error(
            'Failed to delete transaction',
            error
          );
          this.haptics.error();
          this.showToast('Could not delete the transaction. Try again.');
        }

      });
  }


  /**
   * Put the deleted transaction back.
   */
  private undoDelete(): void {

    const transaction = this.restoreTarget;
    if (!transaction) return;

    this.restoreTarget = null;

    const request: TransactionRequest = {
      accountId: transaction.accountId,
      categoryId: transaction.categoryId,
      title: transaction.title,
      amount: transaction.amount,
      type: transaction.type,
      transactionDate: transaction.transactionDate,
      notes: transaction.notes
    };

    this.transactionsService.addTransaction(request).subscribe({
      next: (created) => {
        this.haptics.success();
        const rows = [created, ...this.filteredTransactions.filter(t => t.id !== created.id)];
        this.filteredTransactions = rows;
        this.groupedTransactions = this.buildGroups(rows);
        this.showToast('Transaction restored');
      },
      error: (error) => {
        console.error('Failed to restore transaction', error);
        this.haptics.error();
        this.showToast('Could not restore the transaction. Try again.');
      }
    });
  }


  /**
   * Clean up after alert closes
   */
  onDeleteAlertDismiss(): void {

    this.deleteAlertOpen = false;

    this.transactionToDelete = null;
  }


  onToastDismiss(): void {
    this.toastOpen = false;
    this.restoreTarget = null;
  }


  formatDate(value: string): string {
    return new Date(value).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'short',
      year: 'numeric'
    });
  }


  abs(value: number): number {
    return Math.abs(value);
  }


  private formatGroupLabel(date: Date): string {
    const today = new Date();
    const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime();
    const startOfDate = new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
    const dayDiff = Math.round((startOfToday - startOfDate) / 86400000);

    if (dayDiff === 0) return 'Today';
    if (dayDiff === 1) return 'Yesterday';

    return date.toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: date.getFullYear() === today.getFullYear() ? undefined : 'numeric'
    });
  }


  private showToast(message: string, action?: string): void {

    this.toastMessage = message;

    this.toastButtons = action === 'Undo'
      ? [{ text: 'Undo', handler: () => this.undoDelete() }]
      : [];

    this.toastOpen = true;
  }

}

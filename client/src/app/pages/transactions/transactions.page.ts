import { Component, OnInit } from '@angular/core';
import { DecimalPipe } from '@angular/common';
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
  IonToast
} from '@ionic/angular/standalone';

import type { SegmentCustomEvent } from '@ionic/angular';

import {
  addOutline,
  optionsOutline,
  checkmarkOutline,
  pencilOutline,
  trashOutline,
  arrowUpOutline,
  arrowDownOutline,
  chevronForwardOutline,
  receiptOutline,
  alertCircleOutline
} from 'ionicons/icons';

import { addIcons } from 'ionicons';

import { TransactionsService } from '../../services/transactions.service';
import { Transaction } from '../../models/transaction.model';
import { FilterValue } from '../../models/filter.model';
import { FilterPage } from '../filters/filters.page';
import { PageRefresherComponent } from '../../components/page-refresher/page-refresher.component';


type TransactionFilter = 'all' | 'income' | 'expense';

interface TransactionGroup {
  key: string;
  label: string;
  items: Transaction[];
  net: number;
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
    DecimalPipe,
    FormsModule,
    RouterLink,
    FilterPage,
    PageRefresherComponent,
    IonBackButton,
    IonSkeletonText,
    IonSpinner,
    IonToast
  ]
})
export class TransactionsPage implements OnInit {

  transactions: Transaction[] = [];

  filteredTransactions: Transaction[] = [];

  displayedIncome = 0;

  displayedExpense = 0;

  groupedTransactions: TransactionGroup[] = [];

  activeFilter: TransactionFilter = 'all';

  searchQuery = '';

  filter: FilterValue | null = null;

  filtersOpen = false;

  loading = true;

  loadError = '';

  deletingId: number | null = null;

  openingId: number | null = null;

  toastOpen = false;

  toastMessage = '';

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
    private readonly router: Router
  ) {
    addIcons({
      addOutline,
      optionsOutline,
      checkmarkOutline,
      pencilOutline,
      trashOutline,
      arrowUpOutline,
      arrowDownOutline,
      chevronForwardOutline,
      receiptOutline,
      alertCircleOutline
    });
  }


  ngOnInit(): void {
    this.loadTransactions();
  }


  ionViewWillEnter(): void {
    this.openingId = null;
    this.loadTransactions();
  }


  get hasActiveFilters(): boolean {
    return this.activeFilter !== 'all' ||
      this.searchQuery.trim().length > 0 ||
      this.filter !== null;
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
   * Load transactions from API
   */
  loadTransactions(): void {

    this.loading = true;
    this.loadError = '';

    this.transactionsService
      .getTransactions({ skipLoader: true })
      .subscribe({

        next: (transactions) => {

          this.transactions = transactions;
          this.loading = false;
          this.applyFilter();
        },

        error: (error) => {

          console.error(
            'Failed to load transactions',
            error
          );

          this.loading = false;
          this.loadError = 'Could not load your transactions. Check your connection and try again.';
        }

      });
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

      this.applyFilter();
    }
  }


  /**
   * Handle advanced filter changes
   */
  onFilterChange(
    filter: FilterValue
  ): void {

    this.filter = filter;

    this.applyFilter();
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
    this.filter = null;
    this.applyFilter();
  }


  /**
   * Apply all active filters
   */
  applyFilter(): void {

    let filtered =
      this.activeFilter === 'all'
        ? this.transactions
        : this.transactions.filter(
            transaction =>
              transaction.type === this.activeFilter
          );


    // Search filter
    if (this.searchQuery.trim()) {

      const query =
        this.searchQuery
          .toLowerCase()
          .trim();

      filtered = filtered.filter(transaction =>
        `${transaction.title}
         ${transaction.categoryName}
         ${transaction.accountName}
         ${transaction.addedByName || ''}`
          .toLowerCase()
          .includes(query)
      );
    }


    // Date range filter
    if (this.filter?.dateRange) {

      const from =
        new Date(
          this.filter.dateRange.from
        ).getTime();

      const to =
        new Date(
          this.filter.dateRange.to
        ).getTime();

      filtered = filtered.filter(transaction => {

        const date =
          new Date(
            transaction.transactionDate
          ).getTime();

        return date >= from && date <= to;
      });
    }


    // Category filter
    if (this.filter?.categoryId != null) {

      const selectedName = (this.filter?.categoryName ?? '').trim().toLowerCase();
      filtered = filtered.filter(
        transaction =>
          transaction.categoryId === this.filter?.categoryId ||
          (!!selectedName && (transaction.categoryName ?? '').trim().toLowerCase() === selectedName)
      );
    }


    // Sort newest first
    this.filteredTransactions =
      [...filtered].sort(
        (a, b) =>
          new Date(b.transactionDate).getTime() -
          new Date(a.transactionDate).getTime()
      );

    let income = 0;
    let expense = 0;
    for (const transaction of this.filteredTransactions) {
      if (transaction.type === 'income') {
        income += transaction.amount;
      } else {
        expense += transaction.amount;
      }
    }
    this.displayedIncome = income;
    this.displayedExpense = expense;
    this.groupedTransactions = this.buildGroups(this.filteredTransactions);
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

    const transactionId =
      this.transactionToDelete.id;

    this.deleteAlertOpen = false;

    this.transactionToDelete = null;

    this.deletingId = transactionId;

    this.transactionsService
      .deleteTransaction(transactionId)
      .subscribe({

        next: () => {
          this.deletingId = null;
          this.showToast('Transaction deleted');
          this.loadTransactions();
        },

        error: (error) => {
          this.deletingId = null;
          console.error(
            'Failed to delete transaction',
            error
          );
          this.showToast('Could not delete the transaction. Try again.');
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


  private showToast(message: string): void {
    this.toastMessage = message;
    this.toastOpen = true;
  }

}

import { Component, EventEmitter, OnInit, Output, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';

import { IonItem, IonSelect, IonSelectOption, IonDatetime, IonDatetimeButton, IonModal, IonIcon, IonCard, IonCardContent } from '@ionic/angular/standalone';

import { CategoriesService } from '../../services/categories.service';
import { AccountsService } from '../../services/accounts.service';
import { Account } from '../../models/account.model';
import { Category, CategoryType } from '../../models/category.model';
import { DateFilterPreset, DateRange, FilterValue } from '../../models/filter.model';
import { addIcons }  from 'ionicons';
import { calendarOutline, calendarSharp, pricetagsOutline, swapVerticalOutline, walletOutline } from 'ionicons/icons';
@Component({
  selector: 'app-transaction-filter',
  standalone: true,
  templateUrl: './filters.page.html',
  styleUrls: ['./filters.page.scss'],
  imports: [
    CommonModule,
    FormsModule,
    IonItem,
    IonSelect,
    IonSelectOption,
    IonDatetime,
    IonDatetimeButton,
    IonModal,
    IonIcon,
    IonCard,
    IonCardContent,
],
})
export class FilterPage implements OnInit {

  /** Show/hide the category dropdown on pages that don't need it */
  @Input() showCategory = true;

  /** Show/hide the account dropdown on pages that don't need it */
  @Input() showAccount = true;

  /** Optionally restrict the category dropdown to only 'income' or 'expense' */
  @Input() categoryType: CategoryType | null = null;

  /** Optionally set a different default preset than "thisMonth" */
  @Input() defaultPreset: DateFilterPreset = 'thisMonth';

  /** Fires every time the filter changes, with the final computed values */
  @Output() filterChange = new EventEmitter<FilterValue>();

  selectedPreset: DateFilterPreset = 'thisMonth';
  customFrom: string = new Date().toISOString();
  customTo: string = new Date().toISOString();

  categories: Category[] = [];
  accounts: Account[] = [];
  selectedCategoryType: CategoryType | null = null;
  selectedCategoryId: number | null = null;
  selectedAccountId: number | null = null;

  constructor(
    private readonly categoriesService: CategoriesService,
    private readonly accountsService: AccountsService
  ) {
    addIcons({ calendarOutline, calendarSharp, pricetagsOutline, swapVerticalOutline, walletOutline });
    }

  ngOnInit(): void {
    this.selectedPreset = this.defaultPreset;
    this.selectedCategoryType = this.categoryType ?? null;

    if (this.showCategory) {
      this.loadCategories();
    }

    if (this.showAccount) {
      this.loadAccounts();
    }

    this.emitFilter(); // emit default filter immediately so parent gets initial data
  }

  private loadAccounts(): void {
    this.accountsService.getAccounts().subscribe({
      next: (accounts) => {
        const seen = new Set<string>();
        this.accounts = (accounts ?? []).filter(account => {
          const key = (account.name ?? '').trim().toLowerCase();
          if (!key || seen.has(key)) return false;
          seen.add(key);
          return true;
        });
      },
      error: (error) => {
        console.error('Failed to load accounts', error);
      }
    });
  }

  onAccountChange(): void {
    this.emitFilter();
  }

  private loadCategories(): void {
    const currentType = this.categoryType ?? this.selectedCategoryType;
    const request$ = currentType
      ? this.categoriesService.getCategoriesByType(currentType)
      : this.categoriesService.getCategories();

    request$.subscribe({
      next: (categories) => {
        // Show each category name once in the filter list.
        const seen = new Set<string>();
        this.categories = categories.filter(category => {
          const key = (category.name ?? '').trim().toLowerCase();
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
      },
      error: (error) => {
        console.error('Failed to load categories', error);
      }
    });
  }

  onPresetChange(): void {
    if (this.selectedPreset === 'custom') {
      return;
    }

    this.emitFilter();
  }

  onCustomDateChange(): void {
    if (this.selectedPreset === 'custom') {
      this.emitFilter();
    }
  }

  onCategoryTypeChange(): void {
    this.selectedCategoryId = null;
    this.loadCategories();
    this.emitFilter();
  }

  onCategoryChange(): void {
    this.emitFilter();
  }

  get headline(): string {
    return this.categoryType ?? this.selectedCategoryType ?? 'Filters';
  }

  private emitFilter(): void {
    const dateRange = this.calculateDateRange(this.selectedPreset);

    this.filterChange.emit({
      preset: this.selectedPreset,
      dateRange,
      categoryId: this.selectedCategoryId,
      categoryName: this.categories.find(c => c.id === this.selectedCategoryId)?.name ?? null,
      categoryType: this.categoryType ?? this.selectedCategoryType ?? null,
      accountId: this.selectedAccountId,
      accountName: this.accounts.find(a => a.id === this.selectedAccountId)?.name ?? null
    });
  }

  private calculateDateRange(preset: DateFilterPreset): DateRange {
    const now = new Date();
    let from: Date;
    let to: Date;

    switch (preset) {
      case 'thisMonth':
        from = new Date(now.getFullYear(), now.getMonth(), 1);
        to = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
        break;

      case 'lastMonth':
        from = new Date(now.getFullYear(), now.getMonth() - 1, 1);
        to = new Date(now.getFullYear(), now.getMonth(), 0, 23, 59, 59);
        break;

      case 'thisYear':
        from = new Date(now.getFullYear(), 0, 1);
        to = new Date(now.getFullYear(), 11, 31, 23, 59, 59);
        break;

      case 'lastYear':
        from = new Date(now.getFullYear() - 1, 0, 1);
        to = new Date(now.getFullYear() - 1, 11, 31, 23, 59, 59);
        break;

      case 'custom':
        from = new Date(this.customFrom);
        to = new Date(this.customTo);
        break;

      default:
        from = new Date(now.getFullYear(), now.getMonth(), 1);
        to = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);
    }

    return {
      from: from.toISOString(),
      to: to.toISOString()
    };
  }
}
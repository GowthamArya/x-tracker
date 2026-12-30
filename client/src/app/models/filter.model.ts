export type DateFilterPreset = 'thisWeek' | 'thisMonth' | 'lastMonth' | 'thisYear' | 'lastYear' | 'custom';

export interface DateRange {
  from: string;
  to: string;
}

export interface FilterValue {
  preset: DateFilterPreset;
  dateRange: DateRange;
  categoryId: number | null;
  categoryName?: string | null;
  categoryType: 'income' | 'expense' | null;
  accountId?: number | null;
  accountName?: string | null;
}

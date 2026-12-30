import { Component, inject } from '@angular/core';
import { IonContent, IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonModal, IonIcon, IonBackButton } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { calendarOutline, checkmarkOutline, chevronBackOutline, chevronForwardOutline, optionsOutline, refreshOutline } from 'ionicons/icons';
import { ReportsService, AccountReport, CategoryReport, ReportBucket, ReportSummary, ReportTransaction } from '../../services/reports.service';
import { FilterValue } from '../../models/filter.model';
import { FilterPage } from '../filters/filters.page';
import { PageRefresherComponent } from '../../components/page-refresher/page-refresher.component';
import { ReportTrendChartComponent } from './report-trend-chart.component';
import { MoneyPipe } from '../../pipes/money.pipe';
import { CurrencyService } from '../../services/currency.service';
interface CalendarDay { date: string; day: number; income: number; expense: number; net: number; isToday: boolean; hasData: boolean; }
@Component({ selector: 'app-reports', templateUrl: './reports.page.html', styleUrls: ['./reports.page.scss'], imports: [IonContent, IonHeader, IonToolbar, IonTitle, IonButtons, IonButton, IonModal, IonIcon, MoneyPipe, FilterPage, PageRefresherComponent, ReportTrendChartComponent, IonBackButton] })
export class ReportsPage {
  private readonly currency = inject(CurrencyService);
  filter: FilterValue | null = null; summary: ReportSummary | null = null; loading = false; error = ''; filtersOpen = false; chartPeriod: 'week' | 'month' = 'month'; displayedMonth = new Date(); calendarWeeks: Array<Array<CalendarDay | null>> = []; selectedDate = ''; selectedTransactions: ReportTransaction[] = []; private weekOffset = 0;
  constructor(private readonly reports: ReportsService) {
    addIcons({ calendarOutline, checkmarkOutline, chevronBackOutline, chevronForwardOutline, optionsOutline, refreshOutline });
  }
  ionViewWillEnter(): void { if (!this.filter) { const now = new Date(), from = new Date(now.getFullYear(), now.getMonth(), 1), to = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59); this.filter = { preset: 'thisMonth', dateRange: { from: from.toISOString(), to: to.toISOString() }, categoryId: null, categoryType: null }; } this.load(); }
  onFilterChange(filter: FilterValue): void { this.filter = filter; this.chartPeriod = filter.preset === 'thisWeek' ? 'week' : 'month'; this.weekOffset = 0; this.load(); }
  openFilters(): void { this.filtersOpen = true; }
  selectChartPeriod(period: 'week' | 'month'): void {
    this.chartPeriod = period;
    this.weekOffset = 0;
    if (period === 'week') {
      this.setReportWeek();
      return;
    }

    const now = new Date();
    const from = new Date(now.getFullYear(), now.getMonth(), 1);
    const to = new Date(now.getFullYear(), now.getMonth() + 1, 0);
    this.filter = {
      ...(this.filter ?? { categoryId: null, categoryType: null }),
      preset: 'thisMonth',
      dateRange: { from: this.toUtcIso(from), to: this.toUtcIso(to, true) },
    };
    this.load();
  }
  changeWeek(offset: number): void {
    this.weekOffset = Math.min(0, this.weekOffset + offset);
    this.setReportWeek();
  }
  private setReportWeek(): void {
    const now = new Date();
    const from = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7) + this.weekOffset * 7);
    const to = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 6);
    this.filter = {
      ...(this.filter ?? { categoryId: null, categoryType: null }),
      preset: 'thisWeek',
      dateRange: { from: this.toUtcIso(from), to: this.toUtcIso(to, true) },
    };
    this.load();
  }
  get monthLabel(): string { return this.displayedMonth.toLocaleDateString('en-IN', { month: 'long', year: 'numeric' }); }
  get categories(): CategoryReport[] { return this.summary?.expenseCategories ?? []; }
  get accountReports(): AccountReport[] { return this.summary?.accountReports ?? []; }
  get selectedDateLabel(): string {
    if (!this.selectedDate) return '';
    const [year, month, day] = this.selectedDate.split('-').map(Number);
    return new Date(year, month - 1, day).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
  }
  previousMonth(): void { this.setCalendarMonth(-1); }
  nextMonth(): void { this.setCalendarMonth(1); }
  resetToCurrentMonth(): void { this.setCalendarMonth(0, true); }
  selectDay(day: CalendarDay): void { this.selectedDate = day.date; this.selectedTransactions = (this.summary?.transactions ?? []).filter(x => x.date.slice(0, 10) === day.date); }
  private load(): void {
    if (!this.filter) return;

    this.loading = true;
    this.error = '';

    this.reports.getSummary(this.filter).subscribe({
      next: (s) => {
        this.summary = s;
        this.loading = false;

        // Keep the calendar on the currently relevant month.
        // Do not use summary.from because the report range may start
        // in the previous month (e.g. week boundary).
        if (this.filter?.preset === 'thisMonth') {
          const now = new Date();
          this.displayedMonth = new Date(
            now.getFullYear(),
            now.getMonth(),
            1
          );
        } else {
          // For custom ranges, use the first date from the report range.
          const [year, month] = s.from.split('-').map(Number);
          this.displayedMonth = new Date(year, month - 1, 1);
        }

        this.buildCalendar();
      },

      error: () => {
        this.loading = false;
        this.error = 'We could not load reports. Please try again.';
      }
    });
  }
  private setCalendarMonth(offset: number, current = false): void {
    const base = current ? new Date() : this.displayedMonth;
    const month = new Date(base.getFullYear(), base.getMonth() + offset, 1);
    const lastDay = new Date(month.getFullYear(), month.getMonth() + 1, 0);
    this.filter = {
      ...(this.filter ?? { categoryId: null, categoryType: null }),
      preset: current ? 'thisMonth' : 'custom',
      dateRange: { from: this.toUtcIso(month), to: this.toUtcIso(lastDay, true) },
    };
    this.selectedDate = '';
    this.selectedTransactions = [];
    this.load();
  }
  private toUtcIso(date: Date, endOfDay = false): string {
    return new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate(), endOfDay ? 23 : 0, endOfDay ? 59 : 0, endOfDay ? 59 : 0)).toISOString();
  }
  private buildCalendar(): void {
    const year = this.displayedMonth.getFullYear();
    const month = this.displayedMonth.getMonth();

    const firstDayOfMonth = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const today = this.formatDate(new Date());

    const dailyTotals = this.createDailyTotalsMap();

    const days = this.createCalendarDays(
      year,
      month,
      daysInMonth,
      today,
      dailyTotals
    );

    this.calendarWeeks = this.groupIntoWeeks(
      days,
      firstDayOfMonth
    );
  }

  private createDailyTotalsMap(): Map<string, ReportBucket> {
    return new Map(
      (this.summary?.dailyTotals ?? []).map(item => [
        item.date.slice(0, 10),
        item
      ])
    );
  }

  private createCalendarDays(
    year: number,
    month: number,
    daysInMonth: number,
    today: string,
    dailyTotals: Map<string, ReportBucket>
  ): CalendarDay[] {
    return Array.from({ length: daysInMonth }, (_, index) => {
      const day = index + 1;

      const date = [
        year,
        String(month + 1).padStart(2, '0'),
        String(day).padStart(2, '0')
      ].join('-');

      const totals = dailyTotals.get(date);
      const income = totals?.income ?? 0;
      const expense = totals?.expenses ?? 0;

      return {
        date,
        day,
        income,
        expense,
        net: income - expense,
        isToday: date === today,
        hasData: !!totals && (income > 0 || expense > 0)
      };
    });
  }

  private groupIntoWeeks(
    days: CalendarDay[],
    firstDayOfMonth: number
  ): Array<Array<CalendarDay | null>> {
    const weeks: Array<Array<CalendarDay | null>> = [];

    let week: Array<CalendarDay | null> = Array(firstDayOfMonth).fill(null);

    for (const day of days) {
      week.push(day);

      if (week.length === 7) {
        weeks.push(week);
        week = [];
      }
    }

    if (week.length > 0) {
      while (week.length < 7) {
        week.push(null);
      }

      weeks.push(week);
    }

    return weeks;
  }

  private formatDate(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');

    return `${year}-${month}-${day}`;
  }
  get trend(): ReportBucket[] {
    if (!this.summary) return [];
    return this.chartPeriod === 'week' ? this.summary.dailyTotals : this.summary.weeklyTotals;
  }

  get trendRows(): ReportBucket[] {
    if (!this.summary) return [];
    return this.chartPeriod === 'week' ? this.summary.dailyTotals : this.summary.weeklyTotals;
  }

  get canGoToNextWeek(): boolean {
    return this.weekOffset < 0;
  }

  get trendTitle(): string {
    return this.chartPeriod === 'week' ? 'Daily trend' : 'Weekly trend';
  }

  get trendDescription(): string {
    return this.chartPeriod === 'week' ? 'Daily income and spending' : 'Weekly income and spending';
  }

  get maxTrend(): number {
    return Math.max(
      1,
      ...this.trendRows.map(item => item.income),
      ...this.trendRows.map(item => item.expenses)
    );
  }

  formatTrendDate(date: string): string {
    const value = date.slice(0, 10);
    const [year, month, day] = value.split('-').map(Number);

    const start = new Date(year, month - 1, day);

    if (this.chartPeriod === 'week') {
      return start.toLocaleDateString('en-IN', {
        weekday: 'short',
        day: 'numeric',
        month: 'short'
      });
    }

    const end = new Date(start);
    end.setDate(end.getDate() + 6);
    const first = new Date(`${this.summary?.from ?? ''}T00:00:00`);
    const index = this.trendRows.findIndex(row => row.date.slice(0, 10) === value) + 1;
    const rangeStart = start < first ? first : start;
    const last = new Date(`${this.summary?.to ?? ''}T00:00:00`);
    const rangeEnd = end > last ? last : end;
    const dateRange = `${rangeStart.getDate()}–${rangeEnd.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}`;
    return `Week ${index}: ${dateRange}`;
  }

  formatAmount(amount: number): string {
    return this.currency.symbol() + amount.toLocaleString('en-IN', {
      maximumFractionDigits: 0
    });
  }
}

import { Component, OnDestroy } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { MoneyPipe } from '../../pipes/money.pipe';
import { transactionIcon } from '../../utils/transaction-icon';
import { resolveAvatar } from '../../utils/avatar';
import { RouterLink } from '@angular/router';

import {
  IonContent,
  IonHeader,
  IonToolbar,
  IonButton,
  IonIcon,
  IonButtons,
  IonSkeletonText
} from '@ionic/angular/standalone';
import { AlertController } from '@ionic/angular/standalone';

import { addOutline, airplaneOutline, alertCircleOutline, arrowUpOutline, checkmarkCircleOutline, chevronDownOutline, chevronForwardOutline, chevronUpOutline, downloadOutline, logOutOutline, receiptOutline, refreshOutline, shieldCheckmarkOutline, syncCircleOutline } from 'ionicons/icons';

import { DashboardCategory, DashboardService } from '../../services/dashboard.service';
import { PageRefresherComponent } from '../../components/page-refresher/page-refresher.component';
import { AuthService } from '../../services/auth.service';
import { Transaction } from '../../models/transaction.model';
import { CurrentUser } from '../../services/auth.service';
import { addIcons } from 'ionicons';
import { AppRelease, AppReleaseCheck } from '../../services/app-release.service';
import { AppUpdateService } from '../../services/app-update.service';
import { PlatformService } from '../../services/platform.service';
import { GoldPrice, GoldPriceService, GoldRatePoint } from '../../services/gold-price.service';
import { Subscription, interval } from 'rxjs';
import { GoldHistoryChartComponent } from './gold-history-chart.component';

@Component({
  selector: 'app-dashboard',
  templateUrl: './dashboard.page.html',
  styleUrls: ['./dashboard.page.scss'],
  imports: [
    IonContent,
    IonHeader,
    IonToolbar,
    DecimalPipe,
    MoneyPipe,
    RouterLink,
    IonButton,
    IonIcon,
    IonButtons,
    IonSkeletonText,
    GoldHistoryChartComponent,
    PageRefresherComponent,
  ],
})
export class DashboardPage implements OnDestroy {

  transactions: Transaction[] = [];

  isLoggedIn = false;
  user: CurrentUser | null = null;

  monthIncome = 0;
  monthExpenses = 0;
  monthTransactionCount = 0;
  monthLabel = '';
  topCategories: DashboardCategory[] = [];
  loading = true;
  loadError = '';
  greeting = '';
  appRelease: AppRelease | null = null;
  appUpdateAvailable = false;
  appIsUpToDate = false;
  appInstallLoading = false;
  appInstallMessage = '';
  goldPrice: GoldPrice | null = null;
  goldPriceLoading = false;
  goldPriceError = '';
  showMetalHistory = false;
  private goldPriceSubscription?: Subscription;
  constructor(
    private readonly dashboardService: DashboardService,
    private readonly authService: AuthService,
    readonly platform: PlatformService,
    private readonly appUpdate: AppUpdateService,
    private readonly alerts: AlertController,
    private readonly gold: GoldPriceService
  ) {
    addIcons({ addOutline, airplaneOutline, alertCircleOutline, arrowUpOutline, checkmarkCircleOutline, chevronDownOutline, chevronForwardOutline, chevronUpOutline, downloadOutline, logOutOutline, receiptOutline, refreshOutline, shieldCheckmarkOutline, syncCircleOutline });
    this.setGreeting();
  }

  ionViewWillEnter(): void {
    this.checkAuthentication();
    if (!this.goldPriceSubscription) {
      this.loadGoldPrice();
      this.goldPriceSubscription = interval(300000).subscribe(() => this.loadGoldPrice());
    }
  }

  ngOnDestroy(): void { this.goldPriceSubscription?.unsubscribe(); }

  get metalHistory(): GoldRatePoint[] {
    return this.goldPrice?.history ?? [];
  }

  get hasGoldHistory(): boolean {
    return this.metalHistory.filter(point => point.price24K > 0).length > 1;
  }

  get hasSilverHistory(): boolean {
    return this.metalHistory.filter(point => (point.priceSilverPerKg ?? 0) > 0).length > 1;
  }

  private loadGoldPrice(): void {
    this.goldPriceLoading = true;
    this.gold.getSpotPrice().subscribe({
      next: price => {
        this.goldPrice = price;
        this.goldPriceError = '';
        this.goldPriceLoading = false;
      },
      error: error => {
        this.goldPrice = null;
        this.goldPriceError = 'Live metal rates are temporarily unavailable.';
        this.goldPriceLoading = false;
        console.warn('Live gold price is temporarily unavailable.', error);
      },
    });
  }

  private checkAuthentication(): void {

    this.authService.getCurrentUser({ skipLoader: true })
      .subscribe({
        next: (user) => {

          const loggedIn = user !== null;
          this.user = user;

          this.isLoggedIn = loggedIn;

          if (loggedIn) {
            this.loadDashboard();
            void this.loadAppRelease();
          }

        },
        error: () => {
          this.isLoggedIn = false;
          this.loading = false;
        }
      });
  }
  private setGreeting(): void {
    const hour = new Date().getHours();

    if (hour < 12) {
      this.greeting = 'Good morning';
    } else if (hour < 17) {
      this.greeting = 'Good afternoon';
    } else {
      this.greeting = 'Good evening';
    }
  }
  loadDashboard(): void {
    this.loading = true;
    this.loadError = '';
    this.dashboardService.getSummary().subscribe({
      next: summary => {
        this.transactions = summary.recent;
        this.monthIncome = summary.monthIncome;
        this.monthExpenses = summary.monthExpenses;
        this.monthTransactionCount = summary.monthTransactionCount;
        this.monthLabel = summary.monthLabel;
        this.topCategories = summary.topCategories;
        this.loading = false;
      },
      error: error => {
        this.loading = false;
        this.loadError = 'We could not load your summary. Check your connection and try again.';
        console.error('Failed to load dashboard summary', error);
      }
    });
  }

  get monthBalance(): number {
    return this.monthIncome - this.monthExpenses;
  }

  get expenseShare(): number {
    const total = this.monthIncome + this.monthExpenses;
    return total > 0 ? Math.round((this.monthExpenses * 100) / total) : 0;
  }

  get savingsRate(): number {
    if (this.monthIncome <= 0) return 0;
    return Math.round(((this.monthIncome - this.monthExpenses) * 100) / this.monthIncome);
  }

  formatTxDate(value: string): string {
    if (!value) return '';
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  }

  private async loadAppRelease(): Promise<void> {
    if (!this.platform.showAndroidInstall && !this.platform.isAndroidApp) return;

    try {
      const result = await this.appUpdate.load();
      if (!result) return;

      if ('updateAvailable' in result) {
        const check = result as AppReleaseCheck;
        this.appRelease = check.latest;
        this.appUpdateAvailable = check.updateAvailable;
        this.appIsUpToDate = !check.updateAvailable;
        if (check.updateAvailable) await this.showUpdateAlert(check);
      } else {
        this.appRelease = result as AppRelease;
      }
    } catch (error) {
      console.error('Failed to load Android release information', error);
      this.appInstallMessage = 'Release information is unavailable right now.';
    }
  }

  async installOrUpdate(): Promise<void> {
    if (!this.appRelease) return;
    this.appInstallLoading = true;
    this.appInstallMessage = '';

    try {
      await this.appUpdate.installUpdate(this.appRelease);
      if (this.platform.isAndroidApp) {
        this.appInstallMessage = 'The Android package installer has opened.';
      }
    } catch (error) {
      console.error('Android app update failed', error);
      this.appInstallMessage =
        error instanceof Error
          ? error.message
          : 'The update could not be downloaded.';
    } finally {
      this.appInstallLoading = false;
    }
  }

  private async showUpdateAlert(check: AppReleaseCheck): Promise<void> {
    const alert = await this.alerts.create({
      header: `X-Tracker ${check.latest.versionName} is available`,
      message: check.latest.releaseNotes || 'A newer version of X-Tracker is ready.',
      backdropDismiss: !check.isMandatory,
      buttons: check.isMandatory
        ? [{ text: 'Update now', handler: () => void this.installOrUpdate() }]
        : [
            { text: 'Later', role: 'cancel' },
            { text: 'Update now', handler: () => void this.installOrUpdate() }
          ]
    });
    await alert.present();
  }

  logout(): void {
    this.authService.logout().subscribe({
    next: () => {
        return window.location.href = '/login';
    },
    error: error => {
        console.error('Logout failed', error);
    }
    });
  }

  /**
   * A picture that shows what the transaction was for.
   */
  categoryIcon(transaction: Transaction): string {
    return transactionIcon(transaction.categoryName, transaction.title, transaction.type);
  }

  get hasProfilePhoto(): boolean {
    return Boolean(this.user?.photoUrl?.trim());
  }

  get profileAvatar(): string {
    return resolveAvatar(this.user?.photoUrl, this.user?.id || this.user?.email || this.user?.name);
  }
}

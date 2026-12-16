import { Component, OnDestroy } from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';

import {
  IonContent,
  IonHeader,
  IonToolbar,
  IonButton,
  IonIcon,
  IonButtons
} from '@ionic/angular/standalone';
import { AlertController } from '@ionic/angular/standalone';

import { addOutline, airplaneOutline, arrowUpOutline, checkmarkCircleOutline, chevronDownOutline, chevronUpOutline, downloadOutline, logOutOutline, refreshOutline, shieldCheckmarkOutline, syncCircleOutline } from 'ionicons/icons';

import { DashboardService } from '../../services/dashboard.service';
import { AuthService } from '../../services/auth.service';
import { Transaction } from '../../models/transaction.model';
import { CurrentUser } from '../../services/auth.service';
import { addIcons } from 'ionicons';
import { PageRefresherComponent } from '../../components/page-refresher/page-refresher.component';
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
    RouterLink,
    IonButton,
    IonIcon,
    IonButtons,
    GoldHistoryChartComponent,
  ],
})
export class DashboardPage implements OnDestroy {

  transactions: Transaction[] = [];

  isLoggedIn = false;
  user: CurrentUser | null = null;

  totalIncome = 0;
  totalExpenses = 0;
  balance = 0;
  greeting = '';
  appRelease: AppRelease | null = null;
  appUpdateAvailable = false;
  appIsUpToDate = false;
  appInstallLoading = false;
  appInstallMessage = '';
  goldPrice: GoldPrice | null = null;
  goldPriceLoading = false;
  goldPriceError = '';
  selectedMetal: 'gold' | 'silver' = 'gold';
  selectedMetalRange: 'week' | 'month' = 'month';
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
    addIcons({ addOutline, airplaneOutline, arrowUpOutline, checkmarkCircleOutline, chevronDownOutline, chevronUpOutline, downloadOutline, logOutOutline, refreshOutline, shieldCheckmarkOutline, syncCircleOutline });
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

  setSelectedMetal(metal: 'gold' | 'silver'): void { this.selectedMetal = metal; }
  setSelectedMetalRange(range: 'week' | 'month'): void { this.selectedMetalRange = range; }

  get metalHistory(): GoldRatePoint[] {
    if (!this.goldPrice) return [];
    if (this.selectedMetalRange === 'month') return this.goldPrice.history;

    const today = this.getIndiaDateKey();
    const startDate = new Date(`${today}T00:00:00Z`);
    startDate.setUTCDate(startDate.getUTCDate() - 6);
    const start = startDate.toISOString().slice(0, 10);
    return this.goldPrice.history.filter(point => point.date >= start && point.date <= today);
  }

  private getIndiaDateKey(): string {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).formatToParts(new Date());
    const year = parts.find(part => part.type === 'year')?.value ?? '';
    const month = parts.find(part => part.type === 'month')?.value ?? '';
    const day = parts.find(part => part.type === 'day')?.value ?? '';
    return `${year}-${month}-${day}`;
  }

  get hasMetalHistory(): boolean {
    return this.selectedMetal === 'gold'
      ? this.metalHistory.some(point => point.price24K > 0)
      : this.metalHistory.some(point => (point.priceSilverPerKg ?? 0) > 0);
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

    this.authService.getCurrentUser()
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
  private loadDashboard(): void {
    this.dashboardService.getSummary().subscribe({
      next: summary => {
        this.transactions = summary.recent;
        this.totalIncome = summary.income;
        this.totalExpenses = summary.expenses;
        this.balance = summary.balance;
      },
      error: error => console.error('Failed to load dashboard summary', error)
    });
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

  get profileAvatar(): string | null {
    return this.user?.photoUrl?.trim() || null;
  }

  get profileInitial(): string {
    return (this.user?.name || this.user?.email || 'X').trim().charAt(0).toUpperCase();
  }
}

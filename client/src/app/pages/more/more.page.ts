import { AfterViewInit, Component, DestroyRef, OnInit, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { forkJoin } from 'rxjs';
import {
  AlertController,
  IonBackButton,
  IonButton,
  IonButtons,
  IonContent,
  IonHeader,
  IonIcon,
  IonItem,
  IonLabel,
  IonList,
  IonListHeader,
  IonModal,
  IonSelect,
  IonSelectOption,
  IonTitle,
  IonToggle,
  IonToolbar,
  ToastController
} from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import {
  alertCircleOutline,
  cashOutline,
  chevronForwardOutline,
  codeDownloadOutline,
  downloadOutline,
  logoGoogle,
  mailOutline,
  moonOutline,
  notificationsOutline,
  phonePortraitOutline,
  receiptOutline,
  refreshOutline,
  shieldCheckmarkOutline,
  trashOutline,
  walletOutline
} from 'ionicons/icons';
import { AuthService, CurrentUser } from '../../services/auth.service';
import { TransactionsService } from '../../services/transactions.service';
import { TripsService } from '../../services/trips.service';
import { ThemeService } from '../../services/theme.service';
import { CurrencyService } from '../../services/currency.service';
import { GmailConnection, GmailService } from '../../services/gmail.service';
import { PageRefresherComponent } from '../../components/page-refresher/page-refresher.component';
import { PlatformService } from '../../services/platform.service';
import { ShortcutService, ShortcutTokenStatus } from '../../services/shortcut.service';
import { environment } from '../../../environments/environment';
import { AppRelease, AppReleaseCheck } from '../../services/app-release.service';
import { AppUpdateService } from '../../services/app-update.service';
import { App } from '@capacitor/app';
import { APP_VERSION } from '../../../environments/app-version';
import { AvatarOption, PROFILE_PRESETS, isValidPhotoUrl, resolveAvatar } from '../../utils/avatar';

interface AppNotification {
  title: string;
  message: string;
  read: boolean;
}

@Component({
  selector: 'app-more',
  templateUrl: './more.page.html',
  styleUrls: ['./more.page.scss'],
  standalone: true,
  imports: [
    DatePipe,
    IonContent,
    IonHeader,
    IonTitle,
    IonToolbar,
    IonButtons,
    IonBackButton,
    IonList,
    IonListHeader,
    IonItem,
    IonLabel,
    IonIcon,
    IonToggle,
    IonSelect,
    IonSelectOption,
    IonButton,
    RouterLink,
    IonModal,
    PageRefresherComponent
  ]
})
export class MorePage implements OnInit, AfterViewInit {
  user: CurrentUser | null = null;
  darkMode = false;
  currency = '₹';
  notificationsOpen = false;
  gmailConnections: GmailConnection[] = [];
  syncingGmailId: number | null = null;
  notifications: AppNotification[] = [
    { title: 'Welcome to X-Tracker', message: 'Your spending insights and trip activity will appear here.', read: false }
  ];
  readonly isIosShortcutSection: boolean;
  readonly shortcutICloudUrl = environment.shortcutICloudUrl;
  shortcutTokenStatus: ShortcutTokenStatus = { valid: false, expiresAt: null };
  shortcutTokenLoading = false;
  generatingShortcutToken = false;
  shortcutTokenOnce: string | null = null;
  shortcutTokenCopied = false;
  appRelease: AppRelease | null = null;
  appUpdateAvailable = false;
  appReleaseLoading = false;
  appInstallLoading = false;
  appVersion = APP_VERSION;
  refreshingAppFiles = false;
  readonly presetPictures: AvatarOption[] = PROFILE_PRESETS;
  profileEditOpen = false;
  editName = '';
  editPhotoUrl = '';
  profileError = '';
  savingProfile = false;

  private readonly destroyRef = inject(DestroyRef);

  constructor(
    private readonly auth: AuthService,
    private readonly router: Router,
    private readonly alerts: AlertController,
    private readonly toast: ToastController,
    private readonly transactions: TransactionsService,
    private readonly trips: TripsService,
    private readonly theme: ThemeService,
    private readonly currencyService: CurrencyService,
    private readonly gmail: GmailService,
    private readonly route: ActivatedRoute,
    readonly platform: PlatformService,
    private readonly shortcut: ShortcutService,
    private readonly appUpdate: AppUpdateService
  ) {
    this.isIosShortcutSection = this.platform.isIos;
    addIcons({
      alertCircleOutline,
      cashOutline,
      chevronForwardOutline,
      codeDownloadOutline,
      downloadOutline,
      logoGoogle,
      mailOutline,
      moonOutline,
      notificationsOutline,
      phonePortraitOutline,
      receiptOutline,
      refreshOutline,
      shieldCheckmarkOutline,
      trashOutline,
      walletOutline
    });
  }

  ngAfterViewInit(): void {
    this.route.fragment
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(fragment => {
        if (fragment !== 'sync') return;
        setTimeout(() => {
          document.getElementById('sync')?.scrollIntoView({
            behavior: 'smooth',
            block: 'start'
          });
        }, 300);
      });
  }

  ngOnInit(): void {
    this.darkMode = this.theme.getTheme() === 'dark';
    this.currency = this.currencyService.symbol();
    this.theme.initialize();
    this.auth.getCurrentUser({ skipLoader: true }).subscribe(user => this.user = user);
    if (this.platform.isAndroidApp || this.platform.showAndroidInstall) this.loadAndroidRelease();
    void this.loadInstalledAppVersion();
    const saved = localStorage.getItem('xtracker-notifications');
    if (saved) {
      try { this.notifications = JSON.parse(saved); } catch { /* reset invalid local data */ }
    }
    if (this.isIosShortcutSection) this.loadShortcutTokenStatus();
  }

  ionViewWillEnter(): void {
    this.loadGmailConnections();
  }

  private loadShortcutTokenStatus(): void {
    this.shortcutTokenLoading = true;
    this.shortcut.getTokenStatus().subscribe({
      next: status => {
        this.shortcutTokenStatus = status;
        this.shortcutTokenLoading = false;
      },
      error: () => {
        this.shortcutTokenLoading = false;
        this.showToast('Unable to check your Shortcut token.');
      }
    });
  }

  generateShortcutToken(): void {
    this.generatingShortcutToken = true;
    this.shortcutTokenOnce = null;
    this.shortcut.refreshToken().subscribe({
      next: result => {
        this.shortcutTokenOnce = result.token;
        this.shortcutTokenStatus = {
          valid: true,
          expiresAt: result.expiresAt
        };
        this.generatingShortcutToken = false;
        this.showToast('Token created. Copy it now; it will not be shown again.');
      },
      error: () => {
        this.generatingShortcutToken = false;
        this.showToast('Unable to generate a Shortcut token.');
      }
    });
  }

  async copyShortcutToken(): Promise<void> {
    if (!this.shortcutTokenOnce) return;
    try {
      await navigator.clipboard.writeText(this.shortcutTokenOnce);
      this.shortcutTokenCopied = true;
      setTimeout(() => this.shortcutTokenCopied = false, 1800);
    } catch {
      this.showToast('Clipboard access is unavailable. Select and copy the token manually.');
    }
  }

  loadGmailConnections(): void {
    this.gmail.getConnections().subscribe({
      next: connections => this.gmailConnections = connections,
      error: () => this.gmailConnections = []
    });
  }

  connectGmail(): void {
    window.location.assign(this.gmail.connectUrl());
  }

  syncGmail(connection: GmailConnection): void {
    this.syncingGmailId = connection.id;
    this.gmail.sync(connection.id).subscribe({
      next: result => {
        this.syncingGmailId = null;
        this.showToast(result.autoAdded
          ? `${result.autoAdded} transaction${result.autoAdded === 1 ? '' : 's'} added${result.pending ? `, ${result.pending} need review` : ''}.`
          : (result.pending ? `${result.pending} email${result.pending === 1 ? '' : 's'} need review.` : 'No new transaction emails found.'));
        this.loadGmailConnections();
      },
      error: error => {
        this.syncingGmailId = null;
        this.showToast(error?.error?.message || 'Gmail sync failed.');
        this.loadGmailConnections();
      }
    });
  }

  disconnectGmail(connection: GmailConnection): void {
    this.gmail.disconnect(connection.id).subscribe({
      next: () => {
        this.gmailConnections = this.gmailConnections.filter(item => item.id !== connection.id);
        this.showToast('Gmail disconnected.');
      },
      error: () => this.showToast('Unable to disconnect Gmail.')
    });
  }

  toggleTheme(event: CustomEvent): void {
    this.darkMode = Boolean(event.detail?.checked);
    this.theme.setTheme(this.darkMode ? 'dark' : 'light');
  }

  setCurrency(event: CustomEvent): void {
    this.currencyService.setSymbol(event.detail.value);
    this.currency = this.currencyService.symbol();
  }

  openNotifications(): void {
    this.notificationsOpen = true;
    this.notifications = this.notifications.map(item => ({ ...item, read: true }));
    localStorage.setItem('xtracker-notifications', JSON.stringify(this.notifications));
  }

  openEditProfile(): void {
    this.editName = this.user?.name ?? '';
    this.editPhotoUrl = this.user?.photoUrl?.trim() ?? '';
    this.profileError = '';
    this.profileEditOpen = true;
  }

  closeProfileEditor(): void {
    this.profileEditOpen = false;
    this.savingProfile = false;
    this.profileError = '';
  }

  onEditName(event: Event): void {
    this.editName = (event.target as HTMLInputElement).value;
  }

  onEditPhotoUrl(event: Event): void {
    this.editPhotoUrl = (event.target as HTMLInputElement).value;
  }

  choosePreset(url: string): void {
    this.editPhotoUrl = url;
    this.profileError = '';
  }

  saveProfile(): void {
    if (this.savingProfile) return;
    const name = this.editName.trim();
    if (!name || name.length > 100) {
      this.profileError = 'Enter a name between 1 and 100 characters.';
      return;
    }
    const photoUrl = this.editPhotoUrl.trim();
    if (photoUrl && (!isValidPhotoUrl(photoUrl) || photoUrl.length > 500)) {
      this.profileError = 'Enter a valid image URL that starts with http:// or https://.';
      return;
    }
    this.savingProfile = true;
    this.profileError = '';
    this.auth.updateProfile(name, photoUrl).subscribe({
      next: user => {
        this.user = user;
        this.savingProfile = false;
        this.profileEditOpen = false;
        this.showToast('Profile updated.');
      },
      error: () => {
        this.savingProfile = false;
        this.profileError = 'Unable to update your profile. Check the URL and try again.';
      }
    });
  }

  private async loadAndroidRelease(): Promise<void> {
    this.appReleaseLoading = true;
    try {
      const result = await this.appUpdate.load();
      if (result && 'updateAvailable' in result) {
        const check = result as AppReleaseCheck;
        this.appRelease = check.latest;
        this.appUpdateAvailable = check.updateAvailable;
      } else {
        this.appRelease = result as AppRelease | null;
      }
    } catch (error) {
      console.error('Unable to load Android app release information', error);
    } finally {
      this.appReleaseLoading = false;
    }
  }

  private async loadInstalledAppVersion(): Promise<void> {
    if (!this.platform.isNativeApp) return;
    try {
      const info = await App.getInfo();
      this.appVersion = info.version;
    } catch (error) {
      console.warn('Unable to read installed app version', error);
      this.appVersion = 'Unavailable';
    }
  }

  async installOrUpdateAndroid(): Promise<void> {
    if (!this.appRelease) {
      await this.loadAndroidRelease();
    }
    if (!this.appRelease) {
      this.showToast('Android app information is unavailable right now.');
      return;
    }

    this.appInstallLoading = true;
    try {
      await this.appUpdate.installUpdate(this.appRelease);
      if (this.platform.isAndroidApp) this.showToast('Android installer opened.');
    } catch (error) {
      this.showToast(error instanceof Error ? error.message : 'Unable to start the Android download.');
    } finally {
      this.appInstallLoading = false;
    }
  }

  async refreshAppFiles(): Promise<void> {
    if (this.refreshingAppFiles) return;
    this.refreshingAppFiles = true;

    try {
      if ('serviceWorker' in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(registrations.map(registration => registration.unregister()));
      }

      if ('caches' in window) {
        const cacheNames = await window.caches.keys();
        await Promise.all(cacheNames.map(cacheName => window.caches.delete(cacheName)));
      }

      const toast = await this.toast.create({
        message: 'Cached app files cleared. Reloading…',
        duration: 1600,
        position: 'bottom'
      });
      await toast.present();
      window.setTimeout(() => window.location.reload(), 250);
    } catch (error) {
      console.error('Unable to clear cached app files', error);
      this.refreshingAppFiles = false;
      this.showToast('Unable to refresh app files. Please reload the page.');
    }
  }

  get hasProfilePhoto(): boolean {
    return Boolean(this.user?.photoUrl?.trim());
  }

  get profileAvatar(): string {
    return resolveAvatar(this.user?.photoUrl, this.userSeed);
  }

  get previewAvatar(): string {
    return resolveAvatar(this.editPhotoUrl || this.user?.photoUrl, this.userSeed);
  }

  private get userSeed(): string {
    return this.user?.id || this.user?.email || this.user?.name || 'x-tracker';
  }

  get hasPendingGmailImports(): boolean {
    return this.gmailConnections.some(connection => connection.pendingImports > 0);
  }

  exportData(format: 'csv' | 'json'): void {
    forkJoin({ transactions: this.transactions.getTransactions(), trips: this.trips.getTrips() }).subscribe({
      next: ({ transactions, trips }) => {
        if (format === 'json') {
          this.download(JSON.stringify({ exportedAt: new Date().toISOString(), transactions, trips }, null, 2), 'xtracker-export.json', 'application/json');
          return;
        }
        const rows = transactions.map(tx => [tx.transactionDate, tx.type, tx.title, tx.categoryName, tx.accountName, tx.amount, tx.isJointAccount ? tx.addedByName : '']);
        const csv = [['Date', 'Type', 'Title', 'Category', 'Account', 'Amount', 'Added by'], ...rows]
          .map(row => row.map(value => `"${String(value ?? '').replace(/"/g, '""')}"`).join(','))
          .join('\n');
        this.download(csv, 'xtracker-transactions.csv', 'text/csv');
      },
      error: () => this.showToast('Unable to export data right now.')
    });
  }

  async logout(): Promise<void> {
    const alert = await this.alerts.create({
      header: 'Sign out?',
      message: 'Your data will remain safely stored.',
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Sign out',
          role: 'destructive',
          handler: () => this.auth.logout().subscribe({
            next: () => this.router.navigate(['/login']),
            error: () => this.showToast('Sign out failed. Please try again.')
          })
        }
      ]
    });
    await alert.present();
  }

  async deleteAccount(): Promise<void> {
    const alert = await this.alerts.create({
      header: 'Delete account?',
      message: 'This will permanently remove your profile, transactions, trips you created, and your membership data. This cannot be undone.',
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Delete account',
          role: 'destructive',
          handler: () => this.auth.deleteAccount().subscribe({
            next: () => this.router.navigate(['/login']),
            error: () => this.showToast('Unable to delete account right now.')
          })
        }
      ]
    });
    await alert.present();
  }

  private download(content: string, filename: string, type: string): void {
    const blob = new Blob([content], { type });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = filename;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  private showToast(message: string, duration = 1800): void {
    void this.toast.create({ message, duration, position: 'bottom' }).then(toast => toast.present());
  }
}

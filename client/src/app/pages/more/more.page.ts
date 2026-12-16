import { Component, OnDestroy, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, RouterLink } from '@angular/router';
import { catchError, firstValueFrom, forkJoin, of } from 'rxjs';
import { AlertController, IonBackButton, IonButton, IonButtons, IonCheckbox, IonContent, IonHeader, IonIcon, IonItem, IonLabel, IonList, IonListHeader, IonModal, IonSelect, IonSelectOption, IonTitle, IonToggle, IonToolbar, ToastController } from '@ionic/angular/standalone';
import { addIcons } from 'ionicons';
import { walletOutline, notificationsOutline, colorPaletteOutline, shieldCheckmarkOutline, logOutOutline, personCircleOutline, downloadOutline, cashOutline, chevronForwardOutline, trashOutline, settingsOutline, refreshOutline, chatbubbleEllipsesOutline } from 'ionicons/icons';
import { AuthService, CurrentUser } from '../../services/auth.service';
import { TransactionsService } from '../../services/transactions.service';
import { TripsService } from '../../services/trips.service';
import { ThemeService } from '../../services/theme.service';
import { GmailConnection, GmailService } from '../../services/gmail.service';
import { PageRefresherComponent } from '../../components/page-refresher/page-refresher.component';
import { PlatformService } from '../../services/platform.service';
import { ShortcutRules, ShortcutService, ShortcutTokenStatus } from '../../services/shortcut.service';
import { AndroidNotificationTrackingStatus, AndroidSmsService } from '../../services/android-sms.service';
import { environment } from '../../../environments/environment';
import { AppRelease, AppReleaseCheck } from '../../services/app-release.service';
import { AppUpdateService } from '../../services/app-update.service';
import { App } from '@capacitor/app';
import { PluginListenerHandle } from '@capacitor/core';
import appPackage from '../../../../package.json';


import { ActivatedRoute } from '@angular/router';

@Component({ selector: 'app-more', templateUrl: './more.page.html', styleUrls: ['./more.page.scss'], standalone: true, imports: [CommonModule, IonContent, IonHeader, IonTitle, IonToolbar, IonButtons, IonBackButton, IonList, IonListHeader, IonItem, IonLabel, IonIcon, IonToggle, IonSelect, IonSelectOption, IonButton, IonCheckbox, RouterLink, IonModal, PageRefresherComponent] })
export class MorePage implements OnInit, OnDestroy {
  user: CurrentUser | null = null;
  darkMode = false;
  currency = '₹';
  notificationsOpen = false;
  gmailConnections: GmailConnection[] = [];
  syncingGmailId: number | null = null;
  notifications = [
    { title: 'Welcome to X-Tracker', message: 'Your spending insights and trip activity will appear here.', read: false }
  ];
  readonly isIosShortcutSection: boolean;
  readonly shortcutICloudUrl = environment.shortcutICloudUrl;
  shortcutTokenStatus: ShortcutTokenStatus = { valid: false, expiresAt: null };
  shortcutTokenLoading = false;
  generatingShortcutToken = false;
  shortcutTokenOnce: string | null = null;
  shortcutTokenCopied = false;
  notificationRules: ShortcutRules = { sources: [], rules: [] };
  notificationTrackingStatus: AndroidNotificationTrackingStatus = { configured: false, accessEnabled: false, expiresAt: 0 };
  notificationTrackingBusy = false;
  savingNotificationSources = false;
  readonly notificationSourceOptions = [
    { id: 'sms', label: 'SMS and Messages' },
    { id: 'gmail', label: 'Gmail' },
    { id: 'mail', label: 'Other email apps' },
    { id: 'bank', label: 'Bank notifications' },
    { id: 'gpay', label: 'Google Pay' },
    { id: 'phonepe', label: 'PhonePe' },
    { id: 'paytm', label: 'Paytm' },
    { id: 'other', label: 'Other transaction apps' },
  ];
  appRelease: AppRelease | null = null;
  appUpdateAvailable = false;
  appReleaseLoading = false;
  appInstallLoading = false;
  appVersion = appPackage.version;
  refreshingAppFiles = false;
  private appStateListener?: PluginListenerHandle;

  constructor(
    private readonly auth: AuthService, 
    private readonly router: Router, 
    private readonly alerts: AlertController, 
    private readonly toast: ToastController, 
    private readonly transactions: TransactionsService, 
    private readonly trips: TripsService, 
    private readonly theme: ThemeService, 
    private readonly gmail: GmailService,
    private readonly route: ActivatedRoute,
    readonly platform: PlatformService,
    private readonly shortcut: ShortcutService,
    private readonly androidSms: AndroidSmsService,
    private readonly appUpdate: AppUpdateService) {
    this.isIosShortcutSection = this.platform.isIos;
    addIcons({ walletOutline, notificationsOutline, colorPaletteOutline, shieldCheckmarkOutline, logOutOutline, personCircleOutline, downloadOutline, cashOutline, chevronForwardOutline, trashOutline, settingsOutline, refreshOutline, chatbubbleEllipsesOutline });
  }

  get notificationTokenExpired(): boolean {
    return this.notificationTrackingStatus.configured &&
      this.notificationTrackingStatus.expiresAt <= Date.now();
  }

  ngAfterViewInit(): void {
    this.route.fragment.subscribe(fragment => {
      if (fragment === 'sync') {
        setTimeout(() => {
          document.getElementById('sync')?.scrollIntoView({
            behavior: 'smooth',
            block: 'start'
          });
        }, 300);
      }
    });
  }

  ngOnInit(): void {
    this.darkMode = this.theme.getTheme() === 'dark';
    this.currency = localStorage.getItem('xtracker-currency') || '₹';
    this.theme.initialize();
    this.auth.getCurrentUser().subscribe(user => this.user = user);
    if (this.platform.isAndroidApp || this.platform.showAndroidInstall) this.loadAndroidRelease();
    void this.loadInstalledAppVersion();
    const saved = localStorage.getItem('xtracker-notifications');
    if (saved) {
      try { this.notifications = JSON.parse(saved); } catch { /* reset invalid local data */ }
    }
    if (this.isIosShortcutSection) this.loadShortcutTokenStatus();
    if (this.platform.isAndroidApp) {
      void App.addListener('appStateChange', state => {
        if (state.isActive) void this.loadAndroidNotificationTracking();
      }).then(listener => this.appStateListener = listener);
    }
  }

  ngOnDestroy(): void {
    void this.appStateListener?.remove();
  }

  ionViewWillEnter(): void {
    if (this.platform.isAndroidApp) void this.loadAndroidNotificationTracking();
  }

  private async loadAndroidNotificationTracking(): Promise<void> {
    try {
      const [status, rules] = await Promise.all([
        this.androidSms.getNotificationTrackingStatus(),
        firstValueFrom(this.shortcut.getRules()),
      ]);
      this.notificationTrackingStatus = status;
      this.notificationRules = rules;
      if (status.configured) {
        await this.androidSms.updateNotificationTrackingRules(rules);
      }
    } catch (error) {
      console.error('Unable to load Android notification tracking state', error);
    }
  }

  async toggleNotificationSource(source: string, checked: boolean): Promise<void> {
    if (this.savingNotificationSources) return;
    const sources = checked
      ? [...new Set([...this.notificationRules.sources, source])]
      : this.notificationRules.sources.filter(item => item !== source);
    if (!sources.length) {
      await this.showToast('Select at least one notification source.');
      return;
    }

    this.savingNotificationSources = true;
    this.shortcut.saveRules({ ...this.notificationRules, sources }).subscribe({
      next: async rules => {
        this.notificationRules = rules;
        try {
          if (this.notificationTrackingStatus.configured) {
            await this.androidSms.updateNotificationTrackingRules(rules);
          }
          await this.showToast('Notification sources saved.');
        } catch {
          await this.showToast('Sources were saved, but the Android listener could not be updated. Reopen this page to retry.');
        } finally {
          this.savingNotificationSources = false;
        }
      },
      error: () => {
        this.savingNotificationSources = false;
        void this.showToast('Could not save notification sources.');
      },
    });
  }

  async enableAutomaticNotificationTracking(): Promise<void> {
    if (this.notificationTrackingBusy) return;
    this.notificationTrackingBusy = true;
    let newTokenCreated = false;
    try {
      const currentStatus = await this.androidSms.getNotificationTrackingStatus();
      this.notificationTrackingStatus = currentStatus;
      if (currentStatus.configured && currentStatus.expiresAt > Date.now()) {
        if (!currentStatus.accessEnabled) {
          await this.androidSms.openNotificationAccessSettings();
          await this.showToast('Enable X-Tracker in Android Notification access, then return to X-Tracker.');
          return;
        }

        const rules = await firstValueFrom(this.shortcut.getRules());
        this.notificationRules = rules;
        await this.androidSms.updateNotificationTrackingRules(rules);
        await this.showToast('Automatic notification tracking is on.');
        return;
      }

      const consent = await this.alerts.create({
        header: 'Enable automatic tracking?',
        message: 'Android Notification access lets X-Tracker process new incoming notifications from your selected sources. It does not read your SMS inbox or import old message history. Only transaction details matching your filters are sent to your account; the original notification body is not retained. You can turn tracking off at any time.',
        buttons: [
          { text: 'Not now', role: 'cancel' },
          { text: 'Continue', role: 'confirm' },
        ],
      });
      await consent.present();
      const { role } = await consent.onDidDismiss();
      if (role !== 'confirm') return;

      if (!currentStatus.accessEnabled) {
        await this.androidSms.openNotificationAccessSettings();
      }

      const rules = await firstValueFrom(this.shortcut.getRules());
      const token = await firstValueFrom(this.shortcut.refreshAndroidToken());
      newTokenCreated = true;
      await this.androidSms.saveNotificationTrackingConfig({
        token: token.token,
        endpoint: this.shortcut.ingestEndpoint,
        expiresAt: Date.parse(token.expiresAt),
        sources: rules.sources,
        rules: rules.rules,
      });
      this.notificationRules = rules;
      await this.loadAndroidNotificationTracking();
      await this.showToast(currentStatus.accessEnabled
        ? 'Automatic tracking is configured.'
        : 'Enable X-Tracker in Android Notification access, then return to X-Tracker.');
    } catch (error) {
      console.error('Unable to enable Android notification tracking', error);
      if (newTokenCreated) {
        await this.androidSms.clearNotificationTrackingConfig().catch(() => undefined);
        this.shortcut.revokeAndroidToken().subscribe({ error: () => undefined });
      }
      const reason = this.describeSetupError(error);
      this.showToast(
        reason
          ? `Could not set up automatic tracking: ${reason}`
          : 'Automatic tracking setup failed. Please retry; if it continues, contact support.',
        4500
      );
    } finally {
      this.notificationTrackingBusy = false;
    }
  }

  async disableAutomaticNotificationTracking(): Promise<void> {
    const confirmation = await this.alerts.create({
      header: 'Turn off automatic tracking?',
      message: 'X-Tracker will stop processing notifications and revoke its Android tracking token. Android Notification access may remain enabled; you can remove it in Android Settings as well.',
      buttons: [
        { text: 'Keep on', role: 'cancel' },
        { text: 'Turn off', role: 'confirm' },
      ],
    });
    await confirmation.present();
    const { role } = await confirmation.onDidDismiss();
    if (role !== 'confirm') return;

    this.notificationTrackingBusy = true;
    try {
      await this.androidSms.clearNotificationTrackingConfig();
      this.notificationTrackingStatus = await this.androidSms.getNotificationTrackingStatus();
      await firstValueFrom(this.shortcut.revokeAndroidToken());
      await this.showToast('Automatic tracking is off.');
    } catch {
      await this.showToast('Tracking stopped on this device, but the server token could not be revoked. Reconnect and try again.');
    } finally {
      this.notificationTrackingBusy = false;
    }
  }

  async openAndroidNotificationSettings(): Promise<void> {
    try {
      await this.androidSms.openNotificationAccessSettings();
    } catch {
      await this.showToast('Unable to open Android Notification access settings.');
    }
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

  //ionViewWillEnter(): void { this.loadGmailConnections(true); }
  loadGmailConnections(sync = false): void {
    this.gmail.getConnections().subscribe({
      next: connections => {
        this.gmailConnections = connections;
        if (sync) this.syncConnections(connections);
      },
      error: () => this.gmailConnections = []
    });
  }
  private syncConnections(connections: GmailConnection[]): void {
    if (!connections.length) return;
    forkJoin(connections.map(connection => this.gmail.sync(connection.id).pipe(catchError(() => of(null)))))
      .subscribe(() => this.loadGmailConnections());
  }
  connectGmail(): void { window.location.assign(this.gmail.connectUrl()); }
  syncGmail(connection: GmailConnection): void {
    this.syncingGmailId = connection.id;
    this.gmail.sync(connection.id).subscribe({ next: result => { this.syncingGmailId = null; this.showToast(result.autoAdded ? `${result.autoAdded} transaction${result.autoAdded === 1 ? '' : 's'} added${result.pending ? `, ${result.pending} need review` : ''}.` : (result.pending ? `${result.pending} email${result.pending === 1 ? '' : 's'} need review.` : 'No new transaction emails found.')); this.loadGmailConnections(); }, error: error => { this.syncingGmailId = null; this.showToast(error?.error?.message || 'Gmail sync failed.'); this.loadGmailConnections(); } });
  }
  disconnectGmail(connection: GmailConnection): void { this.gmail.disconnect(connection.id).subscribe({ next: () => { this.gmailConnections = this.gmailConnections.filter(item => item.id !== connection.id); this.showToast('Gmail disconnected.'); }, error: () => this.showToast('Unable to disconnect Gmail.') }); }

  toggleTheme(event: CustomEvent): void { this.darkMode = Boolean(event.detail?.checked); this.theme.setTheme(this.darkMode ? 'dark' : 'light'); }
  setCurrency(event: CustomEvent): void { this.currency = event.detail.value || '₹'; localStorage.setItem('xtracker-currency', this.currency); }
  openNotifications(): void { this.notificationsOpen = true; this.notifications = this.notifications.map(item => ({ ...item, read: true })); localStorage.setItem('xtracker-notifications', JSON.stringify(this.notifications)); }

  async editProfile(): Promise<void> {
    const alert = await this.alerts.create({
      header: 'Edit profile',
      message: this.user?.email || 'Update the name shown to people you share trips with.',
      inputs: [{
        name: 'name',
        type: 'text',
        value: this.user?.name ?? '',
        placeholder: 'Your name',
        attributes: { maxlength: 100, autocomplete: 'name' }
      }],
      buttons: [
        { text: 'Cancel', role: 'cancel' },
        {
          text: 'Save',
          handler: (values) => {
            const name = String(values?.name ?? '').trim();
            if (!name || name.length > 100) {
              this.showToast('Enter a name between 1 and 100 characters.');
              return false;
            }
            this.auth.updateProfile(name).subscribe({
              next: user => {
                this.user = user;
                this.showToast('Profile name updated.');
              },
              error: () => this.showToast('Unable to update your profile name.')
            });
            return true;
          }
        }
      ]
    });
    await alert.present();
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

  private describeSetupError(error: unknown): string | null {
    if (typeof error === 'string') return error.trim() || null;
    if (error instanceof Error) return error.message.trim() || null;
    if (!error || typeof error !== 'object') return null;

    const candidate = error as { message?: unknown; error?: unknown };
    if (typeof candidate.message === 'string' && candidate.message.trim()) {
      return candidate.message.trim();
    }
    if (typeof candidate.error === 'string' && candidate.error.trim()) {
      return candidate.error.trim();
    }
    if (candidate.error instanceof Error && candidate.error.message.trim()) {
      return candidate.error.message.trim();
    }
    return null;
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

  get profileAvatar(): string | null {
    return this.user?.photoUrl?.trim() ? this.user.photoUrl.trim() : null;
  }

  get profileInitial(): string {
    const source = this.user?.name?.trim() || this.user?.email?.trim() || 'X';
    return source.charAt(0).toUpperCase();
  }

  get hasPendingGmailImports(): boolean { return this.gmailConnections.some(connection => connection.pendingImports > 0); }

  exportData(format: 'csv' | 'json'): void {
    forkJoin({ transactions: this.transactions.getTransactions(), trips: this.trips.getTrips() }).subscribe({
      next: ({ transactions, trips }) => {
        if (format === 'json') { this.download(JSON.stringify({ exportedAt: new Date().toISOString(), transactions, trips }, null, 2), 'xtracker-export.json', 'application/json'); return; }
        const rows = transactions.map(tx => [tx.transactionDate, tx.type, tx.title, tx.categoryName, tx.accountName, tx.amount, tx.isJointAccount ? tx.addedByName : '']);
        const csv = [['Date', 'Type', 'Title', 'Category', 'Account', 'Amount', 'Added by'], ...rows].map(row => row.map(value => `"${String(value ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
        this.download(csv, 'xtracker-transactions.csv', 'text/csv');
      }, error: () => this.showToast('Unable to export data right now.')
    });
  }

  async logout(): Promise<void> {
    const alert = await this.alerts.create({ header: 'Sign out?', message: 'Your data will remain safely stored.', buttons: [{ text: 'Cancel', role: 'cancel' }, { text: 'Sign out', role: 'destructive', handler: () => this.auth.logout().subscribe({ next: () => this.router.navigate(['/login']), error: () => this.showToast('Sign out failed. Please try again.') }) }] });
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

  private download(content: string, filename: string, type: string): void { const blob = new Blob([content], { type }); const url = URL.createObjectURL(blob); const anchor = document.createElement('a'); anchor.href = url; anchor.download = filename; anchor.click(); URL.revokeObjectURL(url); }
  private showToast(message: string, duration = 1800): void { this.toast.create({ message, duration, position: 'bottom' }).then(toast => toast.present()); }
}

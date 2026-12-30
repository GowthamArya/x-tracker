import { CommonModule } from '@angular/common';
import { Component, OnDestroy, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { IonContent } from '@ionic/angular/standalone';
import { forkJoin, Subscription, timer } from 'rxjs';
import { environment } from '../../../environments/environment';
import {
  ShortcutNotificationPreferences,
  ShortcutRules,
  ShortcutService,
  ShortcutTokenStatus,
} from '../../services/shortcut.service';
import { PlatformService } from '../../services/platform.service';

interface SourceOption {
  id: string;
  label: string;
  description: string;
}

@Component({
  selector: 'app-shortcut-setup',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, IonContent],
  templateUrl: './shortcut-setup.component.html',
  styleUrl: './shortcut-setup.component.scss',
})
export class ShortcutSetupComponent implements OnInit, OnDestroy {
  tab: 'ios' | 'android';
  readonly macroDroidUrl = 'https://play.google.com/store/apps/details?id=com.arlosoft.macrodroid';
  readonly androidSourceIds = ['gmail', 'mail', 'bank', 'gpay', 'phonepe', 'paytm', 'sms', 'other'];
  readonly notificationExample = `Saved ₹500.00: Payment of ₹500 debited\nDuplicate skipped: ₹500.00 was already tracked in the last 30 minutes.\nIgnored: not a payment message.`;
  readonly androidBody = `{
  "source": "other",
  "title": "{not_title}",
  "body": "{notification}",
  "amount": {lv=amount}
}`;
  readonly shortcutICloudUrl = this.getValidICloudShortcutUrl(environment.shortcutICloudUrl) ?? "https://www.icloud.com/shortcuts/2cd755430c374c96b390f939bf2dbcf1";
  readonly sourceOptions: SourceOption[] = [
    { id: 'mail', label: 'Apple Mail', description: 'Email notifications from Mail' },
    { id: 'gmail', label: 'Gmail', description: 'Gmail account or app notifications' },
    { id: 'bank', label: 'Bank app', description: 'Your bank’s transaction alerts' },
    { id: 'gpay', label: 'Google Pay', description: 'UPI payment alerts' },
    { id: 'phonepe', label: 'PhonePe', description: 'UPI payment alerts' },
    { id: 'paytm', label: 'Paytm', description: 'UPI payment alerts' },
    { id: 'sms', label: 'SMS', description: 'Transaction messages' },
    { id: 'other', label: 'Other', description: 'Another notification source' },
  ];
  readonly sample = {
    source: 'gmail',
    title: '₹500 debited from your account',
    body: 'Your account was debited by ₹500. Available balance: ₹12,450.',
    amount: 500,
    timestamp: new Date().toISOString(),
  };

  rules: ShortcutRules = { sources: [], rules: [] };
  tokenStatus: ShortcutTokenStatus = { valid: false, expiresAt: null };
  emailEnabled = false;
  tokenOnce: string | null = null;
  now = Date.now();
  loading = true;
  savingRules = false;
  savingEmail = false;
  generatingToken = false;
  copied = '';
  message = '';
  private readonly clockSubscription: Subscription;

  constructor(
    private readonly shortcutService: ShortcutService,
    private readonly platform: PlatformService,
    private readonly route: ActivatedRoute,
  ) {
    const requested = this.route.snapshot.queryParamMap.get('platform');
    this.tab = requested === 'android' || requested === 'ios'
      ? requested
      : this.platform.isIos ? 'ios' : this.platform.isAndroid ? 'android' : 'ios';
    this.clockSubscription = timer(0, 60000).subscribe(() => this.now = Date.now());
  }

  ngOnInit(): void {
    forkJoin({
      rules: this.shortcutService.getRules(),
      tokenStatus: this.shortcutService.getTokenStatus(),
      notifications: this.shortcutService.getNotificationPreferences(),
    }).subscribe({
      next: (state) => {
        this.rules = state.rules;
        this.tokenStatus = state.tokenStatus;
        this.emailEnabled = state.notifications.emailEnabled;
        this.loading = false;
      },
      error: error => {
        this.loading = false;
        this.message = this.describeApiFailure('load Shortcut settings', error);
      },
    });
  }

  ngOnDestroy(): void {
    this.clockSubscription.unsubscribe();
  }

  isSourceSelected(source: string): boolean {
    return this.rules.sources.includes(source);
  }

  setSource(source: string, checked: boolean): void {
    this.rules.sources = checked
      ? [...new Set([...this.rules.sources, source])]
      : this.rules.sources.filter(item => item !== source);
  }

  addRule(): void {
    this.rules.rules = [...this.rules.rules, { field: 'body', operator: 'not contains', value: '' }];
  }

  removeRule(index: number): void {
    this.rules.rules = this.rules.rules.filter((_, ruleIndex) => ruleIndex !== index);
  }

  saveRules(): void {
    this.savingRules = true;
    this.message = '';
    this.shortcutService.saveRules(this.rules).subscribe({
      next: saved => {
        this.rules = saved;
        this.savingRules = false;
        this.message = 'Your source and match rules are saved.';
      },
      error: error => {
        this.savingRules = false;
        this.message = this.describeApiFailure('save Shortcut rules', error);
      },
    });
  }

  saveEmailPreference(): void {
    this.savingEmail = true;
    const preferences: ShortcutNotificationPreferences = { emailEnabled: this.emailEnabled };
    this.shortcutService.saveNotificationPreferences(preferences).subscribe({
      next: saved => {
        this.emailEnabled = saved.emailEnabled;
        this.savingEmail = false;
        this.message = saved.emailEnabled ? 'Email confirmations are on.' : 'Email confirmations are off.';
      },
      error: () => {
        this.savingEmail = false;
        this.emailEnabled = !this.emailEnabled;
        this.message = 'Could not save the email preference.';
      },
    });
  }

  generateToken(): void {
    this.generatingToken = true;
    this.tokenOnce = null;
    this.shortcutService.refreshToken().subscribe({
      next: result => {
        this.tokenOnce = result.token;
        this.tokenStatus = { valid: true, expiresAt: result.expiresAt };
        this.generatingToken = false;
        this.message = 'New token created. Copy it into your Shortcut or MacroDroid macro now; it is only shown once.';
      },
      error: () => {
        this.generatingToken = false;
        this.message = 'Could not generate a token. Sign in again and retry.';
      },
    });
  }

  get daysRemaining(): number | null {
    if (!this.tokenStatus.expiresAt) return null;
    return Math.ceil((Date.parse(this.tokenStatus.expiresAt) - this.now) / 86400000);
  }

  get tokenIsExpiring(): boolean {
    return this.tokenStatus.valid && this.daysRemaining !== null && this.daysRemaining < 7;
  }

  get previewAccepted(): boolean {
    if (!this.rules.sources.includes(this.sample.source)) return false;
    const positives: boolean[] = [];
    for (const rule of this.rules.rules) {
      const fieldValue = rule.field === 'title' ? this.sample.title : this.sample.body;
      let matches = false;
      try {
        matches = rule.operator === 'regex'
          ? new RegExp(rule.value, 'i').test(fieldValue)
          : fieldValue.toLocaleLowerCase().includes(rule.value.toLocaleLowerCase());
      } catch {
        matches = false;
      }
      if (rule.operator === 'not contains' && matches) return false;
      if (rule.operator !== 'not contains') positives.push(matches);
    }
    return positives.length === 0 || positives.some(Boolean);
  }

  get previewType(): string {
    return /credited|received|deposited|cashback|refund/i.test(`${this.sample.title} ${this.sample.body}`)
      ? 'income'
      : 'expense';
  }

  get configBlock(): string {
    return JSON.stringify({
      tokenCheck: {
        endpoint: 'https://x-tracker.runasp.net/api/shortcut/token/status',
        method: 'GET',
        headers: { Authorization: 'Bearer <paste-your-generated-token>' },
      },
      endpoint: 'https://x-tracker.runasp.net/api/shortcut/ingest',
      method: 'POST',
      headers: {
        Authorization: 'Bearer <paste-your-generated-token>',
        'Content-Type': 'application/json',
      },
      sources: this.rules.sources,
      rules: this.rules.rules,
      body: {
        source: this.sample.source,
        title: '<notification title>',
        body: '<notification body>',
        amount: 123.45,
        timestamp: this.sample.timestamp,
      },
    }, null, 2);
  }

  async copyToken(): Promise<void> {
    if (this.tokenOnce) await this.copyText(this.tokenOnce, 'token');
  }

  async copyAndroidBody(): Promise<void> {
    await this.copyText(this.androidBody, 'android-body');
  }

  async copyConfig(): Promise<void> {
    await this.copyText(this.configBlock, 'config');
  }

  private async copyText(value: string, kind: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(value);
      this.copied = kind;
      setTimeout(() => this.copied = '', 1800);
    } catch {
      this.message = 'Clipboard access is unavailable in this browser. Select and copy the text manually.';
    }
  }

  private describeApiFailure(action: string, error: any): string {
    const status = Number(error?.status ?? 0);
    const requestId = error?.headers?.get?.('X-Request-Id');
    const detail = typeof error?.error === 'string'
      ? error.error
      : error?.error?.message || error?.error?.detail || error?.error?.title;

    if (status === 401) return 'Your X-Tracker session expired. Sign in again and retry.';
    if (status === 404) return 'The Shortcut API is not available on this server yet. Deploy the updated API and retry.';
    if (status === 500) {
      return `The server could not ${action} (HTTP 500). Check the ASP.NET log${requestId ? ` for request ${requestId}` : ''}; confirm the Shortcut database migration is applied.`;
    }
    if (status === 0) return 'The API could not be reached. Check that the server is running and its HTTPS certificate is trusted.';
    return detail || `Could not ${action} (HTTP ${status}).`;
  }

  private getValidICloudShortcutUrl(value: string): string | null {
    const url = value.trim();
    return /^https:\/\/www\.icloud\.com\/shortcuts\/[A-Za-z0-9-]+\/?$/.test(url) ? url : null;
  }
}

import { Injectable } from '@angular/core';
import { registerPlugin } from '@capacitor/core';
import { ShortcutMatchRule } from './shortcut.service';

interface SmsImportPlugin {
  consumeSharedMessage(): Promise<{ text: string | null }>;
  consumePendingTransactionEdit(): Promise<{ transactionId: number | null }>;
  requestReviewNotificationPermission(): Promise<{ granted?: boolean }>;
  getNotificationTrackingStatus(): Promise<AndroidNotificationTrackingStatus>;
  openNotificationAccessSettings(): Promise<void>;
  saveNotificationTrackingConfig(config: AndroidNotificationTrackingConfig): Promise<void>;
  updateNotificationTrackingRules(rules: { sources: string[]; rules: ShortcutMatchRule[] }): Promise<void>;
  clearNotificationTrackingConfig(): Promise<void>;
}

export interface AndroidNotificationTrackingStatus {
  configured: boolean;
  accessEnabled: boolean;
  expiresAt: number;
}

export interface AndroidNotificationTrackingConfig {
  token: string;
  endpoint: string;
  expiresAt: number;
  sources: string[];
  rules: ShortcutMatchRule[];
}

const SmsImport = registerPlugin<SmsImportPlugin>('SmsImport');

@Injectable({ providedIn: 'root' })
export class AndroidSmsService {
  async consumeSharedMessage(): Promise<string | null> {
    try {
      const result = await SmsImport.consumeSharedMessage();
      return result.text?.trim() || null;
    } catch (error) {
      console.warn('Unable to receive a shared SMS message.', error);
      return null;
    }
  }

  getNotificationTrackingStatus(): Promise<AndroidNotificationTrackingStatus> {
    return SmsImport.getNotificationTrackingStatus();
  }

  consumePendingTransactionEdit(): Promise<{ transactionId: number | null }> {
    return SmsImport.consumePendingTransactionEdit();
  }

  requestReviewNotificationPermission(): Promise<{ granted?: boolean }> {
    return SmsImport.requestReviewNotificationPermission();
  }

  openNotificationAccessSettings(): Promise<void> {
    return SmsImport.openNotificationAccessSettings();
  }

  saveNotificationTrackingConfig(config: AndroidNotificationTrackingConfig): Promise<void> {
    return SmsImport.saveNotificationTrackingConfig(config);
  }

  updateNotificationTrackingRules(rules: { sources: string[]; rules: ShortcutMatchRule[] }): Promise<void> {
    return SmsImport.updateNotificationTrackingRules(rules);
  }

  clearNotificationTrackingConfig(): Promise<void> {
    return SmsImport.clearNotificationTrackingConfig();
  }
}

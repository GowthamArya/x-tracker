import { Capacitor } from '@capacitor/core';

export const environment = {
  production: true,
  apiUrl: Capacitor.isNativePlatform()
    ? 'https://x-tracker.runasp.net/api'
    : '/api',
  appUrl: 'https://x-tracker.runasp.net',
  oauthCallbackUrl: 'com.gowthamarya.xtracker://oauth/callback',
  shortcutICloudUrl: 'https://www.icloud.com/shortcuts/bba45a74c3cd48f49f16999bdd8d1cad'
};

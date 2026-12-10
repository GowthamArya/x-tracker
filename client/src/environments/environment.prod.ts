import { Capacitor } from '@capacitor/core';

export const environment = {
  production: true,
  apiUrl: Capacitor.isNativePlatform()
    ? 'https://x-tracker.runasp.net/api'
    : '/api',
  appUrl: 'https://x-tracker.runasp.net',
  oauthCallbackUrl: 'com.gowthamarya.xtracker://oauth/callback',
  shortcutICloudUrl: 'https://www.icloud.com/shortcuts/2cd755430c374c96b390f939bf2dbcf1'
};

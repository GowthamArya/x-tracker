import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.gowthamarya.xtracker',
  appName: 'X-Tracker',
  webDir: 'www',
  bundledWebRuntime: false,
  ios: { contentInset: 'automatic' },
  android: {
    allowMixedContent: false,
    backgroundColor: '#f7f7f9'
  },
  plugins: {
    SplashScreen: {
      launchShowDuration: 1500,
      launchAutoHide: false,
      backgroundColor: '#f7f7f9',
      androidScaleType: 'CENTER_CROP',
      showSpinner: false
    }
  }
};

export default config;

import type { CapacitorConfig } from '@capacitor/cli';

const config: CapacitorConfig = {
  appId: 'com.karkhana.hisab',
  appName: 'Karkhana Hisab',
  webDir: 'dist',
  android: {
    // Saste phone par bhi theek chale
    webContentsDebuggingEnabled: false,
  },
  server: {
    androidScheme: 'https',
  },
};

export default config;

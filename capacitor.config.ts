import type { CapacitorConfig } from '@capacitor/cli';

/**
 * Конфигурация Android-обёртки.
 * webDir — собранная PWA, офлайн-режим без внешних запросов.
 */
const config: CapacitorConfig = {
  appId: 'com.xcom.ufo.remaster',
  appName: 'UFO Ремастер',
  webDir: 'dist',
  android: {
    backgroundColor: '#050a07',
    allowMixedContent: false,
    captureInput: true,
    webContentsDebuggingEnabled: true
  },
  server: {
    androidScheme: 'https'
  }
};

export default config;

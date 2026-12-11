// Bản cài trên Android (Capacitor, xem capacitor.config.json): mọi file game đã nằm sẵn trong APK.
import { Capacitor } from '@capacitor/core';

export const isNativeApp = Capacitor.isNativePlatform();

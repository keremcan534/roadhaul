import { App } from '@capacitor/app';
import type { NativeAppShell } from './nativeApp';

/**
 * The app around the game, through Capacitor's App plugin. The entry point
 * loads this module only inside the apps (isNativeApp), so the web build does
 * not download it. An iPhone has no back button: its listener never hears one.
 */
export function capacitorShell(): NativeAppShell {
  return {
    onBackButton: (listener) => {
      void App.addListener('backButton', () => listener());
    },
    onPause: (listener) => {
      void App.addListener('pause', () => listener());
    },
    onResume: (listener) => {
      void App.addListener('resume', () => listener());
    },
    minimize: () => {
      void App.minimizeApp();
    },
  };
}

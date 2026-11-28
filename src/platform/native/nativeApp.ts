/**
 * What the game needs from the app around it (Capacitor's App plugin, see
 * capacitorShell.ts), so the rules below run and are tested without it.
 */
export interface NativeAppShell {
  /** The system back button (or back gesture) was used: Android's only, never on an iPhone. */
  onBackButton(listener: () => void): void;
  /** The app is going to the background. */
  onPause(listener: () => void): void;
  /** The app is back in the foreground. */
  onResume(listener: () => void): void;
  /** Puts the app away, like the home button: it keeps its state. */
  minimize(): void;
}

export interface NativeAppActions {
  /** Steps back one screen or closes what is open; false when there is nowhere to go back to. */
  back(): boolean;
  /** The player is leaving the game for now: pause the drive and save. */
  leave(): void;
  /** The player is back. */
  returned(): void;
}

/**
 * Inside the apps: the back button (Android) steps back through the game and,
 * at its root, puts the app away; going to the background pauses and saves; the game hears when the app is back.
 */
export function attachNativeApp(shell: NativeAppShell, actions: NativeAppActions): void {
  shell.onBackButton(() => {
    if (!actions.back()) {
      shell.minimize();
    }
  });
  shell.onPause(() => actions.leave());
  shell.onResume(() => actions.returned());
}

/** The global that Capacitor's native bridge sets up before the page's scripts run, in the app only. */
interface CapacitorGlobal {
  readonly Capacitor?: { readonly isNativePlatform?: () => boolean; readonly getPlatform?: () => string };
}

/** True inside the apps (Android, iPhone), false in a browser. */
export function isNativeApp(window: object): boolean {
  return (window as CapacitorGlobal).Capacitor?.isNativePlatform?.() === true;
}

/** Where the game runs: the Android app (Google Play), the iPhone app (the App Store), or a browser. */
export type AppPlatform = 'android' | 'ios' | 'web';

/**
 * Where the game runs, for what differs between the stores (the store, the ads' ids and questions, the wording). In a
 * browser, `?ios` in the address (`search`) gives the iPhone app's wording, to look at it without one (development,
 * screenshots); inside the apps the address changes nothing.
 */
export function appPlatform(window: object, search = ''): AppPlatform {
  const capacitor = (window as CapacitorGlobal).Capacitor;
  if (capacitor?.isNativePlatform?.() === true) {
    return capacitor.getPlatform?.() === 'ios' ? 'ios' : 'android';
  }
  return /[?&]ios(?:[=&]|$)/.test(search) ? 'ios' : 'web';
}

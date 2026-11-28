// The apps' Capacitor settings, read by `npx cap sync` (npm run android, npm run ios). A script rather than JSON for the
// ads: ROADHAUL_ADS (off, test or live; docs/RELEASE.md) decides whether the AdMob plugin, and Google's ads SDK with
// it, goes into the Android app at all. Off by default: a build without ads carries no ads code. vite.config.ts reads
// the same switch for the game's side. The iPhone app always carries AdMob: its ids are in the code
// (src/platform/native/iosAdmob.ts), Google's test ones until the game's own are filled in (docs/RELEASE.md, "The iPhone app").
const ads = process.env.ROADHAUL_ADS || 'off';

/** The plugins the app is built with: every other package is left out of it. */
const plugins = [
  '@capacitor/app',
  '@capacitor-community/in-app-review',
  '@capgo/native-purchases',
  // The photo mode's pictures: written to the app's cache and handed to the share sheet.
  '@capacitor/filesystem',
  '@capacitor/share',
  // The reminders (ReminderService): the phone's own notifications, left with the phone, nothing sent anywhere.
  '@capacitor/local-notifications',
];

/** The Android app's plugins: AdMob only in a build with ads. */
const androidPlugins = [...plugins, ...(ads === 'off' ? [] : ['@capacitor-community/admob'])];

/** The iPhone app's plugins: the same, with AdMob always. */
const iosPlugins = [...plugins, '@capacitor-community/admob'];

/** @type {import('@capacitor/cli').CapacitorConfig} */
const config = {
  appId: 'com.keremcan534.roadhaul',
  appName: 'RoadHaul',
  webDir: 'dist',
  backgroundColor: '#1b2430',
  android: { includePlugins: androidPlugins },
  ios: { includePlugins: iosPlugins },
  plugins: {
    SystemBars: {
      hidden: true,
      initialViewportFitValueHint: 'cover',
    },
  },
};

// The Capacitor CLI loads this file with require(): Node hands it this export as the module's value.
export { config as 'module.exports' };

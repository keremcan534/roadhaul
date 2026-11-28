// The iPhone app's AdMob ids. No imports, so scripts/ios-plist.mjs reads it in Node too (Info.plist's
// GADApplicationIdentifier). The Android app's ids come from the build instead (ROADHAUL_ADS, docs/RELEASE.md).

/** Google's published iOS sample ids: they always serve test ads, safe in development and TestFlight, and never pay. */
export const IOS_ADMOB_TEST = Object.freeze({
  appId: 'ca-app-pub-3940256099942544~1458002511',
  interstitial: 'ca-app-pub-3940256099942544/4411468910',
  rewarded: 'ca-app-pub-3940256099942544/1712485313',
});

// The game's own iOS AdMob app "RoadHaul" (bundle id com.keremcan534.roadhaul) and its interstitial and rewarded units.
// After changing appId, run `node scripts/ios-plist.mjs`, so Info.plist's GADApplicationIdentifier follows
// (tests/unit/release/iosApp.test.ts checks it). A value left empty falls back to Google's test id and earns nothing.
const IOS_ADMOB_OWN = {
  appId: 'ca-app-pub-4675611804414203~4128049208',
  interstitial: 'ca-app-pub-4675611804414203/5465181601',
  rewarded: 'ca-app-pub-4675611804414203/6834103590',
};

/** The iOS ids in use: the game's own where filled in, Google's test ids otherwise. */
export const IOS_ADMOB = Object.freeze({
  appId: IOS_ADMOB_OWN.appId || IOS_ADMOB_TEST.appId,
  interstitial: IOS_ADMOB_OWN.interstitial || IOS_ADMOB_TEST.interstitial,
  rewarded: IOS_ADMOB_OWN.rewarded || IOS_ADMOB_TEST.rewarded,
});

/** True while any iOS id is still Google's test id: such an iPhone build shows test ads only (Settings says so). */
export const IOS_ADMOB_TESTING = Object.values(IOS_ADMOB).some((id) => id.startsWith('ca-app-pub-3940256099942544'));

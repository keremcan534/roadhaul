// The iPhone app's AdMob ids. No imports, so scripts/ios-plist.mjs reads it in Node too (Info.plist's
// GADApplicationIdentifier). The Android app's ids come from the build instead (ROADHAUL_ADS, docs/RELEASE.md).

/** Google's published iOS sample ids: they always serve test ads, safe in development and TestFlight, and never pay. */
export const IOS_ADMOB_TEST = Object.freeze({
  appId: 'ca-app-pub-3940256099942544~1458002511',
  interstitial: 'ca-app-pub-3940256099942544/4411468910',
  rewarded: 'ca-app-pub-3940256099942544/1712485313',
});

// TODO(ios-admob): the game's own iOS AdMob app and units. Make the iOS app "RoadHaul" in AdMob (bundle id
// com.keremcan534.roadhaul) with a rewarded and an interstitial unit, then fill in:
//   appId         the iOS app's id,         ca-app-pub-XXXXXXXXXXXXXXXX~XXXXXXXXXX
//   interstitial  its interstitial unit,    ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX
//   rewarded      its rewarded unit,        ca-app-pub-XXXXXXXXXXXXXXXX/XXXXXXXXXX
// and run `node scripts/ios-plist.mjs`, so Info.plist's GADApplicationIdentifier follows
// (tests/unit/release/iosApp.test.ts checks it). While a value is empty the iPhone app uses Google's test id for it and
// earns nothing.
const IOS_ADMOB_OWN = {
  appId: '',
  interstitial: '',
  rewarded: '',
};

/** The iOS ids in use: the game's own where filled in, Google's test ids otherwise. */
export const IOS_ADMOB = Object.freeze({
  appId: IOS_ADMOB_OWN.appId || IOS_ADMOB_TEST.appId,
  interstitial: IOS_ADMOB_OWN.interstitial || IOS_ADMOB_TEST.interstitial,
  rewarded: IOS_ADMOB_OWN.rewarded || IOS_ADMOB_TEST.rewarded,
});

/** True while any iOS id is still Google's test id: such an iPhone build shows test ads only (Settings says so). */
export const IOS_ADMOB_TESTING = Object.values(IOS_ADMOB).some((id) => id.startsWith('ca-app-pub-3940256099942544'));

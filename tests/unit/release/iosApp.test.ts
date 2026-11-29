import { describe, expect, it } from 'vitest';
import { LANGUAGES } from '../../../src/data/config/languages';
import { IOS_ADMOB, IOS_ADMOB_TEST, IOS_ADMOB_TESTING } from '../../../src/platform/native/iosAdmob';

/**
 * The iPhone app (docs/RELEASE.md, "The iPhone app"): the Xcode project Capacitor made (ios/, Swift Package Manager),
 * its Info.plist and texts (scripts/ios-plist.mjs), the plugins it is built with (capacitor.config.js) and the
 * Codemagic workflow that sends it to TestFlight (codemagic.yaml).
 */
const raw = import.meta.glob<string>(
  [
    '/ios/App/App/Info.plist',
    '/ios/App/App/*.lproj/InfoPlist.strings',
    '/ios/App/App.xcodeproj/project.pbxproj',
    '/ios/App/App.xcodeproj/xcshareddata/xcschemes/App.xcscheme',
    '/ios/App/CapApp-SPM/Package.swift',
    '/ios/App/App/Assets.xcassets/AppIcon.appiconset/Contents.json',
    '/ios/App/App/SceneDelegate.swift',
    '/ios/App/App/AppDelegate.swift',
    '/codemagic.yaml',
    '/capacitor.config.js',
    '/package.json',
    '/android/app/build.gradle',
    '/android/app/src/main/AndroidManifest.xml',
  ],
  { query: '?raw', import: 'default', eager: true },
);
const read = (path: string): string => {
  const text = raw[path];
  if (text === undefined) {
    throw new Error(`${path} is missing`);
  }
  return text;
};

const BUNDLE_ID = 'com.keremcan534.roadhaul';
const plist = read('/ios/App/App/Info.plist');
const pbx = read('/ios/App/App.xcodeproj/project.pbxproj');

/** The plist's value right after `<key>key</key>`: a string, true or false, or an array's raw inside. */
function value(key: string): string {
  const match = new RegExp(`<key>${key}</key>\\s*(?:<string>([^<]*)</string>|<(true|false)/>|<array>([\\s\\S]*?)</array>)`).exec(plist);
  if (match === null) {
    throw new Error(`${key} is not in Info.plist`);
  }
  return match[1] ?? match[2] ?? match[3] ?? '';
}
const strings = (inside: string): string[] => [...inside.matchAll(/<string>([^<]*)<\/string>/g)].map((match) => match[1]!);
/** Every value a build setting has in the project. */
const settings = (name: string): string[] => [
  ...new Set([...pbx.matchAll(new RegExp(`\\b${name} = ([^;]+);`, 'g'))].map((match) => match[1]!.replace(/"/g, ''))),
];

describe('the iPhone app', () => {
  it('is the Android app under the same id, version and name: an iPhone app, from iOS 16.4, through Swift packages', () => {
    const version = (JSON.parse(read('/package.json')) as { version: string }).version;
    expect(read('/android/app/build.gradle')).toContain(`applicationId "${BUNDLE_ID}"`);
    expect(read('/capacitor.config.js')).toContain(`appId: '${BUNDLE_ID}'`);
    expect(settings('PRODUCT_BUNDLE_IDENTIFIER')).toEqual([BUNDLE_ID]);
    expect(settings('MARKETING_VERSION')).toEqual([version]);
    // Codemagic raises it to the next TestFlight build's number.
    expect(settings('CURRENT_PROJECT_VERSION')).toEqual(['1']);
    expect(settings('TARGETED_DEVICE_FAMILY')).toEqual(['1']);
    // The page's own check (index.html) asks for ES2022 with static class blocks, as three.js uses: iOS 16.4's web view.
    expect(settings('IPHONEOS_DEPLOYMENT_TARGET')).toEqual(['16.4']);
    expect(value('CFBundleDisplayName')).toBe('RoadHaul');
    expect(read('/ios/App/App.xcodeproj/xcshareddata/xcschemes/App.xcscheme')).toContain('BlueprintIdentifier = "504EC3031FED79650016851F"');
    expect(pbx).not.toMatch(/Pods|xcworkspace/);
  });

  it('has the same plugins as the Android app, and AdMob always', () => {
    const swift = read('/ios/App/CapApp-SPM/Package.swift');
    for (const product of [
      'CapacitorApp',
      'CapacitorCommunityInAppReview',
      'CapgoNativePurchases',
      'CapacitorFilesystem',
      'CapacitorShare',
      'CapacitorLocalNotifications',
      'CapacitorCommunityAdmob',
    ]) {
      expect(swift, product).toContain(`.product(name: "${product}", package: "${product}")`);
    }
    const packages = JSON.parse(read('/package.json')) as { dependencies: Record<string, string> };
    expect(packages.dependencies['@capacitor/ios']).toBe(packages.dependencies['@capacitor/core']);
    expect(read('/capacitor.config.js')).toMatch(/const iosPlugins = \[\.\.\.plugins, '@capacitor-community\/admob'\];/);
  });

  it('is played on its side either way round, full screen, with the screen kept on, as on Android', () => {
    expect(read('/android/app/src/main/AndroidManifest.xml')).toContain('android:screenOrientation="sensorLandscape"');
    expect(strings(value('UISupportedInterfaceOrientations')).sort()).toEqual([
      'UIInterfaceOrientationLandscapeLeft',
      'UIInterfaceOrientationLandscapeRight',
    ]);
    expect(plist).not.toContain('UISupportedInterfaceOrientations~ipad');
    expect(strings(value('UIRequiredDeviceCapabilities'))).toEqual(['arm64']);
    expect(value('UIRequiresFullScreen')).toBe('true');
    expect(value('UIStatusBarHidden')).toBe('true');
    // SystemBars hides the bar from the view controller.
    expect(value('UIViewControllerBasedStatusBarAppearance')).toBe('true');
    expect(read('/ios/App/App/AppDelegate.swift')).toContain('application.isIdleTimerDisabled = true');
    const scene = read('/ios/App/App/SceneDelegate.swift');
    // Capacitor's own view controller: a subclass overriding the home indicator does not compile against Capacitor 8.
    expect(scene).toContain('window?.rootViewController = CAPBridgeViewController()');
    expect(scene).not.toContain('override var');
  });

  it("carries AdMob's app id, Google's SKAdNetwork list and the questions iOS asks, and no export question", () => {
    expect(value('GADApplicationIdentifier')).toBe(IOS_ADMOB.appId);
    const networks = [...plist.matchAll(/<key>SKAdNetworkIdentifier<\/key>\s*<string>([^<]+)<\/string>/g)].map((match) => match[1]!);
    expect(networks).toHaveLength(50);
    expect(new Set(networks).size).toBe(networks.length);
    expect(networks[0]).toBe('cstr6suwn9.skadnetwork');
    for (const network of networks) {
      expect(network).toMatch(/^[a-z0-9]{10}\.skadnetwork$/);
    }
    expect(value('ITSAppUsesNonExemptEncryption')).toBe('false');
    for (const question of ['NSUserTrackingUsageDescription', 'NSPhotoLibraryAddUsageDescription']) {
      expect(value(question).length, question).toBeGreaterThan(20);
      expect(value(question), question).not.toMatch(/Google|AdMob|Android|Play|Apple/);
    }
  });

  it("speaks the game's ten languages: the questions in each, and each a localization of the bundle", () => {
    expect(strings(value('CFBundleLocalizations')).sort()).toEqual([...LANGUAGES].sort());
    for (const language of LANGUAGES) {
      const text = read(`/ios/App/App/${language}.lproj/InfoPlist.strings`);
      expect(text, language).toMatch(/^CFBundleDisplayName = "RoadHaul";$/m);
      expect(text, language).toMatch(/^NSUserTrackingUsageDescription = "[^"\n]{20,}";$/m);
      expect(text, language).toMatch(/^NSPhotoLibraryAddUsageDescription = "[^"\n]{20,}";$/m);
      expect(pbx, language).toContain(`path = ${language}.lproj/InfoPlist.strings;`);
      expect(pbx, language).toMatch(new RegExp(`knownRegions = \\([^)]*\\b${language},`));
    }
  });

  it('has one 1024 px icon', () => {
    const icon = JSON.parse(read('/ios/App/App/Assets.xcassets/AppIcon.appiconset/Contents.json')) as { images: { filename: string; size: string }[] };
    expect(icon.images).toEqual([{ filename: 'AppIcon-1024.png', idiom: 'universal', platform: 'ios', size: '1024x1024' }]);
  });
});

describe("the iPhone app's AdMob ids", () => {
  it("are the game's own where filled in, Google's published iOS test ids until then, and never the Android app's", () => {
    expect(IOS_ADMOB_TEST).toEqual({
      appId: 'ca-app-pub-3940256099942544~1458002511',
      interstitial: 'ca-app-pub-3940256099942544/4411468910',
      rewarded: 'ca-app-pub-3940256099942544/1712485313',
    });
    expect(IOS_ADMOB.appId).toMatch(/^ca-app-pub-\d+~\d+$/);
    expect(IOS_ADMOB.interstitial).toMatch(/^ca-app-pub-\d+\/\d+$/);
    expect(IOS_ADMOB.rewarded).toMatch(/^ca-app-pub-\d+\/\d+$/);
    expect(IOS_ADMOB_TESTING).toBe(Object.values(IOS_ADMOB).some((id) => id.startsWith('ca-app-pub-3940256099942544')));
    // Google's Android sample units (admobAds.ts TEST_AD_UNITS) are not for an iPhone.
    expect([IOS_ADMOB.interstitial, IOS_ADMOB.rewarded]).not.toContain('ca-app-pub-3940256099942544/5224354917');
    expect([IOS_ADMOB.interstitial, IOS_ADMOB.rewarded]).not.toContain('ca-app-pub-3940256099942544/1033173712');
  });
});

describe("the iPhone app's Codemagic workflow", () => {
  const yaml = read('/codemagic.yaml');

  it('is started by hand only, signs for the App Store and sends the build to TestFlight', () => {
    expect(yaml).toMatch(/^ {2}ios-testflight:$/m);
    expect(yaml).not.toMatch(/^\s*triggering:/m);
    for (const line of [
      'instance_type: mac_mini_m2',
      'app_store_connect: codemagic_asc',
      'distribution_type: app_store',
      `bundle_identifier: ${BUNDLE_ID}`,
      'ROADHAUL_PLATFORM: ios',
      'node: 22',
      'xcode: latest',
      'npm ci',
      'npm run typecheck && npm test',
      'npm run ios',
      'xcode-project use-profiles',
      'get-latest-testflight-build-number',
      'xcode-project build-ipa',
      '--project "$CM_BUILD_DIR/$XCODE_PROJECT"',
      'submit_to_testflight: true',
      'submit_to_app_store: false',
      'auth: integration',
    ]) {
      expect(yaml, line).toContain(line);
    }
    expect(yaml).not.toMatch(/pod install|--workspace/);
  });

  it('records the review video on a simulator, unsigned, with the demo tour, publishing nothing', () => {
    const at = yaml.search(/^ {2}ios-sim-video:$/m);
    expect(at).toBeGreaterThan(0);
    const flow = yaml.slice(at);
    // The last workflow in the file: everything after its name is its own.
    expect(flow.slice(flow.indexOf('\n'))).not.toMatch(/^ {2}[\w-]+:$/m);
    for (const line of [
      'instance_type: mac_mini_m2',
      `BUNDLE_ID: ${BUNDLE_ID}`,
      'ROADHAUL_PLATFORM: ios',
      'node: 22',
      'xcode: latest',
      'npm ci',
      'VITE_DEMO_TOUR=1 npm run ios',
      '-sdk iphonesimulator',
      'CODE_SIGNING_ALLOWED=NO',
      'xcrun simctl bootstatus',
      'recordVideo',
      'kill -INT',
      'roadhaul-review.mp4',
    ]) {
      expect(flow, line).toContain(line);
    }
    for (const line of ['ios_signing', 'publishing:', 'app_store_connect', 'integrations:', 'triggering:']) {
      expect(flow, line).not.toContain(line);
    }
    // Store builds stay tour-free: only this workflow sets the switch, and every build checks it (scripts/check-tour.mjs).
    expect(yaml.split('\n').filter((line) => !line.trim().startsWith('#') && line.includes('VITE_DEMO_TOUR'))).toEqual([
      '        script: VITE_DEMO_TOUR=1 npm run ios',
    ]);
    expect(read('/package.json')).toMatch(/"build": "vite build && node scripts\/check-tour\.mjs"/);
    // The TestFlight workflow keeps its own test run.
    expect(yaml.slice(0, at)).toContain('npm test -- --testTimeout=120000');
  });

  it('stops while the App Store Apple ID is a placeholder, and warns while the AdMob ids are', () => {
    expect(yaml).toMatch(/APP_STORE_APPLE_ID: (APP_STORE_APPLE_ID_PLACEHOLDER|\d+)\n/);
    expect(yaml).toContain("grep -Eq \"^  (appId|interstitial|rewarded): '',$\" src/platform/native/iosAdmob.ts");
  });
});

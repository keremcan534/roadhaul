// Writes the iPhone app's Info.plist, its texts in the game's ten languages (<lang>.lproj/InfoPlist.strings), and the
// matching Xcode project settings.
//
//   node scripts/ios-plist.mjs
//
// - RoadHaul on the home screen in every language (the Android app's app_name has no translations either)
// - iPhone only (TARGETED_DEVICE_FAMILY = 1), on its side only, either way round (as android:screenOrientation
//   sensorLandscape), full screen with the status bar hidden (as the Android app hides its bars), iOS 16.4 at least:
//   the first whose web view runs the game's JavaScript (ES2022 with static class blocks, as three.js uses; the page's
//   own check in index.html asks for the same), the version from package.json
// - Google AdMob: the iOS app id (IOS_ADMOB.appId in src/platform/native/iosAdmob.ts) and Google's SKAdNetwork list for
//   AdMob (https://developers.google.com/admob/ios/3p-skadnetworks: Google and the 49 other buyers)
// - App Tracking Transparency's question, asked once after the consent form (admobAds.ts)
// - saving photo mode's pictures from the share sheet into the photo library (iOS asks first, with these words)
// - no encryption beyond HTTPS (ITSAppUsesNonExemptEncryption), so no export question on every upload
// - the ten languages as the bundle's localizations: the web view's navigator.languages then follows the phone (without
//   them iOS reports English only) and the system's questions come in the player's language
// The project edits are idempotent: running the script again after `npx cap sync ios` changes nothing.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { IOS_ADMOB } from '../src/platform/native/iosAdmob.ts';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const APP = join(ROOT, 'ios/App/App');
const PBX = join(ROOT, 'ios/App/App.xcodeproj/project.pbxproj');
const NAME = 'RoadHaul';
/** The oldest iOS the app installs on (see above). */
const IOS_VERSION = '16.4';

/** Google's SKAdNetwork identifiers for AdMob, in the order of Google's list. */
const SKADNETWORKS = [
  'cstr6suwn9', '4fzdc2evr5', '2fnua5tdw4', 'ydx93a7ass', 'p78axxw29g', 'v72qych5uu', 'ludvb6z3bs', 'cp8zw746q7', '3sh42y64q3', 'c6k4g5qg8m',
  's39g8k73mm', 'wg4vff78zm', '3qy4746246', 'f38h382jlk', 'hs6bdukanm', 'mlmmfzh3r3', 'v4nxqhlyqp', 'wzmmz9fp6w', 'su67r6k2v3', 'yclnxrl5pm',
  't38b2kh725', '7ug5zh24hu', 'gta9lk7p23', 'vutu7akeur', 'y5ghdn5j9k', 'v9wttpbfk9', 'n38lu8286q', '47vhws6wlr', 'kbd757ywx3', '9t245vhmpl',
  'a2p9lx4jpn', '22mmun2rn5', '44jx6755aq', 'k674qkevps', '4468km3ulz', '2u9pt9hc89', '8s468mfl3y', 'klf5c3l5u5', 'ppxm28t8ap', 'kbmxgpxpgc',
  'uw77j35x4d', '578prtvx9j', '4dzt52r2t5', 'tl55sbb4fm', 'c3frkrj4fj', 'e5fvkxwrpn', '8c4e2ghe7u', '3rd42ekr43', '97r2b46745', '3qcr597p9d',
].map((id) => `${id}.skadnetwork`);

/** The game's languages (LANGUAGES in src/data/config/languages.ts; tests/unit/release/iosApp.test.ts checks both). */
const LPROJ = ['id', 'de', 'en', 'es', 'fr', 'it', 'pl', 'pt', 'ru', 'tr'];

/** App Tracking Transparency's question, in the tone of each language's game text. */
const TRACKING = {
  id: 'Jika kamu mengizinkan pelacakan, iklan di game akan lebih sesuai untukmu. Game-nya tetap sama apa pun pilihanmu.',
  de: 'Wenn du Tracking erlaubst, passt die Werbung im Spiel besser zu dir. Das Spiel bleibt in beiden Fällen gleich.',
  en: 'Allowing tracking lets the ads in the game suit you better. The game is the same either way.',
  es: 'Si permites el seguimiento, los anuncios del juego se adaptarán mejor a ti. El juego es el mismo en ambos casos.',
  fr: 'Si tu autorises le suivi, les publicités du jeu te correspondront mieux. Le jeu reste le même dans les deux cas.',
  it: 'Se consenti il tracciamento, gli annunci nel gioco saranno più adatti a te. Il gioco è lo stesso in entrambi i casi.',
  pl: 'Jeśli zezwolisz na śledzenie, reklamy w grze będą lepiej do ciebie dopasowane. Gra jest taka sama w obu przypadkach.',
  pt: 'Se você permitir o rastreamento, os anúncios do jogo combinarão mais com você. O jogo é o mesmo nos dois casos.',
  ru: 'Если разрешить отслеживание, реклама в игре будет лучше тебе подходить. Игра в любом случае остаётся той же.',
  tr: 'İzlemeye izin verirsen oyundaki reklamlar sana daha uygun olur. Oyun her iki durumda da aynı.',
};

/** Why the share sheet's "Save Image" may add to the photo library (photo mode's pictures). */
const PHOTOS = {
  id: 'Menyimpan gambar yang kamu ambil di mode foto ke galeri fotomu.',
  de: 'Speichert die Bilder aus dem Fotomodus in deiner Fotomediathek.',
  en: 'Saves the pictures you take in photo mode to your photo library.',
  es: 'Guarda en tu fototeca las imágenes que tomas en el modo foto.',
  fr: 'Enregistre les images prises en mode photo dans ta photothèque.',
  it: 'Salva nella tua libreria foto le immagini scattate in modalità foto.',
  pl: 'Zapisuje obrazy z trybu zdjęć w twojej bibliotece zdjęć.',
  pt: 'Salva na sua fototeca as imagens que você tira no modo foto.',
  ru: 'Сохраняет снимки из фоторежима в твою медиатеку.',
  tr: 'Fotoğraf modunda çektiğin resimleri fotoğraf arşivine kaydeder.',
};

const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const string = (key, value) => `\t<key>${key}</key>\n\t<string>${escape(value)}</string>\n`;
const flag = (key, on) => `\t<key>${key}</key>\n\t<${on}/>\n`;
const array = (key, items) => `\t<key>${key}</key>\n\t<array>\n${items.map((item) => `\t\t<string>${escape(item)}</string>\n`).join('')}\t</array>\n`;

// ---------------------------------------------------------------- Info.plist and InfoPlist.strings
{
  const plist =
    '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">\n' +
    '<plist version="1.0">\n<dict>\n' +
    string('CAPACITOR_DEBUG', '$(CAPACITOR_DEBUG)') +
    string('CFBundleDevelopmentRegion', 'en') +
    string('CFBundleDisplayName', NAME) +
    string('CFBundleExecutable', '$(EXECUTABLE_NAME)') +
    string('CFBundleIdentifier', '$(PRODUCT_BUNDLE_IDENTIFIER)') +
    string('CFBundleInfoDictionaryVersion', '6.0') +
    array('CFBundleLocalizations', LPROJ) +
    string('CFBundleName', '$(PRODUCT_NAME)') +
    string('CFBundlePackageType', 'APPL') +
    string('CFBundleShortVersionString', '$(MARKETING_VERSION)') +
    string('CFBundleVersion', '$(CURRENT_PROJECT_VERSION)') +
    string('GADApplicationIdentifier', IOS_ADMOB.appId) +
    flag('ITSAppUsesNonExemptEncryption', 'false') +
    flag('LSRequiresIPhoneOS', 'true') +
    string('NSPhotoLibraryAddUsageDescription', PHOTOS.en) +
    string('NSUserTrackingUsageDescription', TRACKING.en) +
    '\t<key>SKAdNetworkItems</key>\n\t<array>\n' +
    SKADNETWORKS.map((id) => `\t\t<dict>\n\t\t\t<key>SKAdNetworkIdentifier</key>\n\t\t\t<string>${id}</string>\n\t\t</dict>\n`).join('') +
    '\t</array>\n' +
    '\t<key>UIApplicationSceneManifest</key>\n\t<dict>\n' +
    '\t\t<key>UIApplicationSupportsMultipleScenes</key>\n\t\t<false/>\n' +
    '\t\t<key>UISceneConfigurations</key>\n\t\t<dict>\n' +
    '\t\t\t<key>UIWindowSceneSessionRoleApplication</key>\n\t\t\t<array>\n\t\t\t\t<dict>\n' +
    '\t\t\t\t\t<key>UISceneConfigurationName</key>\n\t\t\t\t\t<string>Default Configuration</string>\n' +
    '\t\t\t\t\t<key>UISceneDelegateClassName</key>\n\t\t\t\t\t<string>$(PRODUCT_MODULE_NAME).SceneDelegate</string>\n' +
    '\t\t\t\t\t<key>UISceneStoryboardFile</key>\n\t\t\t\t\t<string>Main</string>\n' +
    '\t\t\t\t</dict>\n\t\t\t</array>\n\t\t</dict>\n\t</dict>\n' +
    string('UILaunchStoryboardName', 'LaunchScreen') +
    string('UIMainStoryboardFile', 'Main') +
    array('UIRequiredDeviceCapabilities', ['arm64']) +
    flag('UIRequiresFullScreen', 'true') +
    flag('UIStatusBarHidden', 'true') +
    array('UISupportedInterfaceOrientations', ['UIInterfaceOrientationLandscapeRight', 'UIInterfaceOrientationLandscapeLeft']) +
    flag('UIViewControllerBasedStatusBarAppearance', 'true') +
    '</dict>\n</plist>\n';
  writeFileSync(join(APP, 'Info.plist'), plist);

  const quote = (text) => `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
  for (const language of LPROJ) {
    const folder = join(APP, `${language}.lproj`);
    mkdirSync(folder, { recursive: true });
    writeFileSync(
      join(folder, 'InfoPlist.strings'),
      '/* RoadHaul: the home-screen name and the system questions (written by scripts/ios-plist.mjs) */\n' +
        `CFBundleDisplayName = ${quote(NAME)};\n` +
        `NSPhotoLibraryAddUsageDescription = ${quote(PHOTOS[language])};\n` +
        `NSUserTrackingUsageDescription = ${quote(TRACKING[language])};\n`,
    );
  }
}

// ---------------------------------------------------------------- Xcode project
{
  const { version } = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  let pbx = readFileSync(PBX, 'utf8')
    .replace(/MARKETING_VERSION = [^;]+;/g, `MARKETING_VERSION = ${version};`)
    .replace(/TARGETED_DEVICE_FAMILY = [^;]+;/g, 'TARGETED_DEVICE_FAMILY = 1;')
    .replace(/IPHONEOS_DEPLOYMENT_TARGET = [^;]+;/g, `IPHONEOS_DEPLOYMENT_TARGET = ${IOS_VERSION};`);
  const BUILD_FILE = 'AA0510A12B00000000000001';
  const GROUP = 'AA0510A12B00000000000002';
  const reference = (index) => `AA0510A12B00000000000${100 + index}`;
  if (!pbx.includes(GROUP)) {
    const before = (marker, text) => {
      if (!pbx.includes(marker)) throw new Error(`project.pbxproj: ${marker.trim()} not found`);
      pbx = pbx.replace(marker, `${text}${marker}`);
    };
    const after = (marker, text) => {
      if (!pbx.includes(marker)) throw new Error(`project.pbxproj: ${marker.trim()} not found`);
      pbx = pbx.replace(marker, `${marker}${text}`);
    };
    before(
      '/* End PBXBuildFile section */',
      `\t\t${BUILD_FILE} /* InfoPlist.strings in Resources */ = {isa = PBXBuildFile; fileRef = ${GROUP} /* InfoPlist.strings */; };\n`,
    );
    before(
      '/* End PBXFileReference section */',
      LPROJ.map(
        (language, index) =>
          `\t\t${reference(index)} /* ${language} */ = {isa = PBXFileReference; lastKnownFileType = text.plist.strings; ` +
          `name = ${language}; path = ${language}.lproj/InfoPlist.strings; sourceTree = "<group>"; };\n`,
      ).join(''),
    );
    // The App group lists it after Info.plist; the Resources phase copies it into the app.
    after('\t\t\t\t504EC3131FED79650016851F /* Info.plist */,\n', `\t\t\t\t${GROUP} /* InfoPlist.strings */,\n`);
    after('\t\t\t\t2FAD9763203C412B000D30F8 /* config.xml in Resources */,\n', `\t\t\t\t${BUILD_FILE} /* InfoPlist.strings in Resources */,\n`);
    before(
      '/* End PBXVariantGroup section */',
      `\t\t${GROUP} /* InfoPlist.strings */ = {\n\t\t\tisa = PBXVariantGroup;\n\t\t\tchildren = (\n` +
        LPROJ.map((language, index) => `\t\t\t\t${reference(index)} /* ${language} */,\n`).join('') +
        '\t\t\t);\n\t\t\tname = InfoPlist.strings;\n\t\t\tsourceTree = "<group>";\n\t\t};\n',
    );
  }
  const regions = ['en', 'Base', ...LPROJ.filter((language) => language !== 'en')];
  pbx = pbx.replace(/knownRegions = \([^)]*\);/, `knownRegions = (\n${regions.map((region) => `\t\t\t\t${region},\n`).join('')}\t\t\t);`);
  writeFileSync(PBX, pbx);
}
console.log('Info.plist, InfoPlist.strings and the Xcode project written');

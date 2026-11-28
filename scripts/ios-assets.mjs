// The iPhone app's icon and launch image (ios/App/App/Assets.xcassets), from the App Store icon.
//
//   node scripts/ios-assets.mjs [icon.png]
//
// - AppIcon: one 1024 × 1024 universal icon, the Google Play listing's icon (the starter truck at dusk, drawn by the
//   store-icon scene outside this repository, docs/RELEASE.md) at its full size. Given a picture, the script makes it
//   the icon: flattened onto the splash colour and written without an alpha channel (the App Store refuses an icon
//   with one). iOS applies its own rounded mask.
// - Splash (LaunchScreen.storyboard shows it scaled to fill the screen): the Android splash's colour (#16191D,
//   android/app/src/main/res/values/ic_launcher_background.xml) with the icon on a rounded tile in the middle, small
//   enough to stay whole when the square is cropped to a phone held on its side.
//
// The pictures are decoded and drawn by a 2D canvas in Playwright's headless Chromium (as scripts/androidIcons.mjs
// draws, or the computer's Chrome), and written as RGB PNGs here.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';
import { chromium } from '@playwright/test';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const ASSETS = join(ROOT, 'ios/App/App/Assets.xcassets');
const ICON_DIR = join(ASSETS, 'AppIcon.appiconset');
const ICON = join(ICON_DIR, 'AppIcon-1024.png');
const SPLASH_DIR = join(ASSETS, 'Splash.imageset');
/** The Android splash's colour, the game's dark background. */
const BACKGROUND = '#16191d';
const ICON_SIZE = 1024;
const SPLASH_SIZE = 2732;
/** The tile's side, of the splash's: a 2732 square cropped to a landscape phone keeps its middle 46%. */
const TILE_SHARE = 0.17;

const source = process.argv[2] === undefined ? ICON : resolve(process.argv[2]);
const sourceUrl = `data:image/png;base64,${readFileSync(source).toString('base64')}`;

// Playwright's own Chromium, or the computer's Chrome where that is not installed (npx playwright install).
const browser = await chromium.launch().catch(() => chromium.launch({ channel: 'chrome' }));
try {
  const page = await browser.newPage();
  /** Draws on a `size` canvas in the page and returns its pixels as RGB (the background under any transparency). */
  const draw = (size, tileShare) =>
    page.evaluate(
      async ({ url, size, tileShare, background }) => {
        const image = new Image();
        image.src = url;
        await image.decode();
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const context = canvas.getContext('2d');
        context.fillStyle = background;
        context.fillRect(0, 0, size, size);
        context.imageSmoothingQuality = 'high';
        if (tileShare === 0) {
          context.drawImage(image, 0, 0, size, size);
        } else {
          const side = Math.round(size * tileShare);
          const left = (size - side) / 2;
          context.save();
          context.beginPath();
          context.roundRect(left, left, side, side, side * 0.22);
          context.clip();
          context.drawImage(image, left, left, side, side);
          context.restore();
        }
        const rgba = context.getImageData(0, 0, size, size).data;
        const rgb = new Uint8Array(size * size * 3);
        for (let i = 0, j = 0; i < rgba.length; i += 4, j += 3) {
          rgb[j] = rgba[i];
          rgb[j + 1] = rgba[i + 1];
          rgb[j + 2] = rgba[i + 2];
        }
        // Base64 in slices: one string of 22 MB of characters is fine, one call with as many arguments is not.
        let binary = '';
        for (let at = 0; at < rgb.length; at += 0x8000) {
          binary += String.fromCharCode(...rgb.subarray(at, at + 0x8000));
        }
        return btoa(binary);
      },
      { url: sourceUrl, size, tileShare, background: BACKGROUND },
    );

  const icon = Buffer.from(await draw(ICON_SIZE, 0), 'base64');
  mkdirSync(ICON_DIR, { recursive: true });
  // Capacitor's template icon goes: one 1024 icon is all Xcode needs.
  rmSync(join(ICON_DIR, 'AppIcon-512@2x.png'), { force: true });
  writeFileSync(ICON, encodePng(ICON_SIZE, icon));
  writeFileSync(
    join(ICON_DIR, 'Contents.json'),
    `${JSON.stringify({ images: [{ filename: 'AppIcon-1024.png', idiom: 'universal', platform: 'ios', size: '1024x1024' }], info: { author: 'xcode', version: 1 } }, null, 2)}\n`,
  );

  // The splash is drawn from the icon just written, so a run without a picture gives the same files again.
  const splash = encodePng(SPLASH_SIZE, Buffer.from(await draw(SPLASH_SIZE, TILE_SHARE), 'base64'));
  mkdirSync(SPLASH_DIR, { recursive: true });
  const names = ['splash-2732x2732-2.png', 'splash-2732x2732-1.png', 'splash-2732x2732.png'];
  for (const name of names) {
    writeFileSync(join(SPLASH_DIR, name), splash);
  }
  writeFileSync(
    join(SPLASH_DIR, 'Contents.json'),
    `${JSON.stringify({ images: names.map((filename, index) => ({ idiom: 'universal', filename, scale: `${index + 1}x` })), info: { author: 'xcode', version: 1 } }, null, 2)}\n`,
  );
} finally {
  await browser.close();
}
console.log(`iOS icon and splash written into ${ASSETS}`);

/** A square RGB PNG (8 bits a channel, no alpha). */
function encodePng(size, rgb) {
  const stride = size * 3;
  const rows = Buffer.alloc(size * (stride + 1));
  for (let y = 0; y < size; y++) {
    rows[y * (stride + 1)] = 0; // Filter: none.
    rgb.copy(rows, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header.set([8, 2, 0, 0, 0], 8); // 8 bits per channel, RGB, deflate, no interlace.
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(rows, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

function chunk(type, data) {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([length, body, crc]);
}

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let k = 0; k < 8; k++) {
      crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

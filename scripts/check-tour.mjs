// Runs after every `vite build` (package.json "build"): the App Review video's demo tour (src/ui/debug/demoTour.ts)
// must be in dist only when VITE_DEMO_TOUR=1 was set for the build (codemagic.yaml, ios-sim-video), and nowhere in any
// other build (the store builds, the web game).
// Usage: node scripts/check-tour.mjs [distDir]
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = process.argv[2] ?? fileURLToPath(new URL('../dist', import.meta.url));
const wanted = process.env.VITE_DEMO_TOUR === '1';
// The finger circle's class (TOUR_MARK) and the tour's log lines: either means tour code is in the bundle.
const MARKS = ['rh-demo-tour', '[demo tour]'];

const files = [];
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) {
      walk(path);
    } else if (/\.(js|mjs|html|css)$/.test(name)) {
      files.push(path);
    }
  }
})(dist);
if (!files.some((file) => file.endsWith('.js'))) {
  console.error(`check-tour: no JavaScript in ${dist}`);
  process.exit(1);
}

const hits = files.filter((file) => {
  const text = readFileSync(file, 'utf8');
  return MARKS.some((mark) => text.includes(mark));
});
if (wanted && hits.length === 0) {
  console.error('check-tour: VITE_DEMO_TOUR=1 but the demo tour is not in the build');
  process.exit(1);
}
if (!wanted && hits.length > 0) {
  console.error(`check-tour: demo tour code in a normal build: ${hits.map((file) => relative(dist, file)).join(', ')}`);
  process.exit(1);
}
console.log(wanted ? `check-tour: demo tour build (${relative(dist, hits[0])})` : `check-tour: no demo tour code in ${files.length} built files`);

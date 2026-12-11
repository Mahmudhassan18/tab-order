import { readFile, readdir } from 'node:fs/promises';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

process.env.PLAYWRIGHT_BROWSERS_PATH ??= fileURLToPath(new URL('../.playwright/', import.meta.url));

const { chromium } = await import('playwright');
const { predict } = await import('../dist/predict.js');

async function observe(browser, file, reverse) {
  const page = await browser.newPage();
  try {
    await page.addInitScript(() => {
      window.tabOrderFocus = [];
      window.addEventListener('focusin', ({ target }) => {
        const segments = [];
        for (let element = target; element instanceof Element; element = element.parentElement) {
          let occurrence = 1;
          for (let sibling = element.previousElementSibling; sibling; sibling = sibling.previousElementSibling) {
            if (sibling.localName === element.localName && sibling.namespaceURI === element.namespaceURI) {
              occurrence++;
            }
          }
          const tag = element.localName;
          segments.unshift(occurrence === 1 ? tag : `${tag}:nth-of-type(${occurrence})`);
        }
        window.tabOrderFocus.push(segments.join('>'));
      });
    });
    await page.goto(pathToFileURL(resolve(file)).href);
    await page.evaluate(() => window.tabOrderFocus.splice(0));
    const maxPresses = await page.locator('*').count() + 4;
    const stops = [];
    const seen = new Set();
    let emptyPresses = 0;
    for (let press = 0; press < maxPresses; press++) {
      await page.keyboard.press(reverse ? 'Shift+Tab' : 'Tab');
      const paths = await page.evaluate(() => window.tabOrderFocus.splice(0));
      if (paths.length === 0) {
        // Chromium can move focus out of the document once at the end of the cycle.
        emptyPresses++;
        if (stops.length === 0 && emptyPresses === 2) return stops;
        continue;
      }
      emptyPresses = 0;
      if (paths.length !== 1) throw new Error('One key press focused multiple elements');
      const [path] = paths;
      if (path === stops[0]) return stops;
      if (seen.has(path)) throw new Error(`Focus repeated at ${path} before returning to the first stop`);
      seen.add(path);
      stops.push(path);
    }
    throw new Error(`Focus did not loop within ${maxPresses} key presses`);
  } finally {
    await page.close();
  }
}

function compare(expected, actual) {
  for (let i = 0; i < Math.max(expected.length, actual.length); i++) {
    if (expected[i] !== actual[i]) {
      return `DIFF at stop ${i + 1}: predicted ${expected[i] ?? '(end)'}, Chromium ${actual[i] ?? '(end)'}`;
    }
  }
  return 'MATCH';
}

async function main(args) {
  if (args.length !== 1) throw new Error('Usage: node judge/run.mjs <page.html> | --all');
  const batch = args[0] === '--all';
  const fixtures = fileURLToPath(new URL('../fixtures/', import.meta.url));
  const files = batch
    ? (await readdir(fixtures)).filter(name => name.endsWith('.html')).sort().map(name => join(fixtures, name))
    : args;
  if (files.length === 0) throw new Error('No fixtures found');

  const browser = await chromium.launch({ channel: 'chromium' });
  try {
    const rows = [];
    for (const file of files) {
      const html = await readFile(file, 'utf8');
      const results = [];
      for (const reverse of [false, true]) {
        const expected = predict(html, reverse).map(stop => stop.path);
        try {
          results.push(compare(expected, await observe(browser, file, reverse)));
        } catch (error) {
          results.push(`ERROR: ${error.message}`);
        }
      }
      rows.push({ page: basename(file), Tab: results[0], 'Shift+Tab': results[1] });
    }
    if (batch) console.table(rows);
    else for (const direction of ['Tab', 'Shift+Tab']) console.log(`${direction}: ${rows[0][direction]}`);
    const passed = rows.filter(row => row.Tab === 'MATCH' && row['Shift+Tab'] === 'MATCH').length;
    if (batch) console.log(`${passed}/${rows.length} pages passed in both directions.`);
    if (passed !== rows.length) process.exitCode = 1;
  } finally {
    await browser.close();
  }
}

main(process.argv.slice(2)).catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});

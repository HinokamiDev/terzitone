// The mark as pictures, for home screens and for search engines: npm run marks
import { writeFileSync } from 'node:fs';
import { openBrowser } from '../packages/terzitone/src/browser.js';
import { solve } from '../packages/terzitone/src/solve.js';
import { mark } from '../site/src/mark.js';
import { question, START } from '../site/src/view.js';

const tone = solve(question(START)).themes.light.link.hex;
const browser = await openBrowser();
try {
  const page = await browser.newPage();
  await page.goto('data:text/html,<title>marks</title>');
  for (const size of [180, 192, 512]) {
    await page.setViewport({ width: size, height: size });
    await page.evaluate(
      (html) => {
        document.documentElement.innerHTML = html;
      },
      `<style>*{margin:0}svg{display:block;width:100vw;height:100vh;background:#fff}</style>${mark(START.color, tone, 0)}`,
    );
    const file = new URL(`../site/src/icon-${size}.png`, import.meta.url);
    writeFileSync(file, Buffer.from(await page.screenshot(), 'base64'));
  }
} finally {
  await browser.close();
}

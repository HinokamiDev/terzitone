// The picture that a link to the site shows, in both languages: npm run share
import { readFileSync, writeFileSync } from 'node:fs';
import { openBrowser, wait } from '../packages/terzitone/src/browser.js';
import { solve } from '../packages/terzitone/src/solve.js';
import { question, START } from '../site/src/view.js';
import { icons } from '../site/src/icons.js';
import { words } from '../site/src/words.js';

const font = readFileSync(new URL('../site/src/archivo.woff2', import.meta.url)).toString('base64');
const { light } = solve(question(START)).themes;

const row = (w, link, icon, label) => `<div class="row">
<span class="link" style="color:${link}">${w.samples.link}</span>
<span class="icon" style="color:${icon}">${icons.heart}</span>
<span class="button" style="color:${label}">${w.samples.button}</span></div>`;

const picture = (w) => `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:Archivo;src:url(data:font/woff2;base64,${font});font-weight:500 800}
*{box-sizing:border-box;margin:0}body{width:1200px;height:630px;display:grid;grid-template:1fr 1fr/690px 1fr;font:700 40px/1 Archivo;color:#121212;background:#fff}
.panel{padding:44px 52px;display:flex;flex-direction:column;justify-content:space-between}
.mine{background:${START.color}}.tone{background:${light.link.hex};color:#fff;justify-content:flex-end}
h1{font:800 100px/.9 Archivo;letter-spacing:-.045em;white-space:nowrap;margin-left:-5px}b{font-size:34px;font-weight:800}
.row{display:grid;grid-template-columns:1fr auto;align-content:center;align-items:center;gap:34px 30px;padding:0 52px}.row+.panel+.row{border-top:2px solid #ddd}
.link{text-decoration:underline;text-decoration-thickness:4px;text-underline-offset:9px;font-size:38px;font-weight:600;white-space:nowrap}.icon svg{display:block;width:84px;height:84px}
.button{grid-column:1/-1;justify-self:start;background:${START.color};border-radius:99px;padding:24px 42px;font-size:36px}
</style><div class="panel mine"><b>Terzitone</b><h1>${w.nice}</h1></div>${row(w, START.color, START.color, '#fff')}
<div class="panel tone"><h1>${w.use}</h1></div>${row(w, light.link.hex, light.icon.hex, light.buttonText.hex)}`;

const browser = await openBrowser();
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 630 });
  await page.goto('data:text/html,<title>share</title>');
  for (const [language, name] of [
    ['en', 'share.png'],
    ['tr', 'share-tr.png'],
  ]) {
    await page.evaluate((html) => {
      document.open();
      document.write(html);
      document.close();
    }, picture(words[language]));
    await wait(700);
    const file = new URL(`../site/src/${name}`, import.meta.url);
    writeFileSync(file, Buffer.from(await page.screenshot(), 'base64'));
  }
} finally {
  await browser.close();
}

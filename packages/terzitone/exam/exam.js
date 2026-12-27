// Twenty known mistakes, one per page. The clean page must stay silent and every mistake must be found.
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readFileSync } from 'node:fs';
import { checkPages } from '../src/check.js';
import { solve } from '../src/solve.js';
import { toCss } from '../src/write.js';

const brand = JSON.parse(readFileSync(new URL('../test/brands/studio.json', import.meta.url)));
const page = ({ css = '', body = '', swap = [] } = {}) => {
  let html = `<!doctype html><html lang="en"><meta charset="utf-8"><title>Shop</title><style>${toCss(solve(brand))}
*{box-sizing:border-box}body{margin:0;background:var(--color-page);color:var(--color-text);font:17px/1.5 system-ui}
header,main,footer{padding:24px}a{color:var(--color-link)}.note{color:var(--color-muted-text)}
.card{background:var(--color-card);padding:24px;border-radius:8px}
button{background:var(--color-button);color:var(--color-button-text);border:0;border-radius:99px;padding:12px 24px;font:inherit}
button:hover{background:var(--color-button-active);color:var(--color-button-active-text)}
input{background:transparent;color:inherit;border:1px solid var(--color-border);border-radius:8px;padding:12px;font:inherit}
input::placeholder{color:var(--color-muted-text);opacity:1}
.icon{background:none;padding:8px;color:var(--color-icon)}.error{color:var(--color-error)}.done{color:var(--color-success)}
:focus-visible{outline:2px solid var(--color-focus)}
.veil{background:rgba(26,23,22,.72);text-decoration:none;border:1px solid transparent}.veil:hover{border-color:initial;color:inherit}@media (forced-colors:active){.veil{border-color:ButtonText}}.soft{text-decoration-color:color-mix(in srgb,currentColor 35%,transparent)}${css}</style>
<header><b>Shop</b> <button class="icon" aria-label="Cart"><svg width="24" height="24" viewBox="0 0 24 24"><path d="M4 7h16l-2 12H6z" fill="none" stroke="currentColor" stroke-width="2"/></svg></button></header>
<main><h1>Your order is on its way</h1><p class="note">At your door tomorrow.</p><p><a href="#">Where is my order?</a></p>
<div class="card"><h2>Hoodie</h2><p>Two pieces</p><button class="buy">Add to cart</button></div>
<p><input class="mail" placeholder="Your e-mail"></p><p class="error">Error: no such address</p><p class="done">Done: saved</p>
<button disabled style="opacity:.4">Sold out</button></main><footer class="note">Istanbul</footer>${body}</html>`;
  for (const [from, to] of swap) {
    if (!html.includes(from)) throw new Error(`Nothing to swap: ${from}`);
    html = html.replace(from, to);
  }
  return html;
};
const foreign = (color) => (p) => p.kind === 'foreign' && p.color === color;
const weak = (part, where) => (p) =>
  p.kind === 'weak' && p.part === part && p.where.some((w) => w.includes(where));

const MISTAKES = [
  [
    'brand color as small text on the light page',
    { css: '.note{color:#ff5a3c}' },
    weak('text', 'note'),
  ],
  ['a slip of two digits', { css: 'h2{color:#1a1719}' }, foreign('#1a1719')],
  ['foreign color only on hover', { css: '.buy:hover{background:#e04a2c}' }, foreign('#e04a2c')],
  ['foreign color inline', { swap: [['<h2>', '<h2 style="color:#333333">']] }, foreign('#333333')],
  ['faded text', { css: '.note{opacity:.5}' }, weak('text', 'note')],
  ['see-through text color', { css: '.card p{color:rgb(26 23 22 / .4)}' }, weak('text', 'card')],
  [
    'white label on the brand color',
    { css: '.buy{background:#ff5a3c;color:#f3ece4}' },
    weak('text', 'buy'),
  ],
  ['field edge too faint', { css: '.mail{border-color:#faf8f4}' }, weak('border', 'mail')],
  ['placeholder too faint', { css: '.mail::placeholder{color:#ff5a3c}' }, weak('text', 'mail')],
  ['icon too faint', { css: '.icon{color:#faf8f4}' }, weak('icon', 'icon')],
  [
    'wrong only in the dark theme',
    { css: '@media (prefers-color-scheme:dark){a{color:#c7361b}}' },
    weak('text', 'a'),
  ],
  [
    'wrong only on a phone',
    { css: '@media (max-width:500px){.note{color:#ff5a3c}}' },
    weak('text', 'note'),
  ],
  [
    'foreign color in a gradient',
    { css: '.card{border-image:none}header{background:linear-gradient(#f3ece4,#ffd9c9)}' },
    foreign('#ffd9c9'),
  ],
  [
    'foreign color in a shadow',
    { css: '.card{box-shadow:0 2px 8px #7a3b2e55}' },
    foreign('#7a3b2e'),
  ],
  ['foreign color as a name', { css: '.done{color:seagreen}' }, foreign('#2e8b57')],
  ['foreign color in HSL', { css: '.done{color:hsl(200 80% 30%)}' }, foreign('#0f618a')],
  [
    'foreign color inside a web component',
    {
      body: '<x-tag></x-tag><script>customElements.define("x-tag",class extends HTMLElement{connectedCallback(){this.attachShadow({mode:"open"}).innerHTML="<p style=\'color:#5b2be0\'>New</p>"}})</script>',
    },
    foreign('#5b2be0'),
  ],
  [
    'weak text far down the page',
    { body: '<div style="height:3000px"></div><p class="late" style="color:#ff5a3c">Late</p>' },
    weak('text', 'late'),
  ],
  [
    'text on a panel of the wrong theme',
    {
      body: '<div style="background:#1a1716;padding:24px"><p class="on" style="color:#c7361b">Offer</p></div>',
    },
    weak('text', 'on'),
  ],
  ['foreign color in a variable', { css: ':root{--sale:#d4145a}' }, foreign('#d4145a')],
];

const folder = mkdtempSync(join(tmpdir(), 'colors-exam-'));
const address = (html, name) => {
  const file = join(folder, `${name}.html`);
  writeFileSync(file, html);
  return pathToFileURL(file).href;
};
try {
  const urls = [
    address(page(), 'clean'),
    ...MISTAKES.map(([, change], i) => address(page(change), `mistake-${i + 1}`)),
  ];
  const [clean, ...rest] = await checkPages(urls, brand);
  console.log(`clean page: ${clean.problems.length} alarms, ${clean.checked} pairs`);
  if (clean.problems.length) console.log(clean.problems);
  let found = 0;
  rest.forEach(({ problems }, i) => {
    const [title, , isIt] = MISTAKES[i];
    const hit = problems.some(isIt);
    found += hit;
    const others = problems
      .filter((p) => !isIt(p))
      .map((p) => `${p.kind} ${p.color}${p.ground ? ` on ${p.ground} ${p.where[0]}` : ''}`);
    console.log(
      `${hit ? 'found ' : 'MISSED'} ${i + 1}. ${title}${others.length ? `   also: ${others.join(', ')}` : ''}`,
    );
  });
  console.log(`${found} of ${MISTAKES.length}`);
  process.exitCode = found === MISTAKES.length && !clean.problems.length ? 0 : 1;
} finally {
  rmSync(folder, { recursive: true, force: true });
}

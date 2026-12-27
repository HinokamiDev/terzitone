import test from 'node:test';
import assert from 'node:assert/strict';
import { distance, fromOklch, normalize, notations, toOklch } from '../src/color.js';
import { onPaper } from '../src/paper.js';
import { sheet, toCard, toSwatches } from '../src/print.js';
import { solve } from '../src/solve.js';
import { files, toCss, toDesignMd } from '../src/write.js';

const brand = {
  color: '#ff5a3c',
  colors: { ink: '#1a1716' },
  grounds: { light: ['#f3ece4'], dark: ['#1a1716'] },
};
const answer = solve(brand);

/** Little CMS 2.19 with the whole FOGRA39L_coated.icc: ink, CIEDE2000 to the color on the screen. */
const MEASURED = [
  ['#ffd400', 0.8],
  ['#e32c25', 0.5],
  ['#ff5a3c', 3.7],
  ['#2c3997', 2],
  ['#38b6ff', 4.1],
  ['#1fc7a0', 4.9],
  ['#9b8cff', 9.2],
  ['#2b3bff', 11.3],
  ['#00ff00', 18.3],
];

test('paper changes a color as much as the full profile says', () => {
  for (const [hex, drift] of MEASURED)
    assert.ok(Math.abs(onPaper(hex).drift - drift) < 0.6, `${hex} ${onPaper(hex).drift}`);
});

test('a mix is clean: whole percents, no traces, no dust, not too much ink', () => {
  for (let i = 0; i < 400; i++) {
    const hex = `#${((i * 41943) % 0x1000000).toString(16).padStart(6, '0')}`;
    const { cmyk } = onPaper(hex);
    assert.ok(
      cmyk.every((ink) => Number.isInteger(ink) && ink >= 0 && ink <= 100),
      hex,
    );
    assert.ok(cmyk.reduce((a, b) => a + b) <= 240, hex);
  }
  assert.deepEqual(onPaper('#ffffff').cmyk, [0, 0, 0, 0]);
  assert.equal(onPaper('#f3ece4').cmyk[3], 0);
  // A gray is black ink alone. Three colors on top of each other would tint it.
  assert.deepEqual(onPaper('#808080').cmyk.slice(0, 3), [0, 0, 0]);
});

test('a vivid color keeps its hue on paper, all around the wheel', () => {
  for (let h = 0; h < 360; h += 6)
    for (const l of [0.45, 0.6, 0.75, 0.88]) {
      const c = [0.32, 0.26, 0.2, 0.14].find((strength) => fromOklch({ l, c: strength, h }));
      const hex = c && fromOklch({ l, c, h });
      if (!hex) continue;
      const [from, to] = [toOklch(hex), toOklch(onPaper(hex).seen)];
      const turn = Math.abs(((to.h - from.h + 540) % 360) - 180);
      assert.ok(turn < 8 && to.c > 0.05, `${hex} becomes ${onPaper(hex).seen}`);
    }
  // CIEDE2000 alone prints this purple with cyan and black: gray.
  assert.ok(onPaper('#8000ff').cmyk[1] > 70);
});

test('what the paper shows is no brighter than ink can be', () => {
  assert.ok(onPaper('#00ff00').change === 'far' && onPaper('#00ff00').looks === 'duller');
  assert.ok(distance(onPaper('#e32c25').seen, '#e32c25') < 1.5);
});

/** Reads a notation the way CSS Color 4 does. */
function parse(text) {
  const [, kind, rest] = /^(\w+)\((.*)\)$/.exec(text);
  const [a, b, c] = rest.split(' ').map(parseFloat);
  const byte = (v) =>
    Math.round(v * 255)
      .toString(16)
      .padStart(2, '0');
  if (kind === 'rgb') return `#${[a, b, c].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  if (kind === 'hsl') {
    const f = (n) => {
      const k = (n + a / 30) % 12;
      const s = (b / 100) * Math.min(c / 100, 1 - c / 100);
      return c / 100 - s * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    };
    return `#${[0, 8, 4].map((n) => byte(f(n))).join('')}`;
  }
  const [x, y] = [b * Math.cos((c * Math.PI) / 180), b * Math.sin((c * Math.PI) / 180)];
  const [l, m, s] = [
    a / 100 + 0.3963377774 * x + 0.2158037573 * y,
    a / 100 - 0.1055613458 * x - 0.0638541728 * y,
    a / 100 - 0.0894841775 * x - 1.291485548 * y,
  ].map((v) => v ** 3);
  return `#${[
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
    .map((v) => Math.min(1, Math.max(0, v)))
    .map((v) => byte(v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055))
    .join('')}`;
}
test('every notation comes back as the same color', () => {
  for (let i = 0; i < 6000; i++) {
    const hex = normalize(((i * 2796203 + 11) % 0x1000000).toString(16).padStart(6, '0'));
    for (const kind of ['rgb', 'hsl', 'oklch'])
      assert.equal(parse(notations[kind](hex)), hex, notations[kind](hex));
  }
});

test('ink the brand decided is kept, and measured like any other', () => {
  const print = { brand: { cmyk: [0, 78, 78, 0], spot: 'House Orange' } };
  const [mine] = sheet(answer, { print });
  assert.deepEqual(mine.cmyk, [0, 78, 78, 0]);
  assert.equal(mine.spot, 'House Orange');
  assert.ok(mine.drift > 3 && mine.drift < 4.5);
  assert.match(toDesignMd(answer, 'X', { print }), /0 78 78 0 or House Orange/);
  assert.throws(() => sheet(answer, { print: { brand: { cmyk: [0, 78, 78] } } }), /four numbers/);
  assert.throws(() => sheet(answer, { print: { blue: {} } }), /not a color of the brand/);
});

test('only colors that get printed are on the card, and names cannot break it', () => {
  assert.deepEqual(
    sheet(answer).map(({ hex }) => hex),
    ['#ff5a3c', '#1a1716', answer.added.find(({ kind }) => kind === 'brand').hex],
  );
  const card = toCard(answer, '<b>"&', { print: { ink: { spot: '<i>' } }, language: 'tr' });
  assert.ok(!/<b>|<i>|undefined|NaN/.test(card));
});

/** Reads swatches back, block by block. */
function readSwatches(bytes) {
  const view = new DataView(bytes.buffer);
  assert.equal(String.fromCharCode(...bytes.slice(0, 4)), 'ASEF');
  const list = [];
  let at = 12;
  while (at < bytes.length) {
    const [kind, size] = [view.getUint16(at), view.getUint32(at + 2)];
    const entry = { kind };
    if (size) {
      const letters = view.getUint16(at + 6);
      const codes = Array.from({ length: letters }, (_, i) => view.getUint16(at + 8 + i * 2));
      assert.equal(codes.pop(), 0);
      entry.title = String.fromCharCode(...codes);
      const rest = at + 8 + letters * 2;
      if (kind === 1) {
        entry.model = String.fromCharCode(...bytes.slice(rest, rest + 4)).trim();
        entry.values = Array.from({ length: entry.model.length }, (_, i) =>
          view.getFloat32(rest + 4 + i * 4),
        );
        assert.equal(rest + 6 + entry.model.length * 4, at + 6 + size);
      }
    }
    list.push(entry);
    at += 6 + size;
  }
  assert.equal(at, bytes.length);
  assert.equal(list.length, view.getUint32(8));
  return list;
}
test('swatches can be read back: three groups, screen in RGB and print in CMYK', () => {
  const list = readSwatches(toSwatches(answer, 'Dükkân 🧵', { print: { brand: { spot: 'Ş 1' } } }));
  const groups = list.filter(({ kind }) => kind === 0xc001).map(({ title }) => title);
  assert.deepEqual(groups, ['Dükkân 🧵 light', 'Dükkân 🧵 dark', 'Dükkân 🧵 print']);
  assert.equal(list.filter(({ kind }) => kind === 0xc002).length, 3);
  // The spot color comes next to its CMYK version, not instead of it.
  assert.ok(list.some(({ title }) => title === 'Ş 1'));
  assert.ok(list.some(({ title }) => title === 'Brand color 0 77 79 0'));
  // Two swatches with one name get "copy" behind it in InDesign.
  const names = list.filter(({ kind }) => kind === 1).map(({ title }) => title);
  assert.equal(new Set(names).size, names.length);
  for (const { model, values } of list.filter(({ kind }) => kind === 1))
    assert.ok(['RGB', 'CMYK'].includes(model) && values.every((v) => v >= 0 && v <= 1));
});

test('colors.css can be written in every notation', () => {
  assert.match(toCss(answer, 'X', { format: 'oklch' }), /--color-button: oklch\(/);
  assert.match(files(answer, 'X', { format: 'rgb' })['colors.css'], /--color-button: rgb\(/);
  assert.throws(() => toCss(answer, 'X', { format: 'cmyk' }), /format is one of/);
});

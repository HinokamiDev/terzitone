// What the page shows for random colors on random pages: everything readable, no empty words, and what
// people must tell apart looks different. Dark, gray and pale brands come up more often, because there
// the brand color takes over more places.
import { contrast, distance, fromOklch, luminance } from '../../packages/terzitone/src/color.js';
import { solve } from '../../packages/terzitone/src/solve.js';
import { question, view } from '../src/view.js';
import { words } from '../src/words.js';

const APART = 8; // CIEDE2000: seen at a glance, side by side
const PAIRS = [
  ['button', 'buttonActive'],
  ['text', 'mutedText'],
  ['border', 'focus'],
];
const MESSAGES = ['error', 'success', 'warning', 'info'];
const COUNT = 160;

const between = (from, to) => from + Math.random() * (to - from);
function pick(l, c, fits = () => true) {
  for (;;) {
    const hex = fromOklch({ l: between(...l), c: between(...c), h: between(0, 360) });
    if (hex && fits(hex)) return hex;
  }
}
const KINDS = [
  [
    [0.1, 0.98],
    [0, 0.25],
  ],
  [
    [0.1, 0.4],
    [0, 0.2],
  ],
  [
    [0.1, 0.98],
    [0, 0.03],
  ],
  [
    [0.85, 0.99],
    [0, 0.2],
  ],
];
const EDGES = [
  '#000000',
  '#ffffff',
  '#777777',
  '#767676',
  '#7b7b00',
  '#808080',
  '#fefefe',
  '#324343',
];

export default async function check() {
  const faults = new Map();
  const note = (what, where) => faults.set(what, [...(faults.get(what) || []), where]);
  for (let i = 0; i < COUNT; i++) {
    const color = EDGES[i] || pick(...KINDS[i % 4]);
    const isPlain = i % 2;
    const light = isPlain ? '#ffffff' : pick([0.7, 1], [0, 0.15], (hex) => luminance(hex) >= 0.4);
    const dark = isPlain ? '#121212' : pick([0, 0.35], [0, 0.1], (hex) => luminance(hex) <= 0.06);
    const where = `${color} on ${light} and ${dark}`;
    const answer = solve(question({ color, light, dark }));
    const { colors, parts } = view(answer, words.tr, true);
    if (/undefined|null|NaN/.test(JSON.stringify(parts))) note('empty word', where);
    for (const [ground, ink] of [
      ['mine', 'on-mine'],
      ['tone', 'on-tone'],
      ['page', 'on-page'],
      ['night', 'on-night'],
    ])
      if (contrast(colors[ground], colors[ink]) < 4.5) note(`text on ${ground}`, where);
    for (const [theme, jobs] of Object.entries(answer.themes)) {
      const page = { light, dark }[theme];
      for (const [job, { contrast: reached, least }] of Object.entries(jobs))
        if (reached < least) note(`weak ${job}`, where);
      for (const job of ['button', 'buttonActive'])
        if (contrast(jobs[job].hex, page) < 1.2) note(`${job} melts into the page`, where);
      const pairs = [...PAIRS, ...MESSAGES.map((job) => [job, 'text'])];
      MESSAGES.forEach((a, k) => pairs.push(...MESSAGES.slice(k + 1).map((b) => [a, b])));
      for (const [a, b] of pairs)
        if (distance(jobs[a].hex, jobs[b].hex) < APART) note(`${a} looks like ${b}`, where);
    }
  }
  if (!faults.size) return [{ name: `${COUNT} random brands`, isOk: true, more: '' }];
  return [...faults].map(([name, list]) => ({
    name,
    isOk: false,
    more: `${list.length} times, ${list[0]}`,
  }));
}

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { distance, normalize } from './color.js';
import { palette } from './check.js';

const FILES = new Set('.css .scss .less .html .js .jsx .ts .tsx .vue .svelte .astro'.split(' '));
const SKIP = /^(node_modules|dist|build|\..*)$/;
const LITERAL =
  /(?<![\w&-])#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})(?![\w-])|\brgba?\(\s*\d+[,\s]+\d+[,\s]+\d+/gi;

const toHex = (text) => {
  if (text[0] !== '#') {
    return `#${text
      .match(/\d+/g)
      .slice(0, 3)
      .map((n) => Math.min(255, +n).toString(16).padStart(2, '0'))
      .join('')}`;
  }
  const digits = text.slice(1);
  if (digits.length === 4) return normalize(digits.slice(0, 3));
  return normalize(digits.length === 8 ? digits.slice(0, 6) : digits);
};

/** "#add" can also be the name of an element: in a selector, a link or a script. */
const isName = (line, { 0: text, index }) =>
  /^[^;}]*\{/.test(line.slice(index + text.length)) ||
  /href=["']?$/.test(line.slice(0, index)) ||
  (/^#[a-f]{3,4}$/i.test(text) && !/^#fff/i.test(text) && !/:\s*$/.test(line.slice(0, index)));

/** Colors written in source files that the brand does not have. A line with "color-ok" is left alone. */
export function scan(path, brand) {
  const names = palette(brand);
  const problems = new Map();
  const visit = (at) => {
    if (statSync(at).isDirectory()) {
      for (const name of readdirSync(at)) if (!SKIP.test(name)) visit(join(at, name));
      return;
    }
    if (!FILES.has(extname(at))) return;
    readFileSync(at, 'utf8')
      .split('\n')
      .forEach((line, i) => {
        if (line.length > 5000 || line.includes('color-ok')) return;
        for (const match of line.matchAll(LITERAL)) {
          if (isName(line, match)) continue;
          const color = toHex(match[0]);
          if (names.has(color)) continue;
          if (!problems.has(color)) {
            const use = [...names.keys()].reduce((a, b) =>
              distance(b, color) < distance(a, color) ? b : a,
            );
            const away = distance(color, use);
            problems.set(color, {
              kind: 'foreign',
              color,
              use,
              name: names.get(use),
              away,
              where: [],
              count: 0,
            });
          }
          const problem = problems.get(color);
          problem.count++;
          problem.where.push(`${at}:${i + 1}`);
        }
      });
  };
  visit(path);
  return [...problems.values()].sort((a, b) => b.count - a.count);
}

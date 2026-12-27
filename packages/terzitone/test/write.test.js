import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { solve } from '../src/solve.js';
import { explain } from '../src/explain.js';
import { files, toCss, toTailwind, toTokens } from '../src/write.js';

const read = (name) => JSON.parse(readFileSync(new URL(`./brands/${name}.json`, import.meta.url)));
const own = read('full-palette');

test('the full palette of a real brand gives back the table its designer made by hand', () => {
  const { themes, added } = solve(own);
  const hand = {
    light: {
      text: '#1a1716',
      mutedText: '#5f5650',
      link: '#c2391a',
      button: '#1a1716',
      buttonText: '#f3ece4',
      border: '#8d837b',
      focus: '#1a1716',
    },
    dark: {
      text: '#f3ece4',
      mutedText: '#8d837b',
      link: '#ff5a3c',
      button: '#ff5a3c',
      buttonText: '#1a1716',
      border: '#8d837b',
      focus: '#f3ece4',
    },
  };
  assert.deepEqual(added, []);
  for (const [theme, jobs] of Object.entries(hand))
    for (const [job, hex] of Object.entries(jobs))
      assert.equal(themes[theme][job].hex, hex, `${theme} ${job}`);
});

test('a job the brand decided is kept and a weak choice is reported', () => {
  const answer = solve({ ...own, jobs: { light: { link: '#ff5a3c' } } });
  assert.equal(answer.themes.light.link.hex, '#ff5a3c');
  assert.ok(explain(answer).fails.some(({ job, theme }) => job === 'link' && theme === 'light'));
  assert.deepEqual(explain(solve(own)).fails, []);
});

test('every file names the same jobs', () => {
  const answer = solve(own);
  const css = toCss(answer);
  const names = [...toTailwind(answer).matchAll(/(--color-[\w-]+): var\(\1\)/g)].map((m) => m[1]);
  assert.ok(names.length > 12);
  const { color } = JSON.parse(toTokens(answer));
  for (const name of names) {
    assert.equal(css.split(`${name}:`).length - 1, 4, name); // default, system, two choices by hand
    assert.ok(color.light[name.slice(8)] && color.dark[name.slice(8)], name);
  }
  assert.ok(Object.values(files(answer, 'X')).every((text) => !/undefined|NaN/.test(String(text))));
});

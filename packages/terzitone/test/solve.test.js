import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { apart, contrast, distance } from '../src/color.js';
import { solve } from '../src/solve.js';
import { explain, ratio } from '../src/explain.js';
import { APART } from '../src/status.js';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url)));
const brands = ['studio', 'magazine', 'radio'].map((name) => read(`./brands/${name}.json`));
const pairs = read('./pairs.json');
const MESSAGES = ['error', 'success', 'warning', 'info'];

/** What the engine promises for every brand. Returns what is broken. */
export function broken(brand) {
  const answer = solve(brand);
  const faults = [];
  if (answer.signature !== brand.color.toLowerCase()) faults.push('the brand color changed');
  for (const hex of Object.values(brand.colors || {})) {
    if (!(hex.toLowerCase() in answer.locked)) faults.push(`${hex} is gone`);
  }
  for (const [theme, jobs] of Object.entries(answer.themes)) {
    for (const [job, { hex, contrast: reached, least }] of Object.entries(jobs)) {
      if (reached < least) faults.push(`${theme} ${job} ${hex} ${ratio(reached)} < ${least}`);
    }
    const tones = answer.added.filter((t) => t.theme === theme && t.kind === 'brand');
    if (tones.length > 1) faults.push(`${theme} has ${tones.length} new brand tones`);
  }
  return faults;
}

for (const brand of brands) {
  test(`${brand.name}: colors stay, every job passes, one new brand tone at most`, () => {
    assert.deepEqual(broken(brand), []);
    const { themes, added } = solve(brand);
    assert.equal(added.filter((tone) => tone.kind === 'brand').length, 1);
    for (const jobs of Object.values(themes)) {
      for (const a of MESSAGES) {
        for (const b of MESSAGES) {
          if (a < b) assert.ok(apart(jobs[a].hex, jobs[b].hex) >= APART, `${a} ${b}`);
        }
      }
    }
  });
}

test('the tone is close to the one a person chose', () => {
  for (const [color, byHand] of pairs.needOne) {
    const { hex } = solve({ color, grounds: { light: ['#ffffff'] } }).themes.light.link;
    assert.ok(contrast(hex, '#ffffff') >= 4.5);
    assert.ok(distance(hex, byHand) <= 3, `${color}: ${hex} ${byHand} ${distance(hex, byHand)}`);
  }
});

test('nothing is added when the brand color already reads', () => {
  for (const color of pairs.needNone) {
    const { added, themes } = solve({ color, grounds: { light: ['#ffffff'] } });
    assert.equal(themes.light.link.hex, color);
    assert.deepEqual(
      added.filter((tone) => tone.kind === 'brand'),
      [],
    );
  }
});

test('a locked color that can do the job is used before a new tone', () => {
  const { themes, added } = solve({
    color: '#ff5a3c',
    colors: { dark: '#1a1716', cream: '#f3ece4', deep: '#c2391a', clay: '#8d837b', ash: '#5f5650' },
    grounds: { light: ['#f3ece4', '#faf8f4'], dark: ['#070506', '#1a1716'] },
    status: false,
  });
  assert.deepEqual(added, []);
  assert.equal(themes.light.link.hex, '#c2391a');
  assert.equal(themes.light.mutedText.hex, '#5f5650');
  assert.equal(themes.dark.mutedText.hex, '#8d837b');
  assert.equal(themes.light.border.hex, '#8d837b');
});

test('every new tone says why, in both languages', () => {
  const answer = solve(brands.find((b) => b.name === 'Studio'));
  for (const language of ['en', 'tr']) {
    const { tones } = explain(answer, language);
    assert.equal(tones.length, answer.added.length);
    assert.ok(tones.every(({ why }) => why.length > 20 && !why.includes('undefined')));
  }
  assert.equal(ratio(4.499), '4.49');
});

test('hard cases: black, white, gray and very pale brands', () => {
  for (const color of ['#000000', '#ffffff', '#808080', '#fffc00', '#fdf5e6', '#0000ff']) {
    assert.deepEqual(
      broken({ color, grounds: { light: ['#ffffff'], dark: ['#121212'] } }),
      [],
      color,
    );
  }
});

test('no screen color that passes looks clearly closer to the brand', () => {
  const cases = [
    ['#f76902', '#ffffff'],
    ['#ff5a3c', '#f3ece4'],
    ['#00bcb5', '#ffffff'],
    ['#b11f24', '#231f20'],
  ];
  for (const [color, ground] of cases) {
    const theme = contrast(ground, '#ffffff') < 4.5 ? 'light' : 'dark';
    const { hex } = solve({ color, grounds: { [theme]: [ground] }, status: false }).themes[theme]
      .link;
    const mine = distance(hex, color);
    for (let r = 0; r < 256; r += 5)
      for (let g = 0; g < 256; g += 5)
        for (let b = 0; b < 256; b += 5) {
          const other = `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`;
          if (contrast(other, ground) < 4.5) continue;
          assert.ok(distance(other, color) > mine - 0.6, `${color}: ${hex} ${mine}, ${other}`);
        }
  }
});

test('a button never takes the color of the page it stands on', () => {
  // Neither color carries readable text, and both pages are vivid enough to look like brand colors.
  for (const [color, light, dark] of [
    ['#777777', '#90eb6c', '#401e20'],
    ['#5b5be3', '#b5babf', '#05381c'],
  ]) {
    const { themes } = solve({ color, grounds: { light: [light], dark: [dark] } });
    assert.notEqual(themes.light.button.hex, light);
    assert.notEqual(themes.dark.button.hex, dark);
  }
});

test('a color that almost carries a label gives its closest tone to the button, not black', () => {
  const color = '#1481b8';
  const { light } = solve({ color, grounds: { light: ['#ffffff'], dark: ['#121212'] } }).themes;
  assert.equal(light.button.hex, light.link.hex);
  assert.ok(distance(light.button.hex, color) < 3);
  assert.ok(light.buttonText.contrast >= 4.5);
});

test('a pressed button looks different from a button', () => {
  for (const color of [
    '#324343',
    '#000000',
    '#ffffff',
    '#2b3bff',
    '#ffd400',
    '#777777',
    '#121212',
  ]) {
    const { themes } = solve({ color, grounds: { light: ['#ffffff'], dark: ['#121212'] } });
    for (const [theme, jobs] of Object.entries(themes)) {
      assert.notEqual(jobs.buttonActive.hex, jobs.button.hex, `${color} ${theme}`);
      assert.ok(jobs.buttonActiveText.contrast >= 4.5, `${color} ${theme}`);
    }
  }
});

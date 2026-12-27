import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { main } from '../src/cli.js';
import { judge } from '../src/check.js';
import { scan } from '../src/scan.js';

const folder = mkdtempSync(join(tmpdir(), 'colors-test-'));
test.after(() => rmSync(folder, { recursive: true, force: true }));
const file = (name, text) => {
  writeFileSync(join(folder, name), typeof text === 'string' ? text : JSON.stringify(text));
  return join(folder, name);
};
const run = async (...args) => {
  const lines = [];
  const code = await main(args, (line) => lines.push(line));
  return { code, text: lines.join('\n') };
};
const brand = {
  name: 'Shop',
  color: '#1ed760',
  grounds: { light: ['#ffffff'], dark: ['#121212'] },
};

test('build writes six files and says what it added', async () => {
  const { code, text } = await run(
    'build',
    file('brand.json', brand),
    '--out',
    join(folder, 'out'),
  );
  assert.equal(code, 0);
  assert.match(text, /1\.91/);
  for (const name of [
    'colors.css',
    'tailwind.css',
    'tokens.json',
    'DESIGN.md',
    'card.html',
    'swatches.ase',
  ]) {
    assert.ok(readFileSync(join(folder, 'out', name), 'utf8').length > 50);
  }
});

test('a brand.json that Terzicon wrote works, and the icons get a color that can be seen', async () => {
  const measured = {
    site: 'https://example.com/',
    brand: { accent: '#ff5a3c', ink: '#1a1716', background: '#f3ece4' },
  };
  const { code, text } = await run(
    'build',
    file('terzicon.json', measured),
    '--out',
    join(folder, 'icons'),
  );
  assert.equal(code, 0);
  assert.match(text, /--ink "#1a1716" --accent "#c7361b"/);
});

test('source files: foreign colors are found, brand colors and marked lines are not', () => {
  const css = file(
    'a.css',
    'a{color:#1ed760}\nb{color:#1ed761}\ni{color:#abc} /* color-ok */\nu{background:rgb(1, 2, 3)}\n#fab{top:0}',
  );
  const found = scan(css, brand);
  assert.deepEqual(
    found.map((p) => `${p.color} ${p.where[0].split(':').pop()}`),
    ['#1ed761 2', '#010203 4'],
  );
});

test('mistakes of the person get a sentence and code 2', async () => {
  assert.equal((await run('check', 'x.html', '--brand', join(folder, 'none.json'))).code, 2);
  assert.equal(
    (
      await run(
        'build',
        file('bad.json', { name: 'X', color: 'orange', grounds: { light: ['#fff'] } }),
      )
    ).code,
    2,
  );
  assert.equal((await run('paint')).code, 2);
  assert.match((await run('--help', '--lang', 'tr')).text, /marka/);
});

test('without a brand only pairs are judged, with the closest tone as advice', () => {
  const seen = {
    colors: [{ hex: '#123456', property: 'color', where: 'p' }],
    pairs: [
      {
        kind: 'text',
        color: '#ff5a3c',
        asked: '#ff5a3c',
        ground: '#f3ece4',
        least: 4.5,
        where: 'a',
      },
    ],
  };
  const problems = judge(seen);
  assert.deepEqual(
    problems.map((p) => [p.kind, p.use]),
    [['weak', '#c7361b']],
  );
});

test('one color is enough, with and without its #', async () => {
  for (const color of ['#ffd400', 'FFD400']) {
    const out = join(folder, `one-${color.length}`);
    const { code, text } = await run(color, '--out', out);
    assert.equal(code, 0);
    assert.match(text, /#8C7408 is new/);
    assert.match(readFileSync(join(out, 'colors.css'), 'utf8'), /--color-button: #ffd400;/);
  }
});

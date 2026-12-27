// Packs the package, installs it into an empty folder and uses it there, like somebody who has never
// seen this repository: npm run check-package
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(new URL('../packages/terzitone/', import.meta.url));
const folder = mkdtempSync(join(tmpdir(), 'terzitone-try-'));
const windows = process.platform === 'win32'; // npm and npx are .cmd files there
const run = (command, args, cwd = folder) =>
  execFileSync(command, args, {
    cwd,
    encoding: 'utf8',
    shell: windows,
    stdio: ['ignore', 'pipe', 'inherit'],
  });
const need = (isTrue, what) => {
  if (!isTrue) throw new Error(what);
  console.log(`ok  ${what}`);
};

try {
  const [pack] = JSON.parse(run('npm', ['pack', '--json', '--pack-destination', folder], source));
  need(
    pack.files.every(({ path }) => !/test|exam/.test(path)),
    `${pack.files.length} files, no tests in it`,
  );
  writeFileSync(join(folder, 'package.json'), '{ "private": true, "type": "module" }');
  run('npm', ['install', '--no-audit', '--no-fund', join(folder, pack.filename)]);
  need(
    readdirSync(join(folder, 'node_modules')).filter((name) => !name.startsWith('.')).length === 1,
    'nothing else gets installed',
  );
  const said = run('npx', ['terzitone', 'ffd400']);
  need(said.includes('#8C7408'), 'one color on the command line');
  const css = readFileSync(join(folder, 'colors/colors.css'), 'utf8');
  need(css.includes('--color-button: #ffd400;'), 'the color of the brand is in the file as it was');
  writeFileSync(
    join(folder, 'try.js'),
    `import { files, solve } from 'terzitone';
const answer = solve({ color: '#ffd400', grounds: { light: ['#ffffff'], dark: ['#121212'] } });
console.log(answer.themes.light.link.hex, Object.keys(files(answer)).length);`,
  );
  need(run('node', ['try.js']).trim() === '#8c7408 4', 'the same from code');
} finally {
  rmSync(folder, { recursive: true, force: true });
}

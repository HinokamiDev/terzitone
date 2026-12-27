// Writes packages/terzitone/src/paper-table.js: how ink looks on coated paper, read from a free ICC
// profile. Needed again only when the profile changes.
//   curl -LO https://mirrors.ctan.org/support/colorprofiles/FOGRA39L_coated.icc
//   node tools/paper-table.js FOGRA39L_coated.icc
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';

const file = readFileSync(process.argv[2]);
const sum = createHash('sha256').update(file).digest('hex');
if (sum !== 'b35713ef7eff09349d4c3249e5f377736d06d8a2671c54712971a3546bf17c57')
  throw new Error('This is another profile. Look at it before you use it.');

// A2B1: from ink to CIELAB (D50), measured against the paper. ICC.1:2001-04, 6.5.7 lut16Type.
const tags = Array.from({ length: file.readUInt32BE(128) }, (_, i) => 132 + 12 * i);
const tag = tags.find((at) => file.toString('latin1', at, at + 4) === 'A2B1');
const start = file.readUInt32BE(tag + 4);
const [inks, outs, steps] = [8, 9, 10].map((i) => file[start + i]);
const [before, after] = [48, 50].map((i) => file.readUInt16BE(start + i));
const read = (index) => file.readUInt16BE(start + 52 + 2 * index);
const curve = (from, size, x) => {
  const at = x * (size - 1);
  const low = Math.min(Math.floor(at), size - 2);
  return (read(from + low) + (read(from + low + 1) - read(from + low)) * (at - low)) / 65535;
};
const grid = inks * before;
const cells = steps ** inks * outs;
// Where a percent of ink lies between the first and the last step of the grid.
const curves = Array.from({ length: inks }, (_, ink) =>
  Array.from({ length: 101 }, (_, x) => +curve(ink * before, before, x / 100).toFixed(4)),
);

const lab = Array.from({ length: cells }, (_, i) => {
  const out = i % outs;
  const value = curve(grid + cells + out * after, after, read(grid + i) / 65535) * 65535;
  return out ? value / 256 - 128 : value / 652.8;
});
// One byte per value, spread over the range each of the three really has.
const range = [0, 1, 2].map((out) => {
  const own = lab.filter((_, i) => i % outs === out);
  return [Math.min(...own), Math.max(...own)].map((v) => +v.toFixed(3));
});
const bytes = Buffer.from(
  lab.map((v, i) => {
    const [low, high] = range[i % outs];
    return Math.round(((v - low) / (high - low)) * 255);
  }),
);
writeFileSync(
  new URL('../packages/terzitone/src/paper-table.js', import.meta.url),
  `// Written by tools/paper-table.js from FOGRA39L_coated.icc, shortened to one byte per value. See NOTICE.
export const steps = ${steps};
export const curves = ${JSON.stringify(curves)};
export const range = ${JSON.stringify(range)};
export const table =
  '${bytes.toString('base64')}';
`,
);
console.log({ inks, outs, steps, range, bytes: bytes.length });

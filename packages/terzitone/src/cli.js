import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { checkPages } from './check.js';
import { channels, contrast, normalize } from './color.js';
import { explain, ratio } from './explain.js';
import { inkText, sheet } from './print.js';
import { scan } from './scan.js';
import { solve } from './solve.js';
import { files } from './write.js';

const WORDS = {
  en: {
    help: `terzitone "#ff5a3c"                          a place for one color, and the files
terzitone build [brand.json]                   the same for a brand with more to say
terzitone check <address, page or folder> ...  finds colors and pairs that break the brand

  --out folder   where the files go, colors by default
  --format oklch how colors.css writes a color: hex (default), rgb, hsl or oklch
  --brand file   the brand file for check, brand.json by default; without one only contrast is checked
  --lang tr      Turkish
  --json         for programs`,
    noBrand: (f) =>
      `No brand file at ${f}. It looks like this:\n{ "name": "Shop", "color": "#ff5a3c", "grounds": { "light": ["#ffffff"], "dark": ["#121212"] } }`,
    noAccent: 'Terzicon found no brand color on this site. Write a brand file.',
    icons: { light: 'Icons for light pages', dark: 'Icons for dark pages' },
    stays: 'stays as it is.',
    added: 'is new.',
    nothing: 'No new tone: the colors of the brand read everywhere.',
    neutral: 'for small print.',
    text: 'for text.',
    status: 'for errors, success, warnings and info.',
    wrote: 'Wrote',
    part: { text: 'Text', icon: 'Icon', border: 'Field edge', button: 'Button' },
    weak: (p) =>
      `${p.part} ${p.color} on ${p.ground} is ${p.was}, it needs ${p.least}. Use ${p.use}${p.name}.`,
    foreign: (p) => `${p.color} is not a color of the brand. The closest is ${p.use}${p.name}.`,
    times: (n) => (n > 3 ? `and ${n - 3} more places` : ''),
    clean: (n) => `Clean. ${n} pairs checked.`,
    found: (n) => `${n} ${n === 1 ? 'problem' : 'problems'}`,
    unknown: (n) => `${n} texts are on a picture or a gradient. Look at those yourself.`,
  },
  tr: {
    help: `terzitone "#ff5a3c"                          tek renge yer bulur, dosyaları yazar
terzitone build [brand.json]                   aynısı, anlatacağı daha çok olan marka için
terzitone check <adres, sayfa ya da klasör> ... markayı bozan rengi ve çifti bulur

  --out klasör   dosyaların yeri, söylenmezse colors
  --format oklch colors.css rengi nasıl yazsın: hex (hazır), rgb, hsl ya da oklch
  --brand dosya  check için marka dosyası, yoksa brand.json; o da yoksa yalnız karşıtlığa bakar
  --lang tr      Türkçe
  --json         programlar için`,
    noBrand: (f) =>
      `${f} yok. Marka dosyası şöyle görünür:\n{ "name": "Dükkân", "color": "#ff5a3c", "grounds": { "light": ["#ffffff"], "dark": ["#121212"] } }`,
    noAccent: 'Terzicon bu sitede marka rengi bulamamış. Marka dosyası yaz.',
    icons: { light: 'Açık sayfanın ikonları', dark: 'Koyu sayfanın ikonları' },
    stays: 'aynen kalır.',
    added: 'yeni.',
    nothing: 'Yeni ton yok: markanın renkleri her yerde okunuyor.',
    neutral: 'açıklama yazıları için.',
    text: 'yazı için.',
    status: 'hata, tamam, uyarı ve bilgi için.',
    wrote: 'Yazıldı',
    part: { text: 'Yazı', icon: 'İkon', border: 'Alan çerçevesi', button: 'Düğme' },
    weak: (p) =>
      `${p.part} ${p.color}, ${p.ground} üstünde ${p.was} veriyor, ${p.least} gerek. ${p.use}${p.name} kullan.`,
    foreign: (p) => `${p.color} markanın rengi değil. En yakını ${p.use}${p.name}.`,
    times: (n) => (n > 3 ? `ve ${n - 3} yer daha` : ''),
    clean: (n) => `Temiz. ${n} çift denetlendi.`,
    found: (n) => `${n} sorun`,
    unknown: (n) => `${n} yazı resim ya da geçiş üstünde. Onlara kendin bak.`,
  },
};

/** Terzicon has already measured the site: its brand.json is a start for the colors too. */
export function fromTerzicon({ site, brand }) {
  const { accent, ink, background = '#ffffff' } = brand;
  if (!accent) return null;
  const dark = contrast(background, '#ffffff') > contrast(background, '#000000');
  const grounds = dark
    ? { dark: [background], light: ['#ffffff'] }
    : { light: [background], dark: ['#121212'] };
  return { name: new URL(site).hostname, color: accent, colors: { ink }, grounds };
}

/** The pages of a brand that only gave its color. */
const PLAIN = { light: ['#ffffff'], dark: ['#121212'] };
const asColor = (text = '') => {
  try {
    return normalize(text);
  } catch {
    return null;
  }
};

/** A color with a patch of itself in front, where the terminal can show one. */
const show = (hex) => {
  const patch = channels(hex).map((value) => Math.round(value * 255));
  const isShown = process.stdout.isTTY && !process.env.NO_COLOR;
  return `${isShown ? `\x1b[48;2;${patch.join(';')}m  \x1b[0m ` : ''}${hex.toUpperCase()}`;
};

const isAddress = (text) => /^(https?|file):\/\//.test(text);

/** Returns the exit code: 0 clean, 1 problems found, 2 could not run. */
export async function main(args, print = console.log) {
  let input;
  try {
    input = parseArgs({
      args,
      allowPositionals: true,
      options: {
        brand: { type: 'string' },
        out: { type: 'string', default: 'colors' },
        format: { type: 'string', default: 'hex' },
        lang: { type: 'string', default: 'en' },
        json: { type: 'boolean', default: false },
        help: { type: 'boolean', default: false },
      },
    });
  } catch (error) {
    print(error.message);
    return 2;
  }
  const { values, positionals } = input;
  const words = WORDS[values.lang] || WORDS.en;
  const comma = values.lang === 'tr';
  // A color alone is enough. Without quotes a shell takes # for a comment, so ff5a3c works too.
  const color = asColor(positionals[0]);
  const [command, ...rest] = color ? ['build'] : positionals;
  if (
    values.help ||
    !['build', 'check'].includes(command) ||
    (command === 'check' && !rest.length)
  ) {
    print(words.help);
    return values.help ? 0 : 2;
  }
  const file = (command === 'build' && rest[0]) || values.brand || 'brand.json';
  // Pages can be checked before there is a brand file: then only what reads and what does not.
  const isPlain = command === 'check' && !values.brand && !existsSync(file);
  if (!color && !isPlain && !existsSync(file)) {
    print(words.noBrand(file));
    return 2;
  }
  let brand;
  let answer;
  let measured;
  if (!isPlain)
    try {
      brand = color
        ? { name: color.toUpperCase(), color, grounds: PLAIN }
        : JSON.parse(readFileSync(file, 'utf8'));
      measured = brand.brand && brand.site ? brand : null;
      if (measured) brand = fromTerzicon(measured);
      if (!brand) throw new Error(words.noAccent);
      answer = solve(brand);
    } catch (error) {
      print(`${color || file}: ${error.message}`);
      return 2;
    }

  if (command === 'build') {
    const { tones, notes, fails } = explain(answer, values.lang);
    const options = { format: values.format, print: brand.print, language: values.lang };
    let made;
    let inks;
    try {
      made = files(answer, brand.name, options);
      inks = sheet(answer, options);
    } catch (error) {
      print(`${color || file}: ${error.message}`);
      return 2;
    }
    if (values.json)
      print(JSON.stringify({ ...answer, why: tones, notes, fails, print: inks }, null, 2));
    mkdirSync(values.out, { recursive: true });
    const written = Object.entries(made).map(([name, text]) => {
      writeFileSync(join(values.out, name), text);
      return name;
    });
    if (!values.json) {
      const why = new Map(tones.map((tone) => [tone.hex, tone.why]));
      const added = Map.groupBy(answer.added, ({ kind, job }) => (job === 'text' ? job : kind));
      print(`${show(answer.signature)} ${words.stays}`);
      for (const { hex } of added.get('brand') || [])
        print(`${show(hex)} ${words.added} ${why.get(hex)}`);
      if (!added.has('brand')) print(words.nothing);
      for (const kind of ['text', 'neutral', 'status']) {
        const list = added.get(kind);
        if (list) print(`${list.map(({ hex }) => show(hex)).join(' ')} ${words[kind]}`);
      }
      for (const { hex, cmyk, why } of inks) print(`${show(hex)} CMYK ${inkText(cmyk)}. ${why}`);
      for (const { why } of [...notes, ...fails]) print(`! ${why}`);
      print(`${words.wrote} ${values.out}/: ${written.join(', ')}`);
      if (measured) {
        for (const [theme, { text, icon }] of Object.entries(answer.themes)) {
          print(
            `${words.icons[theme] || theme}: npx terzicon adapt ${brand.name} --ink "${text.hex}" --accent "${icon.hex}"`,
          );
        }
      }
    }
    return fails.length ? 1 : 0;
  }

  const pages = [];
  const folders = [];
  for (const target of rest) {
    if (isAddress(target)) pages.push(target);
    else if (!existsSync(target)) {
      print(`${target}?`);
      return 2;
    } else if (statSync(target).isDirectory() || extname(target) !== '.html') folders.push(target);
    else pages.push(pathToFileURL(resolve(target)).href);
  }
  let results;
  try {
    results = [
      ...(brand ? folders : []).map((path) => ({
        url: path,
        problems: scan(path, brand),
        checked: 0,
        unknown: 0,
      })),
      ...(pages.length ? await checkPages(pages, brand) : []),
    ];
  } catch (error) {
    print(error.message);
    return 2;
  }
  if (values.json) print(JSON.stringify(results, null, 2));
  else {
    const up = (hex) => hex.toUpperCase();
    const named = (p) => (p.name ? ` (${p.name})` : '');
    for (const { url, problems, checked, unknown } of results) {
      print(`\n${url}`);
      for (const p of problems) {
        const text =
          p.kind === 'weak'
            ? words.weak({
                part: words.part[p.part],
                color: up(p.color),
                ground: up(p.ground),
                was: ratio(p.contrast, comma),
                least: comma ? String(p.least).replace('.', ',') : p.least,
                use: up(p.use),
                name: named(p),
              })
            : words.foreign({ color: up(p.color), use: up(p.use), name: named(p) });
        print(
          `  ${text}\n    ${[...p.where.slice(0, 3), words.times(p.where.length)].filter(Boolean).join(', ')}`,
        );
      }
      print(`  ${problems.length ? words.found(problems.length) : words.clean(checked)}`);
      if (unknown) print(`  ${words.unknown(unknown)}`);
    }
  }
  return results.some(({ problems }) => problems.length) ? 1 : 0;
}

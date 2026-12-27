/** The colors of a brand for people who print: a card to hand over and swatches for Adobe programs. */
import { channels, normalize, notations, toOklch } from './color.js';
import { onPaper } from './paper.js';

const WORDS = {
  en: {
    mine: 'Brand color',
    tone: 'New tone',
    looks: { duller: 'duller', stronger: 'stronger', darker: 'darker', lighter: 'lighter' },
    white: 'White is not printed. The paper shows through.',
    none: () => 'Prints very close on coated paper.',
    some: (look) => `A little ${look} on paper.`,
    far: (look) => `Clearly ${look} on paper. Ask the printer for a proof, or for a spot color.`,
    dark: 'For large areas. Small text prints in black alone: 0 0 0 100.',
    screen: 'Screen',
    paper: 'Paper (CMYK)',
    spot: 'Spot color',
    either: 'Spot color where the job allows a fifth ink, CMYK everywhere else.',
    text: 'Small text prints in black alone: C 0 M 0 Y 0 K 100. Four inks on top of each other blur it.',
    note: 'CMYK is calculated for coated paper (FOGRA39). It is not a printed proof.',
  },
  tr: {
    mine: 'Marka rengi',
    tone: 'Yeni ton',
    looks: { duller: 'sönük', stronger: 'canlı', darker: 'koyu', lighter: 'açık' },
    white: 'Beyaz basılmaz, kâğıdın kendi rengi görünür.',
    none: () => 'Kuşe kâğıtta çok yakın çıkar.',
    some: (look) => `Kâğıtta biraz daha ${look} çıkar.`,
    far: (look) =>
      `Kâğıtta belirgin biçimde ${look} çıkar. Matbaadan prova iste ya da spot renk sor.`,
    dark: 'Büyük alan için. Küçük yazı yalnız siyahla basılır: 0 0 0 100.',
    screen: 'Ekran',
    paper: 'Kâğıt (CMYK)',
    spot: 'Spot renk',
    either: 'Beşinci mürekkep basılabiliyorsa spot renk, yoksa CMYK.',
    text: 'Küçük yazı yalnız siyahla basılır: C 0 M 0 Y 0 K 100. Dört mürekkep üst üste gelince yazı bulanır.',
    note: 'CMYK, kuşe kâğıt (FOGRA39) için hesaplandı. Basılı prova değildir.',
  },
};

/** From this darkness on a color is likely to be the text color too. */
const DARK = 0.3;
export const kebab = (name) => name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);

const isInk = (value) =>
  Array.isArray(value) &&
  value.length === 4 &&
  value.every((part) => typeof part === 'number' && part >= 0 && part <= 100);

/** What the brand already decided for print: { ink: { cmyk: [0, 78, 78, 0], spot: '...' } } */
function readPrint(print, colors) {
  const chosen = new Map();
  for (const [key, { cmyk, spot }] of Object.entries(print)) {
    const color = colors.find(({ name, hex }) => name === key || hex === key.toLowerCase());
    if (!color) throw new Error(`print: ${key} is not a color of the brand.`);
    if (cmyk !== undefined && !isInk(cmyk))
      throw new Error(`print: cmyk of ${key} needs four numbers from 0 to 100.`);
    chosen.set(color.hex, { cmyk, spot });
  }
  return chosen;
}

/** The colors that get printed: those of the brand and the tones that were added to them. */
export function sheet(answer, { print = {}, language = 'en' } = {}) {
  const words = WORDS[language] || WORDS.en;
  const isOwn = ([, name]) => !/^(light|dark)-/.test(name);
  const colors = [
    ...Object.entries(answer.locked)
      .filter(isOwn)
      .map(([hex, name]) => ({ name, hex, title: hex === answer.signature ? words.mine : name })),
    ...answer.added
      .filter(({ kind }) => kind === 'brand')
      .map(({ hex }) => ({ name: hex, hex, title: words.tone })),
  ];
  const chosen = readPrint(print, colors);
  return colors.map(({ hex, title }) => {
    const { cmyk, spot } = chosen.get(hex) || {};
    const paper = onPaper(normalize(hex), cmyk);
    const isBlank = paper.cmyk.every((part) => !part);
    const said = isBlank ? words.white : words[paper.change](words.looks[paper.looks]);
    return {
      title,
      hex,
      rgb: notations.rgb(hex),
      hsl: notations.hsl(hex),
      oklch: notations.oklch(hex),
      ...paper,
      ...(spot ? { spot } : {}),
      why: toOklch(hex).l < DARK ? `${said} ${words.dark}` : said,
    };
  });
}

export const inkText = (cmyk) => cmyk.join(' ');
const inkLetters = (cmyk) => cmyk.map((part, i) => `<span>${'CMYK'[i]} ${part}</span>`).join(' ');

const escape = (text) => text.replace(/[&<>"]/g, (sign) => `&#${sign.charCodeAt(0)};`);

/** One page for a printer or a colleague. It opens in every browser and prints on A4. */
export function toCard(answer, name = 'brand', options = {}) {
  const words = WORDS[options.language] || WORDS.en;
  const rows = sheet(answer, options).map((color) => {
    const codes = [
      ['HEX', notations.hex(color.hex)],
      ['RGB', color.rgb.slice(4, -1)],
      ['HSL', color.hsl.slice(4, -1)],
      ['OKLCH', color.oklch.slice(6, -1)],
    ];
    return `<li>
<div class="pair"><span style="background:${color.hex}"></span><span style="background:${color.seen}"></span></div>
<div class="sides"><span>${words.screen}</span><span>${words.paper}</span></div>
<h2>${escape(color.title)}</h2>
<p class="ink">${color.spot ? `${words.spot}: ${escape(color.spot)}<br>` : ''}${inkLetters(color.cmyk)}</p>
<p>${color.spot ? `${words.either} ` : ''}${color.why}</p>
<dl>${codes.map(([key, value]) => `<div><dt>${key}</dt><dd>${value}</dd></div>`).join('')}</dl>
</li>`;
  });
  return `<!doctype html>
<html lang="${options.language || 'en'}">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(name)}</title>
<style>
* { box-sizing: border-box; margin: 0; padding: 0; print-color-adjust: exact; -webkit-print-color-adjust: exact }
@page { size: A4; margin: 15mm }
body { font: 16px/1.5 system-ui, sans-serif; color: #121212; background: #fff; max-width: 960px; margin: auto; padding: 40px 24px }
h1 { font-size: 32px; line-height: 1.15; margin-bottom: 32px }
h2 { font-size: 20px; margin: 16px 0 8px }
ul { list-style: none; display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 40px 24px }
li { break-inside: avoid }
.pair, .sides { display: grid; grid-template-columns: 1fr 1fr }
.pair { height: 140px; border: 1px solid #757575 }
.pair span + span { border-left: 1px solid #757575 }
.sides { font-size: 14px; color: #595959; margin-top: 6px }
dl { margin-top: 12px; font-size: 15px }
.ink { font-size: 20px; font-weight: 700; line-height: 1.35; font-variant-numeric: tabular-nums }
.ink span { display: inline-block; margin-right: .5em }
dl div { display: grid; grid-template-columns: 5em 1fr }
dt { color: #595959 }
dd { font-variant-numeric: tabular-nums; word-spacing: .14em; font-weight: 600 }
p + p { margin-top: 6px }
footer { margin-top: 40px; padding-top: 16px; border-top: 1px solid #757575; max-width: 640px }
@media print { body { padding: 0; font-size: 10pt } dl { font-size: 9pt } .ink { font-size: 13pt } .pair { height: 28mm } }
</style>
<h1>${escape(name)}</h1>
<ul>
${rows.join('\n')}
</ul>
<footer><p>${words.text}</p><p>${words.note}</p></footer>
</html>
`;
}

/** Adobe Swatch Exchange: Illustrator, InDesign and Photoshop open it. Text and numbers are big endian. */
export function toSwatches(answer, name = 'brand', options = {}) {
  const blocks = [];
  const block = (kind, title, parts = []) => {
    const letters = [...`${title}\0`].flatMap((letter) =>
      Array.from({ length: letter.length }, (_, i) => letter.charCodeAt(i)),
    );
    const size = kind === 0xc002 ? 0 : 2 + letters.length * 2 + parts.length;
    const view = new DataView(new ArrayBuffer(6 + size));
    view.setUint16(0, kind);
    view.setUint32(2, size);
    if (size) {
      view.setUint16(6, letters.length);
      letters.forEach((code, i) => view.setUint16(8 + i * 2, code));
      new Uint8Array(view.buffer).set(parts, 8 + letters.length * 2);
    }
    blocks.push(new Uint8Array(view.buffer));
  };
  const color = (title, model, values, kind) => {
    const view = new DataView(new ArrayBuffer(6 + values.length * 4));
    [...model].forEach((letter, i) => view.setUint8(i, letter.charCodeAt(0)));
    values.forEach((value, i) => view.setFloat32(4 + i * 4, value));
    view.setUint16(4 + values.length * 4, kind);
    block(0x0001, title, new Uint8Array(view.buffer));
  };
  const [SPOT, NORMAL] = [1, 2];
  const group = (title, fill) => {
    block(0xc001, title);
    fill();
    block(0xc002, '');
  };
  for (const [theme, jobs] of Object.entries(answer.themes)) {
    group(`${name} ${theme}`, () => {
      const seen = new Map();
      seen.set(answer.grounds[theme][0], ['page']);
      for (const [job, { hex }] of Object.entries(jobs))
        seen.set(hex, [...(seen.get(hex) || []), job]);
      for (const [hex, names] of seen)
        color(`${theme} ${names.map(kebab).join(', ')}`, 'RGB ', channels(hex), NORMAL);
    });
  }
  group(`${name} print`, () => {
    for (const { title, cmyk, spot } of sheet(answer, options)) {
      const parts = cmyk.map((part) => part / 100);
      color(`${title} ${inkText(cmyk)}`, 'CMYK', parts, NORMAL);
      if (spot) color(spot, 'CMYK', parts, SPOT);
    }
  });
  const head = new DataView(new ArrayBuffer(12));
  [0x41, 0x53, 0x45, 0x46, 0, 1, 0, 0].forEach((byte, i) => head.setUint8(i, byte));
  head.setUint32(8, blocks.length);
  const all = [new Uint8Array(head.buffer), ...blocks];
  const file = new Uint8Array(all.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of all) {
    file.set(part, at);
    at += part.length;
  }
  return file;
}

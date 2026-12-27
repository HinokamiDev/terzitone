// Writes the site into dist/: npm run build
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const here = fileURLToPath(new URL('.', import.meta.url));
const require = createRequire(import.meta.url);
const [src, dist] = [`${here}src/`, `${here}dist/`];
const engine = [
  'color',
  'tone',
  'status',
  'solve',
  'explain',
  'write',
  'print',
  'paper',
  'paper-table',
];

// Icons come from Terzicon, by the name they have there.
const drawings = {
  heart: 'favorite-selected',
  bag: 'cart',
  error: 'error',
  done: 'success',
  warning: 'warning',
  info: 'info',
  star: 'favorite-star',
  starred: 'favorite-star-selected',
};
// The repository of the engine. It has to be public before this site is.
const repository = 'https://github.com/HinokamiDev/terzitone';
const site = 'https://terzitone.designedbyburak.com';
const address = (lang) => `${site}/${lang === 'tr' ? 'tr/' : ''}`;
const drawing = (name) =>
  readFileSync(require.resolve(`terzicon/svg/${name}.svg`), 'utf8')
    .trim()
    .replace(/ width="\d+" height="\d+"/, '')
    .replace('<svg', '<svg aria-hidden="true"');
const icons = Object.fromEntries(
  Object.entries(drawings).map(([key, name]) => [key, drawing(name)]),
);

mkdirSync(`${src}engine`, { recursive: true });
for (const name of engine)
  cpSync(`${here}../packages/terzitone/src/${name}.js`, `${src}engine/${name}.js`);
writeFileSync(
  `${src}icons.js`,
  `// Written by build.js from Terzicon.\nexport const icons = ${JSON.stringify(icons, null, 2)};\n`,
);

const { words } = await import('./src/words.js');
const { mark } = await import('./src/mark.js');
const { START, STARTS, question, view } = await import('./src/view.js');
const { solve } = await import('./src/engine/solve.js');
const { files } = await import('./src/engine/write.js');
const { sheet } = await import('./src/engine/print.js');
const answer = solve(question(START));
const code = files(answer, answer.signature.toUpperCase());

// Runs before anything is painted: the color of this visit, and the rest waits for the engine.
// A color in the address wins; without one it is any of STARTS but the last one.
const looks = Object.fromEntries(
  STARTS.map((color) => [color, view(solve(question({ ...START, color })), words.en).colors]),
);
const first = `(${(looks) => {
  const root = document.documentElement;
  root.classList.add('wait');
  setTimeout(() => root.classList.remove('wait'), 2500);
  const given = /[?&]c=([0-9a-f]{6})(&|$)/i.exec(location.search);
  let color = given && '#' + given[1].toLowerCase();
  if (!color) {
    let last;
    try {
      last = localStorage.start;
    } catch {
      // Without storage a color may come twice in a row.
    }
    const list = Object.keys(looks).filter((hex) => hex !== last);
    color = list[Math.floor(Math.random() * list.length)];
    try {
      localStorage.start = color;
    } catch {
      // See above.
    }
  }
  const light = [1, 3, 5].map((i) => (parseInt(color.slice(i, i + 2), 16) / 255) ** 2.2);
  const ink =
    0.2126 * light[0] + 0.7152 * light[1] + 0.0722 * light[2] > 0.19 ? '#121212' : '#ffffff';
  const look = looks[color] || { mine: color, 'on-mine': ink, tone: color, 'on-tone': ink };
  for (const name in look) root.style.setProperty('--' + name, look[name]);
  document.querySelector('meta[name=theme-color]').content = color;
  window.startColor = color;
}})(${JSON.stringify(looks)})`;

const field = (
  key,
  label,
  w,
  extra = '',
  name = label,
) => `<div class="field ${extra}" data-field="${key}" style="--shown:${START[key]}">
<div class="line"><label for="${key}">${label}</label><span class="message" id="${key}-message" role="status"></span></div>
<div class="input"><i class="chip"></i><input id="${key}" type="text" value="${START[key].toUpperCase()}" aria-describedby="${key}-message" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done"><button type="button" class="pick" aria-haspopup="dialog" aria-expanded="false" aria-controls="picker" aria-label="${name}: ${w.pick}">${w.pick}</button></div></div>`;

function page(lang) {
  const w = words[lang];
  const { colors, parts } = view(answer, w, lang === 'tr', sheet(answer, { language: lang }));
  // Written with the variable, the upper row already has the color of the visit.
  parts.raw = parts.raw.replaceAll(START.color, 'var(--mine)');
  const base = lang === 'en' ? './' : '../';
  const part = (name, tag, extra = '') =>
    `<${tag} data-part="${name}"${extra}>${parts[name]}</${tag}>`;
  const get = (look) =>
    `<div class="take"><button type="button" class="get">${w.get}</button>${look ? `<a href="#files">${w.look}</a>` : ''}<p role="status">${w.inside}</p></div>`;
  return `<!doctype html>
<html lang="${lang}" style="${Object.entries(colors)
    .map(([k, v]) => `--${k}:${v}`)
    .join(';')}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${w.title}</title>
<meta name="description" content="${w.description}">
<link rel="canonical" href="${address(lang)}">
<link rel="alternate" hreflang="en" href="${address('en')}">
<link rel="alternate" hreflang="tr" href="${address('tr')}">
<link rel="alternate" hreflang="x-default" href="${address('en')}">
<meta property="og:type" content="website">
<meta property="og:url" content="${address(lang)}">
<meta property="og:title" content="${w.title}">
<meta property="og:description" content="${w.description}">
<meta property="og:locale" content="${lang === 'tr' ? 'tr_TR' : 'en_US'}">
<meta property="og:image" content="${site}/${lang === 'tr' ? 'share-tr.png' : 'share.png'}">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${w.shareAlt}">
<meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="${colors.mine}">
<link rel="icon" id="favicon" type="image/svg+xml" href="${base}favicon.svg">
<link rel="apple-touch-icon" href="${base}icon-180.png">
<link rel="manifest" href="${base}site.webmanifest">
<link rel="preload" href="${base}archivo.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="${base}site.css">
<script>${first}</script>
<script type="module" src="${base}site.js"></script>
</head>
<body>
<a class="skip" href="#jobs">${w.skip}</a>
<main>
<div class="opening">
<header class="panel mine"><div class="top"><b class="name">Terzitone</b><a class="star" href="${repository}" aria-label="${w.star}">${icons.star}${icons.starred}<span class="long">${w.star}</span><span class="short">${w.starShort}</span></a><a id="other" href="${lang === 'en' ? './tr/' : '../'}" lang="${lang === 'en' ? 'tr' : 'en'}" hreflang="${lang === 'en' ? 'tr' : 'en'}">${w.other}</a></div>
<h1>${w.nice}</h1>${field('color', w.field, w, '', w.fieldName)}<script>{const f=document.querySelector('[data-field=color]'),i=f.querySelector('input');i.value=window.startColor.toUpperCase();f.style.setProperty('--shown',window.startColor)}</script></header>
${part('raw', 'ul', ` class="row" aria-label="${w.raw}"`)}
<section class="panel tone" aria-labelledby="use"><h2 id="use">${w.use}</h2>${part('tone', 'p', ' aria-live="polite"')}${get(true)}</section>
${part('fixed', 'ul', ` class="row fixed" aria-label="${w.fixed}"`)}
</div>
<section id="jobs" class="wide" aria-labelledby="jobs-title"><div class="head"><h2 id="jobs-title">${w.where}</h2><p>${w.whereText}</p></div>
<div class="both">
<div class="theme day">${field('light', w.light, w, 'small')}${part('light', 'div')}</div>
<div class="theme night">${field('dark', w.dark, w, 'small')}${part('dark', 'div')}</div>
</div>
</section>
<section id="paper" class="wide" aria-labelledby="paper-title"><div class="head"><h2 id="paper-title">${w.paper}</h2><p>${w.paperText}</p></div>
${part('paper', 'ul')}<p class="fine">${w.paperNote}</p>
</section>
<section id="files" class="wide" aria-labelledby="files-title"><div class="head"><h2 id="files-title">${w.files}</h2><p>${w.filesText}</p></div>
<div class="code"><fieldset><legend class="hidden">${w.files}</legend>${Object.keys(w.about)
    .map(
      (name, i) =>
        `<label><input type="radio" name="file" value="${name}"${i ? '' : ' checked'}><span>${name}</span></label>`,
    )
    .join('')}<i class="underline"></i></fieldset>
<div class="bar"><p id="about">${w.about['colors.css']}</p><button type="button" data-copy="file">${w.copyFile}</button></div>
<pre id="code" tabindex="0" aria-label="${w.files}">${code['colors.css'].replace(/</g, '&lt;')}</pre></div>
<div class="last">${get(false)}<p class="ask">${w.starAsk} <a class="star" href="${repository}">${icons.star}${icons.starred}${w.star}</a></p></div>
</section>
<section class="wide how" aria-labelledby="how-title"><h2 id="how-title">${w.how}</h2><ol>${w.howList.map(([a, b]) => `<li><h3>${a}</h3><p>${b}</p></li>`).join('')}</ol></section>
</main>
<footer><p><a href="https://terzicon.designedbyburak.com/${lang === 'tr' ? 'tr/' : ''}">${w.sister}</a></p><p>${w.by} <a href="https://designedbyburak.com/${lang === 'tr' ? 'tr/' : ''}">Burak Reis</a></p></footer>
<div id="picker" popover role="dialog" aria-label="${w.pick}"><div class="area" role="slider" tabindex="0" aria-label="${w.picker.area}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><i class="knob"></i></div><input class="hue" type="range" min="0" max="359" aria-label="${w.picker.hue}"><div class="foot"><button type="button" class="dropper" hidden>${w.picker.screen}</button><button type="button" class="done">${w.picker.done}</button></div></div>
<p id="said" class="hidden" role="status"></p>
</body>
</html>
`;
}

rmSync(dist, { recursive: true, force: true });
mkdirSync(`${dist}tr`, { recursive: true });
cpSync(src, dist, { recursive: true });
writeFileSync(`${dist}favicon.svg`, mark(colorsOf('mine'), colorsOf('tone')));
writeFileSync(
  `${dist}site.webmanifest`,
  `${JSON.stringify({
    name: 'Terzitone',
    short_name: 'Terzitone',
    start_url: './',
    display: 'browser',
    background_color: START.light,
    theme_color: START.color,
    icons: [192, 512].map((size) => ({
      src: `icon-${size}.png`,
      sizes: `${size}x${size}`,
      type: 'image/png',
      purpose: 'any maskable',
    })),
  })}\n`,
);
writeFileSync(`${dist}index.html`, page('en'));
writeFileSync(`${dist}robots.txt`, `User-agent: *\nAllow: /\n\nSitemap: ${site}/sitemap.xml\n`);
writeFileSync(
  `${dist}sitemap.xml`,
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${['en', 'tr'].map((lang) => `<url><loc>${address(lang)}</loc></url>`).join('')}</urlset>
`,
);
const { colors } = view(answer, words.en);
writeFileSync(
  `${dist}404.html`,
  `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>404 is not a color</title><meta name="robots" content="noindex"><link rel="icon" href="/favicon.svg"><link rel="stylesheet" href="/site.css"></head>
<body class="lost" style="${Object.entries(colors)
    .map(([name, hex]) => `--${name}:${hex}`)
    .join(
      ';',
    )}"><main><h1>404 is not<br>a color.</h1><p><a href="/">Paste one that is</a></p></main></body></html>
`,
);
writeFileSync(`${dist}tr/index.html`, page('tr'));
function colorsOf(name) {
  return view(answer, words.en).colors[name];
}

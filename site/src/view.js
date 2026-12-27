// Turns an answer of the engine into the page. The build uses it for the first color, the browser
// for every other one, so both show the same.
import { contrast, distance } from './engine/color.js';
import { ratio } from './engine/explain.js';
import { icons } from './icons.js';

export const START = { color: '#ffd400', light: '#ffffff', dark: '#121212' };
/**
 * A visit starts with one of these. Each is hard to read on white and works on black, so the page
 * shows what it is for before anybody types.
 */
export const STARTS = ['#ffd400', '#f9473b', '#1fc7a0', '#cd7ead', '#38b6ff', '#c8e64c', '#9b8cff'];

/** A color this close to a page cannot be seen as a button on it. */
const SAME_AS_PAGE = 1.2;
/** CIEDE2000: below this most people see one color. */
const SAME_TO_THE_EYE = 1.5;

/** What the engine is asked. A button that would vanish into the page has to stand out by itself. */
export const question = ({ color, light, dark }) => ({
  color,
  grounds: { light: [light], dark: [dark] },
  rules: {
    solidButtons: [light, dark].some((page) => contrast(color, page) < SAME_AS_PAGE),
  },
});

const up = (hex) => hex.toUpperCase();

/** The first of the inks that reads on a color. Black or white always does. */
export const inkOn = (hex, ...inks) =>
  inks.find((ink) => contrast(ink, hex) >= 4.5) ||
  (contrast('#000000', hex) > contrast('#ffffff', hex) ? '#000000' : '#ffffff');

const samples = (w) => ({
  link: (hex) => `<span class="link" style="color:${hex}">${w.samples.link}</span>`,
  icon: (hex) => `<span class="icons" style="color:${hex}">${icons.heart}${icons.bag}</span>`,
  button: (fill, ink) =>
    `<span class="button" style="background:${fill};color:${ink}">${w.samples.button}</span>`,
});

const cell = ([name, isDark], sample, number, result) =>
  `<li class="${isDark ? 'night' : 'day'}"><h3>${name}</h3><div class="sample">${sample}</div><p>${number} <b>${result}</b></p></li>`;

/** The color in every place as it is: [name, on dark, sample, contrast, limit]. */
function rawJobs(color, page, night, w) {
  const { link, icon, button } = samples(w);
  return [
    [w.jobs.link, false, link(color), contrast(color, page), 4.5],
    [w.jobs.icon, false, icon(color), contrast(color, page), 3],
    [w.jobs.button, false, button(color, page), contrast(page, color), 4.5],
    [w.jobs.dark, true, link(color), contrast(color, night), 4.5],
  ];
}

/** The upper row. It needs no engine, so it is there at once. */
export function rawRow(color, page, night, w, comma) {
  const verdict = ([, , , now, least]) => {
    if (least === 3) return now >= 3 ? w.shows : w.doesNotShow;
    if (now >= least) return w.reads;
    return now >= 3 ? w.readsLarge : w.doesNotRead;
  };
  return rawJobs(color, page, night, w)
    .map((job) => cell(job, job[2], w.contrast(ratio(job[3], comma)), verdict(job)))
    .join('');
}

export function view(answer, w, comma, inks = []) {
  const { signature, themes, grounds } = answer;
  const { light, dark } = themes;
  const [[page], [night]] = [grounds.light, grounds.dark];
  const tones = answer.added.filter((tone) => tone.kind === 'brand');
  const n = (x) => ratio(x, comma);
  const main = tones[0]?.hex || signature;

  const moved = (hex) => (hex === signature ? w.same : w.toneChanged);
  const buttonChange =
    light.button.hex !== signature
      ? light.button.hex === light.link.hex
        ? w.toneChanged
        : w.fillChanged
      : light.buttonText.hex === page
        ? w.same
        : w.labelChanged;
  const { link, icon, button } = samples(w);
  const raw = rawJobs(signature, page, night, w);
  // [sample as it should be, its contrast, what changed]
  const fixed = [
    [link(light.link.hex), light.link.contrast, moved(light.link.hex)],
    [icon(light.icon.hex), light.icon.contrast, moved(light.icon.hex)],
    [button(light.button.hex, light.buttonText.hex), light.buttonText.contrast, buttonChange],
    [link(dark.link.hex), dark.link.contrast, moved(dark.link.hex)],
  ];

  const [onLight, onDark] = ['light', 'dark'].map((t) => tones.find((tone) => tone.theme === t));
  const vanishes = [page, night].some((ground) => contrast(signature, ground) < SAME_AS_PAGE);
  const why = (theme) => {
    const tone = tones.find((t) => t.theme === theme);
    return {
      tone:
        tone &&
        w.whyTone({ from: up(signature), was: n(tone.instead.contrast), theme: w.themes[theme] }),
      text: vanishes && themes[theme].button.hex === themes[theme].text.hex ? w.whyButton : '',
    };
  };

  return {
    colors: {
      mine: signature,
      'on-mine': inkOn(signature, night, page),
      tone: main,
      'on-tone': inkOn(main, page, night),
      page,
      'on-page': light.text.hex,
      night,
      'on-night': dark.text.hex,
      pressed: light.buttonActive.hex,
      'on-pressed': light.buttonActiveText.hex,
    },
    parts: {
      raw: rawRow(signature, page, night, w, comma),
      fixed: fixed
        .map(([sample, now, change], k) =>
          cell(
            raw[k],
            sample,
            w.contrast(
              `<span class="count" data-from="${raw[k][3]}" data-to="${now}">${n(now)}</span>`,
            ),
            change,
          ),
        )
        .join(''),
      tone:
        onLight && onDark
          ? w.two(up(onLight.hex), up(onDark.hex))
          : tones.length
            ? (distance(main, signature) < SAME_TO_THE_EYE ? w.oneClose : w.one)(up(main))
            : w.none,
      paper: inks.map((color) => printed(color, answer, w)).join(''),
      light: places(answer, 'light', w, why('light')),
      dark: places(answer, 'dark', w, why('dark')),
    },
  };
}

/** One color twice: as the screen shows it, as paper does. Under it every way to write it. */
function printed({ hex, seen, rgb, hsl, oklch, cmyk, why }, answer, w) {
  const title = hex === answer.signature ? w.group.mine : w.group.tone;
  // One label color for the pair. Two would look like a mistake where the halves are close.
  const ink = ['#121212', '#ffffff'].find((label) =>
    [hex, seen].every((color) => contrast(label, color) >= 4.5),
  );
  const half = (color, name) =>
    `<span style="background:${color};color:${ink || inkOn(color)}">${name}</span>`;
  const codes = Object.entries({
    HEX: up(hex),
    RGB: rgb,
    HSL: hsl,
    OKLCH: oklch,
    CMYK: cmyk.join(' '),
  });
  const lines = codes.map(
    ([kind, code]) =>
      `<li><button type="button" class="copy" data-copy="${code}" aria-label="${kind}: ${w.copy(code)}"><b>${kind}</b><span data-label>${code}</span></button></li>`,
  );
  return `<li><div class="halves">${half(hex, w.onScreen)}${half(seen, w.onPaper)}</div><h3>${title}</h3><p>${w.whole(why)}</p><ul class="codes">${lines.join('')}</ul></li>`;
}

const PLACES = ['link', 'icon', 'button', 'text', 'buttonActive', 'focus', 'mutedText', 'border'];
const SIGNS = { error: 'error', success: 'done', warning: 'warning', info: 'info' };

/** Every color of a theme at its place on a screen, and under it the colors themselves. */
function places(answer, theme, w, why) {
  const jobs = answer.themes[theme];
  const hex = (job) => jobs[job].hex;
  // An element remembers its colors, so that a color can find its places.
  const at = (names, tag, look, inside) =>
    `<${tag} data-uses="${names.map(hex).join(' ')}" style="${look}">${inside}</${tag}>`;
  const ink = (job, tag, inside, more = '') =>
    at([job], `${tag}${more}`, `color:${hex(job)}`, inside).replace(
      `</${tag}${more}>`,
      `</${tag}>`,
    );
  const message = (job, inside) =>
    ink(job, 'p', `${icons[SIGNS[job]]}${inside}`, ' class="message"');
  const t = w.screen;
  const screen = `<div class="screen" role="img" aria-label="${t.label}">
<div class="bar-top">${ink('text', 'b', t.title)}${ink('icon', 'span', icons.heart + icons.bag, ' class="icons"')}</div>
<div class="item"><div>${ink('text', 'strong', t.product)}${ink('mutedText', 'p', t.small)}${ink('link', 'span', t.link, ' class="link"')}</div><div class="state">${message('success', t.done)}${message('warning', t.warning)}</div></div>
<div class="fields"><div>${ink('text', 'span', t.field, ' class="label"')}${at(['border'], 'div class="box"', `border-color:${hex('border')}`, ink('text', 'span', t.fieldText)).replace('</div class="box">', '</div>')}</div>
<div>${ink('text', 'span', t.focus, ' class="label"')}${at(['focus'], 'div class="box"', `border-color:${hex('focus')};box-shadow:0 0 0 2px ${hex('focus')}`, ink('text', 'span', `${t.focusText}<i class="caret"></i>`)).replace('</div class="box">', '</div>')}${message('error', t.error)}</div></div>
<div class="end">${message('info', t.info)}${at(['button'], 'span class="button"', `background:${hex('button')};color:${hex('buttonText')};--pressed:${hex('buttonActive')};--on-pressed:${hex('buttonActiveText')}`, t.button).replace('</span class="button">', '</span>')}</div>
</div>`;

  const kindOf = (color) => {
    if (color === answer.signature) return 'mine';
    if (answer.added.some((tone) => tone.kind === 'brand' && tone.hex === color)) return 'tone';
    return color === hex('text') ? 'text' : 'gray';
  };
  const swatch = (color, name, inside, more = '') =>
    `<button type="button" class="copy" data-copy="${up(color)}" data-color="${color}" aria-label="${name}: ${w.copy(up(color))}">${inside}<span><b>${name}</b><span data-label>${up(color)}</span>${more}</span></button>`;
  const order = ['mine', 'tone', 'text', 'gray'];
  const colors = [...new Set(PLACES.map(hex))].sort(
    (a, b) => order.indexOf(kindOf(a)) - order.indexOf(kindOf(b)),
  );
  const rows = colors.map((color) => {
    const kind = kindOf(color);
    const uses = PLACES.filter((job) => hex(job) === color).map((job) =>
      w.place[job].replaceAll(' ', '\u00a0'),
    );
    return `<li>${swatch(color, w.group[kind], `<i class="chip" style="background:${color}"></i>`, `<small>${uses.join(', ')}</small>`)}${why[kind] ? `<p>${why[kind]}</p>` : ''}</li>`;
  });
  const messages = Object.keys(SIGNS).map(
    (job) =>
      `<li class="small">${swatch(hex(job), w.message[job], `<i class="chip" style="background:${hex(job)}"></i>`)}</li>`,
  );
  return `${screen}<ul>${rows.join('')}</ul><ul class="four">${messages.join('')}</ul>`;
}

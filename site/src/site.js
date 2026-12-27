import { luminance, normalize } from './engine/color.js';
import { files, toCss, toDesignMd, toTailwind, toTokens } from './engine/write.js';
import { mark } from './mark.js';
import { drop, pop, pour, press, recolor, say, shake, underline } from './motion.js';
import { RANGES } from './hsv.js';
import { picker } from './picker.js';
import { inkOn, rawRow, START, view } from './view.js';
import { words } from './words.js';
import { zip } from './zip.js';

const $ = (selector) => document.querySelector(selector);
const root = document.documentElement;
const language = root.lang;
const w = words[language];
const state = { ...START, color: window.startColor || START.color };
/** A color goes into the address once somebody chose it. The one of the visit does not. */
let isChosen = false;
let answer = null;
let file = 'colors.css';

// Reading a color: a hex value, or anything the browser takes as a color.
const pen = Object.assign(document.createElement('canvas'), { width: 1, height: 1 }).getContext(
  '2d',
  { willReadFrequently: true },
);
function read(text) {
  const value = text
    .trim()
    .replace(/;$/, '')
    .replace(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i, '#$1');
  if (/^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(value)) return normalize(value);
  if (/^#|^(transparent|currentcolor|inherit|initial|unset|revert.*)$|var\(/i.test(value))
    return null;
  if (!CSS.supports('color', value)) return null;
  pen.clearRect(0, 0, 1, 1);
  pen.fillStyle = value;
  pen.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = pen.getImageData(0, 0, 1, 1).data;
  return a ? `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}` : null;
}

// Asking the engine. Only the last question counts.
const worker = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' });
let asked = 0;
let isBusy = false;
let isWaiting = false;
function ask() {
  if (isBusy) return void (isWaiting = true);
  isBusy = true;
  worker.postMessage({ id: ++asked, language, ...state });
}
worker.onmessage = ({ data }) => {
  isBusy = false;
  if (data.answer) show(data.answer, data.inks);
  if (isWaiting) {
    isWaiting = false;
    ask();
  }
};

const [mine, tone] = [$('.mine'), $('.tone')];
// Written on the panels themselves, so that the old color stays while the new one spreads.
for (const panel of [mine, tone])
  panel.style.backgroundColor = getComputedStyle(panel).backgroundColor;
const fill = (name, html) => ($(`[data-part="${name}"]`).innerHTML = html);
let isFirst = true;
let dressing;
function show(next, inks) {
  const before = answer;
  answer = next;
  const { colors, parts } = view(answer, w, language === 'tr', inks);
  // The panel may already be ahead of this answer.
  const isLate = answer.signature !== state.color;
  for (const [name, hex] of Object.entries(colors))
    if (!isLate || !name.endsWith('mine')) root.style.setProperty(`--${name}`, hex);
  // While somebody drags through colors, everything follows directly. Movement would lag behind.
  const isDirect = performance.now() - lastDrag < 400;
  pour(tone, colors.tone, before && !isDirect ? below() : null, 70);
  for (const name of ['fixed', 'tone', 'light', 'dark', 'paper']) fill(name, parts[name]);
  if (!isDirect) drop($('[data-part="raw"]'), $('[data-part="fixed"]'));
  root.classList.remove('wait');
  isFirst = false;
  $('meta[name="theme-color"]').content = state.color;
  // The tab wears the colors too. While a finger drags, once at the end is enough.
  clearTimeout(dressing);
  dressing = setTimeout(() => {
    $('#favicon').href = `data:image/svg+xml,${encodeURIComponent(mark(colors.mine, colors.tone))}`;
  }, 200);
  for (const line of document.querySelectorAll('.take [role=status]')) say(line, w.inside);
  showFile();
}

/** The panel takes a new color at once, before the engine has an answer. */
let writing;
let lastDrag = -Infinity;
let painted = state.color;
function paint(hex, isDirect) {
  if (hex === painted) return;
  painted = hex;
  root.style.setProperty('--on-mine', inkOn(hex, state.dark, state.light));
  const { left, top, width, height } = $('.mine .chip').getBoundingClientRect();
  pour(mine, hex, isDirect || isFirst ? null : { x: left + width / 2, y: top + height / 2 });
}
/** The new tone comes out of the edge it shares with the color, under the swatch. */
const below = () => ({
  x: $('.mine .chip').getBoundingClientRect().left,
  y: tone.getBoundingClientRect().top,
});

/** The colors as they go into an address. */
function address(withColor) {
  const link = new URLSearchParams();
  if (withColor) link.set('c', state.color.slice(1));
  for (const page of ['light', 'dark'])
    if (state[page] !== START[page]) link.set(page, state[page].slice(1));
  return link.size ? `?${link}` : '';
}

function change(key, hex) {
  if (state[key] === hex) return;
  state[key] = hex;
  if (key === 'color') isChosen = true;
  const isDirect = performance.now() - lastDrag < 400;
  if (key === 'color') paint(hex, isDirect);
  const showRaw = () =>
    fill('raw', rawRow(state.color, state.light, state.dark, w, language === 'tr'));
  if (isDirect || isFirst) showRaw();
  else recolor($('[data-part="raw"]'), showRaw);
  const query = address(isChosen);
  // Safari refuses more than a hundred of these in half a minute.
  clearTimeout(writing);
  writing = setTimeout(() => {
    history.replaceState(null, '', location.pathname + query + location.hash);
  }, 300);
  $('#other').search = address(true);
  ask();
}

const connect = picker($('#picker'));
/** One color field: text, picker, and its message in the place of the label. */
function setUp(field, fits, wrong) {
  const key = field.dataset.field;
  const text = field.querySelector('input');
  const message = field.querySelector('.message');
  let timer;
  const tell = (words) => {
    say(message, words);
    field.classList.toggle('wrong', !!words);
    text.setAttribute('aria-invalid', !!words);
  };
  const accept = (hex) => {
    tell('');
    field.style.setProperty('--shown', hex);
    change(key, hex);
    follow(hex);
  };
  const judge = (isDone) => {
    const hex = read(text.value);
    const refuse = (words) => {
      if (isDone && words) shake(field.querySelector('.input'));
      tell(words);
    };
    if (!hex) return refuse(text.value.trim() || isDone ? w.unknown : '');
    if (!fits(hex)) return refuse(wrong);
    accept(hex);
    if (isDone) text.value = hex.toUpperCase();
  };
  text.addEventListener('input', () => {
    clearTimeout(timer);
    // Six digits are a finished color. Anything shorter may still be growing.
    if (/^\s*#?[0-9a-f]{6}\s*$/i.test(text.value)) judge(false);
    else timer = setTimeout(judge, 900, false);
  });
  text.addEventListener('focus', () => text.select());
  text.addEventListener('blur', () => {
    clearTimeout(timer);
    if (text.value.trim()) judge(true);
    else {
      text.value = state[key].toUpperCase();
      tell('');
    }
  });
  text.addEventListener('keydown', ({ key: pressed }) => {
    if (pressed !== 'Enter') return;
    clearTimeout(timer);
    judge(true);
    // The keyboard of a phone covers the answer.
    if (matchMedia('(pointer: coarse)').matches && !message.textContent) text.blur();
  });
  const follow = connect({
    field,
    button: field.querySelector('.pick'),
    range: RANGES[key],
    // How much color a turned hue gives to a gray: a brand all of it, a page a hint.
    wish: key === 'color' ? 1 : 0.35,
    brand: () => state.color,
    get: () => state[key],
    take(hex, isMoving) {
      clearTimeout(timer);
      // One pick may pour. While a finger drags, the page follows it directly.
      if (isMoving) lastDrag = performance.now();
      text.value = hex.toUpperCase();
      judge(false);
    },
  });
  return (hex) => {
    if (!hex || !fits(hex)) return;
    text.value = hex.toUpperCase();
    accept(hex);
  };
}
const isLight = (hex) => luminance(hex) >= 0.4;
const isDark = (hex) => luminance(hex) <= 0.06;
const put = {
  color: setUp($('[data-field=color]'), () => true, ''),
  light: setUp($('[data-field=light]'), isLight, w.notLight),
  dark: setUp($('[data-field=dark]'), isDark, w.notDark),
};

// Files
const name = () => answer.signature.toUpperCase();
const text = {
  'colors.css': toCss,
  'tailwind.css': toTailwind,
  'tokens.json': toTokens,
  'DESIGN.md': toDesignMd,
};
const open = () => text[file](answer, name());
function showFile() {
  $('#code').textContent = open();
  if ($('#about').textContent !== w.about[file]) say($('#about'), w.about[file]);
}
const line = $('.underline');
const slide = () => underline(line, $('[name=file]:checked').parentElement);
document.fonts.ready.then(slide);
addEventListener('resize', () => {
  line.style.transform = '';
  slide();
});
for (const tab of document.querySelectorAll('[name=file]')) {
  if (tab.checked) file = tab.value;
  tab.addEventListener('change', () => {
    file = tab.value;
    showFile();
    slide();
    $('#code').scrollTop = 0;
  });
}
for (const button of document.querySelectorAll('.get')) {
  button.addEventListener('click', () => {
    if (!answer) return;
    const list = files(answer, name(), { language });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(
      zip(Object.entries(list).map(([name, content]) => ({ name, content }))),
    );
    link.download = `colors-${answer.signature.slice(1)}.zip`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
    say(button.parentElement.querySelector('[role=status]'), w.got);
  });
}

// Copying says so on the button itself.
async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    // For browsers and frames that keep the clipboard to themselves.
    const field = Object.assign(document.createElement('textarea'), { value: text });
    field.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    const { activeElement } = document;
    document.body.append(field);
    field.select();
    const isCopied = document.execCommand('copy');
    field.remove();
    activeElement?.focus({ preventScroll: true });
    return isCopied;
  }
}
document.addEventListener('click', async ({ target }) => {
  const button = target.closest('[data-copy]');
  if (!button) return;
  const place = button.querySelector('[data-label]') || button;
  const before = (button.dataset.before ??= place.textContent);
  const text = button.dataset.copy === 'file' ? open() : button.dataset.copy;
  say(place, (await copy(text)) ? w.copied : w.notCopied);
  const mark = button.querySelector('.chip');
  if (mark) pop(mark);
  $('#said').textContent = place.textContent;
  clearTimeout(button.timer);
  button.timer = setTimeout(() => say(place, before), 1600);
});

// A color and its places know each other, whichever of the two is pointed at.
function find(theme, colors) {
  theme.classList.toggle('finding', !!colors);
  for (const place of theme.querySelectorAll('[data-uses], [data-color]')) {
    const own = (place.dataset.uses || place.dataset.color).split(' ');
    place.classList.toggle('found', !!colors && own.some((hex) => colors.includes(hex)));
  }
}
const colorsOf = (target) => {
  const place = target.closest?.('[data-color], [data-uses]');
  return place && (place.dataset.color || place.dataset.uses).split(' ');
};
for (const theme of document.querySelectorAll('.theme')) {
  let timer;
  // Safari does not say with every click whether a finger or a mouse made it. The press before it does.
  let isTouch = false;
  const look = (target) => {
    clearTimeout(timer);
    find(theme, colorsOf(target));
  };
  const stop = () => {
    clearTimeout(timer);
    find(theme, null);
  };
  theme.addEventListener('pointerdown', ({ pointerType }) => (isTouch = pointerType !== 'mouse'));
  theme.addEventListener('pointerover', ({ target, pointerType }) => {
    if (pointerType === 'mouse') look(target);
  });
  theme.addEventListener('pointerleave', ({ pointerType }) => {
    if (pointerType === 'mouse') stop();
  });
  theme.addEventListener('focusin', ({ target }) => look(target));
  theme.addEventListener('focusout', stop);
  // A finger does not hover: the places stay out for a moment after the tap.
  theme.addEventListener('click', ({ target }) => {
    if (!isTouch) return;
    look(target);
    timer = setTimeout(stop, 2200);
  });
}

press('.get, .pick, #picker button, .copy, .bar button, .star, .row .button, .screen .button');

// The page came with the color of this visit on its panels. The rest of it follows here.
put.color(state.color);
fill('raw', rawRow(state.color, state.light, state.dark, w, language === 'tr'));

// A link can carry the colors.
const link = new URLSearchParams(location.search);
for (const [key, short] of [
  ['light', 'light'],
  ['dark', 'dark'],
  ['color', 'c'],
])
  if (link.has(short)) put[key](read(link.get(short)));
isChosen = !!read(link.get('c') || '');
$('#other').search = address(true);
ask();

// The color picker: one card for all color fields. It writes into the field it was opened from, so
// it needs no fields of its own, and it never lies on the examples that change with the color.
import { fromHsv, pure, toHex, toHsv } from './hsv.js';
import { grow, isCalm } from './motion.js';

const between = (x, [low, high]) => Math.min(high, Math.max(low, x));
const part = (x, [low, high]) => between((x - low) / (high - low), [0, 1]);
const at = (x, [low, high]) => low + between(x, [0, 1]) * (high - low);

/** From this width on the card stands next to the field, below it is a sheet at the bottom. */
const wide = matchMedia('(min-width: 980px)');
const GAP = 10;

/** @param {HTMLElement} card the popover of the page, shared by all fields */
export function picker(card) {
  const area = card.querySelector('.area');
  const knob = area.querySelector('.knob');
  const hue = card.querySelector('.hue');
  const dropper = card.querySelector('.dropper');
  let owner = null;
  let color = { h: 0, s: 0, v: 0 };
  let shown = '';

  function paint() {
    const { s, v } = owner.range;
    const hex = fromHsv(color);
    const end = (amount) => toHex(pure(color.h).map((c) => 1 - amount * (1 - c)));
    area.style.background = `linear-gradient(to top, rgb(0 0 0 / ${1 - v[0]}), rgb(0 0 0 / ${1 - v[1]})), linear-gradient(to right, ${end(s[0])}, ${end(s[1])})`;
    knob.style.left = `${part(color.s, s) * 100}%`;
    knob.style.top = `${(1 - part(color.v, v)) * 100}%`;
    knob.style.backgroundColor = hex;
    hue.value = Math.round(color.h);
    hue.style.setProperty('--hue', toHex(pure(color.h)));
    area.setAttribute('aria-valuenow', Math.round(part(color.v, v) * 100));
    area.setAttribute('aria-valuetext', hex.toUpperCase());
  }
  /** Somebody typed, or opened the card for another field. */
  function follow(hex) {
    if (hex === shown) return;
    shown = hex;
    // White and black have no hue. The one of the brand is the best guess for a tinted page.
    color = toHsv(hex, { ...color, h: toHsv(owner.brand(), color).h });
    paint();
  }
  function set(next, isMoving) {
    color = { ...color, ...next };
    shown = fromHsv(color);
    paint();
    owner.take(shown, isMoving);
  }

  function place() {
    card.classList.toggle('sheet', !wide.matches);
    const line = owner.field.getBoundingClientRect();
    if (!wide.matches) {
      card.style.cssText = '';
      // The field and what changes with it move up, out from under the sheet.
      scrollBy({ top: line.top - 14, behavior: isCalm() ? 'instant' : 'smooth' });
      return;
    }
    const input = owner.field.querySelector('.input').getBoundingClientRect();
    const width = Math.min(input.width, 440);
    card.style.width = `${width}px`;
    const { height } = card.getBoundingClientRect();
    // Under the first field lies a heading, under the fields of the pages lies their example.
    const isAbove = !!owner.field.closest('.theme');
    const left = isAbove ? input.right - width : input.left;
    const top = isAbove ? line.top - GAP - height : input.bottom + GAP;
    card.style.left = `${left + scrollX}px`;
    card.style.top = `${top + scrollY}px`;
    const isOut = isAbove ? Math.min(0, top - GAP) : Math.max(0, top + height + GAP - innerHeight);
    if (isOut) scrollBy({ top: isOut, behavior: isCalm() ? 'instant' : 'smooth' });
  }

  card.addEventListener('beforetoggle', ({ newState }) => {
    for (const button of document.querySelectorAll('.pick'))
      button.setAttribute('aria-expanded', newState === 'open' && button === owner?.button);
  });
  const open = () => {
    shown = '';
    follow(owner.get());
    place();
    const from = owner.button.getBoundingClientRect();
    const box = card.getBoundingClientRect();
    grow(card, from.left + from.width / 2 - box.left, from.top + from.height / 2 - box.top);
    area.focus({ preventScroll: true });
  };

  // Moving over the area. The listeners are on the window, so a finger may leave it.
  area.addEventListener('pointerdown', (event) => {
    if (event.button) return;
    event.preventDefault();
    area.focus({ preventScroll: true });
    const box = area.getBoundingClientRect();
    const move = ({ clientX, clientY, type }) => {
      const { s, v } = owner.range;
      set(
        {
          s: at((clientX - box.left) / box.width, s),
          v: at(1 - (clientY - box.top) / box.height, v),
        },
        type === 'pointermove',
      );
    };
    const stop = () => {
      area.classList.remove('held');
      removeEventListener('pointermove', move);
      for (const name of ['pointerup', 'pointercancel']) removeEventListener(name, stop);
    };
    area.classList.add('held');
    addEventListener('pointermove', move);
    for (const name of ['pointerup', 'pointercancel']) addEventListener(name, stop);
    move(event);
  });
  area.addEventListener('keydown', (event) => {
    const step = event.shiftKey ? 0.1 : 0.01;
    const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowDown: [0, -1], ArrowUp: [0, 1] };
    if (event.key === 'Enter') return card.hidePopover();
    if (!way[event.key]) return;
    event.preventDefault();
    const [x, y] = way[event.key];
    const { s, v } = owner.range;
    set({ s: at(part(color.s, s) + x * step, s), v: at(part(color.v, v) + y * step, v) }, true);
  });
  hue.addEventListener('input', () => {
    // On white, gray and black a hue would change nothing. Turning it is a wish for color.
    const { s, v } = owner.range;
    const next = { h: +hue.value };
    if (color.s < 0.02) next.s = at(owner.wish, s);
    if (color.v < 0.02) next.v = at(owner.wish, v);
    set(next, true);
  });
  if (window.EyeDropper) {
    dropper.hidden = false;
    dropper.addEventListener('click', async () => {
      try {
        const { sRGBHex } = await new window.EyeDropper().open();
        owner.take(sRGBHex, false);
        follow(owner.get());
      } catch {
        // Somebody pressed Escape.
      }
    });
  }
  card.querySelector('.done').addEventListener('click', () => card.hidePopover());
  addEventListener('resize', () => card.matches(':popover-open') && place());

  /** Connects a field: { field, button, range, wish, brand, get, take } */
  return (next) => {
    const show = () => {
      owner = next;
      card.showPopover();
      open();
    };
    // A press on the button closes the card by itself before the click arrives.
    let wasOpen = false;
    next.button.addEventListener('pointerdown', () => {
      wasOpen = owner === next && card.matches(':popover-open');
    });
    next.button.addEventListener('click', () => {
      if (wasOpen) return void (wasOpen = false);
      if (card.matches(':popover-open')) card.hidePopover();
      show();
    });
    next.field.querySelector('.input > .chip').addEventListener('click', show);
    return (hex) => owner === next && card.matches(':popover-open') && follow(hex);
  };
}

// The color picker: every color can be reached, no page gets a wrong one, and it hides nothing.
import { luminance } from '../../packages/terzitone/src/color.js';
import { fromHsv, RANGES, toHsv } from '../src/hsv.js';
import { run, type, wait } from './page.js';

/** Presses on the area at two parts of its size, 0 to 1 from the left and from the top. */
const press = (page, x, y) =>
  page.evaluate(
    (x, y) => {
      const area = document.querySelector('#picker .area');
      const box = area.getBoundingClientRect();
      const at = { clientX: box.left + box.width * x, clientY: box.top + box.height * y };
      area.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, ...at }));
      dispatchEvent(new PointerEvent('pointerup', at));
    },
    x,
    y,
  );
const click = (page, selector) =>
  page.evaluate((selector) => document.querySelector(selector).click(), selector);
const look = (page, key) =>
  page.evaluate((key) => {
    const box = (selector) => {
      const { left, top, right, bottom } = document.querySelector(selector).getBoundingClientRect();
      return { left, top, right, bottom };
    };
    const card = document.querySelector('#picker');
    const field = document.querySelector(`[data-field=${key}]`);
    const shown = key === 'color' ? '[data-part=raw]' : `[data-part=${key}] .screen`;
    const [a, b, line] = [box('#picker'), box(shown), box(`[data-field=${key}] .input`)];
    const over = (one, two) =>
      Math.max(0, Math.min(one.right, two.right) - Math.max(one.left, two.left)) *
      Math.max(0, Math.min(one.bottom, two.bottom) - Math.max(one.top, two.top));
    return {
      isOpen: card.matches(':popover-open'),
      value: field.querySelector('input').value,
      message: field.querySelector('.message').textContent,
      isInside: a.left >= 0 && a.right <= innerWidth && a.top >= 0 && a.bottom <= innerHeight,
      hidden: Math.round((100 * over(a, b)) / ((b.right - b.left) * (b.bottom - b.top))),
      isFieldFree: !over(a, line) && line.top >= 0,
      focus: document.activeElement.className,
    };
  }, key);

export default (origin) =>
  run(origin, async ({ open, ok }) => {
    let lost = 0;
    for (let i = 0; i < 20_000; i++) {
      const hex = `#${((i * 839) % 0x1000000).toString(16).padStart(6, '0')}`;
      if (fromHsv(toHsv(hex)) !== hex) lost++;
    }
    ok('every color comes back from the picker', !lost, lost);
    const wrong = [];
    for (let h = 0; h < 360; h += 3)
      for (const s of [0, 1])
        for (const v of [0, 1]) {
          const light = fromHsv({ h, s: RANGES.light.s[s], v: RANGES.light.v[v] });
          const dark = fromHsv({ h, s: RANGES.dark.s[s], v: RANGES.dark.v[v] });
          if (luminance(light) < 0.4) wrong.push(light);
          if (luminance(dark) > 0.06) wrong.push(dark);
        }
    ok('a page is only offered colors that work', !wrong.length, wrong.slice(0, 5).join());

    const sizes = [
      [1280, 800],
      [1920, 1000],
      [1024, 700],
      [768, 1000],
      [390, 844],
      [320, 600],
    ];
    await Promise.all(
      sizes.map(async ([width, height]) => {
        const page = await open('tr/?c=ff5a3c', { width, height });
        for (const key of ['color', 'light', 'dark']) {
          await page.evaluate(
            (key) =>
              document
                .querySelector(`[data-field=${key}]`)
                .scrollIntoView({ block: 'center', behavior: 'instant' }),
            key,
          );
          await click(page, `[data-field=${key}] .pick`);
          await wait(900);
          const now = await look(page, key);
          ok(
            `${width} ${key}: inside, field free, examples in sight`,
            now.isOpen && now.isInside && now.isFieldFree && now.hidden < (width < 980 ? 75 : 1),
            JSON.stringify(now),
          );
          await click(page, '#picker .done');
        }
        await page.close();
      }),
    );

    const page = await open('?c=ff5a3c');
    await click(page, '.mine .pick');
    await wait(300);
    await press(page, 1, 0);
    await wait(700);
    const top = await look(page, 'color');
    ok('the corner is the pure hue', top.value === '#FF2700', JSON.stringify(top));
    await type(page, 'color', '#1FC7A0');
    await wait(400);
    const knob = await page.evaluate(() => document.querySelector('.knob').style.backgroundColor);
    ok('the picker follows what is typed', knob === 'rgb(31, 199, 160)', knob);
    await page.evaluate(() => {
      const key = (name) =>
        document
          .querySelector('.area')
          .dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }));
      for (let i = 0; i < 5; i++) key('ArrowDown');
      key('Enter');
    });
    await wait(300);
    const keyed = await look(page, 'color');
    ok('arrows move it, Enter closes it', !keyed.isOpen && keyed.value !== '#1FC7A0', keyed.value);

    await click(page, '.theme.day .pick');
    await wait(500);
    const turn = (value) =>
      page.evaluate((value) => {
        const hue = document.querySelector('.hue');
        hue.value = value;
        hue.dispatchEvent(new Event('input', { bubbles: true }));
      }, value);
    await turn(40);
    await wait(300);
    const cream = await look(page, 'light');
    ok('a turned hue tints a white page', cream.value === '#FFF6E4', cream.value);
    await press(page, 1, 1);
    await wait(500);
    const day = await look(page, 'light');
    ok(
      'the strongest light page is still taken',
      !day.message && day.value !== '#FFFFFF',
      JSON.stringify(day),
    );
  });

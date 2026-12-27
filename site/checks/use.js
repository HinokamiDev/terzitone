// Uses the page like a person: good colors, nonsense, links, downloads.
import { STARTS } from '../src/view.js';
import { run, type, wait } from './page.js';

const read = (page) =>
  page.evaluate(() => {
    const { style } = document.documentElement;
    return {
      mine: style.getPropertyValue('--mine'),
      tone: style.getPropertyValue('--tone'),
      message: document.querySelector('#color-message').textContent,
      value: document.querySelector('#color').value,
      button: document.querySelector('#code').textContent.match(/--color-button: (.*);/)?.[1],
    };
  });

const GOOD = [
  ['2B3BFF', '#2b3bff'],
  ['#ffd400', '#ffd400'],
  [' #0a8 ', '#00aa88', 'Enter'],
  ['rgb(255, 0, 80)', '#ff0050', 'Enter'],
  ['tomato', '#ff6347', 'Enter'],
  ['hsl(200 80% 40%)', '#1481b8', 'Enter'],
  ['#123456;', '#123456', 'Enter'],
];
const NONSENSE = ['banana', '#12', 'var(--x)', ''];

export default (origin) =>
  run(origin, async ({ open, ok }) => {
    const page = await open();
    for (const [text, color, ...events] of GOOD) {
      await type(page, 'color', text, ...events);
      await wait(600);
      const now = await read(page);
      const isRight = now.mine === color && [now.mine, now.tone].includes(now.button);
      ok(`reads ${text.trim()}`, isRight && !now.message, JSON.stringify(now));
    }
    for (const text of NONSENSE) {
      const { mine } = await read(page);
      await type(page, 'color', text, 'Enter');
      await wait(250);
      const now = await read(page);
      ok(`refuses "${text}" and keeps the last color`, now.message && now.mine === mine);
    }
    await type(page, 'color', '', 'blur');
    ok('an empty field gets its color back', (await read(page)).value === '#123456');

    await type(page, 'light', '#000', 'Enter');
    await wait(250);
    const hint = await page.evaluate(() => document.querySelector('#light-message').textContent);
    ok('a black light page is refused', hint);
    await type(page, 'light', '#F3ECE4');
    await type(page, 'dark', '#1A1716');
    await type(page, 'color', '#FF5A3C');
    await wait(900);
    ok('the page color counts', (await read(page)).tone === '#c7361b');
    const other = await page.evaluate(() => document.querySelector('#other').href);
    ok('the other language gets the same colors', other.includes('light=f3ece4'), other);

    const found = await page.evaluate(async () => {
      const theme = document.querySelector('.theme.day');
      const point = (target, name) =>
        target.dispatchEvent(new PointerEvent(name, { bubbles: true, pointerType: 'mouse' }));
      point(theme.querySelector('.copy'), 'pointerover');
      await new Promise((resolve) => setTimeout(resolve, 400));
      const all = [...theme.querySelectorAll('[data-uses]')];
      const shown = all.filter((place) => getComputedStyle(place).opacity === '1').length;
      point(theme, 'pointerleave');
      return { shown, hidden: all.length - shown, after: theme.classList.contains('finding') };
    });
    ok(
      'a color shows its places',
      found.shown && found.hidden > 3 && !found.after,
      JSON.stringify(found),
    );

    // Like Safari: the click itself does not say that it came from a finger.
    const tapped = await page.evaluate(async () => {
      const theme = document.querySelector('.theme.day');
      const color = theme.querySelector('.copy');
      color.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerType: 'touch' }));
      color.dispatchEvent(new MouseEvent('click', { bubbles: true }));
      return theme.classList.contains('finding');
    });
    ok('a tap shows the places too', tapped);

    const paper = await page.evaluate(() =>
      [...document.querySelectorAll('#paper > ul > li')].map((color) => ({
        halves: [...color.querySelectorAll('.halves span')].map((half) => half.style.background),
        codes: [...color.querySelectorAll('[data-copy]')].map((line) => line.dataset.copy),
      })),
    );
    // The browser has to read back every notation as the color itself.
    const same = await page.evaluate((colors) => {
      const pen = Object.assign(document.createElement('canvas'), { width: 1 }).getContext('2d');
      const bytes = (color) => {
        pen.fillStyle = color;
        pen.fillRect(0, 0, 1, 1);
        return pen.getImageData(0, 0, 1, 1).data.join();
      };
      return colors.every(({ codes }) => new Set(codes.slice(0, 4).map(bytes)).size === 1);
    }, paper);
    ok(
      'the color and its tone are shown on paper, in five notations',
      same &&
        paper.map(({ codes }) => codes[4]).join() === '0 77 79 0,0 91 100 18' &&
        paper.every(({ halves, codes }) => halves[0] !== halves[1] && codes.length === 5),
      JSON.stringify(paper),
    );

    const tab = await page.evaluate(() =>
      decodeURIComponent(document.querySelector('#favicon').href),
    );
    ok('the tab wears the colors', /#ff5a3c.*#c7361b/.test(tab), tab.slice(0, 200));

    const zip = await page.evaluate(async () => {
      const files = [];
      const original = URL.createObjectURL;
      URL.createObjectURL = (file) => (files.push(file), original.call(URL, file));
      HTMLAnchorElement.prototype.click = function () {
        files.push(this.download);
      };
      document.querySelector('.get').click();
      // The end of a zip says how many files are in it.
      const end = new DataView(await files[0].slice(-22).arrayBuffer());
      return { size: files[0].size, name: files[1], count: end.getUint16(10, true) };
    });
    ok(
      'the files come as a zip',
      zip.size > 10_000 && zip.count === 6 && zip.name === 'colors-ff5a3c.zip',
      JSON.stringify(zip),
    );

    // Every visit starts with a color of the list, never the same twice in a row, whole from the start.
    const visits = [];
    const visitor = await open();
    for (let i = 0; i < 8; i++) {
      await visitor.goto(`${origin}/tr/`);
      const early = await visitor.evaluate(() => ({
        panel: getComputedStyle(document.querySelector('.mine')).backgroundColor,
        field: document.querySelector('#color').value,
        address: location.search,
      }));
      await wait(500);
      const { mine, value, button } = await read(visitor);
      const [r, g, b] = [1, 3, 5].map((at) => parseInt(mine.slice(at, at + 2), 16));
      visits.push({
        mine,
        isWhole:
          STARTS.includes(mine) &&
          early.panel === `rgb(${r}, ${g}, ${b})` &&
          early.field === mine.toUpperCase() &&
          !early.address &&
          value === mine.toUpperCase() &&
          button === mine,
      });
    }
    const repeats = visits.some(({ mine }, i) => i && visits[i - 1].mine === mine);
    ok(
      'a visit starts with another color',
      !repeats && visits.every((v) => v.isWhole),
      JSON.stringify(visits),
    );
    const shared = await open('?c=123456');
    ok('a color in the address wins', (await read(shared)).mine === '#123456');
    const panels = await shared.evaluate(() =>
      ['mine', 'tone'].map((name) => {
        const panel = document.querySelector(`.${name}`);
        const shown = getComputedStyle(panel).backgroundColor;
        panel.style.backgroundColor = `var(--${name})`;
        return shown === getComputedStyle(panel).backgroundColor;
      }),
    );
    ok('both panels wear the colors of that address', panels.every(Boolean), panels.join());

    const broken = await open('?c=zzz&light=000');
    ok('a broken link still opens', STARTS.includes((await read(broken)).mine));
    const late = await broken.evaluate(async () => {
      const field = document.querySelector('#color');
      const start = performance.now();
      field.value = '#8800cc';
      field.dispatchEvent(new Event('input'));
      while (document.documentElement.style.getPropertyValue('--mine') !== '#8800cc')
        await new Promise((resolve) => setTimeout(resolve, 2));
      return Math.round(performance.now() - start);
    });
    ok('the answer is there within a second', late < 1000, `${late} ms`);
  });

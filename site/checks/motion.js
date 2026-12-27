// Movement never holds anybody up, never leaves anything behind, and stops when asked to.
import { run, type, wait } from './page.js';

const read = (page) =>
  page.evaluate(() => {
    const samples = [...document.querySelectorAll('.fixed .sample > *')].map((e) =>
      getComputedStyle(e),
    );
    const counts = [...document.querySelectorAll('.count')];
    return {
      layers: document.querySelectorAll('.pour').length,
      mine: getComputedStyle(document.querySelector('.mine')).backgroundColor,
      isMoving: document.getAnimations().length > 0,
      isSettled:
        samples.every(({ opacity, transform }) => opacity === '1' && transform === 'none') &&
        counts.every((e) => Math.abs(parseFloat(e.textContent) - e.dataset.to) < 0.011),
    };
  });

export default (origin) =>
  run(origin, async ({ open, ok }) => {
    const page = await open('', { motion: 'no-preference' });
    await wait(900);
    ok('the first look settles', (await read(page)).isSettled);

    for (const color of ['#2B3BFF', '#E60053', '#00AA88', '#FF5A3C']) {
      await type(page, 'color', color);
      await wait(90);
    }
    await wait(1800);
    const last = await read(page);
    const isClean = last.isSettled && !last.layers && !last.isMoving;
    ok(
      'of four quick colors the last one stays',
      isClean && last.mine === 'rgb(255, 90, 60)',
      JSON.stringify(last),
    );

    const behind = await page.evaluate(async () => {
      document.querySelector('.mine .pick').click();
      const area = document.querySelector('#picker .area');
      const { left, top, width, height } = area.getBoundingClientRect();
      const point = (name, i) =>
        area.dispatchEvent(
          new PointerEvent(name, {
            bubbles: true,
            clientX: left + (width * (i + 5)) / 60,
            clientY: top + (height * (50 - i)) / 60,
          }),
        );
      point('pointerdown', 0);
      let count = 0;
      for (let i = 1; i < 40; i++) {
        point('pointermove', i);
        await new Promise(requestAnimationFrame);
        const [panel, knob] = ['.mine', '.knob'].map(
          (name) => getComputedStyle(document.querySelector(name)).backgroundColor,
        );
        if (i > 1 && panel !== knob) count++;
      }
      point('pointerup', 40);
      return count;
    });
    ok('a dragged color follows the finger', !behind, `${behind} frames behind`);

    const calm = await open('', { motion: 'reduce' });
    await type(calm, 'color', '#2B3BFF');
    const moving = await calm.evaluate(async () => {
      let most = 0;
      for (let i = 0; i < 30; i++) {
        await new Promise((resolve) => setTimeout(resolve, 16));
        most = Math.max(
          most,
          document.getAnimations().length,
          document.querySelectorAll('.pour').length,
        );
      }
      return most;
    });
    ok('with reduced motion nothing moves', !moving && (await read(calm)).isSettled);
  });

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
      const picker = document.querySelector('[data-field=color] input[type=color]');
      let count = 0;
      for (let i = 0; i < 40; i++) {
        picker.value = `#${(i * 6).toString(16).padStart(2, '0')}60c0`;
        picker.dispatchEvent(new Event('input', { bubbles: true }));
        await new Promise(requestAnimationFrame);
        const { backgroundColor } = getComputedStyle(document.querySelector('.mine'));
        if (i > 1 && backgroundColor !== `rgb(${i * 6}, 96, 192)`) count++;
      }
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

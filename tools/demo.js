// Films the site for the README, frame by frame, with a clock that waits for every picture, so the
// movement is exact on any computer. Needs ffmpeg: npm run demo
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { openBrowser, wait } from '../packages/terzitone/src/browser.js';
import { serve } from '../site/serve.js';

const COLORS = ['#2B3BFF', '#00AA88', '#E60053', '#FFD400'];
const [WIDTH, HEIGHT, FPS] = [1200, 720, 25];
const target = fileURLToPath(new URL('../.github/demo.gif', import.meta.url));
const folder = mkdtempSync(join(tmpdir(), 'terzitone-demo-'));
const server = await serve(0);
const browser = await openBrowser();
let frames = 0;
try {
  const page = await browser.newPage({ motion: 'no-preference' });
  await page.setViewport({ width: WIDTH, height: HEIGHT });
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await wait(2500);
  await page.evaluate(() => {
    const started = new WeakMap();
    let now = performance.now();
    let queue = [];
    performance.now = () => now;
    window.requestAnimationFrame = (step) => queue.push(step);
    window.tick = (ms) => {
      now += ms;
      for (const animation of document.getAnimations()) {
        if (!started.has(animation)) {
          started.set(animation, now - ms);
          animation.pause();
        }
        const time = now - started.get(animation);
        if (time >= animation.effect.getComputedTiming().endTime) animation.finish();
        else animation.currentTime = time;
      }
      const steps = queue;
      queue = [];
      for (const step of steps) step(now);
    };
  });
  const shoot = async (count) => {
    for (let i = 0; i < count; i++) {
      await page.evaluate((ms) => window.tick(ms), 1000 / FPS);
      const name = `${String(frames++).padStart(4, '0')}.png`;
      writeFileSync(join(folder, name), Buffer.from(await page.screenshot(), 'base64'));
    }
  };
  const type = (text) =>
    page.evaluate((text) => {
      const field = document.querySelector('#color');
      field.focus();
      field.value = text;
      field.setSelectionRange(text.length, text.length);
      field.dispatchEvent(new Event('input', { bubbles: true }));
    }, text);

  await shoot(12);
  for (const color of COLORS) {
    for (let length = 1; length <= color.length; length++) {
      await type(color.slice(0, length));
      if (length === color.length) await wait(500); // the engine answers in real time
      await shoot(length === color.length ? 1 : 2);
    }
    await shoot(52);
  }
} finally {
  await browser.close();
  server.close();
}
const filter = `fps=${FPS},scale=960:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=96:stats_mode=diff[p];[b][p]paletteuse=dither=none:diff_mode=rectangle`;
execFileSync('ffmpeg', [
  '-v',
  'error',
  '-y',
  '-framerate',
  String(FPS),
  '-i',
  join(folder, '%04d.png'),
  '-vf',
  filter,
  target,
]);
rmSync(folder, { recursive: true, force: true });
console.log(`${frames} frames, ${(statSync(target).size / 1e6).toFixed(1)} MB`);

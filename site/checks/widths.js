// Nothing sticks out, breaks or gets too small to tap, on any screen, in both languages.
import { run } from './page.js';

const WIDTHS = [320, 360, 390, 430, 600, 700, 768, 900, 980, 1024, 1160, 1280, 1440, 1920];

function look() {
  const faults = [];
  const { scrollWidth } = document.documentElement;
  if (scrollWidth > innerWidth) faults.push(`the page is ${scrollWidth} wide`);
  const parts =
    '.row li *, .panel *, .theme li *, .screen *, .last *, .head *, .how *, #paper li :not(.copy), footer *';
  for (const part of document.querySelectorAll(parts)) {
    const box = part.getBoundingClientRect();
    if (box.width <= 1) continue; // only for screen readers
    const frame = (
      part.closest('.row li, .panel, .theme, #paper > ul > li') || document.body
    ).getBoundingClientRect();
    const out = Math.max(box.right - frame.right, box.bottom - frame.bottom);
    if (out > 0.5)
      faults.push(
        `${part.tagName} "${part.textContent.slice(0, 20)}" sticks out ${Math.round(out)}`,
      );
  }
  for (const target of document.querySelectorAll('a:not(.skip), button, input:not([type=radio])')) {
    const { width, height } = target.getBoundingClientRect();
    if (width && Math.min(width, height) < 24)
      faults.push(`"${target.textContent.trim()}" is ${Math.round(height)} high`);
  }
  for (const word of document.querySelectorAll('.link, .button, .row b'))
    if (word.getClientRects().length > 1) faults.push(`"${word.textContent}" breaks`);
  return faults;
}

export default (origin) =>
  run(origin, async ({ open, ok }) => {
    const sizes = ['', 'tr/'].flatMap((path) => WIDTHS.map((width) => [path, width]));
    for (let i = 0; i < sizes.length; i += 7) {
      await Promise.all(
        sizes.slice(i, i + 7).map(async ([path, width]) => {
          // A visit starts with any color. This one and its tone have the longest codes there are.
          const page = await open(`${path}?c=2b3bff`, { width, height: 800 });
          const faults = await page.evaluate(look);
          ok(`${path || 'en/'} ${width}`, !faults.length, faults.slice(0, 3).join('; '));
          await page.close();
        }),
      );
    }
  });

// What the checks of the page share. They open the finished site in the Chrome on this computer.
import { openBrowser, wait } from '../../packages/terzitone/src/browser.js';

export { wait };

/** Runs a check and says what it found. `check` gets open() for a page and ok() for a result. */
export async function run(origin, check) {
  const browser = await openBrowser();
  const results = [];
  const ok = (name, isOk, more = '') => results.push({ name, isOk: !!isOk, more: String(more) });
  const open = async (path = '', { width = 1280, height = 800, motion } = {}) => {
    const page = await browser.newPage({ motion });
    await page.setViewport({ width, height });
    await page.goto(`${origin}/${path}`);
    await wait(900);
    return page;
  };
  try {
    await check({ open, ok });
  } finally {
    await browser.close();
  }
  return results;
}

/** Types into a field like a person: the value, then what happens to it. */
export const type = (page, id, value, ...events) =>
  page.evaluate(
    (id, value, events) => {
      const field = document.getElementById(id);
      field.focus();
      field.value = value;
      for (const name of ['input', ...events]) {
        field.dispatchEvent(
          name === 'Enter'
            ? new KeyboardEvent('keydown', { key: name })
            : new Event(name, { bubbles: true }),
        );
      }
    },
    id,
    value,
    events,
  );

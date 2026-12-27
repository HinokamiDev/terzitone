import { contrast, distance } from './color.js';
import { solve } from './solve.js';
import { openBrowser, wait } from './browser.js';
import { probe, probeRules } from './probe.js';
import { nearestPassing } from './tone.js';

const LOOKS = [
  { theme: 'light', width: 1280, height: 800 },
  { theme: 'dark', width: 1280, height: 800 },
  { theme: 'light', width: 390, height: 844 },
  { theme: 'dark', width: 390, height: 844 },
];
const MOST_STEPS = 40;
const AT_ONCE = 3;

/** Every color the brand may use, with the name to say it by. */
export function palette(brand, answer = solve(brand)) {
  const names = new Map(Object.entries(answer.locked).map(([hex, name]) => [hex, name]));
  for (const [theme, jobs] of Object.entries(answer.themes)) {
    for (const [job, { hex }] of Object.entries(jobs))
      if (!names.has(hex)) names.set(hex, `${theme} ${job}`);
  }
  return names;
}

/**
 * What is wrong with the colors and pairs that a page showed. Without a brand only the pairs are
 * judged, and the advice is the closest tone that reads.
 */
export function judge(seen, brand) {
  const answer = brand ? solve(brand) : { themes: {}, grounds: {}, locked: {} };
  const names = palette(brand, answer);
  const near = (hex, list = [...names.keys()]) =>
    list.length ? list.reduce((a, b) => (distance(b, hex) < distance(a, hex) ? b : a)) : null;
  // The advice fits the use: a text color for text, a ground for a background.
  const jobs = Object.values(answer.themes);
  const inks = jobs.flatMap((j) =>
    [j.text, j.mutedText, j.link, j.buttonText].map(({ hex }) => hex),
  );
  const fills = [...Object.values(answer.grounds).flat(), ...jobs.map((j) => j.button.hex)];
  const fitting = (property) =>
    /^(text|color)$/.test(property) ? inks : /background/.test(property) ? fills : undefined;
  const problems = new Map();
  const report = (key, problem, where) => {
    const known = problems.get(key) || { ...problem, where: [], count: 0 };
    known.count++;
    if (where && !known.where.includes(where)) known.where.push(where);
    problems.set(key, known);
  };

  for (const { hex, property, where } of brand ? seen.colors : []) {
    if (names.has(hex)) continue;
    const use = near(hex, fitting(property));
    report(
      `foreign ${hex}`,
      {
        kind: 'foreign',
        color: hex,
        property,
        use,
        name: names.get(use),
        away: distance(hex, use),
      },
      where,
    );
  }
  for (const pair of seen.pairs) {
    const reached = contrast(pair.color, pair.ground);
    if (reached >= pair.least) continue;
    // A button in the color of the page is not a solid button: its label or icon is judged.
    if (pair.kind === 'button' && reached < 1.05) continue;
    if (pair.fill && contrast(pair.fill, pair.ground) >= pair.least) continue;
    const passing = [...names]
      .filter(([, name]) => !/(error|success|warning|info)$/.test(name))
      .map(([hex]) => hex)
      .filter((hex) => contrast(hex, pair.ground) >= pair.least);
    const use = near(pair.asked, passing) || nearestPassing(pair.asked, [pair.ground], pair.least);
    report(
      `weak ${pair.kind} ${pair.color} ${pair.ground} ${pair.least}`,
      {
        kind: 'weak',
        part: pair.kind,
        color: pair.color,
        asked: pair.asked,
        ground: pair.ground,
        contrast: reached,
        least: pair.least,
        use,
        name: names.get(use),
        text: pair.text,
      },
      pair.where,
    );
  }
  return [...problems.values()].sort((a, b) =>
    a.kind === b.kind ? b.count - a.count : a.kind === 'weak' ? -1 : 1,
  );
}

const isWeak = (pair) => contrast(pair.color, pair.ground) < pair.least;

async function look(browser, url, { theme, width, height }, options) {
  const page = await browser.newPage({ theme });
  try {
    await page.setViewport({ width, height });
    const status = await page.goto(url);
    if (status >= 400) throw new Error(`${url} answered ${status}`);
    await wait(900);
    const seen = { colors: [], pairs: [], unknown: 0, frames: 0, unread: [] };
    const drawings = new Set();
    // Text that lights up while the page scrolls is judged by its best moment.
    const read = new Set();
    const tall = () => page.evaluate(() => document.documentElement.scrollHeight);
    let bottom = await tall();
    for (
      let step = 0, y = 0;
      step < MOST_STEPS && y < bottom;
      step++, y += Math.round(height * 0.8)
    ) {
      await page.evaluate((to) => window.scrollTo({ top: to, behavior: 'instant' }), y);
      await wait(250);
      const first = await page.evaluate(probe, options);
      // A color that is still moving is not a decision. What fails must fail twice.
      const key = (pair) => `${pair.where} ${pair.kind} ${pair.color} ${pair.ground}`;
      let pairs = first.pairs;
      if (pairs.some(isWeak)) {
        await wait(700);
        const again = new Set((await page.evaluate(probe, options)).pairs.map(key));
        pairs = pairs.filter((pair) => !isWeak(pair) || again.has(key(pair)));
      }
      seen.colors.push(...first.colors);
      seen.pairs.push(...pairs);
      for (const pair of first.pairs) if (!isWeak(pair)) read.add(`${pair.id} ${pair.kind}`);
      for (const drawn of first.drawings) drawings.add(drawn);
      seen.unknown += first.unknown;
      seen.frames = Math.max(seen.frames, first.frames);
      bottom = await tall();
    }
    seen.pairs = seen.pairs.filter((pair) => !isWeak(pair) || !read.has(`${pair.id} ${pair.kind}`));
    seen.drawings = drawings.size;
    const rules = await page.evaluate(probeRules, options);
    seen.colors.push(...rules.colors);
    seen.unread = rules.unread;
    return seen;
  } finally {
    await page.close();
  }
}

/** Opens the pages in the Chrome of this computer, in both themes, wide and narrow. */
export async function checkPages(urls, brand, { looks = LOOKS } = {}) {
  const options = {
    ignore: (brand?.ignore || []).join(', '),
    solidButtons: !!brand?.rules?.solidButtons,
  };
  const browser = await openBrowser();
  try {
    const one = async (url) => {
      const seen = await Promise.all(looks.map((at) => look(browser, url, at, options)));
      const all = { colors: seen.flatMap((s) => s.colors), pairs: seen.flatMap((s) => s.pairs) };
      const most = (key) => Math.max(...seen.map((s) => s[key]));
      return {
        url,
        problems: judge(all, brand),
        checked: new Set(all.pairs.map((p) => `${p.where} ${p.color} ${p.ground}`)).size,
        unknown: most('unknown'),
        frames: most('frames'),
        drawings: most('drawings'),
        unread: [...new Set(seen.flatMap((s) => s.unread))],
      };
    };
    const results = [];
    for (let i = 0; i < urls.length; i += AT_ONCE) {
      results.push(...(await Promise.all(urls.slice(i, i + AT_ONCE).map(one))));
    }
    return results;
  } finally {
    await browser.close();
  }
}

import { contrast, distance, normalize, toOklch } from './color.js';
import { nearestPassing, passes, quietestPassing, weakest } from './tone.js';
import { chooseStatus } from './status.js';

/** WCAG 2.2, level AA: 1.4.3 for text, 1.4.11 for icons, borders and focus rings. */
export const TEXT = 4.5;
export const SHAPE = 3;
/** Level AAA. A brand color that is also the text color has to leave room for a quieter text. */
const STRONG = 7;
/** CIEDE2000: two things side by side that a glance tells apart. */
const APART = 8;
/** Below this contrast a filled shape melts into the page. */
const MELTS = 1.2;
/** Vivid enough to be a brand color and not a gray, black or cream. */
const isVivid = (hex) => toOklch(hex).c >= 0.06;

/**
 * Give every job in an interface a color of the brand.
 *
 * The colors of the brand are locked: they come back exactly as given. A tone is added only when no
 * color at hand can do a job, and it carries the reason.
 *
 * @param {object} brand
 * @param {string} brand.color the color the brand is known by
 * @param {Object<string,string>} [brand.colors] other locked colors, by name
 * @param {{light?: string[], dark?: string[]}} brand.grounds page and cards, page first
 * @param {false|{light?: object, dark?: object}} [brand.status] the brand's own error, success,
 *   warning and info, or false for none
 * @param {{light?: object, dark?: object}} [brand.jobs] jobs the brand decides itself, for example
 *   { light: { button: 'ink' } }
 * @param {{solidButtons?: boolean}} [brand.rules] solidButtons: a button must stand out from the
 *   page by itself (3:1). WCAG accepts a button whose label can be read.
 */
export function solve(brand) {
  const signature = normalize(brand.color);
  const locked = new Map([[signature, 'brand']]);
  const lock = (hex, name) => locked.has(hex) || locked.set(hex, name);
  for (const [name, hex] of Object.entries(brand.colors || {})) lock(normalize(hex), name);
  const named = new Set(locked.keys());
  const themes = Object.entries(brand.grounds).map(([name, grounds]) => [
    name,
    grounds.map(normalize),
  ]);
  if (!themes.length || themes.some(([, grounds]) => !grounds.length)) {
    throw new Error('Give at least one ground, for example { light: ["#ffffff"] }');
  }
  for (const [name, grounds] of themes) {
    grounds.forEach((hex, i) => lock(hex, i ? `${name}-card` : `${name}-page`));
  }

  const added = [];
  const add = (hex, kind, theme, job, extra = {}) => {
    const known = added.find((tone) => tone.hex === hex);
    if (known) return known.hex;
    if (locked.has(hex)) return hex;
    added.push({ hex, kind, theme, job, ...extra });
    return hex;
  };
  const answer = {};
  for (const [name, grounds] of themes) answer[name] = solveTheme(name, grounds);

  if (brand.status !== false) {
    for (const [name, grounds] of themes) {
      const own = Object.entries(brand.status?.[name] || {});
      if (own.length) {
        for (const [job, hex] of own) {
          lock(normalize(hex), `${name}-${job}`);
          answer[name][job] = result(normalize(hex), grounds, TEXT);
        }
        continue;
      }
      const taken = [signature, answer[name].link.hex, answer[name].text.hex];
      for (const [job, hex] of Object.entries(chooseStatus(grounds, taken))) {
        answer[name][job] = result(add(hex, 'status', name, job), grounds, TEXT);
      }
    }
  }
  return {
    signature,
    locked: Object.fromEntries(locked),
    grounds: Object.fromEntries(themes),
    themes: answer,
    added,
  };

  function result(hex, grounds, least, on) {
    const source = locked.has(hex) ? 'locked' : 'added';
    return { hex, source, contrast: weakest(hex, on || grounds), least };
  }

  function solveTheme(theme, grounds) {
    const onPage = (hex, least) => passes(hex, grounds, least);
    const strongest = (list) =>
      list.reduce((a, b) => (weakest(b, grounds) > weakest(a, grounds) ? b : a));
    const quietest = (list) =>
      list.reduce((a, b) => (weakest(b, grounds) < weakest(a, grounds) ? b : a));
    const calm = [...locked.keys()].filter((hex) => !isVivid(hex) && !grounds.includes(hex));
    const vivid = [...locked.keys()].filter(
      (hex) => hex !== signature && isVivid(hex) && !grounds.includes(hex),
    );
    const tones = (kind) => added.filter((tone) => tone.kind === kind).map((tone) => tone.hex);
    const jobs = {};
    // A brand may have decided a job itself, by the name of one of its colors.
    const decided = (job) => {
      const name = brand.jobs?.[theme]?.[job];
      if (!name) return null;
      const hex = brand.colors?.[name] ? normalize(brand.colors[name]) : normalize(name);
      lock(hex, `${theme}-${job}`);
      return hex;
    };
    const set = (job, hex, least, on) => (jobs[job] = result(hex, grounds, least, on));

    // Text: the strongest calm color the brand names; without one, the ground of the other theme.
    const readable = calm.filter((hex) => onPage(hex, TEXT));
    const black = strongest(['#000000', '#ffffff']);
    const chosen = readable.filter(
      (hex) => named.has(hex) && (hex !== signature || onPage(hex, STRONG)),
    );
    const best = readable.length && strongest(chosen.length ? chosen : readable);
    const text =
      decided('text') ||
      (best && (chosen.length || onPage(best, STRONG))
        ? best
        : add(black, 'neutral', theme, 'text'));
    set('text', text, TEXT);

    // Second text: a calm color that is quieter than the text.
    const quieter = [...calm, ...tones('neutral')].filter(
      (hex) =>
        onPage(hex, TEXT) && hex !== text && weakest(hex, grounds) < weakest(text, grounds) * 0.75,
    );
    const muted =
      decided('mutedText') ||
      (quieter.length
        ? quietest(quieter)
        : add(quietestPassing(text, grounds, TEXT), 'neutral', theme, 'mutedText'));
    set('mutedText', muted, TEXT);

    // Links and icons: the brand color itself, then another color of the brand, then a new tone.
    const own = [signature, ...vivid, ...tones('brand')];
    const link =
      decided('link') ||
      own.find((hex) => onPage(hex, TEXT)) ||
      add(nearestPassing(signature, grounds, TEXT), 'brand', theme, 'link', {
        instead: { hex: signature, contrast: weakest(signature, grounds) },
      });
    set('link', link, TEXT);
    set('icon', decided('icon') || (onPage(signature, SHAPE) ? signature : link), SHAPE);

    // Button: the brand color, with the calm color that reads best on it.
    const labels = [...calm, ...grounds];
    const labelFor = (fill) => {
      const best = (list) => list.reduce((a, b) => (contrast(b, fill) > contrast(a, fill) ? b : a));
      const mine = labels.filter((hex) => named.has(hex) && contrast(hex, fill) >= TEXT);
      return best(mine.length ? mine : labels);
    };
    const works = (fill) =>
      contrast(labelFor(fill), fill) >= TEXT && (!brand.rules?.solidButtons || onPage(fill, SHAPE));
    // Without a brand color that can carry a label, the closest tone does. A brand that wants solid
    // buttons gets the text color instead.
    const spare = brand.rules?.solidButtons ? [text, link] : [link, text];
    const button = decided('button') || [signature, ...vivid, ...spare].find(works) || link;
    set('button', button, brand.rules?.solidButtons ? SHAPE : 0);
    set('buttonText', labelFor(button), TEXT, [button]);
    // A pressed button has to look different, also when the brand color is the text color, and it
    // must not melt into the page.
    const pressed = [text, signature, link, muted].find(
      (hex) =>
        distance(hex, button) >= APART &&
        onPage(hex, MELTS) &&
        contrast(labelFor(hex), hex) >= TEXT,
    );
    set('buttonActive', pressed || text, 0);
    set('buttonActiveText', labelFor(pressed || text), TEXT, [pressed || text]);

    // Field border: the quietest calm color that can be seen. Focus ring: the text color.
    set(
      'border',
      decided('border') || quietest([...calm, muted].filter((hex) => onPage(hex, SHAPE))),
      SHAPE,
    );
    set('focus', text, SHAPE);
    return jobs;
  }
}

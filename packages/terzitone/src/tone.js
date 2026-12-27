import { contrast, distance, fromOklch, toOklch } from './color.js';

/** The weakest contrast a color has on a list of grounds. */
export const weakest = (hex, grounds) => Math.min(...grounds.map((g) => contrast(hex, g)));
export const passes = (hex, grounds, least) => weakest(hex, grounds) >= least;

/** Every screen color around a point in OKLCH: `span` steps of `step` to each side. */
function* around({ l, c, h }, step, span) {
  for (let i = -span.l; i <= span.l; i++)
    for (let j = -span.c; j <= span.c; j++)
      for (let k = -span.h; k <= span.h; k++) {
        const at = { l: l + i * step.l, c: c + j * step.c, h: h + k * step.h };
        if (at.l < 0 || at.l > 1 || at.c < 0) continue;
        const hex = fromOklch(at);
        if (hex) yield { hex, at };
      }
}

/** The color that looks closest to `hex` and still reaches the contrast on every ground. */
export function nearestPassing(hex, grounds, least) {
  if (passes(hex, grounds, least)) return hex;
  const from = toOklch(hex);
  const ranked = (points) => {
    const found = new Map();
    for (const { hex: tone, at } of points) {
      if (!found.has(tone) && passes(tone, grounds, least)) {
        found.set(tone, { hex: tone, at, away: distance(tone, hex) });
      }
    }
    return [...found.values()].sort((a, b) => a.away - b.away);
  };
  const steps = Math.ceil(from.c / 0.01) + 2;
  // The closest tones sit in more than one valley: follow the best few, each to its bottom.
  const starts = ranked(around(from, { l: 0.02, c: 0.01, h: 3 }, { l: 50, c: steps, h: 8 }));
  let best = starts[0];
  if (!best) return null;
  for (let start of starts.slice(0, 6)) {
    for (const size of [1, 0.5, 0.25, 0.12]) {
      const step = { l: 0.008 * size, c: 0.006 * size, h: 2 * size };
      for (let turn = 0; turn < 12; turn++) {
        const [next] = ranked(around(start.at, step, { l: 2, c: 2, h: 2 }));
        if (!next || next.away >= start.away) break;
        start = next;
      }
    }
    if (start.away < best.away) best = start;
  }
  return sameHue(hex, grounds, least, best) || best.hex;
}

/** Half of the smallest step an eye notices (1 in CIEDE2000): two such tones are equally close. */
const EQUAL = 0.5;

/** Of the tones that are equally close, the one that turns least away from the hue of the brand. */
function sameHue(hex, grounds, least, best) {
  const from = toOklch(hex);
  const away = Math.abs(((best.at.h - from.h + 540) % 360) - 180);
  for (let turn = 0; turn < away; turn += 0.5) {
    let found = null;
    for (const h of turn ? [from.h - turn, from.h + turn] : [from.h]) {
      for (let i = -12; i <= 12; i++)
        for (let j = -16; j <= 16; j++) {
          const at = { l: best.at.l + i * 0.004, c: best.at.c + j * 0.003, h };
          const tone = at.c >= 0 && fromOklch(at);
          if (!tone || !passes(tone, grounds, least)) continue;
          const gap = distance(tone, hex);
          if (gap <= best.away + EQUAL && (!found || gap < found.gap)) found = { hex: tone, gap };
        }
    }
    if (found) return found.hex;
  }
  return null;
}

/** The quietest mix of ink and ground that still reaches the contrast on every ground. */
export function quietestPassing(ink, grounds, least) {
  const [a, b] = [toOklch(ink), toOklch(grounds[0])];
  const flat = ({ l, c, h }) => ({
    l,
    a: c * Math.cos((h * Math.PI) / 180),
    b: c * Math.sin((h * Math.PI) / 180),
  });
  const [from, to] = [flat(a), flat(b)];
  for (let share = 100; share >= 0; share--) {
    const mix = (key) => from[key] + ((to[key] - from[key]) * share) / 100;
    const [x, y] = [mix('a'), mix('b')];
    const hex = fromOklch({
      l: mix('l'),
      c: Math.hypot(x, y),
      h: (Math.atan2(y, x) * 180) / Math.PI,
    });
    if (hex && passes(hex, grounds, least)) return hex;
  }
  return null;
}

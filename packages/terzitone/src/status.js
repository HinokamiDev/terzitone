import { apart, distance, fromOklch } from './color.js';
import { weakest } from './tone.js';

/**
 * Where people expect the four messages: the middle of Apple's system red, green, orange and blue
 * in OKLCH, and how far a tone may move from there before it turns into its neighbor.
 */
export const EXPECTED = {
  error: { hue: 25, reach: 25 },
  success: { hue: 147, reach: 25 },
  warning: { hue: 62, reach: 20 },
  info: { hue: 256, reach: 25 },
};
/** Colors closer than this are easy to mix up. Adobe Leonardo uses the same limit. */
export const APART = 11;

/** Between AA and AAA for text: weaker cannot be read, stronger looks black or white, not green. */
const BETWEEN = [4.5, 7];

/** Error, success, warning and info that pass on the ground, stay apart from the brand and each other. */
export function chooseStatus(grounds, taken) {
  const jobs = Object.keys(EXPECTED);
  const options = Object.fromEntries(
    jobs.map((job) => {
      const { hue, reach } = EXPECTED[job];
      const list = [];
      for (let turn = -reach; turn <= reach; turn += 5)
        for (let l = 0.25; l <= 0.9; l += 0.0125)
          for (const c of [0.1, 0.12, 0.14, 0.16, 0.18, 0.2]) {
            const hex = fromOklch({ l, c, h: (hue + turn + 360) % 360 });
            const strength = hex && weakest(hex, grounds);
            if (hex && strength >= BETWEEN[0] && strength <= BETWEEN[1]) {
              const fromBrand = Math.min(...taken.map((other) => distance(hex, other)));
              // A calm hue near the expected one and a clear, vivid color are both worth something.
              list.push({ hex, fromBrand, taste: c * 20 - Math.abs(turn) / 10 });
            }
          }
      return [job, list];
    }),
  );
  // One at a time: the tone that is far enough from the rest, and among those the one with most taste.
  const room = (option, others) =>
    Math.min(option.fromBrand, ...others.map((other) => apart(option.hex, other.hex)));
  const better = (a, b) => {
    const [x, y] = [Math.min(APART, a.room), Math.min(APART, b.room)];
    return Math.abs(x - y) > 0.01 ? x > y : a.taste > b.taste;
  };
  const chosen = {};
  for (let round = 0; round < 4; round++) {
    for (const job of jobs) {
      const others = jobs.filter((other) => other !== job && chosen[other]).map((o) => chosen[o]);
      let best = null;
      for (const option of options[job]) {
        const scored = { ...option, room: room(option, others) };
        if (!best || better(scored, best)) best = scored;
      }
      chosen[job] = best;
    }
  }
  return Object.fromEntries(jobs.map((job) => [job, chosen[job].hex]));
}

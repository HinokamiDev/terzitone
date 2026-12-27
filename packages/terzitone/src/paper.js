/** What a color becomes on coated paper, and the ink that comes closest to it. */
import { fromLinear, labDistance, linear, linearToOklab, normalize } from './color.js';
import { curves, range, steps, table } from './paper-table.js';

const cells = Uint8Array.from(atob(table), (letter) => letter.charCodeAt(0));
const jumps = [steps ** 3 * 3, steps ** 2 * 3, steps * 3, 3];

/** Four inks in percent, seen as CIELAB (D50) next to the white of the paper. */
function inkToLab(ink) {
  let corners = [[0, 1]];
  for (let i = 0; i < 4; i++) {
    const whole = Math.min(Math.floor(ink[i]), 99);
    const [from, to] = [curves[i][whole], curves[i][whole + 1]];
    const at = (from + (to - from) * (ink[i] - whole)) * (steps - 1);
    const low = Math.min(Math.floor(at), steps - 2);
    const part = at - low;
    corners = corners.flatMap(([index, weight]) => {
      const here = index + low * jumps[i];
      if (!part) return [[here, weight]];
      return [
        [here, weight * (1 - part)],
        [here + jumps[i], weight * part],
      ];
    });
  }
  return range.map(([low, high], out) => {
    let sum = 0;
    for (const [index, weight] of corners) sum += cells[index + out] * weight;
    return low + (sum / 255) * (high - low);
  });
}

/** Paper is looked at in D50 light and a screen has D65, so white is moved over: Bradford. */
const TO_D50 = [
  [0.4360747, 0.3850649, 0.1430804],
  [0.2225045, 0.7168786, 0.0606169],
  [0.0139322, 0.0971045, 0.7141733],
];
const FROM_D50 = [
  [3.1338561, -1.6168667, -0.4906146],
  [-0.9787684, 1.9161415, 0.033454],
  [0.0719453, -0.2289914, 1.4052427],
];
const D50 = [0.96422, 1, 0.82521];
const times = (matrix, v) => matrix.map((row) => row[0] * v[0] + row[1] * v[1] + row[2] * v[2]);

function screenToLab(hex) {
  const [x, y, z] = times(TO_D50, linear(hex)).map((v, i) => {
    const t = v / D50[i];
    return t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116;
  });
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
function labToLinear([l, a, b]) {
  const y = (l + 16) / 116;
  const back = (t) => (t ** 3 > 216 / 24389 ? t ** 3 : (116 * t - 16) / (24389 / 27));
  return times(
    FROM_D50,
    [y + a / 500, y, y - b / 200].map((t, i) => back(t) * D50[i]),
  );
}

/**
 * How far an ink is from a color, in Oklab times 100. CIEDE2000 is made for small differences: for a
 * vivid purple it finds a gray closer than any purple ink. Here a wrong hue counts double and
 * light counts less: a logo may get darker in print, but it has to keep its color.
 */
const HUE = 2;
const LIGHT = 0.7;
function gap([l1, a1, b1], [l2, a2, b2]) {
  const lightness = LIGHT * (l1 - l2);
  const chroma = Math.hypot(a1, b1) - Math.hypot(a2, b2);
  const rest = (a1 - a2) ** 2 + (b1 - b2) ** 2 - chroma ** 2;
  return 100 * Math.sqrt(lightness ** 2 + chroma ** 2 + HUE ** 2 * Math.max(0, rest));
}
/** Grays and blacks have no hue to lose. For them CIEDE2000 is the better judge. */
const GRAY = 0.06;
function judge(hex) {
  const vivid = linearToOklab(linear(hex));
  if (Math.hypot(vivid[1], vivid[2]) >= GRAY)
    return (ink) => gap(vivid, linearToOklab(labToLinear(inkToLab(ink))));
  const gray = screenToLab(hex);
  return (ink) => labDistance(gray, inkToLab(ink));
}

/** Many printers ask for less than the 330 of FOGRA39. A deep black needs no more than this. */
const MOST_INK = 240;
/** An ink has to earn its plate: this much closer, and a fourth one even more. */
const PLATE = 0.4;
const FOURTH = 0.6;
/** Less black than this shows as single dots, like dust on a light color. */
const DUST = 15;

const plates = Array.from({ length: 15 }, (_, i) =>
  [0, 1, 2, 3].filter((ink) => (i + 1) & (1 << ink)),
);

/** The cleanest mix that looks like the color: few inks, whole percents. */
function mix(hex) {
  const miss = judge(hex);
  let best = { ink: [0, 0, 0, 0], cost: miss([0, 0, 0, 0]) };
  for (const inks of plates) {
    let ink = [0, 1, 2, 3].map((i) => (inks.includes(i) ? 40 : 0));
    let off = miss(ink);
    const moves = inks.flatMap((a, i) => [
      [[a, 1]],
      [[a, -1]],
      ...inks.slice(i + 1).flatMap((b) => [
        [
          [a, 1],
          [b, 1],
        ],
        [
          [a, 1],
          [b, -1],
        ],
        [
          [a, -1],
          [b, 1],
        ],
        [
          [a, -1],
          [b, -1],
        ],
      ]),
    ]);
    for (let step = 32; step >= 1; step /= 2) {
      for (let isBetter = true; isBetter;) {
        isBetter = false;
        for (const move of moves) {
          const next = [...ink];
          for (const [i, way] of move) next[i] = Math.min(100, Math.max(0, next[i] + way * step));
          if (next[0] + next[1] + next[2] + next[3] > MOST_INK) continue;
          const nextOff = miss(next);
          if (nextOff < off - 1e-6) [ink, off, isBetter] = [next, nextOff, true];
        }
      }
    }
    const used = ink.filter(Boolean).length;
    const isDusty = ink[3] > 0 && ink[3] < DUST;
    const cost = off + used * PLATE + (used === 4 ? FOURTH : 0) + (isDusty ? 2 : 0);
    if (cost < best.cost) best = { ink, cost };
  }
  return best.ink;
}

/** Below ALMOST most people see one color. From FAR on it is another one. Both are CIEDE2000. */
const ALMOST = 2;
const FAR = 6;
/** The ink for a color, or the ink somebody chose for it, and what a reader will see. */
export function onPaper(color, chosen) {
  const hex = normalize(color);
  const target = screenToLab(hex);
  const ink = chosen || mix(hex);
  const seen = inkToLab(ink);
  const drift = labDistance(target, seen);
  const [chroma, seenChroma] = [target, seen].map(([, a, b]) => Math.hypot(a, b));
  const darker = target[0] - seen[0];
  // What a person would say first. Paper mostly takes away strength, seldom light.
  const looks =
    Math.abs(darker) > Math.abs(chroma - seenChroma)
      ? darker > 0
        ? 'darker'
        : 'lighter'
      : chroma > seenChroma
        ? 'duller'
        : 'stronger';
  return {
    cmyk: ink,
    seen: fromLinear(labToLinear(seen)),
    drift,
    change: drift < ALMOST ? 'none' : drift < FAR ? 'some' : 'far',
    looks,
  };
}

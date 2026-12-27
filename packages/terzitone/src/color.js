/** Color math without dependencies. Colors go in and out as "#rrggbb". */

const HEX = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i;

export function normalize(hex) {
  const match = HEX.exec(String(hex).trim());
  if (!match) throw new Error(`Not a color: ${hex}`);
  const digits = match[1].toLowerCase();
  return `#${digits.length === 3 ? [...digits].map((d) => d + d).join('') : digits}`;
}

export const channels = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGamma = (v) => (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
export const linear = (hex) => channels(hex).map(toLinear);

export function fromLinear(rgb) {
  const byte = (v) => Math.round(toGamma(Math.min(1, Math.max(0, v))) * 255);
  return `#${rgb.map((v) => byte(v).toString(16).padStart(2, '0')).join('')}`;
}

/** Relative luminance and contrast ratio, WCAG 2.2. */
export function luminance(hex) {
  const [r, g, b] = linear(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a, b) {
  const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
  return (high + 0.05) / (low + 0.05);
}

/** Oklab, Björn Ottosson 2020. */
export function linearToOklab([r, g, b]) {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

export function toOklch(hex) {
  const [L, a, b] = linearToOklab(linear(hex));
  return { l: L, c: Math.hypot(a, b), h: ((Math.atan2(b, a) * 180) / Math.PI + 360) % 360 };
}

/** Hex of an OKLCH color, or null when a screen (sRGB) cannot show it. */
export function fromOklch({ l, c, h }) {
  const a = c * Math.cos((h * Math.PI) / 180);
  const b = c * Math.sin((h * Math.PI) / 180);
  const L = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const M = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const S = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const rgb = [
    4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S,
    -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S,
    -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S,
  ];
  if (rgb.some((v) => v < -0.0005 || v > 1.0005)) return null;
  return fromLinear(rgb);
}

/** CIELAB, white point D65. */
export function linearToLab([r, g, b]) {
  const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
  const x = f((0.4123907993 * r + 0.3575843394 * g + 0.1804807884 * b) / 0.9504559271);
  const y = f(0.2126390059 * r + 0.7151686788 * g + 0.0721923154 * b);
  const z = f((0.0193308187 * r + 0.1191947798 * g + 0.9505321522 * b) / 1.0890577508);
  return [116 * y - 16, 500 * (x - y), 200 * (y - z)];
}
export const toLab = (hex) => linearToLab(linear(hex));

const deg = 180 / Math.PI;
/** How different two CIELAB colors look: CIEDE2000. */
export function labDistance([L1, a1, b1], [L2, a2, b2]) {
  const mean = (Math.hypot(a1, b1) + Math.hypot(a2, b2)) / 2;
  const g = 0.5 * (1 - Math.sqrt(mean ** 7 / (mean ** 7 + 25 ** 7)));
  const [A1, A2] = [a1 * (1 + g), a2 * (1 + g)];
  const [C1, C2] = [Math.hypot(A1, b1), Math.hypot(A2, b2)];
  const hue = (a, b) => (a || b ? (Math.atan2(b, a) * deg + 360) % 360 : 0);
  const [h1, h2] = [hue(A1, b1), hue(A2, b2)];
  let dh = C1 * C2 ? h2 - h1 : 0;
  if (dh > 180) dh -= 360;
  if (dh < -180) dh += 360;
  const dL = L2 - L1;
  const dC = C2 - C1;
  const dH = 2 * Math.sqrt(C1 * C2) * Math.sin(dh / 2 / deg);
  const L = (L1 + L2) / 2;
  const C = (C1 + C2) / 2;
  let H = h1 + h2;
  if (C1 * C2) {
    if (Math.abs(h1 - h2) > 180) H += H < 360 ? 360 : -360;
    H /= 2;
  }
  const cos = (x) => Math.cos(x / deg);
  const T =
    1 - 0.17 * cos(H - 30) + 0.24 * cos(2 * H) + 0.32 * cos(3 * H + 6) - 0.2 * cos(4 * H - 63);
  const SL = 1 + (0.015 * (L - 50) ** 2) / Math.sqrt(20 + (L - 50) ** 2);
  const SC = 1 + 0.045 * C;
  const SH = 1 + 0.015 * C * T;
  const turn = 60 * Math.exp(-(((H - 275) / 25) ** 2));
  const RT = -2 * Math.sqrt(C ** 7 / (C ** 7 + 25 ** 7)) * Math.sin(turn / deg);
  return Math.sqrt((dL / SL) ** 2 + (dC / SC) ** 2 + (dH / SH) ** 2 + RT * (dC / SC) * (dH / SH));
}
export const distance = (a, b) => labDistance(toLab(a), toLab(b));

/** Red-green color blindness: Viénot 1999, matrices for linear RGB as in libDaltonLens. */
const SIGHT = {
  protan: [
    [0.11238, 0.88762, 0],
    [0.11238, 0.88762, 0],
    [0.00401, -0.00401, 1],
  ],
  deutan: [
    [0.29275, 0.70725, 0],
    [0.29275, 0.70725, 0],
    [-0.02234, 0.02234, 1],
  ],
};
export function seenBy(kind, hex) {
  const rgb = linear(hex);
  return SIGHT[kind].map((row) =>
    Math.min(1, Math.max(0, row[0] * rgb[0] + row[1] * rgb[1] + row[2] * rgb[2])),
  );
}
/** The smallest difference two colors have for normal, protan and deutan sight. */
export function apart(a, b) {
  const seen = (kind) => labDistance(linearToLab(seenBy(kind, a)), linearToLab(seenBy(kind, b)));
  return Math.min(distance(a, b), seen('protan'), seen('deutan'));
}

/** The ways to write a color. Each has just enough digits to come back as the same color. */
export const notations = {
  hex: (hex) => hex.toUpperCase(),
  rgb: (hex) =>
    `rgb(${channels(hex)
      .map((v) => Math.round(v * 255))
      .join(' ')})`,
  hsl(hex) {
    const [r, g, b] = channels(hex);
    const [high, low] = [Math.max(r, g, b), Math.min(r, g, b)];
    const [l, spread] = [(high + low) / 2, high - low];
    const s = spread && spread / (1 - Math.abs(2 * l - 1));
    let h = 0;
    if (spread) {
      if (high === r) h = ((g - b) / spread + 6) % 6;
      else h = high === g ? (b - r) / spread + 2 : (r - g) / spread + 4;
    }
    return `hsl(${+(h * 60).toFixed(1)} ${+(s * 100).toFixed(1)}% ${+(l * 100).toFixed(1)}%)`;
  },
  oklch(hex) {
    const { l, c, h } = toOklch(hex);
    const isGray = c < 0.0005;
    return `oklch(${+(l * 100).toFixed(2)}% ${isGray ? 0 : +c.toFixed(4)} ${isGray ? 0 : +h.toFixed(2)})`;
  },
};

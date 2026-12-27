// The colors of the picker: hue, saturation and value, and what each field can take.

/**
 * What a field can take, as parts of HSV: saturation and value. A page only gets colors that work
 * as a page, so nobody can pick a wrong one.
 */
export const RANGES = {
  color: { s: [0, 1], v: [0, 1] },
  light: { s: [0, 0.3], v: [0.92, 1] },
  dark: { s: [0, 1], v: [0, 0.27] },
};

/** Red, green and blue of a pure hue, 0 to 1. */
export const pure = (h) =>
  [5, 3, 1].map((n) => {
    const k = (n + h / 60) % 6;
    return 1 - Math.max(0, Math.min(k, 4 - k, 1));
  });
export const toHex = (rgb) =>
  `#${rgb
    .map((v) =>
      Math.round(v * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
export const fromHsv = ({ h, s, v }) => toHex(pure(h).map((part) => v * (1 - s * (1 - part))));

/** A gray has no hue and black no saturation: those stay where they were. */
export function toHsv(hex, last = { h: 0, s: 0, v: 0 }) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const [high, low] = [Math.max(r, g, b), Math.min(r, g, b)];
  const spread = high - low;
  if (!high) return { ...last, v: 0 };
  if (!spread) return { ...last, s: 0, v: high };
  let h = (r - g) / spread + 4;
  if (high === r) h = ((g - b) / spread + 6) % 6;
  else if (high === g) h = (b - r) / spread + 2;
  return { h: h * 60, s: spread / high, v: high };
}

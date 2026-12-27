import { notations } from './color.js';
import { explain, ratio } from './explain.js';
import { inkText, kebab, sheet, toCard, toSwatches } from './print.js';

const capital = (word) => word[0].toUpperCase() + word.slice(1);

/** The two grounds and every job of a theme, as [name, hex]. */
const variables = (answer, theme) => [
  ...answer.grounds[theme].slice(0, 2).map((hex, i) => [i ? 'card' : 'page', hex]),
  ...Object.entries(answer.themes[theme]).map(([job, { hex }]) => [kebab(job), hex]),
];

/** CSS variables named after jobs. The first theme is the default; the other follows the system. */
export function toCss(answer, name = 'brand', { format = 'hex' } = {}) {
  const written = format === 'hex' ? (hex) => hex : notations[format];
  if (!written) throw new Error(`format is one of ${Object.keys(notations).join(', ')}.`);
  const list = (theme, indent) =>
    [`${indent}color-scheme: ${theme};`]
      .concat(
        variables(answer, theme).map(([job, hex]) => `${indent}--color-${job}: ${written(hex)};`),
      )
      .join('\n');
  const [first, second] = Object.keys(answer.themes);
  const parts = [
    `/* Colors of ${name}. Made by Terzitone: make them again instead of editing them here. */`,
    `:root {\n${list(first, '  ')}\n}`,
  ];
  if (second) {
    parts.push(
      `@media (prefers-color-scheme: ${second}) {\n  :root {\n${list(second, '    ')}\n  }\n}`,
      ...[first, second].map((theme) => `[data-theme='${theme}'] {\n${list(theme, '  ')}\n}`),
    );
  }
  return `${parts.join('\n\n')}\n`;
}

/** Tailwind 4: `bg-button text-button-text`, `text-link`. Import it after colors.css. */
export function toTailwind(answer) {
  const [theme] = Object.keys(answer.themes);
  const lines = variables(answer, theme).map(([job]) => `  --color-${job}: var(--color-${job});`);
  return `@theme reference inline {\n${lines.join('\n')}\n}\n`;
}

/** Design Tokens Format Module 2025.10. */
export function toTokens(answer, name = 'brand') {
  const token = (hex, description) => ({
    $value: {
      colorSpace: 'srgb',
      components: [1, 3, 5].map((i) => +(parseInt(hex.slice(i, i + 2), 16) / 255).toFixed(4)),
      hex,
    },
    ...(description ? { $description: description } : {}),
  });
  const why = new Map(explain(answer).tones.map((tone) => [tone.hex, tone.why]));
  const groups = Object.entries(answer.themes).map(([theme, jobs]) => [
    theme,
    Object.fromEntries([
      ...answer.grounds[theme].slice(0, 2).map((hex, i) => [i ? 'card' : 'page', token(hex)]),
      ...Object.entries(jobs).map(([job, { hex, contrast }]) => [
        kebab(job),
        token(hex, [`Contrast ${ratio(contrast)}.`, why.get(hex)].filter(Boolean).join(' ')),
      ]),
    ]),
  ]);
  const tokens = {
    $description: `Colors of ${name}`,
    color: { $type: 'color', ...Object.fromEntries(groups) },
  };
  return `${JSON.stringify(tokens, null, 2)}\n`;
}

/** The color part of a DESIGN.md, the file AI tools read. */
export function toDesignMd(answer, name = 'brand', { print } = {}) {
  const { tones, notes } = explain(answer);
  const themes = Object.entries(answer.themes);
  const colors = themes.flatMap(([theme]) => [
    `  ${theme}:`,
    ...variables(answer, theme).map(([job, hex]) => `    ${job}: "${hex}"`),
  ]);
  const pairs = [
    ['button', 'button', 'button-text'],
    ['button-active', 'button-active', 'button-active-text'],
    ['link', 'page', 'link'],
    ['note', 'page', 'muted-text'],
    ['body', 'page', 'text'],
  ];
  const parts = themes.flatMap(([theme]) =>
    pairs.flatMap(([part, ground, ink]) => [
      `  ${part}-${theme}:`,
      `    backgroundColor: "{colors.${theme}.${ground}}"`,
      `    textColor: "{colors.${theme}.${ink}}"`,
    ]),
  );
  const rows = Object.keys(themes[0][1]).map((job) => {
    const cells = themes.map(([, jobs]) => {
      const { hex, contrast } = jobs[job];
      return `${hex} (${ratio(contrast)})`;
    });
    return `| ${kebab(job)} | ${cells.join(' | ')} |`;
  });
  const brandTones = new Set(answer.added.filter((t) => t.kind === 'brand').map((t) => t.hex));
  const reasons = [...tones.filter((tone) => brandTones.has(tone.hex)), ...notes];
  const inks = sheet(answer, { print }).map(
    ({ hex, cmyk, spot, why }) =>
      `| ${hex} | ${inkText(cmyk)}${spot ? ` or ${spot.replaceAll('|', '/')}` : ''} | ${why} |`,
  );
  return `---
version: alpha
name: ${name}
colors:
  primary: "${answer.signature}"
${colors.join('\n')}
components:
${parts.join('\n')}
---
# ${name}

## Colors

Use the job, not the color: a link gets \`link\`, not a hex value. In CSS every job is a variable, \`--color-link\`.

| Job | ${themes.map(([theme]) => `${capital(theme)} (contrast)`).join(' | ')} |
|---|${'---|'.repeat(themes.length)}
${rows.join('\n')}

- Do not invent a color, a tint or a see-through version. Everything the interface needs is in the table.
- ${answer.signature} is the color of the brand. It never changes.
- \`button-text\` belongs on \`button\`, \`button-active-text\` on \`button-active\`.
- A message color always has its word next to it: "Error:", "Done:".
${reasons.map(({ why }) => `- ${why}`).join('\n')}

## Print

For coated paper (FOGRA39). Take the numbers from here, do not convert a color yourself.

| Color | CMYK | On paper |
|---|---|---|
${inks.join('\n')}

- Small text prints in black alone: 0 0 0 100.
`;
}

/**
 * Every file, by name. All are text but the swatches, which are bytes.
 * options.format: hex, rgb, hsl or oklch in colors.css. options.print: ink the brand decided itself.
 * options.language: of the card for people, en or tr.
 */
export const files = (answer, name, options) => ({
  'colors.css': toCss(answer, name, options),
  'tailwind.css': toTailwind(answer),
  'tokens.json': toTokens(answer, name),
  'DESIGN.md': toDesignMd(answer, name, options),
  'card.html': toCard(answer, name, options),
  'swatches.ase': toSwatches(answer, name, options),
});

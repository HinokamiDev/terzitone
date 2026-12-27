# Terzitone

**Paste your brand color. It stays as it is, and one tone is added where it cannot be read.** You get CSS variables, a Tailwind theme, design tokens and a `DESIGN.md` for your AI tool, for light and dark pages, and the ink for print.

**[Try your color](https://terzitone.designedbyburak.com)** | [Türkçe](README.tr.md)

If you like the idea, a star helps other people find it.

![Four colors are typed into the site. The page takes on each color, and links, icons and buttons that were hard to read are put right](.github/demo.gif)

## Try it

```sh
npx terzitone "#ffd400"
```

```
#FFD400 stays as it is.
#8C7408 is new. #FFD400 reaches only 1.43 on the light page, text needs 4.5. This is the closest tone that does.
#767676 #7D7D7D for small print.
#C51D53 #046A47 #9A5802 #0067CF #E34041 #68A46F #F27700 #0C7CF4 for errors, success, warnings and info.
#FFD400 CMYK 0 15 96 0. Prints very close on coated paper.
#8C7408 CMYK 0 20 100 57. Prints very close on coated paper.
Wrote colors/: colors.css, tailwind.css, tokens.json, DESIGN.md, card.html, swatches.ase
```

Use the place, not the color:

```css
@import './colors/colors.css';

a {
  color: var(--color-link);
}
button {
  background: var(--color-button);
  color: var(--color-button-text);
}
```

With Tailwind 4, import `tailwind.css` after it and write `bg-button text-button-text`. `--format oklch` writes `colors.css` in OKLCH; `rgb` and `hsl` work too.

## On paper

Print cannot reach every color a screen shows. A bright blue like `#2B3BFF` comes out clearly duller, a dark red hardly changes. Terzitone tells you before the printer does:

- **CMYK for coated paper**, worked out with the free FOGRA39 profile and not with a formula. It looks for few inks in whole percents, at most 240 together, and keeps the hue where the strength is out of reach.
- **How far the paper moves the color**, and when to ask for a printed proof or a spot color.
- **`card.html`** to hand to a printer, with every color on screen and on paper, in HEX, RGB, HSL, OKLCH and CMYK.
- **`swatches.ase`** for Illustrator, InDesign and Photoshop: screen colors in RGB, print colors in CMYK. In Illustrator it opens from Window > Swatch Libraries > Other Library.

You already have numbers from your printer? Put them into `brand.json` and they are kept:

```json
"print": { "brand": { "cmyk": [0, 78, 78, 0], "spot": "the name of your spot color" } }
```

It is a calculation, not a printed proof. Uncoated paper takes colors differently and is not covered. Terzitone does not guess spot color numbers: those belong to their owners, and to a real swatch book.

## What is different

- **Your color never changes.** Some tools that make a scale move the color you gave them a little. Here it comes out exactly as it went in.
- **Few new colors.** For 2,792 brand colors from [Simple Icons](https://simpleicons.org), on a white and on a nearly black page, one new brand tone was enough for 95%. The others needed two. Every place met its contrast limit.
- **The new tone is the closest one that reads.** Not a darker step from a list: it searches the colors around yours and measures the difference the way the eye sees it (CIEDE2000).
- **It says why.** Each new brand tone comes with the number that made it necessary.
- **Things that must differ do.** A pressed button does not look like a button, and error, success, warning and info stay apart for color-blind people too.

## Find what breaks the brand

```sh
npx terzitone check https://example.com
```

It opens the page in the Chrome on your computer, light and dark, wide and narrow, and lists every text, icon and button that is too weak, with the tone to use instead. With a `brand.json` it also lists colors that are not yours. The exit code is 1 when something is wrong, so it fits into a build. It also takes HTML files and source folders.

It does not measure text on pictures and gradients. It counts them and tells you to look yourself.

## A brand with more to say

```json
{
  "name": "Studio",
  "color": "#ff5a3c",
  "colors": { "ink": "#1a1716", "paper": "#f3ece4" },
  "grounds": { "light": ["#f3ece4", "#faf8f4"], "dark": ["#070506", "#1a1716"] },
  "jobs": { "light": { "button": "ink" } }
}
```

```sh
npx terzitone build brand.json
```

| Key       | Meaning                                                                       |
| --------- | ----------------------------------------------------------------------------- |
| `color`   | The color people know you by                                                  |
| `colors`  | Your other colors, by name. They are used before anything new is made         |
| `grounds` | The pages, then the cards on them                                             |
| `jobs`    | Places you decide yourself. If one is too weak, it is kept and you are told   |
| `print`   | CMYK numbers and spot colors you already have, by color. `brand` is `color`   |
| `status`  | Your own `error`, `success`, `warning`, `info`, or `false` for none           |
| `rules`   | `"solidButtons": true` when a button has to stand out from the page by itself |
| `ignore`  | For `check`: parts of the page that are not yours, as CSS selectors           |

A `brand.json` written by [Terzicon](https://github.com/HinokamiDev/terzicon), which cuts icons to fit the same brand, works as it is.

## In code

```js
import { files, solve } from 'terzitone';

const answer = solve({
  color: '#ffd400',
  grounds: { light: ['#ffffff'], dark: ['#121212'] },
});
answer.themes.light.link; // { hex: '#8c7408', contrast: 4.54, least: 4.5, source: 'added' }
files(answer)['colors.css'];
```

No dependencies, with types. `solve` also runs in the browser.

## When something else is better

- You want a scale from 50 to 950: [Tailwind's colors](https://tailwindcss.com/docs/colors) and [Radix Colors](https://www.radix-ui.com/colors) are made for that.
- You are looking for a brand color: Terzitone starts when you have one.
- You need AAA everywhere: it aims at WCAG 2.2, level AA. Text gets 4.5, icons and edges 3.

One weakness to know: a yellowish orange turns brownish when it has to get dark enough to read. That is still its closest readable tone. If you have a better one, put it into `colors` and it will be used.

## Work on it

```sh
npm install && npm test
npm run site
```

The engine is in [`packages/terzitone`](packages/terzitone), the site in [`site`](site). [CONTRIBUTING.md](CONTRIBUTING.md) says what the checks do. It needs Node 22 or later, and Chrome, Edge or Chromium for `check` and the site's checks.

## License

[MIT](LICENSE). The colors you make with it are yours. [NOTICE](NOTICE) lists what came from elsewhere.

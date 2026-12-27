# Changelog

## 0.2.0

- Print: every brand color and new tone comes with CMYK for coated paper (FOGRA39), and with how far the paper will move it. The mix is the cleanest one that comes closest, in whole percents.
- `print` in `brand.json` keeps CMYK numbers and spot colors you already decided.
- Two new files: `card.html`, a page to hand to a printer or a colleague, and `swatches.ase` for Illustrator, InDesign and Photoshop.
- `--format rgb`, `hsl` or `oklch` for `colors.css`.
- `DESIGN.md` has a print table, so that an AI tool does not convert colors by itself.
- In code: `sheet`, `onPaper`, `toCard`, `toSwatches` and `notations`. `files` now returns six files; `swatches.ase` is bytes, not text.
- The site has its own color picker. It leaves the examples in sight, and a page is only offered colors that work as a page.
- The site shows every color on screen and on paper side by side, and starts with another color on every visit.

## 0.1.0

The first version.

- `terzitone "#ffd400"` keeps a brand color as it is, adds the closest readable tone where it is needed and writes `colors.css`, `tailwind.css`, `tokens.json` and `DESIGN.md`.
- `terzitone build brand.json` does the same for a brand with several colors, its own pages and its own decisions.
- `terzitone check` finds weak text, icons and buttons on a page, and colors that do not belong to the brand.
- The same engine as a library, without dependencies and with types.

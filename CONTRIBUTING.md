# Contributing

Thank you for helping.

## A color that came out wrong

That is the most useful thing to report. Open a [bug report](../../issues/new?template=bug-report.yml) with the brand color, the page colors and what you expected. If you would have chosen another tone by hand, say which one.

## Set up

You need Node 22 or later, and Chrome, Edge or Chromium for the checks that open a page.

```sh
npm install
npm test
```

| Command                 | What it does                                                                          |
| ----------------------- | ------------------------------------------------------------------------------------- |
| `npm test`              | The engine: colors stay, every place passes, no closer tone was missed                |
| `npm run exam`          | Twenty pages with one mistake each. `check` has to find all, and none on a clean page |
| `npm run site`          | Builds the site and serves it on this computer                                        |
| `npm run check-site`    | Uses the site: typing, dragging, 14 widths, reduced motion, 160 random brands         |
| `npm run check-package` | Packs the package and uses it in an empty folder                                      |
| `npm run lint`          | Code style; `npm run format` puts it right                                            |

## What the engine promises

A change must not break these:

1. The colors of the brand come out exactly as they went in.
2. Every place reaches its limit in WCAG 2.2, level AA.
3. A new tone is only made when no color of the brand can do it, and it is the closest one that can.
4. Things that people must tell apart look different.

Words that people read exist in English and Turkish. If you do not speak Turkish, write the English twice and say so in your pull request.

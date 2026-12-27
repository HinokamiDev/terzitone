// npm shows the README and the license of the package, and there is only one of each: in the root.
import { copyFileSync } from 'node:fs';

for (const file of ['README.md', 'LICENSE', 'NOTICE']) {
  copyFileSync(
    new URL(`../${file}`, import.meta.url),
    new URL(`../packages/terzitone/${file}`, import.meta.url),
  );
}

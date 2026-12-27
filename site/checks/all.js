// All checks of the site at once: npm run check-site
import { checkPages } from '../../packages/terzitone/src/check.js';
import { serve } from '../serve.js';
import colors from './colors.js';
import motion from './motion.js';
import picker from './picker.js';
import use from './use.js';
import widths from './widths.js';

const server = await serve(0);
const origin = `http://127.0.0.1:${server.address().port}`;

/** Terzitone on its own page. Only the upper row may be weak: it shows the color as it was given. */
async function own() {
  const pages = await checkPages([`${origin}/`, `${origin}/tr/`]);
  return pages.map(({ url, problems, checked }) => {
    const real = problems.filter(
      ({ where }) => !where.every((place) => place.startsWith('div.sample')),
    );
    return {
      name: `${url}: ${checked} pairs`,
      isOk: !real.length,
      more: JSON.stringify(real.slice(0, 2)),
    };
  });
}

const checks = { use, picker, motion, widths, own, colors };
const wanted = process.argv.slice(2);
let failed = 0;
for (const [name, check] of Object.entries(checks)) {
  if (wanted.length && !wanted.includes(name)) continue;
  const results = await check(origin);
  const faults = results.filter(({ isOk }) => !isOk);
  console.log(
    `${faults.length ? 'FAIL' : 'ok  '} ${name}: ${results.length - faults.length} of ${results.length}`,
  );
  for (const fault of faults) console.log(`     ${fault.name} ${fault.more}`);
  failed += faults.length;
}
server.close();
process.exitCode = failed ? 1 : 0;

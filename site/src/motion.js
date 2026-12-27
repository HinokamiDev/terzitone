// Movement after Apple's rules: it says something, it is short, it starts where the hand is, and
// nobody waits for it. A new color simply starts over the old movement.
const calm = matchMedia('(prefers-reduced-motion: reduce)');
export const isCalm = () => calm.matches;

/**
 * A spring as CSS easing, from the two numbers of Apple's "Animate with springs" (WWDC 2023).
 * @param {number} duration how long it feels, in ms
 * @param {number} bounce 0 stops softly, 0.3 clearly bounces
 */
export function spring(duration, bounce = 0) {
  const speed = (2 * Math.PI) / duration;
  const damping = 1 - bounce;
  const left = (t) => {
    if (damping >= 1) return Math.exp(-speed * t) * (1 + speed * t);
    const turn = speed * Math.sqrt(1 - damping ** 2);
    return (
      Math.exp(-damping * speed * t) *
      (Math.cos(turn * t) + ((damping * speed) / turn) * Math.sin(turn * t))
    );
  };
  let end = duration;
  while (Math.exp(-damping * speed * end) * (1 + speed * end) > 0.002) end += duration / 20;
  const points = Array.from({ length: 33 }, (_, i) => +(1 - left((end * i) / 32)).toFixed(4));
  points[32] = 1;
  const easing = `linear(${points.join(',')})`;
  return {
    duration: Math.round(end),
    easing: CSS.supports('transition-timing-function', easing)
      ? easing
      : 'cubic-bezier(.2,.8,.2,1)',
  };
}
const SOFT = spring(420);
const LIVELY = spring(380, 0.25);

/** Paint that spreads over a panel from a point. The panel keeps its old color underneath. */
export function pour(panel, hex, from, delay = 0) {
  const settle = () => {
    panel.style.backgroundColor = hex;
    let layer = panel.lastPour;
    while (layer) {
      const under = layer.previousElementSibling;
      if (!layer.classList.contains('pour')) break;
      layer.remove();
      layer = under;
    }
    panel.lastPour = null;
  };
  if (isCalm() || !from) return settle();
  const box = panel.getBoundingClientRect();
  const [x, y] = [from.x - box.left, from.y - box.top];
  const reach = Math.hypot(Math.max(x, box.width - x), Math.max(y, box.height - y));
  const layer = document.createElement('i');
  layer.className = 'pour';
  layer.style.backgroundColor = hex;
  panel.lastPour ? panel.lastPour.after(layer) : panel.prepend(layer);
  panel.lastPour = layer;
  layer
    .animate(
      { clipPath: [`circle(0 at ${x}px ${y}px)`, `circle(${reach + 2}px at ${x}px ${y}px)`] },
      { duration: 520, delay, easing: 'cubic-bezier(.3,.1,.2,1)', fill: 'both' },
    )
    .finished.then(
      () => {
        if (panel.lastPour === layer) settle();
      },
      () => {},
    );
}

const isSeen = (box) => box.bottom > 0 && box.top < innerHeight;

/** The examples come out from under the line in the colors of the upper row, and are put right. */
export function drop(raw, fixed) {
  if (isCalm()) return;
  for (const [i, to] of [...fixed.children].entries()) {
    const [frame, was] = [to, raw.children[i]].map((cell) => cell.querySelector('.sample'));
    const [a, b] = [was.firstElementChild.style, frame.firstElementChild];
    const [start, end] = [frame.getBoundingClientRect(), b.getBoundingClientRect()];
    if (!isSeen(end)) continue;
    const delay = 90 + i * 55;
    b.animate(
      { transform: [`translateY(${start.top - end.bottom}px)`, 'none'] },
      { ...spring(520), delay, fill: 'backwards' },
    );
    const look = ({ color, backgroundColor }) => ({
      color,
      backgroundColor: backgroundColor || 'transparent',
    });
    b.animate([look(a), { ...look(a), offset: 0.55 }, look(b.style)], {
      duration: 640,
      delay,
      fill: 'backwards',
    });
    count(to.querySelector('.count'), delay + 220);
    to.querySelector('b').animate(
      { opacity: [0, 1], transform: ['translateY(6px)', 'none'] },
      { ...SOFT, delay: delay + 340, fill: 'backwards' },
    );
  }
}

/** The contrast climbs from the old number to the new one. */
function count(place, delay) {
  const [from, to] = [Number(place.dataset.from), Number(place.dataset.to)];
  const last = place.textContent;
  if (from === to) return;
  const mark = last.includes(',') ? ',' : '.';
  const start = performance.now() + delay;
  const write = (value) => (place.textContent = value.toFixed(2).replace('.', mark));
  write(from);
  const step = (now) => {
    if (!place.isConnected) return;
    const t = Math.min(1, Math.max(0, (now - start) / 380));
    if (t === 1) return void (place.textContent = last);
    write(from + (to - from) * (1 - (1 - t) ** 3));
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

/** New examples start in the colors that stood there before. */
export function recolor(list, change) {
  const looks = () =>
    [...list.querySelectorAll('.sample > *')].map((sample) => {
      const { color, backgroundColor } = getComputedStyle(sample);
      return { color, backgroundColor };
    });
  const before = isCalm() ? [] : looks();
  change();
  if (isCalm()) return;
  const after = looks();
  list.querySelectorAll('.sample > *').forEach((sample, i) => {
    if (before[i])
      sample.animate([before[i], after[i]], { duration: 260, delay: i * 45, fill: 'backwards' });
  });
}

/** Words that replace each other roll up instead of jumping. */
export function say(place, text) {
  if (place.textContent === text) return;
  place.textContent = text;
  if (isCalm() || !text) return;
  place.animate({ opacity: [0, 1], transform: ['translateY(.45em)', 'none'] }, SOFT);
}

export const pop = (place) =>
  isCalm() || place.animate({ transform: ['scale(.7)', 'none'] }, LIVELY);

/** A card comes out of the button that opened it. */
export const grow = (card, x, y) => {
  if (isCalm()) return;
  card.style.transformOrigin = card.classList.contains('sheet') ? '' : `${x}px ${y}px`;
  const from = card.classList.contains('sheet') ? 'translateY(100%)' : 'scale(.6)';
  card.animate({ transform: [from, 'none'] }, spring(340, 0.12));
  card.animate({ opacity: [0, 1] }, { duration: 120 });
};

/** The shake of a wrong password: no, not this. */
export const shake = (place) =>
  isCalm() ||
  place.animate(
    { transform: [0, -9, 8, -6, 4, -2, 0].map((x) => `translateX(${x}px)`) },
    { duration: 380, easing: 'ease-out' },
  );

/** Pressed things give way at once and spring back when let go. */
export function press(selector) {
  addEventListener('pointerdown', ({ target, pointerType }) => {
    const thing = target.closest?.(selector);
    if (!thing || isCalm()) return;
    thing.style.transition = 'transform .09s ease-out';
    // A finger covers what it touches, so touch gets the stronger answer.
    thing.style.transform = `scale(${pointerType === 'mouse' ? 0.97 : 0.93})`;
    const release = () => {
      const { duration, easing } = LIVELY;
      thing.style.transition = `transform ${duration}ms ${easing}`;
      thing.style.transform = '';
      for (const name of ['pointerup', 'pointercancel']) removeEventListener(name, release);
    };
    for (const name of ['pointerup', 'pointercancel']) addEventListener(name, release);
  });
}

/** The line under the chosen tab slides to it. */
export function underline(line, tab) {
  const move = () => {
    line.style.transform = `translateX(${tab.offsetLeft}px) scaleX(${tab.offsetWidth})`;
  };
  const isFirst = !line.style.transform;
  line.style.transition =
    isFirst || isCalm() ? 'none' : `transform ${SOFT.duration}ms ${SOFT.easing}`;
  move();
}

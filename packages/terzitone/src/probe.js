// This function runs inside the page and cannot see anything outside itself.
// It answers two questions: which colors does the page use, and what can be read on what?

/** @param {{ignore?: string, solidButtons?: boolean}} options */
export function probe({ ignore = '', solidButtons = false } = {}) {
  const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const seen = new Map();
  /** Any CSS color as [r, g, b, alpha]. */
  const read = (css) => {
    if (!css || css === 'none' || css === 'transparent' || css.startsWith('url')) return null;
    if (!seen.has(css)) {
      const plain = /^rgba?\((\d+), (\d+), (\d+)(?:, ([\d.]+))?\)$/.exec(css);
      let value = null;
      if (plain) value = [+plain[1], +plain[2], +plain[3], plain[4] === undefined ? 1 : +plain[4]];
      else if (CSS.supports('color', css)) {
        canvas.clearRect(0, 0, 1, 1);
        canvas.fillStyle = '#000';
        canvas.fillStyle = css;
        canvas.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data;
        value = [r, g, b, a / 255];
      }
      seen.set(css, value);
    }
    const value = seen.get(css);
    return value && value[3] > 0 ? value : null;
  };
  const hex = (c) =>
    `#${c
      .slice(0, 3)
      .map((v) => Math.round(v).toString(16).padStart(2, '0'))
      .join('')}`;
  const over = (top, below) => {
    const a = top[3] + below[3] * (1 - top[3]);
    if (!a) return [0, 0, 0, 0];
    const mix = (i) => (top[i] * top[3] + below[i] * below[3] * (1 - top[3])) / a;
    return [mix(0), mix(1), mix(2), a];
  };
  const isIgnored = (el) => !!(ignore && el.closest?.(ignore));
  const parent = (el) => el.parentElement || el.getRootNode()?.host || null;
  const name = (el) => {
    const part = (e) => {
      const classes = [...(e.classList || [])].slice(0, 2).map((c) => `.${c}`);
      return e.id ? `#${e.id}` : `${e.localName}${classes.join('')}`;
    };
    const up = parent(el);
    return up && up !== document.body && !el.id ? `${part(up)} > ${part(el)}` : part(el);
  };

  const found = { pairs: [], colors: [], unknown: 0, unread: [], frames: 0, drawings: new Set() };
  const use = (value, property, where) => {
    const color = read(value);
    if (color) found.colors.push({ hex: hex(color), alpha: +color[3].toFixed(2), property, where });
  };

  /** How see-through an element is, with everything around it. */
  const opacity = (el) => {
    let all = 1;
    for (let e = el; e; e = parent(e)) all *= +getComputedStyle(e).opacity;
    return all;
  };
  const paper = (() => {
    const el = document.createElement('i');
    el.style.cssText = 'background:Canvas;position:absolute';
    document.body.append(el);
    const color = getComputedStyle(el).backgroundColor;
    el.remove();
    return read(color) || [255, 255, 255, 1];
  })();
  /** A drawing or a photo has its own colors; only small icons belong to the interface. */
  const drawing = (el) => {
    let svg = el.localName === 'svg' ? el : el.ownerSVGElement;
    while (svg?.ownerSVGElement) svg = svg.ownerSVGElement;
    const box = svg?.getBoundingClientRect();
    return !!box && Math.max(box.width, box.height) > 64;
  };
  /** With a blend mode the color on the screen is not the color in the style. */
  const isBlended = (el) => {
    for (let e = el; e; e = parent(e))
      if (getComputedStyle(e).mixBlendMode !== 'normal') return true;
    return false;
  };
  /** Pseudo elements that fill their box: buttons often get their color this way. */
  const fillers = (el) => {
    const box = el.getBoundingClientRect();
    return ['::after', '::before'].flatMap((pseudo) => {
      const s = getComputedStyle(el, pseudo);
      if (s.content === 'none' || s.content === 'normal' || s.position !== 'absolute') return [];
      const covers =
        parseFloat(s.width) >= box.width * 0.9 && parseFloat(s.height) >= box.height * 0.9;
      return covers && s.display !== 'none' ? [s] : [];
    });
  };
  window.__colorIds ||= new WeakMap();
  const id = (el) => {
    if (!window.__colorIds.has(el))
      window.__colorIds.set(el, (window.__colorLast = (window.__colorLast || 0) + 1));
    return window.__colorIds.get(el);
  };
  const MEDIA = /^(img|video|canvas|picture|iframe|object|embed)$/;

  /** Some headings are drawn twice: faint letters for readers, the visible ones on a canvas above. */
  const isRedrawn = (el, x, y) => {
    for (let e = el, up = 0; e && up < 4; e = parent(e), up++) {
      for (const child of e.children) {
        if (child.localName !== 'canvas' || opacity(child) < 0.05) continue;
        const box = child.getBoundingClientRect();
        if (x >= box.left && x <= box.right && y >= box.top && y <= box.bottom) return true;
      }
    }
    return false;
  };

  /** The solid color behind a point of an element; null when a picture or a gradient is there. */
  function ground(el, x, y, includeSelf = true) {
    const stack = el.getRootNode().elementsFromPoint?.(x, y) || [];
    let layers;
    const at = stack.indexOf(el);
    if (at >= 0) {
      const covers = stack.slice(0, at).filter((e) => !el.contains(e));
      const hides = (e) => {
        const s = getComputedStyle(e);
        return MEDIA.test(e.localName) || read(s.backgroundColor)?.[3] > 0.9;
      };
      if (covers.some(hides)) return 'covered';
      layers = stack.slice(at);
    } else {
      layers = [];
      for (let e = el; e; e = parent(e)) layers.push(e);
    }
    if (!includeSelf) layers = layers.filter((e) => e !== el);
    let color = [0, 0, 0, 0];
    for (const layer of layers) {
      if (MEDIA.test(layer.localName)) return null;
      const s = getComputedStyle(layer);
      if (layer.ownerSVGElement) continue;
      for (const paint of [...fillers(layer), s]) {
        if (paint.backgroundImage !== 'none') return null;
        const own = read(paint.backgroundColor);
        const faint = opacity(layer) * (paint === s ? 1 : +paint.opacity);
        if (own) color = over(color, [own[0], own[1], own[2], own[3] * faint]);
        if (color[3] > 0.995) return color;
      }
    }
    return over(color, paper);
  }

  const inView = (r) =>
    r.width > 1 &&
    r.height > 1 &&
    r.bottom > 0 &&
    r.top < innerHeight &&
    r.right > 0 &&
    r.left < innerWidth;
  const middle = (r) => [
    Math.min(
      innerWidth - 1,
      Math.max(0, (Math.max(0, r.left) + Math.min(innerWidth, r.right)) / 2),
    ),
    Math.min(
      innerHeight - 1,
      Math.max(0, (Math.max(0, r.top) + Math.min(innerHeight, r.bottom)) / 2),
    ),
  ];
  const pair = (kind, el, value, x, y, extra = {}) => {
    const color = read(value);
    if (!color) return;
    const back = ground(el, x, y);
    if (back === 'covered') return;
    if (!back || (extra.text && isRedrawn(el, x, y))) {
      found.unknown++;
      return;
    }
    const shown = over([color[0], color[1], color[2], color[3] * opacity(el)], back);
    found.pairs.push({
      kind,
      color: hex(shown),
      asked: hex(color),
      ground: hex(back),
      least: extra.least || 3,
      id: id(el),
      where: name(el),
      text: extra.text,
    });
  };
  const isOff = (el) => !!el.closest(':disabled, [aria-disabled="true"], [inert]');
  const label = (el) => (el.innerText || '').trim();

  function look(el) {
    const s = getComputedStyle(el);
    if (s.visibility !== 'visible' || s.display === 'none' || opacity(el) < 0.05) return;
    const box = el.getBoundingClientRect();
    if (!inView(box)) return;
    const where = name(el);
    if (isBlended(el)) {
      found.unknown++;
      return;
    }
    if (drawing(el)) {
      found.drawings.add(id(el));
      return;
    }

    // Backgrounds and borders that are painted.
    use(s.backgroundColor, 'background', where);
    for (const side of ['Top', 'Right', 'Bottom', 'Left']) {
      if (parseFloat(s[`border${side}Width`]) && s[`border${side}Style`] !== 'none') {
        use(s[`border${side}Color`], 'border', where);
      }
    }

    // Text of its own.
    for (const node of el.childNodes) {
      if (node.nodeType !== 3 || !node.data.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(node);
      const line = [...range.getClientRects()].find(inView);
      if (!line) continue;
      let color = el.ownerSVGElement ? s.fill : s.webkitTextFillColor || s.color;
      // Outlined letters are read by their outline.
      if (parseFloat(s.webkitTextStrokeWidth) >= 1 && read(s.webkitTextStrokeColor)) {
        use(color, 'text', where);
        color = s.webkitTextStrokeColor;
      }
      use(color, 'text', where);
      if (el.closest('[aria-hidden="true"]') || isOff(el)) continue;
      const size = parseFloat(s.fontSize);
      const large = size >= 24 || (size >= 18.66 && +s.fontWeight >= 700);
      const [x, y] = middle(line);
      pair('text', el, color, x, y, {
        least: large ? 3 : 4.5,
        text: node.data.trim().slice(0, 40),
      });
      break;
    }

    // An icon that is alone in a button or a link has to be seen by itself.
    if (el.localName === 'svg') {
      const control = el.closest('a, button, [role="button"], label');
      const small = box.width <= 64 && box.height <= 64;
      const shapes = [
        ...el.querySelectorAll('path, circle, rect, line, polyline, polygon, ellipse, use'),
      ].filter((shape) => !shape.closest('defs, mask, clipPath, symbol'));
      for (const shape of shapes) {
        const p = getComputedStyle(shape);
        if (shape.localName !== 'line') use(p.fill, 'fill', name(shape));
        use(p.stroke, 'stroke', name(shape));
      }
      if (control && small && !isOff(control) && !label(control)) {
        const paints = shapes.flatMap((shape) => {
          const p = getComputedStyle(shape);
          return [p.stroke, p.fill].filter(read);
        });
        const counts = new Map();
        for (const paint of paints) counts.set(paint, (counts.get(paint) || 0) + 1);
        const [main] = [...counts].sort((a, b) => b[1] - a[1])[0] || [];
        const [x, y] = middle(box);
        if (main) pair('icon', el, main, x, y);
      }
    }

    // The edge of a field; a filled field may be seen by its fill.
    const types = /^(text|email|tel|url|search|password|number|date|)$/;
    const isField =
      el.localName === 'textarea' ||
      el.localName === 'select' ||
      (el.localName === 'input' && types.test(el.getAttribute('type') || ''));
    const isButton =
      solidButtons &&
      el.matches('button, [role="button"], input[type="submit"]') &&
      !el.querySelector('img, picture, video, canvas');
    if ((isField || (isButton && read(s.backgroundColor))) && !isOff(el)) {
      const line = parseFloat(s.borderBottomWidth) ? s.borderBottomColor : null;
      const [x, y] = middle(box);
      const edge = line && read(line) ? line : s.backgroundColor;
      if (read(edge)) {
        const back = ground(el, x, y, false);
        const fill = read(s.backgroundColor);
        if (back && back !== 'covered') {
          found.pairs.push({
            kind: isField ? 'border' : 'button',
            color: hex(over(read(edge), back)),
            asked: hex(read(edge)),
            fill: fill ? hex(over(fill, back)) : null,
            ground: hex(back),
            least: 3,
            id: id(el),
            where,
          });
        }
      }
      if (isField && el.placeholder && !el.value) {
        const hint = getComputedStyle(el, '::placeholder').color;
        use(hint, 'text', `${where}::placeholder`);
        pair('text', el, hint, x, y, { least: 4.5, text: el.placeholder.slice(0, 40) });
      }
    }
  }

  const walk = (root) => {
    for (const el of root.querySelectorAll('*')) {
      if (isIgnored(el)) continue;
      if (el.shadowRoot) walk(el.shadowRoot);
      if (el.localName === 'iframe') found.frames++;
      if (/^(script|style|link|meta|head|title|noscript|template|br|option)$/.test(el.localName))
        continue;
      if (el.ownerSVGElement && el.localName !== 'text' && el.localName !== 'tspan') continue;
      look(el);
    }
  };
  walk(document);
  return { ...found, drawings: [...found.drawings] };
}

/** Colors written in the style sheets, also those of states nobody sees now, such as hover. */
export function probeRules({ ignore = '' } = {}) {
  const COLOR = /#[0-9a-f]{3,8}\b|\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^()]*\)/gi;
  const canvas = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
  const toHex = (css) => {
    // Words such as "initial" name no color: the canvas would keep the last one. System colors
    // such as "ButtonText" belong to the person's own high contrast theme, not to the brand.
    const isWord =
      /^(initial|inherit|unset|revert|revert-layer|transparent|accentcolor(text)?|activetext|button(border|face|text)|canvas(text)?|field(text)?|graytext|highlight(text)?|linktext|mark(text)?|selecteditem(text)?|visitedtext)$/i;
    if (isWord.test(css) || /var\(|currentcolor/i.test(css) || !CSS.supports('color', css))
      return null;
    canvas.clearRect(0, 0, 1, 1);
    canvas.fillStyle = css;
    canvas.fillRect(0, 0, 1, 1);
    let [r, g, b, a] = canvas.getImageData(0, 0, 1, 1).data;
    if (!a) return null;
    const plain = /^rgba?\(\s*(\d+),?\s+(\d+),?\s+(\d+)/.exec(css);
    if (plain) [r, g, b] = plain.slice(1).map(Number); // a faint color loses precision in the canvas
    return {
      hex: `#${[r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('')}`,
      alpha: +(a / 255).toFixed(2),
    };
  };
  const colors = [];
  const unread = [];
  const isPicture = (el) => {
    let svg = el.localName === 'svg' ? el : el.ownerSVGElement;
    while (svg?.ownerSVGElement) svg = svg.ownerSVGElement;
    const box = svg?.getBoundingClientRect();
    return !!box && (Math.max(box.width, box.height) > 64 || !box.width);
  };
  const isBlended = (el) => {
    for (let e = el; e; e = e.parentElement)
      if (getComputedStyle(e).mixBlendMode !== 'normal') return true;
    return false;
  };
  const outside = (selector) => {
    try {
      const base = selector.replace(/::?[a-z-]+(\([^)]*\))?/gi, '') || '*';
      const hits = [...document.querySelectorAll(base)];
      return (
        !hits.length ||
        hits.some((el) => !(ignore && el.closest(ignore)) && !isPicture(el) && !isBlended(el))
      );
    } catch {
      return true;
    }
  };
  const readStyle = (style, where) => {
    for (const property of style) {
      const isColor = /color|^fill$|^stroke$|^--|shadow|image|^background|^border|outline/.test(
        property,
      );
      if (!isColor) continue;
      const value = style.getPropertyValue(property).trim();
      if (/url\(/.test(value)) continue;
      const own =
        property.startsWith('--') || /color$|^fill$|^stroke$/.test(property) ? [value] : [];
      const names = CSS.supports('color', value) ? own : value.match(COLOR) || [];
      for (const css of names) {
        const color = toHex(css);
        if (color) colors.push({ ...color, property, where });
      }
    }
  };
  const readRules = (rules, where = '') => {
    for (const rule of rules) {
      if (rule.style && (!rule.selectorText || outside(rule.selectorText))) {
        readStyle(rule.style, rule.selectorText || where || rule.name || '@rule');
      }
      if (rule.cssRules) readRules(rule.cssRules, rule.name ? `@keyframes ${rule.name}` : where);
    }
  };
  for (const sheet of [...document.styleSheets, ...(document.adoptedStyleSheets || [])]) {
    try {
      readRules(sheet.cssRules);
    } catch {
      unread.push(sheet.href);
    }
  }
  return { colors, unread };
}

// The mark: a swatch cut in two with pinking shears. Above your color, below the tone made for it.
const [SIZE, TEETH, DEPTH, GAP, TOP] = [32, 3, 5, 3.6, 12.2];
const cut = (y) =>
  Array.from({ length: TEETH * 2 + 1 }, (_, i) => {
    const x = +((SIZE * i) / (TEETH * 2)).toFixed(2);
    return `${x} ${+(i % 2 ? y : y + DEPTH).toFixed(2)}`;
  }).join('L');

/** @param {number} round corner radius of 32. 0 for home screens, which cut the corners themselves. */
export const mark = (color, tone, round = 6) => {
  const turn = round ? `a${round} ${round} 0 0 0` : 'l';
  const upper = `M${cut(TOP)}V${round}${turn}${-round} ${-round}H${round}${turn}${-round} ${round}Z`;
  const back = round ? `a${round} ${round} 0 0 1` : 'l';
  const lower = `M${cut(TOP + GAP)}V${SIZE - round}${back}${-round} ${round}H${round}${back}${-round} ${-round}Z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}"><path fill="${color}" d="${upper}"/><path fill="${tone}" d="${lower}"/></svg>`;
};

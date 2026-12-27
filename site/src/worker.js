// The engine takes about a tenth of a second. Here it does not hold up typing.
import { solve } from './engine/solve.js';
import { sheet } from './engine/print.js';
import { question } from './view.js';

onmessage = ({ data }) => {
  try {
    const answer = solve(question(data));
    postMessage({ id: data.id, answer, inks: sheet(answer, { language: data.language }) });
  } catch (error) {
    postMessage({ id: data.id, error: String(error) });
  }
};

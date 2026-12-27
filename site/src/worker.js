// The engine takes about a tenth of a second. Here it does not hold up typing.
import { solve } from './engine/solve.js';
import { question } from './view.js';

onmessage = ({ data }) => {
  try {
    postMessage({ id: data.id, answer: solve(question(data)) });
  } catch (error) {
    postMessage({ id: data.id, error: String(error) });
  }
};

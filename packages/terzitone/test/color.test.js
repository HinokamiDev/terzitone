import test from 'node:test';
import assert from 'node:assert/strict';
import { contrast, distance, fromOklch, labDistance, normalize, toOklch } from '../src/color.js';

test('contrast is the WCAG ratio', () => {
  assert.equal(contrast('#000000', '#ffffff').toFixed(2), '21.00');
  assert.equal(contrast('#767676', '#ffffff').toFixed(2), '4.54');
});

test('color difference matches the published CIEDE2000 examples (Sharma 2005)', () => {
  const examples = [
    [[50, 2.6772, -79.7751], [50, 0, -82.7485], 2.0425],
    [[50, -1.3802, -84.2814], [50, 0, -82.7485], 1.0],
    [[50, 2.5, 0], [73, 25, -18], 27.1492],
    [[50, 2.5, 0], [50, 3.2592, 0.335], 1.0],
    [[2.0776, 0.0795, -1.135], [0.9033, -0.0636, -0.5514], 0.9082],
    [[60.2574, -34.0099, 36.2677], [60.4626, -34.1751, 39.4387], 1.2644],
  ];
  for (const [a, b, expected] of examples) {
    assert.ok(Math.abs(labDistance(a, b) - expected) < 0.0001, `${labDistance(a, b)} ${expected}`);
  }
});

test('a color survives the way to OKLCH and back', () => {
  for (const hex of ['#ff5a3c', '#1ed760', '#b11f24', '#0056b8', '#808080', '#000000', '#ffffff']) {
    assert.equal(fromOklch(toOklch(hex)), hex);
    assert.ok(distance(hex, hex) < 1e-9);
  }
});

test('short and bare hex values are read, nonsense is refused', () => {
  assert.equal(normalize('FFF'), '#ffffff');
  assert.throws(() => normalize('orange'));
});

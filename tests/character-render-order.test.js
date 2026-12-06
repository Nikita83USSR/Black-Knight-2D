const assert = require('node:assert/strict');
const depth = require('../character-render-order.js');

const top = depth.fromProjectedY(0.85, 10);
const middle = depth.fromProjectedY(0, 10);
const bottom = depth.fromProjectedY(-0.85, 10);
assert.ok(top < middle, 'a character higher on screen must render first');
assert.ok(middle < bottom, 'a character lower on screen must render over a higher one');

assert.equal(depth.fromProjectedY(1, 10), 10.05);
assert.equal(depth.fromProjectedY(-1, 10), 10.9);
assert.ok(depth.fromProjectedY(5, 10) < depth.fromProjectedY(-5, 10),
    'projected positions outside the viewport must clamp without reversing depth');
assert.ok(Number.isFinite(depth.fromProjectedY(Number.NaN, 10)),
    'invalid projections must fall back to a stable center depth');
assert.ok(depth.fromProjectedY(0, 10, 1) > depth.fromProjectedY(0, 10, 0),
    'characters at the same screen height must retain a deterministic tie order');

console.log('PASS: screen-space character depth sorting; lower characters render in front.');

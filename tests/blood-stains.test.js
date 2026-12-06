const assert = require('node:assert/strict');
const bloodStains = require('../blood-stains.js');

assert.equal(bloodStains.OUTLINE_SEGMENTS, 24);
const first = bloodStains.createBlob(0, 0, 5, () => 0.5);
const second = bloodStains.createBlob(11, 0, 5, () => 0.5);
const third = bloodStains.createBlob(22, 0, 5, () => 0.5);
const distant = bloodStains.createBlob(100, 0, 5, () => 0.5);

assert.equal(first.points.length, 24);
assert.ok(first.points.every(point =>
    Number.isFinite(point.x) && Number.isFinite(point.z)
));
assert.ok(Number.isFinite(first.reflectionAngle),
    'each puddle blob needs a stable orientation for its reflected highlight');
assert.equal(bloodStains.blobsOverlap(first, second), true);
assert.equal(bloodStains.blobsOverlap(first, distant), false);

const secondStain = { blobs: [second] };
const thirdStain = { blobs: [third] };
const distantStain = { blobs: [distant] };
const merged = bloodStains.collectMerge(
    [secondStain, thirdStain, distantStain],
    first
);

assert.deepEqual(merged.entries, [secondStain, thirdStain],
    'touching puddles must merge transitively into one connected stain');
assert.deepEqual(merged.blobs, [first, second, third]);
assert.equal(merged.entries.includes(distantStain), false);

assert.throws(
    () => bloodStains.createBlob(0, 0, 0),
    /radius must be positive/
);
assert.throws(
    () => bloodStains.createBlob(0, 0, 5, 1),
    /random source must be a function/
);

const farSecond = bloodStains.createBlob(29, 0, 5, () => 0.5);
const bridge = bloodStains.createBlob(20, 0, 10, () => 0.5);
const isolated = bloodStains.createBlob(140, 0, 5, () => 0.5);
const batched = bloodStains.collectMergeBatch(
    [secondStain, { blobs: [farSecond] }],
    [bridge, isolated]
);
assert.equal(batched.length, 2,
    'batch merging must keep disconnected groups separate');
assert.deepEqual(batched[0].entries, [secondStain, { blobs: [farSecond] }],
    'one new blob must be able to bridge multiple existing stains');
assert.deepEqual(batched[0].blobs, [bridge, second, farSecond],
    'bridged stains must be combined into one final texture input');
assert.deepEqual(batched[1].entries, []);
assert.deepEqual(batched[1].blobs, [isolated]);

const connectedBatch = bloodStains.collectMergeBatch(
    [],
    [first, second, third]
);
assert.equal(connectedBatch.length, 1,
    'connected new drops must produce one batch surface');
assert.deepEqual(connectedBatch[0].blobs, [third, second, first]);

console.log('PASS: organic blood blob outlines and transitive puddle merging.');

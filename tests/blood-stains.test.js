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

console.log('PASS: organic blood blob outlines and transitive puddle merging.');

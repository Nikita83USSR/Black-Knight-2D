const assert = require('node:assert/strict');
const { getNorthWallTorchAnchors } = require('../dungeon-decoration.js');

function makeGrid(width, height) {
    return Array.from({ length: height }, () => Array(width).fill(0));
}

// A 12-tile room with a 3-tile doorway through its upper edge.
// Torches must land at the centers of the two remaining wall segments.
const splitGrid = makeGrid(16, 12);
for (let y = 3; y < 9; y++) {
    for (let x = 2; x < 14; x++) splitGrid[y][x] = 1;
}
for (let x = 7; x <= 9; x++) splitGrid[2][x] = 1;
const splitRoom = { id: 4, x: 2, y: 3, w: 12, h: 6, cx: 8, cy: 6 };
const splitAnchors = getNorthWallTorchAnchors(splitGrid, [splitRoom], 40, 64);
assert.equal(splitAnchors.length, 2, 'a doorway should leave two patterned wall torches');
assert.deepEqual(splitAnchors.map(anchor => anchor.tileX), [4, 11]);
assert.ok(splitAnchors.every(anchor => splitGrid[2][anchor.tileX] !== 1),
    'no torch may be placed over an opening or corridor');
assert.ok(splitAnchors.every(anchor => anchor.wallZ === 184),
    'every torch must sit on the actual inner face of the upper wall');
assert.equal(splitAnchors.filter(anchor => anchor.primary).length, 1,
    'each room should have one primary torch light anchor');

// An uninterrupted long wall gets a balanced pair rather than a random point.
const longGrid = makeGrid(16, 12);
for (let y = 2; y < 8; y++) {
    for (let x = 2; x < 14; x++) longGrid[y][x] = 1;
}
const longRoom = { id: 8, x: 2, y: 2, w: 12, h: 6, cx: 8, cy: 5 };
const longAnchors = getNorthWallTorchAnchors(longGrid, [longRoom], 40, 64);
assert.equal(longAnchors.length, 2);
assert.deepEqual(longAnchors.map(anchor => anchor.tileX), [5, 9]);
assert.equal(longAnchors[1].x - longAnchors[0].x, 160,
    'the pair on one long wall must have even spacing');

// A top edge fully connected to walkable space is not a wall and gets no torch.
const openGrid = makeGrid(16, 12);
for (let y = 1; y < 8; y++) {
    for (let x = 2; x < 14; x++) openGrid[y][x] = 1;
}
const openRoom = { id: 9, x: 2, y: 2, w: 12, h: 6, cx: 8, cy: 5 };
assert.deepEqual(getNorthWallTorchAnchors(openGrid, [openRoom], 40, 64), [],
    'a fully open upper edge must never receive a floating torch');

console.log('PASS: torch anchors stay on exposed north room walls and follow repeatable wall patterns.');

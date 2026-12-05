const assert = require('node:assert/strict');
const { isBlockedPosition, moveWithWallSlide } = require('../dungeon-collision.js');

const settings = { tileSize: 40, epsilon: 0.001 };
const fixture = [
    [0, 0, 0, 0, 0, 0],
    [0, 1, 1, 1, 1, 0],
    [0, 1, 1, 1, 1, 0],
    [0, 1, 1, 1, 1, 0],
    [0, 1, 1, 1, 1, 0],
    [0, 1, 1, 1, 1, 0],
    [0, 1, 1, 1, 1, 0],
    [0, 0, 0, 0, 0, 0]
];

// The upper masonry overlaps the room by 18px. The player may stand at the
// floor edge and visually overlap that strip, but cannot leave the grid.
assert.equal(isBlockedPosition(60, 40, 48, 48, fixture, settings), false);
assert.equal(isBlockedPosition(60, 39.9, 48, 48, fixture, settings), true);

// The lower masonry is completely outside the room. The player's full AABB
// must remain on floor, so the lower boundary cannot be entered.
assert.equal(isBlockedPosition(60, 232, 48, 48, fixture, settings), false);
assert.equal(isBlockedPosition(60, 232.1, 48, 48, fixture, settings), true);
assert.equal(isBlockedPosition(60, 233, 48, 48, fixture, settings), true);

// A vertical boundary blocks X while leaving parallel Y movement available.
const verticalWallGrid = Array.from({ length: 8 }, (_, y) =>
    Array.from({ length: 8 }, (_, x) => (y >= 1 && y <= 6 && x >= 1 && x <= 3 ? 1 : 0))
);
const verticalSlide = moveWithWallSlide(
    { x: 112, y: 80, width: 48, height: 48 },
    { dx: 10, dy: 10 },
    verticalWallGrid,
    settings
);
assert.deepEqual(
    { x: verticalSlide.x, y: verticalSlide.y, movedX: verticalSlide.movedX, movedY: verticalSlide.movedY },
    { x: 112, y: 90, movedX: false, movedY: true }
);

// A horizontal boundary blocks Y while leaving parallel X movement available.
const horizontalWallGrid = Array.from({ length: 8 }, (_, y) =>
    Array.from({ length: 8 }, (_, x) => (y >= 1 && y <= 3 && x >= 1 && x <= 6 ? 1 : 0))
);
const horizontalSlide = moveWithWallSlide(
    { x: 80, y: 40, width: 48, height: 48 },
    { dx: 10, dy: -1 },
    horizontalWallGrid,
    settings
);
assert.deepEqual(
    { x: horizontalSlide.x, y: horizontalSlide.y, movedX: horizontalSlide.movedX, movedY: horizontalSlide.movedY },
    { x: 90, y: 40, movedX: true, movedY: false }
);

console.log('PASS: simple grid AABB collision and X/Y wall sliding.');

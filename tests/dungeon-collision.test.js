const assert = require('node:assert/strict');
const {
    isBlockedPosition,
    moveWithWallSlide
} = require('../dungeon-collision.js');

const settings = {
    tileSize: 40,
    upperWallFaceDepth: 64,
    upperWallFootContact: 6,
    epsilon: 0.001
};

const upperWallFixture = [
    [0, 0, 0, 0, 0, 0],
    [0, 1, 1, 1, 1, 0],
    [0, 1, 1, 1, 1, 0],
    [0, 1, 1, 1, 1, 0],
    [0, 1, 1, 1, 1, 0],
    [0, 1, 1, 1, 1, 0],
    [0, 1, 1, 1, 1, 0],
    [0, 0, 0, 0, 0, 0]
];

// The current agreed rule: only the bottom 6px of the player touches
// the upper face; the body may overlap it until the feet reach its far edge.
assert.equal(isBlockedPosition(60, 80, 48, 48, upperWallFixture, settings), false);
assert.equal(isBlockedPosition(60, 62, 48, 48, upperWallFixture, settings), false);
assert.equal(isBlockedPosition(60, 61.9, 48, 48, upperWallFixture, settings), true);

// The lower wall has no extra collision: only the full floor AABB stops exit.
assert.equal(isBlockedPosition(60, 232, 48, 48, upperWallFixture, settings), false);
assert.equal(isBlockedPosition(60, 233, 48, 48, upperWallFixture, settings), true);

// A vertical wall blocks X but leaves the parallel Y movement available.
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

// A horizontal wall blocks Y but leaves the parallel X movement available.
const horizontalWallGrid = Array.from({ length: 8 }, (_, y) =>
    Array.from({ length: 8 }, (_, x) => (y >= 1 && y <= 3 && x >= 1 && x <= 6 ? 1 : 0))
);
const horizontalSlide = moveWithWallSlide(
    { x: 80, y: 112, width: 48, height: 48 },
    { dx: 10, dy: 10 },
    horizontalWallGrid,
    settings
);
assert.deepEqual(
    { x: horizontalSlide.x, y: horizontalSlide.y, movedX: horizontalSlide.movedX, movedY: horizontalSlide.movedY },
    { x: 90, y: 112, movedX: true, movedY: false }
);

console.log('PASS: upper 6px feet contact, unchanged lower-wall boundary and X/Y wall sliding.');

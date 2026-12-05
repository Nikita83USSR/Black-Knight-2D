const assert = require('node:assert/strict');
const { isBlockedPosition, moveWithWallSlide } = require('../dungeon-collision.js');

const settings = {
    tileSize: 40,
    upperWallFaceDepth: 64,
    upperWallFootContact: 6,
    lowerWallFootContact: 6,
    epsilon: 0.001
};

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

// Upper wall: body may overlap the inner face; only the bottom 6px stop it.
assert.equal(isBlockedPosition(60, 80, 48, 48, fixture, settings), false);
assert.equal(isBlockedPosition(60, 62, 48, 48, fixture, settings), false);
assert.equal(isBlockedPosition(60, 61.9, 48, 48, fixture, settings), true);

// Lower wall: feet stop 6px before the outward wall volume.
assert.equal(isBlockedPosition(60, 226, 48, 48, fixture, settings), false);
assert.equal(isBlockedPosition(60, 227, 48, 48, fixture, settings), true);
assert.equal(isBlockedPosition(60, 233, 48, 48, fixture, settings), true);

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

console.log('PASS: upper/lower wall contact strips and X/Y wall sliding.');

const assert = require('node:assert/strict');
const WORLD_SCALE = require('../world-scale.js');
const { isBlockedPosition, moveWithWallSlide } = require('../dungeon-collision.js');

const TILE_SIZE = WORLD_SCALE.TILE_SIZE;
const PLAYER_SIZE = WORLD_SCALE.CHARACTER_WORLD_SIZE;
const settings = { tileSize: TILE_SIZE, epsilon: 0.001 };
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

const insideX = TILE_SIZE * 1.5 - PLAYER_SIZE / 2;
const upperY = TILE_SIZE;
assert.equal(isBlockedPosition(insideX, upperY, PLAYER_SIZE, PLAYER_SIZE, fixture, settings), false);
assert.equal(isBlockedPosition(insideX, upperY - 0.1, PLAYER_SIZE, PLAYER_SIZE, fixture, settings), true);
const upperWallSettings = {
    ...settings,
    allowUpperWallFootContact: true
};
const upperFootLineY = upperY - PLAYER_SIZE;
assert.equal(
    isBlockedPosition(insideX, upperFootLineY, PLAYER_SIZE, PLAYER_SIZE, fixture, upperWallSettings),
    false,
    'the body may overlap above the upper contour when the feet touch its line'
);
assert.equal(
    isBlockedPosition(insideX, upperFootLineY - 0.1, PLAYER_SIZE, PLAYER_SIZE, fixture, upperWallSettings),
    true,
    'the feet cannot cross beyond the upper wall line'
);
const upperApproach = moveWithWallSlide(
    { x: insideX, y: upperY, width: PLAYER_SIZE, height: PLAYER_SIZE },
    { dx: 0, dy: -PLAYER_SIZE },
    fixture,
    upperWallSettings
);
assert.equal(upperApproach.y, upperFootLineY,
    'approaching the upper wall stops exactly when the feet reach its line');
const upperCrossingApproach = moveWithWallSlide(
    { x: insideX, y: upperFootLineY + 2, width: PLAYER_SIZE, height: PLAYER_SIZE },
    { dx: 0, dy: -5 },
    fixture,
    upperWallSettings
);
assert.equal(upperCrossingApproach.y, upperFootLineY,
    'a movement step crossing the wall line is clamped exactly to the foot contact line');
const upperRetreat = moveWithWallSlide(
    { x: insideX, y: upperFootLineY, width: PLAYER_SIZE, height: PLAYER_SIZE },
    { dx: 0, dy: PLAYER_SIZE },
    fixture,
    upperWallSettings
);
assert.equal(upperRetreat.y, upperY,
    'the player can step back away from the upper wall');

const lowerY = TILE_SIZE * 7 - PLAYER_SIZE;
assert.equal(isBlockedPosition(insideX, lowerY, PLAYER_SIZE, PLAYER_SIZE, fixture, settings), false);
assert.equal(isBlockedPosition(insideX, lowerY + 0.1, PLAYER_SIZE, PLAYER_SIZE, fixture, settings), true);

// A vertical boundary blocks X while leaving parallel Y movement available.
const verticalWallGrid = Array.from({ length: 8 }, (_, y) =>
    Array.from({ length: 8 }, (_, x) => (y >= 1 && y <= 6 && x >= 1 && x <= 3 ? 1 : 0))
);
const verticalSlide = moveWithWallSlide(
    { x: TILE_SIZE * 2, y: TILE_SIZE * 2, width: PLAYER_SIZE, height: PLAYER_SIZE },
    { dx: TILE_SIZE + 1, dy: 10 },
    verticalWallGrid,
    settings
);
assert.deepEqual(
    { x: verticalSlide.x, y: verticalSlide.y, movedX: verticalSlide.movedX, movedY: verticalSlide.movedY },
    { x: TILE_SIZE * 2, y: TILE_SIZE * 2 + 10, movedX: false, movedY: true }
);

// A horizontal boundary blocks Y while leaving parallel X movement available.
const horizontalWallGrid = Array.from({ length: 8 }, (_, y) =>
    Array.from({ length: 8 }, (_, x) => (y >= 1 && y <= 3 && x >= 1 && x <= 6 ? 1 : 0))
);
const horizontalSlide = moveWithWallSlide(
    { x: TILE_SIZE * 2, y: TILE_SIZE, width: PLAYER_SIZE, height: PLAYER_SIZE },
    { dx: 10, dy: -1 },
    horizontalWallGrid,
    settings
);
assert.deepEqual(
    { x: horizontalSlide.x, y: horizontalSlide.y, movedX: horizontalSlide.movedX, movedY: horizontalSlide.movedY },
    { x: TILE_SIZE * 2 + 10, y: TILE_SIZE, movedX: true, movedY: false }
);

console.log('PASS: character-scaled grid AABB collision and X/Y wall sliding.');

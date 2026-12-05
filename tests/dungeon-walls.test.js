const assert = require('node:assert/strict');
const WORLD_SCALE = require('../world-scale.js');
const { getRuns } = require('../dungeon-walls.js');

const { TILE_SIZE, WALL_DEPTH, UPPER_WALL_OVERLAP } = WORLD_SCALE;
const grid = [
    [0, 0, 0, 0],
    [0, 1, 1, 0],
    [0, 1, 1, 0],
    [0, 0, 0, 0]
];

function closeTo(actual, expected, message) {
    assert.ok(Math.abs(actual - expected) < 1e-9,
        (message || 'values should match') + ': expected ' + expected + ', got ' + actual);
}

const runs = getRuns(grid, TILE_SIZE, WALL_DEPTH, UPPER_WALL_OVERLAP);
assert.equal(runs.length, 4, 'a 2x2 room has exactly four straight wall runs');
assert.deepEqual(
    runs.map(({ side, startTile, endTile, orientation, length }) =>
        [side, startTile, endTile, orientation, length]),
    [
        ['top', 1, 3, 'horizontal', TILE_SIZE * 2],
        ['right', 1, 3, 'vertical', TILE_SIZE * 2],
        ['bottom', 1, 3, 'horizontal', TILE_SIZE * 2],
        ['left', 1, 3, 'vertical', TILE_SIZE * 2]
    ]
);

const top = runs[0];
assert.equal(top.boundary, TILE_SIZE);
closeTo(top.depth, WALL_DEPTH / 2 + UPPER_WALL_OVERLAP);
assert.equal(top.centerX, TILE_SIZE * 2);
closeTo(top.centerZ, TILE_SIZE + (UPPER_WALL_OVERLAP - WALL_DEPTH / 2) / 2,
    'upper wall retains a proportional inner/outer overlap');

const right = runs[1];
closeTo(right.centerX, TILE_SIZE * 3 + WALL_DEPTH / 2);
assert.equal(right.centerZ, TILE_SIZE * 2);
assert.equal(right.depth, WALL_DEPTH);

const bottom = runs[2];
closeTo(bottom.centerZ, TILE_SIZE * 3 + WALL_DEPTH / 2);
assert.equal(bottom.depth, WALL_DEPTH,
    'lower wall stays outside the walkable floor with no overlap');

const left = runs[3];
closeTo(left.centerX, TILE_SIZE - WALL_DEPTH / 2);
assert.equal(left.depth, WALL_DEPTH);

const brokenRunGrid = [
    [0, 0, 0, 0, 0],
    [0, 1, 0, 1, 0],
    [0, 1, 0, 1, 0],
    [0, 0, 0, 0, 0]
];
const brokenRuns = getRuns(brokenRunGrid, TILE_SIZE, WALL_DEPTH, UPPER_WALL_OVERLAP);
assert.equal(brokenRuns.filter(run => run.side === 'top' && run.line === 1).length, 2,
    'a gap in the grid must remain a gap between wall runs');
assert.ok(brokenRuns.every(run =>
    run.length > 0 && run.depth > 0 &&
    Number.isFinite(run.centerX) && Number.isFinite(run.centerZ)
));

console.log('PASS: character-scaled exposed grid edges form straight wall runs with proportional upper overlap.');

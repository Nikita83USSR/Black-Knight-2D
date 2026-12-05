const assert = require('node:assert/strict');
const WORLD_SCALE = require('../world-scale.js');
const { getRuns } = require('../dungeon-walls.js');

const { TILE_SIZE } = WORLD_SCALE;
const grid = [
    [0, 0, 0, 0],
    [0, 1, 1, 0],
    [0, 1, 1, 0],
    [0, 0, 0, 0]
];

const runs = getRuns(grid, TILE_SIZE);
assert.equal(runs.length, 4, 'a 2x2 room has exactly four straight edge runs');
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
assert.deepEqual(
    runs.map(run => run.boundary),
    [TILE_SIZE, TILE_SIZE * 3, TILE_SIZE * 3, TILE_SIZE]
);
assert.ok(runs.every(run =>
    run.length > 0 &&
    Number.isFinite(run.boundary) &&
    !('depth' in run) &&
    !('centerX' in run) &&
    !('centerZ' in run)
), 'wall runs contain only exposed grid edges, not 3D volume dimensions');

const brokenRunGrid = [
    [0, 0, 0, 0, 0],
    [0, 1, 0, 1, 0],
    [0, 1, 0, 1, 0],
    [0, 0, 0, 0, 0]
];
const brokenRuns = getRuns(brokenRunGrid, TILE_SIZE);
assert.equal(brokenRuns.filter(run => run.side === 'top' && run.line === 1).length, 2,
    'a gap in the grid must remain a gap between flat dividers');

console.log('PASS: exposed grid edges form straight, dimension-only divider runs.');

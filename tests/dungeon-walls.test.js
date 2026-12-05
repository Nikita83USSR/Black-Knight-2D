const assert = require('node:assert/strict');
const { getRuns } = require('../dungeon-walls.js');

const grid = [
    [0, 0, 0, 0],
    [0, 1, 1, 0],
    [0, 1, 1, 0],
    [0, 0, 0, 0]
];

const runs = getRuns(grid);
assert.equal(runs.length, 4, 'a 2x2 room has exactly four straight wall runs');
assert.deepEqual(
    runs.map(({ side, startTile, endTile, orientation, length }) =>
        [side, startTile, endTile, orientation, length]),
    [
        ['top', 1, 3, 'horizontal', 80],
        ['right', 1, 3, 'vertical', 80],
        ['bottom', 1, 3, 'horizontal', 80],
        ['left', 1, 3, 'vertical', 80]
    ]
);

const top = runs[0];
assert.equal(top.boundary, 40);
assert.equal(top.depth, 23);
assert.equal(top.centerX, 80);
assert.equal(top.centerZ, 46.5,
    'upper wall is a shallow straight strip: 5px outside and 18px inside the room');

const right = runs[1];
assert.equal(right.centerX, 125);
assert.equal(right.centerZ, 80);
assert.equal(right.depth, 10);

const bottom = runs[2];
assert.equal(bottom.centerZ, 125);
assert.equal(bottom.depth, 10,
    'lower wall stays outside the walkable floor with no overlap');

const left = runs[3];
assert.equal(left.centerX, 35);
assert.equal(left.depth, 10);

const brokenRunGrid = [
    [0, 0, 0, 0, 0],
    [0, 1, 0, 1, 0],
    [0, 1, 0, 1, 0],
    [0, 0, 0, 0, 0]
];
const brokenRuns = getRuns(brokenRunGrid);
assert.equal(brokenRuns.filter(run => run.side === 'top' && run.line === 1).length, 2,
    'a gap in the grid must remain a gap between wall runs');
assert.ok(brokenRuns.every(run =>
    run.length > 0 && run.depth > 0 &&
    Number.isFinite(run.centerX) && Number.isFinite(run.centerZ)
));

console.log('PASS: exposed grid edges merge into straight wall runs with a shallow upper overlap and no lower overlap.');

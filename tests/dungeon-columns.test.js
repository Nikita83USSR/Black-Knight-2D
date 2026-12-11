const assert = require('node:assert/strict');
const { createPlan } = require('../dungeon-columns.js');

const TILE = 64;
function wall(line, startTile = 2, endTile = 8, options = {}) {
    return {
        side: options.side || 'top',
        style: options.style || 'standard',
        line,
        startTile,
        endTile,
        wallStart: line * TILE,
        wallDepth: TILE * 0.82,
        wallFaceEnd: line * TILE + TILE * 0.82
    };
}

const walls = Array.from({ length: 12 }, (_, index) =>
    wall(index * 4 + 2)
);
const plan = createPlan({
    upperWallSegments: walls,
    tileSize: TILE,
    seed: 0x5a17c0de,
    targetRatio: 0.25
});
assert.equal(plan.eligibleCount, 12);
assert.equal(plan.targetWallCount, 3,
    'columns should decorate only a small share of eligible upper walls');
assert.equal(plan.placedWallCount, 3,
    'unobstructed selected wall runs should receive columns');
assert.equal(plan.targetCount, 6,
    'six-tile wall runs should plan two pilasters each');
assert.equal(plan.placements.length, 6);

const tinyLevelPlan = createPlan({
    upperWallSegments: [wall(4)],
    tileSize: TILE,
    seed: 0x1234,
    targetRatio: 0.27
});
assert.equal(tinyLevelPlan.targetWallCount, 0,
    'a single eligible wall should not be forced to carry a column');

assert.deepEqual(
    plan.placements,
    createPlan({
        upperWallSegments: walls,
        tileSize: TILE,
        seed: 0x5a17c0de,
        targetRatio: 0.25
    }).placements,
    'column placement and damage variants must be deterministic for a dungeon seed'
);

assert.ok(plan.placements.every(column =>
    column.kind === 'wall-pilaster' &&
    column.outerHalfWidth > column.shaftHalfWidth &&
    column.halfDepth > 0 &&
    column.reliefHeight >= TILE * 0.0034 &&
    column.reliefHeight <= TILE * 0.0048 &&
    ['intact', 'chipped'].includes(column.condition) &&
    column.centerZ - column.halfDepth > column.upperPlinthZ &&
    column.centerZ + column.halfDepth < column.lowerPlinthZ
), 'pilasters must have a raised shaft, a defined condition and clear both plinth courses');

for (let first = 0; first < plan.placements.length; first++) {
    for (let second = first + 1; second < plan.placements.length; second++) {
        const a = plan.placements[first];
        const b = plan.placements[second];
        const overlaps = Math.abs(a.centerX - b.centerX) <
                a.outerHalfWidth + b.outerHalfWidth &&
            Math.abs(a.centerZ - b.centerZ) <
                a.halfDepth + b.halfDepth;
        assert.equal(overlaps, false, 'generated columns must not overlap each other');
    }
}

const largePlan = createPlan({
    upperWallSegments: Array.from({ length: 36 }, (_, index) =>
        wall(index * 3 + 2, 2, 10)
    ),
    tileSize: TILE,
    seed: 0xdeadbeef,
    targetRatio: 0.55
});
assert.ok(largePlan.placements.some(column => column.condition === 'intact'));
assert.ok(largePlan.placements.some(column => column.condition === 'chipped'),
    'the level should mix intact and chipped column caps');

const mixedSegments = [
    ...walls,
    wall(70, 2, 8, { style: 'gothic-arch' }),
    wall(74, 2, 8, { side: 'bottom' }),
    wall(78, 2, 4)
];
const mixedPlan = createPlan({
    upperWallSegments: mixedSegments,
    tileSize: TILE,
    seed: 98765,
    targetRatio: 1
});
assert.equal(mixedPlan.eligibleCount, 12,
    'Gothic walls, non-upper walls and short wall runs must be excluded');

const baseline = createPlan({
    upperWallSegments: [wall(12, 2, 5)],
    tileSize: TILE,
    seed: 12345,
    targetRatio: 1
});
assert.ok(baseline.placements.length > 0);
const firstColumn = baseline.placements[0];
const blockedByOpening = createPlan({
    upperWallSegments: [wall(12, 2, 5)],
    tileSize: TILE,
    seed: 12345,
    targetRatio: 1,
    reservedPlacements: [{
        centerX: firstColumn.centerX,
        centerZ: firstColumn.centerZ,
        halfWidth: TILE,
        halfHeight: TILE
    }]
});
assert.equal(blockedByOpening.placements.length, 0,
    'window, door and arch reservations must keep columns out of occupied wall space');

const blockedByReservedWall = createPlan({
    upperWallSegments: [wall(12, 2, 5)],
    tileSize: TILE,
    seed: 12345,
    targetRatio: 1,
    reservedPlacements: [{
        line: 12,
        startTile: 2,
        endTile: 5,
        centerX: firstColumn.centerX + TILE * 2,
        centerZ: firstColumn.centerZ,
        halfWidth: TILE * 0.1,
        halfHeight: TILE * 0.1
    }]
});
assert.equal(blockedByReservedWall.eligibleCount, 0,
    'a wall run already used by an arch or niche must remain reserved as a whole');

const blockedByTorch = createPlan({
    upperWallSegments: [wall(12, 2, 5)],
    tileSize: TILE,
    seed: 12345,
    targetRatio: 1,
    torchAnchors: [{ x: firstColumn.centerX, z: firstColumn.centerZ }]
});
assert.equal(blockedByTorch.placements.length, 0,
    'a wall torch must reserve its own footprint');

const blockedByHazard = createPlan({
    upperWallSegments: [wall(12, 2, 5)],
    tileSize: TILE,
    seed: 12345,
    targetRatio: 1,
    hazards: [{ x: firstColumn.centerX, z: firstColumn.centerZ }]
});
assert.equal(blockedByHazard.placements.length, 0,
    'a wall or floor hazard must reserve its footprint');

console.log('Dungeon column planning tests passed.');

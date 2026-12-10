const assert = require('node:assert/strict');
const { createPlan } = require('../dungeon-niches.js');

const TILE = 64;
function wall(line, startTile = 2, endTile = 7) {
    return {
        side: 'top',
        style: 'standard',
        line,
        startTile,
        endTile,
        wallStart: line * TILE,
        wallDepth: TILE * 1.5
    };
}

const eligibleWalls = Array.from({ length: 10 }, (_, index) =>
    wall(index * 4 + 2)
);
const plan = createPlan({
    upperWallSegments: eligibleWalls,
    tileSize: TILE,
    seed: 123456
});
assert.equal(plan.eligibleCount, 10);
assert.equal(plan.targetCount, 2,
    'the target density should be approximately 20% of suitable upper walls');
assert.equal(plan.placements.length, 2,
    'unobstructed upper walls should receive the planned niche count');
assert.deepEqual(
    plan.placements,
    createPlan({
        upperWallSegments: eligibleWalls,
        tileSize: TILE,
        seed: 123456
    }).placements,
    'niche positions and shapes must be deterministic for a dungeon seed'
);
assert.ok(plan.placements.every(item =>
    item.halfWidth > item.innerHalfWidth &&
    item.topY > item.springY &&
    item.springY > item.bottomY &&
    item.frameWidth >= TILE * 0.09 &&
    item.recessDepth >= TILE * 0.18 &&
    item.recessDepth <= TILE * 0.24
), 'each niche must have a substantial stone rim and a genuinely deep recess');

const excludedWalls = [
    ...eligibleWalls,
    { ...wall(100), style: 'gothic-arch' },
    { ...wall(104), side: 'bottom' },
    { ...wall(108), side: 'left' },
    { ...wall(112), endTile: 3 }
];
const excludedPlan = createPlan({
    upperWallSegments: excludedWalls,
    tileSize: TILE,
    seed: 123456
});
assert.equal(excludedPlan.eligibleCount, 10,
    'Gothic arches, lower/side walls and short spans must not be selected');

const blockedWalls = Array.from({ length: 5 }, (_, index) => wall(index * 4 + 2));
const torchBlockers = [];
for (const segment of blockedWalls) {
    for (let tileX = segment.startTile; tileX < segment.endTile; tileX++) {
        torchBlockers.push({
            x: (tileX + 0.5) * TILE,
            z: segment.wallStart + segment.wallDepth * 0.5
        });
    }
}
const torchBlocked = createPlan({
    upperWallSegments: blockedWalls,
    torchAnchors: torchBlockers,
    tileSize: TILE,
    seed: 88
});
assert.equal(torchBlocked.placements.length, 0,
    'niches must never cover wall torches');

const hazardBlockers = blockedWalls.flatMap(segment =>
    Array.from({ length: segment.endTile - segment.startTile }, (_, index) => ({
        origin: {
            x: (segment.startTile + index + 0.5) * TILE,
            z: segment.wallStart + segment.wallDepth * 0.5
        }
    }))
);
const hazardBlocked = createPlan({
    upperWallSegments: blockedWalls,
    hazards: hazardBlockers,
    tileSize: TILE,
    seed: 91
});
assert.equal(hazardBlocked.placements.length, 0,
    'niches must never cover trap fixtures');

const beamOverlapAllowed = createPlan({
    upperWallSegments: eligibleWalls,
    torchAnchors: [],
    hazards: [],
    beamPlacements: eligibleWalls.map(segment => ({
        x: (segment.startTile + segment.endTile) * TILE * 0.5,
        z: segment.wallStart + segment.wallDepth * 0.5
    })),
    tileSize: TILE,
    seed: 123456
});
assert.equal(beamOverlapAllowed.placements.length, 2,
    'beam placements intentionally do not reserve niche locations');

console.log('PASS: deterministic upper-wall niches, 20% target density and torch/trap clearances.');

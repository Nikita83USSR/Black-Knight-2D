const assert = require('node:assert/strict');
const {
    createPlan, createReliefLayout, createOpeningNormalMapData,
    createNicheStoneMaterialMapData
} = require('../dungeon-niches.js');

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

for (const niche of plan.placements) {
    const relief = createReliefLayout(niche, 0.1);
    assert.ok(relief, 'valid niches must produce a renderable relief layout');
    assert.ok(relief.frameBaseY > 0,
        'the bottom of the recess must remain above the dungeon floor');
    assert.ok(relief.frameBaseY < 0.1 && relief.backingY < 0.1,
        'the backing must be recessed behind the wall plane');
    assert.ok(relief.backingY > relief.frameBaseY &&
        relief.backingY < relief.frameTopY,
    'the backing must sit inside the shallow carved cavity');
    assert.ok(relief.frameTopY > 0.1,
        'the front stone rim must overlap the wall plane slightly');
    assert.ok(relief.extrusionDepth <= 0.065 &&
        Math.abs(relief.frameTopY - relief.frameBaseY - relief.extrusionDepth) < 1e-9,
    'extrusion must use a shallow world-space depth, not the wall profile depth');
}
assert.equal(createReliefLayout({ recessDepth: 0 }, 0.1), null,
    'invalid niche depth must not create degenerate relief geometry');

const stoneMapsA = createNicheStoneMaterialMapData(96);
const stoneMapsB = createNicheStoneMaterialMapData(96);
assert.deepEqual(stoneMapsA.albedo, stoneMapsB.albedo);
assert.deepEqual(stoneMapsA.normal, stoneMapsB.normal);
assert.deepEqual(stoneMapsA.roughness, stoneMapsB.roughness);
assert.equal(stoneMapsA.albedo.length, 96 * 96 * 4);
assert.ok(stoneMapsA.albedo.every((value, index) => index % 4 !== 3 || value === 255));
const meanStoneRed = stoneMapsA.albedo.reduce((sum, value, index) =>
    index % 4 === 0 ? sum + value : sum, 0) / (96 * 96);
assert.ok(meanStoneRed >= 95 && meanStoneRed <= 118,
    'niche stone must match the existing wall palette without importing brick seams');

const openingNormalA = createOpeningNormalMapData(96);
const openingNormalB = createOpeningNormalMapData(96);
assert.equal(openingNormalA.width, 96);
assert.equal(openingNormalA.height, 96);
assert.deepEqual(openingNormalA.data, openingNormalB.data,
    'the procedural opening normal map must be deterministic');
assert.equal(openingNormalA.data.length, 96 * 96 * 4);
assert.ok(openingNormalA.data.every((value, index) =>
    index % 4 !== 3 || value === 255
), 'opening normal map must be fully opaque');
const centerNormalOffset = (Math.floor(96 * 0.52) * 96 + Math.floor(96 * 0.5)) * 4;
const edgeNormalOffset = (Math.floor(96 * 0.36) * 96 + Math.floor(96 * 0.96)) * 4;
assert.ok(openingNormalA.data[centerNormalOffset + 2] > 235,
    'the center of the recessed panel should remain mostly face-on');
assert.ok(
    Math.abs(openingNormalA.data[edgeNormalOffset] - 128) > 8 ||
    Math.abs(openingNormalA.data[edgeNormalOffset + 1] - 128) > 8,
    'the arched opening normal map must bend around the inner aperture edge'
);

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

console.log('PASS: upper-wall niche placement, inverted relief, intact masonry and opening normals.');

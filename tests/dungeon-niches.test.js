const assert = require('node:assert/strict');
const {
    createPlan, createBlockedArchPlan, createSlenderArchPlan,
    createReliefLayout, createOpeningNormalMapData,
    createNicheStoneMaterialMapData, createMasonryBlockLayout
} = require('../dungeon-niches.js');

const TILE = 64;
const UPPER_PLINTH_INSET = TILE / 12 + TILE / 8;
const LOWER_PLINTH_INSET = TILE / 8;
const wallRunKey = item => item.line + ':' + item.startTile + ':' + item.endTile;
function assertMirroredBlocks(left, right, axis, message) {
    const mirroredLeft = left.points.map(point => ({
        x: Number((axis * 2 - point.x).toFixed(6)),
        y: Number(point.y.toFixed(6))
    })).sort((a, b) => a.x - b.x || a.y - b.y);
    const actualRight = right.points.map(point => ({
        x: Number(point.x.toFixed(6)),
        y: Number(point.y.toFixed(6))
    })).sort((a, b) => a.x - b.x || a.y - b.y);
    assert.deepEqual(actualRight, mirroredLeft, message);
}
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
    item.apexOffsetX === 0 && item.innerApexOffsetX === 0 &&
    item.halfWidth > item.innerHalfWidth &&
    item.topY > item.springY &&
    item.springY > item.bottomY &&
    item.frameWidth >= TILE * 0.09 &&
    item.recessDepth >= TILE * 0.18 &&
    item.recessDepth <= TILE * 0.24
), 'each niche must have a substantial stone rim and a genuinely deep recess');

const blockedArchPlan = createBlockedArchPlan({
    upperWallSegments: eligibleWalls,
    tileSize: TILE,
    seed: 123456,
    targetRatio: 0.1,
    reservedPlacements: plan.placements
});
assert.equal(blockedArchPlan.targetCount, 1,
    'blocked door arches should be an additional, lower-density wall decoration');
assert.equal(blockedArchPlan.placements.length, 1,
    'an available upper wall should receive a blocked doorway arch');
assert.ok(blockedArchPlan.placements.every(item =>
    plan.placements.every(window => wallRunKey(window) !== wallRunKey(item))
), 'blocked doorways must use a different wall run from window niches');
assert.ok(blockedArchPlan.placements.every(item =>
    item.kind === 'blocked-arch' &&
    item.halfWidth > Math.max(...plan.placements.map(niche => niche.halfWidth)) &&
    item.halfHeight >= TILE * 0.53 &&
    item.halfHeight <= TILE * 0.575 &&
    item.topY > item.springY &&
    item.springY > item.bottomY &&
    item.innerBottomY === item.bottomY &&
    Math.abs(item.centerZ + item.halfHeight - item.baseWorldZ) < 1e-9 &&
    Math.abs(item.baseWorldZ - (item.wallStart + item.wallDepth)) < 1e-9 &&
    item.recessDepth >= TILE * 0.15 &&
    item.recessDepth <= TILE * 0.20
), 'blocked doors must be wider than windows and reach the baseboard without a lower inset');
assert.deepEqual(
    blockedArchPlan.placements,
    createBlockedArchPlan({
        upperWallSegments: eligibleWalls,
        tileSize: TILE,
        seed: 123456,
        targetRatio: 0.1,
        reservedPlacements: plan.placements
    }).placements,
    'blocked doorway placement must remain deterministic for the same seed'
);
assert.ok(blockedArchPlan.placements.every(arch =>
    plan.placements.every(niche =>
        Math.abs(arch.centerX - niche.centerX) >
            arch.halfWidth + niche.halfWidth + TILE * 0.28 ||
        Math.abs(arch.centerZ - niche.centerZ) >
            arch.halfHeight + niche.halfHeight + TILE * 0.18
    )
), 'doorway arches must reserve clear space around existing window niches');
const blockedArchMasonry = createMasonryBlockLayout(blockedArchPlan.placements[0], {
    jointGap: 0.48, rimOverlap: 1.6,
    archSegments: 5, jambCourses: 3, sillBlocks: 0, baseFlush: true
});
assert.equal(blockedArchMasonry.blocks.length, 16,
    'blocked door arches should use a denser crown and full-height jambs without a threshold');
assert.equal(blockedArchMasonry.blocks.filter(block => block.kind === 'sill').length, 0,
    'blocked doorways must not have a stone threshold at the baseboard');
for (let index = 0; index < 5; index++) {
    assertMirroredBlocks(
        blockedArchMasonry.blocks.find(block => block.id === 'arch-' + index),
        blockedArchMasonry.blocks.find(block => block.id === 'arch-' + (5 + index)),
        blockedArchPlan.placements[0].centerOffsetX,
        'door arch stones must mirror exactly across the opening center'
    );
}
for (let index = 0; index < 3; index++) {
    assertMirroredBlocks(
        blockedArchMasonry.blocks.find(block => block.id === 'jamb-' + index),
        blockedArchMasonry.blocks.find(block => block.id === 'jamb-' + (3 + index)),
        blockedArchPlan.placements[0].centerOffsetX,
        'door jamb stones must mirror exactly across the opening center'
    );
}
const baseTouchingJambs = blockedArchMasonry.blocks.filter(block =>
    block.kind === 'jamb' &&
    Math.min(...block.points.map(point => point.y)) === blockedArchPlan.placements[0].bottomY
);
assert.equal(baseTouchingJambs.length, 2,
    'the bottom course of both doorway jambs must touch the baseboard exactly');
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

let maxStoneNormalDeviation = 0;
for (let offset = 0; offset < stoneMapsA.normal.length; offset += 4) {
    maxStoneNormalDeviation = Math.max(
        maxStoneNormalDeviation,
        Math.abs(stoneMapsA.normal[offset] - 128),
        Math.abs(stoneMapsA.normal[offset + 1] - 128)
    );
}
assert.ok(maxStoneNormalDeviation > 24,
    'niche stone normals must have visible relief instead of almost-flat values');

const masonryA = createMasonryBlockLayout(plan.placements[0], {
    jointGap: 0.56, rimOverlap: 1.6,
    archSegments: 4, jambCourses: 2, sillBlocks: 3
});
const masonryB = createMasonryBlockLayout(plan.placements[0], {
    jointGap: 0.56, rimOverlap: 1.6,
    archSegments: 4, jambCourses: 2, sillBlocks: 3
});
assert.equal(masonryA.gap, 0.56,
    'joints should remain narrow dark gaps rather than mortar-filled seams');
assert.equal(masonryA.blocks.length, 15,
    'one niche should use eight radial arch stones, four jamb blocks and three sill stones');
assert.deepEqual(masonryA, masonryB,
    'masonry block layout and stone variation must be deterministic');
assert.equal(masonryA.blocks.filter(block => block.kind === 'arch').length, 8);
assert.equal(masonryA.blocks.filter(block => block.kind === 'jamb').length, 4);
assert.equal(masonryA.blocks.filter(block => block.kind === 'sill').length, 3);
for (let index = 0; index < 4; index++) {
    assertMirroredBlocks(
        masonryA.blocks.find(block => block.id === 'arch-' + index),
        masonryA.blocks.find(block => block.id === 'arch-' + (4 + index)),
        plan.placements[0].centerOffsetX,
        'window arch stones must mirror exactly across the opening center'
    );
}
for (let index = 0; index < 2; index++) {
    assertMirroredBlocks(
        masonryA.blocks.find(block => block.id === 'jamb-' + index),
        masonryA.blocks.find(block => block.id === 'jamb-' + (2 + index)),
        plan.placements[0].centerOffsetX,
        'window jamb stones must mirror exactly across the opening center'
    );
}
assert.ok(masonryA.blocks.every(block =>
    block.points.length >= 4 &&
    block.points.every(point =>
        Number.isFinite(point.x) && Number.isFinite(point.y)
    ) &&
    block.shade >= 0.94 && block.shade <= 1.07
), 'each masonry block must be a valid individually shaded stone polygon');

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
const shoulderNormalOffset = (Math.floor(0.88 * 96) * 96 +
    Math.floor(0.75 * 96)) * 4;
assert.ok(
    Math.abs(openingNormalA.data[shoulderNormalOffset] - 128) > 8 ||
    Math.abs(openingNormalA.data[shoulderNormalOffset + 1] - 128) > 8,
    'the normal map must follow the broad cubic masonry shoulder instead of a narrower pointed approximation'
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


const slenderArchPlan = createSlenderArchPlan({
    upperWallSegments: eligibleWalls, tileSize: TILE, seed: 64321, targetRatio: 0.2,
    upperPlinthInset: UPPER_PLINTH_INSET,
    lowerPlinthInset: LOWER_PLINTH_INSET
});
assert.equal(slenderArchPlan.targetCount, 2);
assert.equal(slenderArchPlan.placedWallCount, 2);
const slenderGroups = new Map();
for (const arch of slenderArchPlan.placements) {
    const key = arch.line + ':' + arch.startTile + ':' + arch.endTile;
    slenderGroups.set(key, (slenderGroups.get(key) || 0) + 1);
}
assert.ok([...slenderGroups.values()].every(count => count >= 2 && count <= 5),
    'each selected wall should receive one compact row of two to five arched recesses');
for (const group of slenderArchPlan.placements.reduce((groups, arch) => {
    if (!groups.has(arch.clusterId)) groups.set(arch.clusterId, []);
    groups.get(arch.clusterId).push(arch);
    return groups;
}, new Map()).values()) {
    group.sort((a, b) => a.clusterIndex - b.clusterIndex);
    assert.equal(group.length, group[0].clusterCount,
        'a cluster must be complete rather than scattered by fixture conflicts');
    for (let index = 1; index < group.length; index++) {
        const previous = group[index - 1], current = group[index];
        assert.ok(Math.abs((current.centerX - previous.centerX) - TILE * 0.39) < 1e-8,
            'successive arches should form a tight, continuous row');
        const frameGap = TILE * 0.39 -
            previous.halfWidth - current.halfWidth;
        assert.ok(frameGap >= 0.5 && frameGap <= TILE * 0.04,
            'masonry frames should leave only a narrow stone gap between arches');
    }
}
assert.ok(slenderArchPlan.placements.every(item =>
    item.kind === 'slender-arch' &&
    item.halfWidth < blockedArchPlan.placements[0].halfWidth * 0.56 &&
    Math.abs(item.halfHeight -
        (item.wallDepth - UPPER_PLINTH_INSET - LOWER_PLINTH_INSET) * 0.5) < 1e-9 &&
    item.frameWidth < blockedArchPlan.placements[0].frameWidth * 0.5 &&
    item.innerBottomY === item.bottomY &&
    Math.abs(item.centerZ - item.halfHeight - item.topWorldZ) < 1e-9 &&
    Math.abs(item.centerZ + item.halfHeight - item.bottomWorldZ) < 1e-9 &&
    Math.abs(item.topWorldZ - (item.wallStart + UPPER_PLINTH_INSET)) < 1e-9 &&
    Math.abs(item.bottomWorldZ -
        (item.wallStart + item.wallDepth - LOWER_PLINTH_INSET)) < 1e-9 &&
    Math.abs(item.baseWorldZ - item.bottomWorldZ) < 1e-9
), 'new arches must fit only the wall face between the textured plinth courses');
assert.deepEqual(slenderArchPlan.placements, createSlenderArchPlan({
    upperWallSegments: eligibleWalls, tileSize: TILE, seed: 64321, targetRatio: 0.2,
    upperPlinthInset: UPPER_PLINTH_INSET,
    lowerPlinthInset: LOWER_PLINTH_INSET
}).placements, 'narrow arch placements remain deterministic');

const separatedSlenderPlan = createSlenderArchPlan({
    upperWallSegments: eligibleWalls, tileSize: TILE, seed: 64321, targetRatio: 0.2,
    upperPlinthInset: UPPER_PLINTH_INSET,
    lowerPlinthInset: LOWER_PLINTH_INSET,
    reservedPlacements: [...plan.placements, ...blockedArchPlan.placements]
});
assert.equal(separatedSlenderPlan.placedWallCount, 1);
assert.ok(separatedSlenderPlan.placements.every(arch =>
    [...plan.placements, ...blockedArchPlan.placements]
        .every(previous => wallRunKey(previous) !== wallRunKey(arch))
), 'narrow arch clusters must occupy a wall run separate from windows and blocked doorways');

const lengthDrivenArchPlan = createSlenderArchPlan({
    upperWallSegments: [wall(140,2,5),wall(144,2,7),wall(148,2,9)],
    tileSize:TILE, seed:31337, targetRatio:1,
    upperPlinthInset: UPPER_PLINTH_INSET,
    lowerPlinthInset: LOWER_PLINTH_INSET
});
const archesPerLength = new Map(lengthDrivenArchPlan.placedWalls.map(item => [
    item.startTile+':'+item.endTile,item.placedArches
]));
assert.equal(archesPerLength.get('2:5'),2);
assert.equal(archesPerLength.get('2:7'),4);
assert.equal(archesPerLength.get('2:9'),5);

const slenderTorchAnchors = torchBlockers.flatMap(point => [
    point,{x:point.x-TILE*0.25,z:point.z},{x:point.x+TILE*0.25,z:point.z}
]);
const slenderTorchPlan = createSlenderArchPlan({
    upperWallSegments:blockedWalls, torchAnchors:slenderTorchAnchors,
    tileSize:TILE, seed:88, targetRatio:1,
    upperPlinthInset: UPPER_PLINTH_INSET,
    lowerPlinthInset: LOWER_PLINTH_INSET
});
assert.equal(slenderTorchPlan.placements.length, 0,
    'a blocked wall must be skipped as a whole instead of scattering isolated arches');
assert.ok(slenderTorchPlan.placedWalls.every(wall =>
    wall.placedArches === wall.requestedArches
), 'fixture avoidance must never split a cluster');

const blockedArchTorchPlan = createBlockedArchPlan({
    upperWallSegments: blockedWalls,
    torchAnchors: torchBlockers,
    tileSize: TILE,
    seed: 88,
    targetRatio: 1
});
assert.equal(blockedArchTorchPlan.placements.length, 0,
    'blocked doorway arches must leave the full torch fixture clearance');
const blockedArchHazardPlan = createBlockedArchPlan({
    upperWallSegments: blockedWalls,
    hazards: hazardBlockers,
    tileSize: TILE,
    seed: 91,
    targetRatio: 1
});
assert.equal(blockedArchHazardPlan.placements.length, 0,
    'blocked doorway arches must never cover wall traps or floor hazards');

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

console.log('PASS: upper-wall niche placement, mortarless masonry blocks, strengthened stone relief and opening normals.');

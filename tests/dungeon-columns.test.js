const assert = require('node:assert/strict');
const { createPlan } = require('../dungeon-columns.js');
const WORLD_SCALE = require('../world-scale.js');
const { DungeonGenerator } = require('../dungeon-generator.js');
const dungeonWalls = require('../dungeon-walls.js');
const dungeonNiches = require('../dungeon-niches.js');
const dungeonDecoration = require('../dungeon-decoration.js');
const dungeonBeams = require('../dungeon-beams.js');
const dungeonHazards = require('../dungeon-hazards.js');
const monsterSpawning = require('../monster-spawning.js');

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
    column.kind === 'wall-engaged-column' &&
    column.outerHalfWidth >= TILE * 0.145 &&
    column.outerHalfWidth <= TILE * 0.165 &&
    column.outerHalfWidth > column.shaftHalfWidth &&
    column.shaftHalfWidth >= column.outerHalfWidth * 0.70 &&
    column.shaftHalfWidth <= column.outerHalfWidth * 0.76 &&
    column.halfDepth > 0 &&
    column.length === column.lowerPlinthZ - column.upperPlinthZ &&
    column.reliefHeight >= TILE * 0.115 &&
    column.reliefHeight <= TILE * 0.14 &&
    ['intact', 'chipped'].includes(column.condition) &&
    Math.abs(column.centerZ - column.halfDepth - column.upperPlinthZ) < 1e-8 &&
    Math.abs(column.centerZ + column.halfDepth - column.lowerPlinthZ) < 1e-8
), 'engaged stone columns must span the full panel and meet both plinth courses');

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
assert.equal(blockedByReservedWall.placements.length, 1,
    'a reserved opening elsewhere on the same wall must not suppress a column in a clear bay');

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

// Integration: reproduce the real top-wall pipeline for ordinary generated levels.
// This guards against a planner that works only with hand-made test segments.
{
    const world = WORLD_SCALE;
    const cameraCosPitch = world.CAMERA_HEIGHT /
        Math.hypot(world.CAMERA_HEIGHT, world.CAMERA_DEPTH);
    const maxWallDepth =
        world.CHARACTER_WORLD_SIZE *
        world.UPPER_WALL_DEPTH_OVER_CHARACTER / cameraCosPitch;
    const dividerDepth = TILE / 6;
    const edgeBandWidth = TILE / 8;
    const northTorchInset = Math.max(
        dividerDepth / 2,
        maxWallDepth / 2 - maxWallDepth / 20
    );
    const roomTorchInset = northTorchInset + 4;
    const sideTorchInset = dividerDepth / 2 +
        30 * world.PIXEL_ART_SCALE * 0.5 / (2 * world.CAMERA_ZOOM) - 0.5;

    for (const seed of [1, 2, 3, 42]) {
        const dungeon = new DungeonGenerator(96, 54, {
            seed,
            tileSize: TILE,
            enableLongVerticalLinks: true
        }).generate();
        const wallRuns = dungeonWalls.getRuns(dungeon.grid, TILE);
        const upperWallSegments = dungeonWalls.getUpperWallSegments(
            dungeon.grid,
            TILE,
            {
                maxDepth: maxWallDepth,
                dividerDepth,
                rooms: dungeon.rooms,
                gothicHeightMultiplier: 2.5,
                halfBrickDepth: maxWallDepth / 20
            }
        );
        const initialHazards = dungeonHazards.createPlan({
            grid: dungeon.grid,
            rooms: dungeon.rooms,
            connections: dungeon.connections,
            startRoom: dungeon.startRoom,
            portal: dungeon.portal,
            portalRoom: dungeon.portalRoom,
            tileSize: TILE,
            seed: (seed ^ 0x57414c4c) >>> 0
        });
        const monsterSpawns = monsterSpawning.createSpawnPlan({
            grid: dungeon.grid,
            rooms: dungeon.rooms,
            startRoom: dungeon.startRoom,
            tileSize: TILE,
            seed: (seed ^ 0x9e3779b9) >>> 0
        });
        const pits = dungeonHazards.createPitPlan({
            grid: dungeon.grid,
            rooms: dungeon.rooms,
            connections: dungeon.connections,
            startRoom: dungeon.startRoom,
            portal: dungeon.portal,
            portalRoom: dungeon.portalRoom,
            tileSize: TILE,
            seed: (seed ^ 0x50495453) >>> 0,
            wallDartPlan: initialHazards,
            monsterSpawns,
            upperWallSegments
        });
        const beamTorchAnchors = dungeonDecoration.getCorridorWallTorchAnchors(
            dungeon.grid,
            dungeon.rooms,
            TILE,
            {
                northFaceDepth: northTorchInset,
                sideFaceInset: sideTorchInset,
                spacingTiles: 5,
                minRunTiles: 5
            }
        );
        const beamPlan = dungeonBeams.createPlan({
            grid: dungeon.grid,
            rooms: dungeon.rooms,
            connections: dungeon.connections,
            tileSize: TILE,
            seed: (seed ^ 0x4245414d) >>> 0,
            torchAnchors: beamTorchAnchors,
            hazards: [...initialHazards.traps, ...pits.traps],
            upperWallSegments,
            wallRuns,
            crossAxisProjectionScale: cameraCosPitch,
            lowerWallVisibleInset: dividerDepth / 2,
            sideWallVisibleInset: dividerDepth / 2,
            verticalExitInset: dividerDepth / 2,
            verticalGateExitDrop: maxWallDepth
        });
        const corridorTorches = dungeonDecoration.getCorridorWallTorchAnchors(
            dungeon.grid,
            dungeon.rooms,
            TILE,
            {
                northFaceDepth: northTorchInset,
                sideFaceInset: sideTorchInset,
                spacingTiles: 5,
                minRunTiles: 5,
                avoidBeamPlacements: beamPlan.placements,
                beamProjectionScale: cameraCosPitch
            }
        );
        const topmostRoomY = Math.min(...dungeon.rooms.map(room => room.y));
        const roomTorches = dungeonDecoration.getNorthWallTorchAnchors(
            dungeon.grid,
            dungeon.rooms,
            TILE,
            roomTorchInset
        ).filter(anchor => !dungeon.rooms.some(room =>
            room.id === anchor.roomId && room.y === topmostRoomY
        ));
        const torchAnchors = [...roomTorches, ...corridorTorches];
        const finalHazards = dungeonHazards.createPlan({
            grid: dungeon.grid,
            rooms: dungeon.rooms,
            connections: dungeon.connections,
            startRoom: dungeon.startRoom,
            portal: dungeon.portal,
            portalRoom: dungeon.portalRoom,
            tileSize: TILE,
            seed: (seed ^ 0x57414c4c) >>> 0,
            avoidBeamPlacements: beamPlan.placements,
            beamProjectionScale: cameraCosPitch
        });
        const hazards = [...finalHazards.traps, ...pits.traps];

        const windowPlan = dungeonNiches.createPlan({
            upperWallSegments,
            tileSize: TILE,
            seed: (seed ^ 0x4e494348) >>> 0,
            targetRatio: 0.2,
            torchAnchors,
            hazards
        });
        const doorPlan = dungeonNiches.createBlockedArchPlan({
            upperWallSegments,
            tileSize: TILE,
            seed: (seed ^ 0x424c4f43) >>> 0,
            targetRatio: 0.1,
            torchAnchors,
            hazards,
            reservedPlacements: windowPlan.placements
        });
        const narrowArchPlan = dungeonNiches.createSlenderArchPlan({
            upperWallSegments,
            tileSize: TILE,
            seed: (seed ^ 0x534c454e) >>> 0,
            targetRatio: 0.18,
            torchAnchors,
            hazards,
            upperPlinthInset: dividerDepth / 2 + edgeBandWidth,
            lowerPlinthInset: edgeBandWidth,
            reservedPlacements: [
                ...windowPlan.placements,
                ...doorPlan.placements
            ]
        });
        const actualPlan = createPlan({
            upperWallSegments,
            tileSize: TILE,
            seed: (seed ^ 0x434f4c55) >>> 0,
            targetRatio: 0.27,
            upperPlinthInset: dividerDepth / 2 + edgeBandWidth,
            lowerPlinthInset: edgeBandWidth,
            torchAnchors,
            hazards,
            reservedPlacements: [
                ...windowPlan.placements,
                ...doorPlan.placements,
                ...narrowArchPlan.placements,
                ...beamPlan.placements
            ]
        });
        assert.ok(actualPlan.placements.length >= 5,
            'normal generated levels must visibly receive pilasters; seed=' + seed);
        assert.ok(actualPlan.placements.every(column =>
            column.reliefHeight >= TILE * 0.115 &&
            column.reliefHeight <= TILE * 0.14 &&
            column.length === column.lowerPlinthZ - column.upperPlinthZ &&
            column.wallStart === upperWallSegments.find(segment =>
                segment.line === column.line &&
                segment.startTile === column.startTile &&
                segment.endTile === column.endTile
            )?.wallStart &&
            column.wallFaceEnd > column.wallStart &&
            column.wallRightX > column.wallLeftX
        ), 'generated engaged columns must span the wall and expose exact wall bounds for torch shadows');
    }
}

console.log('Dungeon column planning tests passed.');

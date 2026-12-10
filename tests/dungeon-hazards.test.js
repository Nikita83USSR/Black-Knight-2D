const assert = require('node:assert/strict');
const WORLD_SCALE = require('../world-scale.js');
const { DungeonGenerator } = require('../dungeon-generator.js');
const hazards = require('../dungeon-hazards.js');
const monsterSpawning = require('../monster-spawning.js');
const dungeonCollision = require('../dungeon-collision.js');
const dungeonWalls = require('../dungeon-walls.js');
const dungeonBeams = require('../dungeon-beams.js');
const dungeonTextures = require('../dungeon-textures.js');

const TILE_SIZE = WORLD_SCALE.TILE_SIZE;

// Wall-dart sound carries through the current zone and one directly connected
// zone only; the second room beyond a connected room must be silent.
const soundRooms = [
    { id: 0, x: 0, y: 0, w: 8, h: 8 },
    { id: 1, x: 12, y: 0, w: 8, h: 8 },
    { id: 2, x: 24, y: 0, w: 8, h: 8 }
];
const soundConnections = [
    { from: 0, to: 1, route: [{ x: 4, y: 4 }, { x: 16, y: 4 }] },
    { from: 1, to: 2, route: [{ x: 16, y: 4 }, { x: 28, y: 4 }] }
];
const playerInRoom0 = {
    x: 3 * TILE_SIZE, y: 3 * TILE_SIZE, width: 16, height: 16
};
const playerInCorridor0 = {
    x: 9.5 * TILE_SIZE, y: 3.5 * TILE_SIZE, width: 8, height: 8
};
const room0Trap = { zoneId: 'room:0', zoneType: 'room', roomId: 0 };
const room1Trap = { zoneId: 'room:1', zoneType: 'room', roomId: 1 };
const room2Trap = { zoneId: 'room:2', zoneType: 'room', roomId: 2 };
const corridor0Trap = {
    zoneId: 'corridor:0', zoneType: 'corridor', connectionIndex: 0
};
const corridor1Trap = {
    zoneId: 'corridor:1', zoneType: 'corridor', connectionIndex: 1
};
assert.equal(hazards.getWallDartAudibilityGain(
    room0Trap, playerInRoom0, soundRooms, soundConnections, TILE_SIZE
), 1, 'traps in the current room must be heard at full volume');
assert.equal(hazards.getWallDartAudibilityGain(
    room1Trap, playerInRoom0, soundRooms, soundConnections, TILE_SIZE
), 0.7, 'traps in a directly connected room must be heard at 70% volume');
assert.equal(hazards.getWallDartAudibilityGain(
    room2Trap, playerInRoom0, soundRooms, soundConnections, TILE_SIZE
), 0, 'traps beyond the directly connected room must be silent');
assert.equal(hazards.getWallDartAudibilityGain(
    corridor0Trap, playerInRoom0, soundRooms, soundConnections, TILE_SIZE
), 0.7, 'the connecting corridor must be heard quietly from its room');
assert.equal(hazards.getWallDartAudibilityGain(
    corridor1Trap, playerInRoom0, soundRooms, soundConnections, TILE_SIZE
), 0, 'a remote corridor must be silent');
assert.equal(hazards.getWallDartAudibilityGain(
    corridor0Trap, playerInCorridor0, soundRooms, soundConnections, TILE_SIZE
), 1, 'traps in the current corridor must be heard at full volume');
assert.equal(hazards.getWallDartAudibilityGain(
    room0Trap, playerInCorridor0, soundRooms, soundConnections, TILE_SIZE
), 0.7, 'a room at the end of the current corridor must be heard quietly');
assert.equal(hazards.getWallDartAudibilityGain(
    room2Trap, playerInCorridor0, soundRooms, soundConnections, TILE_SIZE
), 0, 'rooms beyond the current corridor must be silent');

const CAMERA_COS_PITCH = WORLD_SCALE.CAMERA_HEIGHT /
    Math.hypot(WORLD_SCALE.CAMERA_HEIGHT, WORLD_SCALE.CAMERA_DEPTH);
const TOP_WALL_DEPTH_LIMIT =
    WORLD_SCALE.CHARACTER_WORLD_SIZE *
    WORLD_SCALE.UPPER_WALL_DEPTH_OVER_CHARACTER / CAMERA_COS_PITCH;
const WALL_DIVIDER_DEPTH = TILE_SIZE / 6;
const UPPER_WALL_HALF_BRICK_DEPTH =
    TOP_WALL_DEPTH_LIMIT / (dungeonTextures.wallPattern.courses * 2);

function buildUpperWallSegments(grid) {
    return dungeonWalls.getUpperWallSegments(grid, TILE_SIZE, {
        maxDepth: TOP_WALL_DEPTH_LIMIT,
        dividerDepth: WALL_DIVIDER_DEPTH,
        halfBrickDepth: UPPER_WALL_HALF_BRICK_DEPTH
    });
}
assert.equal(hazards.TYPE_WALL_DART, 'wall-dart');
assert.equal(hazards.DEFAULT_VARIANT, 'iron_single');
assert.equal(hazards.VARIANTS.iron_single.typeId, 'wall-dart');
const upperWallFixture = {
    side: 'top',
    startX: TILE_SIZE,
    endX: TILE_SIZE * 5,
    pitClearanceStartZ: TILE_SIZE - 6,
    pitClearanceEndZ: TILE_SIZE * 2 - 5
};
assert.equal(
    hazards.tileOverlapsUpperWallSegment(2, 1, TILE_SIZE, upperWallFixture),
    true,
    'a grid-floor tile partially covered by an upper wall must be reserved'
);
assert.equal(
    hazards.tileOverlapsUpperWallSegment(2, 2, TILE_SIZE, upperWallFixture),
    false,
    'a complete tile beyond the upper-wall contact line remains eligible'
);
assert.equal(
    hazards.tileOverlapsUpperWallSegment(2, 1, TILE_SIZE, {
        ...upperWallFixture,
        side: 'bottom'
    }),
    false,
    'lower-wall segments must not receive the upper-wall exclusion'
);

function isFloor(grid, x, y) {
    return grid[y]?.[x] === 1;
}

function validatePlan(seed) {
    const dungeon = new DungeonGenerator(96, 54, {
        seed,
        tileSize: TILE_SIZE
    }).generate();
    const upperWallSegments = buildUpperWallSegments(dungeon.grid);
    const beamPlan = dungeonBeams.createPlan({
        grid: dungeon.grid,
        rooms: dungeon.rooms,
        connections: dungeon.connections,
        tileSize: TILE_SIZE,
        seed: (seed ^ 0x4245414d) >>> 0,
        upperWallSegments,
        wallRuns: dungeonWalls.getRuns(dungeon.grid, TILE_SIZE),
        crossAxisProjectionScale: CAMERA_COS_PITCH
    });
    const basePlan = hazards.createPlan({
        grid: dungeon.grid,
        rooms: dungeon.rooms,
        connections: dungeon.connections,
        startRoom: dungeon.startRoom,
        portal: dungeon.portal,
        portalRoom: dungeon.portalRoom,
        tileSize: TILE_SIZE,
        seed: (seed ^ 0x51f15e) >>> 0
    });
    const plan = hazards.createPlan({
        grid: dungeon.grid,
        rooms: dungeon.rooms,
        connections: dungeon.connections,
        startRoom: dungeon.startRoom,
        portal: dungeon.portal,
        portalRoom: dungeon.portalRoom,
        tileSize: TILE_SIZE,
        seed: (seed ^ 0x51f15e) >>> 0,
        avoidBeamPlacements: beamPlan.placements,
        beamProjectionScale: CAMERA_COS_PITCH
    });
    const repeated = hazards.createPlan({
        grid: dungeon.grid,
        rooms: dungeon.rooms,
        connections: dungeon.connections,
        startRoom: dungeon.startRoom,
        portal: dungeon.portal,
        portalRoom: dungeon.portalRoom,
        tileSize: TILE_SIZE,
        seed: (seed ^ 0x51f15e) >>> 0,
        avoidBeamPlacements: beamPlan.placements,
        beamProjectionScale: CAMERA_COS_PITCH
    });
    const monsterSpawns = monsterSpawning.createSpawnPlan({
        grid: dungeon.grid,
        rooms: dungeon.rooms,
        startRoom: dungeon.startRoom,
        tileSize: TILE_SIZE,
        seed: (seed ^ 0x9e3779b9) >>> 0
    });
    const pitPlan = hazards.createPitPlan({
        grid: dungeon.grid,
        rooms: dungeon.rooms,
        connections: dungeon.connections,
        startRoom: dungeon.startRoom,
        portal: dungeon.portal,
        portalRoom: dungeon.portalRoom,
        tileSize: TILE_SIZE,
        seed: (seed ^ 0x50495453) >>> 0,
        wallDartPlan: plan,
        monsterSpawns,
        upperWallSegments
    });
    const repeatedPits = hazards.createPitPlan({
        grid: dungeon.grid,
        rooms: dungeon.rooms,
        connections: dungeon.connections,
        startRoom: dungeon.startRoom,
        portal: dungeon.portal,
        portalRoom: dungeon.portalRoom,
        tileSize: TILE_SIZE,
        seed: (seed ^ 0x50495453) >>> 0,
        wallDartPlan: repeated,
        monsterSpawns,
        upperWallSegments
    });

    assert.deepEqual(plan, repeated, 'same level seed must reproduce the exact wall-dart plan');
    assert.deepEqual(pitPlan, repeatedPits, 'same level seed must reproduce the exact pit plan');
    assert.equal(plan.eligibleZoneCount, basePlan.eligibleZoneCount,
        'beam clearance must not change the dungeon hazard-zone budget');
    for (const trap of plan.traps) {
        for (const beam of beamPlan.placements) {
            if (beam.axis === 'horizontal' &&
                (trap.side === 'top' || trap.side === 'bottom')) {
                const halfExtent = (
                    Math.abs(Math.cos(beam.yaw || 0)) * beam.width +
                    Math.abs(Math.sin(beam.yaw || 0)) * beam.height
                ) * 0.5 + TILE_SIZE * 0.12;
                assert.ok(Math.abs(trap.origin.x - beam.x) > halfExtent,
                    'wall-dart launcher must be moved away from a vertical beam support');
            } else if (beam.axis === 'vertical' &&
                (trap.side === 'left' || trap.side === 'right')) {
                const span = beam.height / CAMERA_COS_PITCH;
                let min = beam.z - span * 0.5;
                let max = beam.z + span * 0.5;
                if (beam.edgeAlignment === 'start') {
                    min = beam.z;
                    max = beam.z + span;
                } else if (beam.edgeAlignment === 'end') {
                    min = beam.z - span;
                    max = beam.z;
                }
                assert.ok(trap.origin.z < min - TILE_SIZE * 0.12 ||
                    trap.origin.z > max + TILE_SIZE * 0.12,
                    'side-wall dart launcher must be moved away from a horizontal beam crossbar');
            }
        }
    }
    assert.ok(plan.targetDensity >= 0.10 && plan.targetDensity <= 0.30);
    assert.ok(plan.selectedZoneCount <= Math.floor(plan.eligibleZoneCount * 0.30 + 1e-9) ||
        plan.eligibleZoneCount < 4);
    if (plan.eligibleZoneCount >= 4) {
        assert.ok(plan.selectedZoneCount >= Math.ceil(plan.eligibleZoneCount * 0.10),
            'every level with enough eligible zones must meet the 10% minimum');
    }
    assert.equal(plan.typeId, 'wall-dart');

    const seenIds = new Set();
    const occupiedPaths = new Set();
    for (const trap of plan.traps) {
        assert.ok(!seenIds.has(trap.id), 'trap IDs must be unique');
        seenIds.add(trap.id);
        assert.equal(trap.typeId, 'wall-dart');
        assert.ok(hazards.VARIANTS[trap.variantId]);
        assert.ok(trap.zoneId !== 'room:' + dungeon.startRoom.id,
            'the starting room must never receive a trap');
        assert.ok(trap.pathCells.length >= hazards.DEFAULTS.minRayTiles);
        assert.ok(trap.pathCells.length <= hazards.DEFAULTS.maxRayTiles);
        assert.ok(Number.isFinite(trap.origin.x) && Number.isFinite(trap.origin.z));
        assert.ok(Math.abs(Math.hypot(trap.direction.x, trap.direction.z) - 1) < 1e-9);

        for (let index = 0; index < trap.pathCells.length; index++) {
            const cell = trap.pathCells[index];
            assert.ok(isFloor(dungeon.grid, cell.x, cell.y),
                'the entire dart lane must lie over existing walkable floor');
            if (index > 0) {
                const previous = trap.pathCells[index - 1];
                assert.equal(cell.x - previous.x, trap.direction.x);
                assert.equal(cell.y - previous.y, trap.direction.z);
            }
            const key = cell.x + ':' + cell.y;
            assert.ok(!occupiedPaths.has(key),
                'two planned darts must not use the same flight lane');
            occupiedPaths.add(key);
        }

        const first = trap.pathCells[0];
        let wallX = first.x;
        let wallY = first.y;
        if (trap.side === 'top') wallY--;
        else if (trap.side === 'bottom') wallY++;
        else if (trap.side === 'left') wallX--;
        else if (trap.side === 'right') wallX++;
        else assert.fail('unknown wall side: ' + trap.side);
        assert.ok(!isFloor(dungeon.grid, wallX, wallY),
            'the launcher must be mounted at a real exposed wall edge');

        const portalClearance = TILE_SIZE * hazards.DEFAULTS.portalClearanceTiles;
        for (const cell of trap.pathCells) {
            const dx = (cell.x + 0.5) * TILE_SIZE - dungeon.portal.x;
            const dz = (cell.y + 0.5) * TILE_SIZE - dungeon.portal.y;
            assert.ok(Math.hypot(dx, dz) >= portalClearance,
                'dart lanes must not intersect the portal safe zone');
        }
    }

    const selectedZoneIds = new Set(plan.selectedZoneIds);
    const pitKeys = new Set(pitPlan.blockedTileKeys);
    assert.equal(pitKeys.size, pitPlan.traps.length,
        'each fatal pit must reserve exactly one unique floor tile');
    assert.ok(upperWallSegments.every(segment => segment.side === 'top'),
        'pit exclusions must include only upper-wall runs');
    assert.ok(hazards.allRoomsReachableWithoutPits(
        dungeon.grid, dungeon.rooms, dungeon.startRoom, dungeon.portalRoom, pitKeys
    ), 'every room and the portal must remain reachable when pit tiles are treated as blocked');

    for (const pit of pitPlan.traps) {
        assert.equal(pit.typeId, 'falling-floor');
        assert.equal(pit.variantId, 'cracked_stone');
        assert.ok(pit.approach &&
            Number.isInteger(pit.approach.connectionIndex) &&
            pit.approach.depth >= 1 && pit.approach.depth <= 2 &&
            pit.approach.lateralOffset === 0,
            'each pit must occupy the centreline just inside a real room doorway');
        const doorwayConnection = dungeon.connections[pit.approach.connectionIndex];
        assert.ok(doorwayConnection &&
            (doorwayConnection.from === pit.roomId || doorwayConnection.to === pit.roomId),
            'the doorway approach must belong to a connection touching the same room');
        const doorwayRoom = dungeon.rooms.find(room => room.id === pit.roomId);
        const expectedDoorwayTile = {
            right: [doorwayRoom.x + doorwayRoom.w - 1 - pit.approach.depth, doorwayRoom.cy],
            left: [doorwayRoom.x + pit.approach.depth, doorwayRoom.cy],
            bottom: [doorwayRoom.cx, doorwayRoom.y + doorwayRoom.h - 1 - pit.approach.depth],
            top: [doorwayRoom.cx, doorwayRoom.y + pit.approach.depth]
        }[pit.approach.side];
        assert.ok(expectedDoorwayTile &&
            pit.tileX === expectedDoorwayTile[0] &&
            pit.tileY === expectedDoorwayTile[1],
            'the pit must be on a passage line near a doorway, not in a hall corner or beside a wall');
        assert.ok(selectedZoneIds.has(pit.zoneId),
            'pits must share an already selected hazard zone, not increase total zone density');
        assert.notEqual(pit.roomId, dungeon.startRoom.id, 'the start room must stay safe');
        assert.notEqual(pit.roomId, dungeon.portalRoom.id, 'the portal room must stay safe');
        assert.equal(dungeon.grid[pit.tileY]?.[pit.tileX], 1);
        assert.ok(!upperWallSegments.some(segment =>
            hazards.tileOverlapsUpperWallSegment(
                pit.tileX, pit.tileY, TILE_SIZE, segment
            )
        ), 'a pit cell and its full-size rim must stay outside upper-wall art/contact space');
        assert.ok(dungeonCollision.isBlockedPosition(
            pit.tileX * TILE_SIZE,
            pit.tileY * TILE_SIZE,
            TILE_SIZE,
            TILE_SIZE,
            dungeon.grid,
            { tileSize: TILE_SIZE }
        ) === false, 'the reserved pit tile must be a valid one-character AABB floor cell');

        for (const spawn of monsterSpawns) {
            assert.ok(Math.hypot(pit.tileX - spawn.tileX, pit.tileY - spawn.tileY) >= 1.2,
                'a skeleton must not spawn on or directly beside a fatal pit');
        }
        for (const dart of plan.traps) {
            if (dart.zoneId !== pit.zoneId) continue;
            for (const cell of dart.pathCells) {
                assert.ok(cell.x !== pit.tileX || cell.y !== pit.tileY,
                    'a pit must not occupy the same tile as a dart lane');
            }
        }
    }
    return { plan, pitPlan, dungeon, monsterSpawns };
}

let trapCount = 0;
let pitCount = 0;
let eligibleZones = 0;
for (let seed = 1; seed <= 250; seed++) {
    const result = validatePlan((seed * 7919) >>> 0);
    trapCount += result.plan.traps.length;
    pitCount += result.pitPlan.traps.length;
    eligibleZones += result.plan.eligibleZoneCount;
}

assert.ok(trapCount > 0, 'the generated test batch must contain wall-dart traps');
assert.ok(eligibleZones > 0, 'wall-dart planner must discover eligible rooms/corridors');

assert.equal(
    hazards.segmentIntersectsAabb(0, 32, 120, 32,
        { x: 54, y: 20, width: 12, height: 24 }, 2),
    true,
    'swept projectile collision must detect a fast dart crossing a target between frames'
);
assert.equal(
    hazards.segmentIntersectsAabb(0, 0, 20, 0,
        { x: 54, y: 20, width: 12, height: 24 }, 2),
    false,
    'swept projectile collision must reject a dart that misses the target'
);


class FakeGeometry {
    rotateX() { return this; }
    dispose() {}
}
class FakeMaterial {
    constructor(options) { Object.assign(this, options); }
    dispose() {}
}
class FakeNode {
    constructor(geometry = null, material = null) {
        this.geometry = geometry;
        this.material = material;
        this.position = { x: 0, y: 0, z: 0, set(x, y, z) {
            this.x = x; this.y = y; this.z = z;
        } };
        this.rotation = { x: 0, y: 0, z: 0 };
        this.children = [];
        this.visible = true;
        this.frustumCulled = true;
        this.renderOrder = 0;
    }
    add(child) { this.children.push(child); }
}
class FakeMesh extends FakeNode {}
class FakeGroup extends FakeNode {}
const fakeThree = {
    BoxGeometry: FakeGeometry,
    PlaneGeometry: FakeGeometry,
    CylinderGeometry: FakeGeometry,
    SphereGeometry: FakeGeometry,
    ConeGeometry: FakeGeometry,
    MeshBasicMaterial: FakeMaterial,
    Mesh: FakeMesh,
    Group: FakeGroup
};
const fakeScene = {
    children: [],
    add(node) { this.children.push(node); },
    remove(node) { this.children = this.children.filter(item => item !== node); }
};
let sampleDungeon = null;
let samplePlan = null;
for (let seed = 1; seed <= 25 && !samplePlan?.traps.length; seed++) {
    sampleDungeon = new DungeonGenerator(96, 54, {
        seed: seed * 7919,
        tileSize: TILE_SIZE
    }).generate();
    samplePlan = hazards.createPlan({
        grid: sampleDungeon.grid,
        rooms: sampleDungeon.rooms,
        connections: sampleDungeon.connections,
        startRoom: sampleDungeon.startRoom,
        portal: sampleDungeon.portal,
        tileSize: TILE_SIZE,
        seed: (seed * 7919 ^ 0x51f15e) >>> 0
    });
}
assert.ok(samplePlan?.traps.length, 'runtime sample must contain at least one wall dart');
const sampleTrap = samplePlan.traps[0];
const targetCell = sampleTrap.pathCells[Math.floor(sampleTrap.pathCells.length / 2)];
const target = {
    x: targetCell.x * TILE_SIZE + TILE_SIZE * 0.05,
    y: targetCell.y * TILE_SIZE + TILE_SIZE * 0.05,
    width: TILE_SIZE * 0.9,
    height: TILE_SIZE * 0.9,
    isDead: false,
    canReceiveDamage: true
};
const events = [];
const runtime = hazards.createRuntime(fakeThree, fakeScene, samplePlan, {
    tileSize: TILE_SIZE,
    onEvent: event => events.push(event.type)
});
assert.equal(runtime.inspect().length, samplePlan.traps.length);
let runtimeHits = [];
for (let frame = 0; frame < 240 && !runtimeHits.length; frame++) {
    runtimeHits = runtime.update(100, target);
}
assert.ok(events.includes('warning'), 'launcher must visibly enter its warning phase');
assert.ok(events.includes('fire'), 'launcher must fire after its warning phase');
assert.ok(runtimeHits.length > 0, 'the flying dart must damage a target intersecting its flight lane');
assert.equal(runtimeHits[0].typeId, 'wall-dart');
runtime.dispose();
assert.equal(fakeScene.children.length, 0, 'disposing the trap runtime must remove every scene object');


assert.ok(pitCount > 0, 'the generated test batch must contain fatal falling-floor traps');
const pitRuntimeSample = (() => {
    for (let seed = 1; seed <= 100; seed++) {
        const dungeon = new DungeonGenerator(96, 54, {
            seed: seed * 19081,
            tileSize: TILE_SIZE
        }).generate();
        const wallPlan = hazards.createPlan({
            grid: dungeon.grid,
            rooms: dungeon.rooms,
            connections: dungeon.connections,
            startRoom: dungeon.startRoom,
            portal: dungeon.portal,
            tileSize: TILE_SIZE,
            seed: seed * 31
        });
        const spawns = monsterSpawning.createSpawnPlan({
            grid: dungeon.grid,
            rooms: dungeon.rooms,
            startRoom: dungeon.startRoom,
            tileSize: TILE_SIZE,
            seed: (seed * 19081 ^ 0x9e3779b9) >>> 0
        });
        const pits = hazards.createPitPlan({
            grid: dungeon.grid,
            rooms: dungeon.rooms,
            connections: dungeon.connections,
            startRoom: dungeon.startRoom,
            portal: dungeon.portal,
            portalRoom: dungeon.portalRoom,
            tileSize: TILE_SIZE,
            seed: seed * 79,
            wallDartPlan: wallPlan,
            monsterSpawns: spawns,
            upperWallSegments: buildUpperWallSegments(dungeon.grid)
        });
        if (pits.traps.length) return pits;
    }
    return null;
})();
assert.ok(pitRuntimeSample, 'a runtime test seed must contain at least one pit');

const pitTrap = pitRuntimeSample.traps[0];
const pitTarget = {
    x: pitTrap.tileX * TILE_SIZE,
    y: pitTrap.tileY * TILE_SIZE,
    width: TILE_SIZE,
    height: TILE_SIZE,
    isDead: false
};
const pitEvents = [];
const pitFloorVisibility = [];
const pitScene = {
    children: [],
    add(node) { this.children.push(node); },
    remove(node) { this.children = this.children.filter(item => item !== node); }
};
const pitRuntime = hazards.createPitRuntime(fakeThree, pitScene, pitRuntimeSample, {
    tileSize: TILE_SIZE,
    floorMaterial: new FakeMaterial({ name: 'shared floor surface' }),
    setFloorTileVisible: (tileX, tileY, visible) => pitFloorVisibility.push({ tileX, tileY, visible }),
    onEvent: event => pitEvents.push(event.type)
});
assert.equal(pitRuntime.inspect().length, pitRuntimeSample.traps.length);
assert.equal(pitRuntime.inspect()[0].phase, 'armed');
assert.equal(pitRuntime.inspect()[0].tileVisible, false,
    'a dormant pit must not draw an obvious separate stone plate');
assert.equal(pitRuntime.inspect()[0].shaftVisible, false,
    'a dormant pit must stay covered by the normal floor instance');
assert.equal(pitFloorVisibility.length, 0,
    'the regular floor tile remains visible until the player steps on it');
assert.equal(pitRuntime.setDebugVisible(true), true);
assert.equal(pitRuntime.inspect()[0].debugVisible, true,
    'F3 debug markers must be independently toggleable');

// The opened pit is a featureless black void, not a rendered stone well.
const pitRoot = pitScene.children.find(node => node.name?.includes('concealed falling floor'));
const shaftNode = pitRoot.children.find(node => node.name?.includes('black bottomless pit'));
assert.equal(shaftNode.children.length, 1,
    'the bottomless pit must contain only one flat black void plane');
assert.equal(shaftNode.children[0].material.color, 0x000000,
    'the bottomless pit background must be pure black');

// Half-cell approach starts slow rocking and sound, but not the collapse countdown.
const earlyWarningScene = {
    children: [],
    add(node) { this.children.push(node); },
    remove(node) { this.children = this.children.filter(item => item !== node); }
};
const earlyWarningEvents = [];
const earlyWarningRuntime = hazards.createPitRuntime(fakeThree, earlyWarningScene, pitRuntimeSample, {
    tileSize: TILE_SIZE,
    onEvent: event => earlyWarningEvents.push(event.type)
});
const halfCellAway = {
    x: pitTrap.tileX * TILE_SIZE - TILE_SIZE * 1.5,
    y: pitTrap.tileY * TILE_SIZE,
    width: TILE_SIZE,
    height: TILE_SIZE,
    isDead: false
};
earlyWarningRuntime.update(16, halfCellAway);
assert.equal(earlyWarningRuntime.inspect()[0].phase, 'approaching',
    'the slab must start rocking half a tile before the player reaches it');
assert.equal(earlyWarningRuntime.inspect()[0].timerMs, 0,
    'proximity alone must not start the collapse countdown');
assert.ok(earlyWarningEvents.includes('approach'),
    'approaching the slab must emit the first audible cue');
for (let frame = 0; frame < 9; frame++) earlyWarningRuntime.update(100, halfCellAway);
assert.ok(earlyWarningEvents.includes('rattle'),
    'the rocking warning sound must repeat while the player remains nearby');
const rockingPose = earlyWarningRuntime.inspect()[0];
assert.ok(Math.abs(rockingPose.plateTiltX) > 0.02 ||
    Math.abs(rockingPose.plateTiltZ) > 0.02,
    'the slab must visibly tilt while rocking');
assert.ok(Math.abs(rockingPose.plateOffsetX) > 0.15 ||
    Math.abs(rockingPose.plateOffsetZ) > 0.15,
    'the slab must also shift slowly from side to side');
earlyWarningRuntime.update(16, pitTarget);
assert.equal(earlyWarningRuntime.inspect()[0].phase, 'warning',
    'standing on the tile, not merely approaching, must start the timer');
assert.equal(earlyWarningRuntime.inspect()[0].timerMs, 880,
    'stepping onto the tile starts the full warning countdown');
earlyWarningRuntime.update(16, halfCellAway);
assert.equal(earlyWarningRuntime.inspect()[0].phase, 'approaching',
    'moving off the tile cancels the timer while proximity warning continues');
earlyWarningRuntime.dispose();

let fatalPitHits = [];
for (let frame = 0; frame < 30 && !fatalPitHits.length; frame++) {
    fatalPitHits = pitRuntime.update(100, pitTarget);
}
assert.ok(pitEvents.includes('warning'), 'stepping on the hidden tile must start a warning');
assert.ok(pitEvents.includes('collapse'), 'the warning must lead to a stone collapse');
assert.ok(fatalPitHits.some(hit => hit.fatal && hit.typeId === 'falling-floor'),
    'remaining on the shaking floor until it falls must be fatal after the shaft opens');
assert.equal(pitRuntime.inspect()[0].phase, 'open',
    'the floor slab must disappear and leave an open pit after collapse');
assert.equal(pitFloorVisibility[0].visible, false,
    'the original floor instance must be hidden when the warning starts');
assert.equal(pitRuntime.inspect()[0].shaftVisible, true,
    'the shaft becomes visible only after the stone slab has dropped');
assert.equal(pitRuntime.inspect()[0].tileVisible, false,
    'the moving slab must disappear into the shaft after the drop');
pitRuntime.setDebugVisible(false);
assert.equal(pitRuntime.inspect()[0].debugVisible, false);
pitRuntime.dispose();
assert.equal(pitScene.children.length, 0, 'pit runtime disposal must remove all pit geometry');


const collapseEscapeScene = {
    children: [],
    add(node) { this.children.push(node); },
    remove(node) { this.children = this.children.filter(item => item !== node); }
};
const collapseEscapeRuntime = hazards.createPitRuntime(
    fakeThree, collapseEscapeScene, pitRuntimeSample, { tileSize: TILE_SIZE }
);
const collapseEvents = [];
let collapseEscapeHits = [];
collapseEscapeRuntime.update(100, pitTarget);
for (let frame = 0; frame < 10 && !collapseEvents.includes('collapse'); frame++) {
    collapseEscapeHits = collapseEscapeRuntime.update(100, pitTarget);
    if (collapseEscapeHits.length) break;
    if (collapseEscapeRuntime.inspect()[0].phase === 'collapsing') collapseEvents.push('collapse');
}
assert.equal(collapseEscapeRuntime.inspect()[0].phase, 'collapsing',
    'the pressure plate must commit to its fall after the warning');
const escapedDuringFall = {
    x: pitTarget.x + TILE_SIZE * 2,
    y: pitTarget.y,
    width: TILE_SIZE,
    height: TILE_SIZE,
    isDead: false
};
for (let frame = 0; frame < 6 &&
    collapseEscapeRuntime.inspect()[0].phase === 'collapsing'; frame++) {
    collapseEscapeHits = collapseEscapeRuntime.update(100, escapedDuringFall);
    assert.equal(collapseEscapeHits.length, 0,
        'leaving during the committed fall must save the player');
}
assert.equal(collapseEscapeRuntime.inspect()[0].phase, 'open',
    'the plate must still finish falling after the player escapes');
const steppedIntoOpenPit = collapseEscapeRuntime.update(100, pitTarget);
assert.ok(steppedIntoOpenPit.some(hit => hit.fatal),
    'entering the opened pit must be fatal even after escaping the initial collapse');
collapseEscapeRuntime.dispose();
assert.equal(collapseEscapeScene.children.length, 0);

// A small AABB overlap with the stone rim is not a fall once the character
// centre has cleared the actual shaft.
const rimEscapeScene = {
    children: [],
    add(node) { this.children.push(node); },
    remove(node) { this.children = this.children.filter(item => item !== node); }
};
const rimEscapeRuntime = hazards.createPitRuntime(
    fakeThree, rimEscapeScene, pitRuntimeSample, { tileSize: TILE_SIZE }
);
rimEscapeRuntime.update(100, pitTarget);
for (let frame = 0; frame < 10 &&
    rimEscapeRuntime.inspect()[0].phase !== 'collapsing'; frame++) {
    rimEscapeRuntime.update(100, pitTarget);
}
assert.equal(rimEscapeRuntime.inspect()[0].phase, 'collapsing');
const rimClearedTarget = {
    x: pitTrap.tileX * TILE_SIZE + TILE_SIZE - 6,
    y: pitTrap.tileY * TILE_SIZE,
    width: TILE_SIZE,
    height: TILE_SIZE,
    isDead: false
};
assert.ok(
    rimClearedTarget.x < (pitTrap.tileX + 1) * TILE_SIZE &&
    rimClearedTarget.x + rimClearedTarget.width > pitTrap.tileX * TILE_SIZE,
    'the regression fixture must retain a small AABB overlap with the pit rim'
);
let rimEscapeHits = [];
for (let frame = 0; frame < 6 &&
    rimEscapeRuntime.inspect()[0].phase === 'collapsing'; frame++) {
    rimEscapeHits = rimEscapeRuntime.update(100, rimClearedTarget);
    assert.equal(rimEscapeHits.length, 0,
        'clearing the shaft centre before the plate drops must avoid a fatal hit');
}
assert.equal(rimEscapeRuntime.inspect()[0].phase, 'open');
assert.equal(rimEscapeRuntime.update(100, rimClearedTarget).length, 0,
    'a player outside the open shaft must not die from residual rim overlap');
assert.ok(rimEscapeRuntime.update(100, pitTarget).some(hit => hit.fatal),
    're-entering the actual opening must remain fatal');
rimEscapeRuntime.dispose();
assert.equal(rimEscapeScene.children.length, 0);

const escapeScene = {
    children: [],
    add(node) { this.children.push(node); },
    remove(node) { this.children = this.children.filter(item => item !== node); }
};
const escapeFloorVisibility = [];
const escapeRuntime = hazards.createPitRuntime(fakeThree, escapeScene, pitRuntimeSample, {
    tileSize: TILE_SIZE,
    setFloorTileVisible: (tileX, tileY, visible) => escapeFloorVisibility.push(visible)
});
escapeRuntime.update(100, pitTarget);
const escapedTarget = {
    x: pitTrap.tileX * TILE_SIZE + TILE_SIZE * 2,
    y: pitTrap.tileY * TILE_SIZE,
    width: TILE_SIZE,
    height: TILE_SIZE,
    isDead: false
};
const escapeHits = escapeRuntime.update(100, escapedTarget);
assert.equal(escapeHits.length, 0, 'leaving during the warning must avoid falling into the pit');
assert.equal(escapeRuntime.inspect()[0].phase, 'cooldown',
    'an escaped pressure plate must reset instead of collapsing');
assert.deepEqual(escapeFloorVisibility, [false, true],
    'escaping during the warning must restore the untouched ordinary floor tile');
escapeRuntime.dispose();
assert.equal(escapeScene.children.length, 0);

console.log(
    'PASS: 250 deterministic dungeons; ' + trapCount +
    ' wall-dart instances and ' + pitCount + ' fatal pits planned from ' + eligibleZones +
    ' eligible zones; doorway placement, upper-wall clearance, route safety, spawn clearance, fatal-opening escape, collapse, seed and swept-hit checks passed.'
);

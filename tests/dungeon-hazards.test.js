const assert = require('node:assert/strict');
const WORLD_SCALE = require('../world-scale.js');
const { DungeonGenerator } = require('../dungeon-generator.js');
const hazards = require('../dungeon-hazards.js');

const TILE_SIZE = WORLD_SCALE.TILE_SIZE;
assert.equal(hazards.TYPE_WALL_DART, 'wall-dart');
assert.equal(hazards.DEFAULT_VARIANT, 'iron_single');
assert.equal(hazards.VARIANTS.iron_single.typeId, 'wall-dart');

function isFloor(grid, x, y) {
    return grid[y]?.[x] === 1;
}

function validatePlan(seed) {
    const dungeon = new DungeonGenerator(96, 54, {
        seed,
        tileSize: TILE_SIZE
    }).generate();
    const plan = hazards.createPlan({
        grid: dungeon.grid,
        rooms: dungeon.rooms,
        connections: dungeon.connections,
        startRoom: dungeon.startRoom,
        portal: dungeon.portal,
        portalRoom: dungeon.portalRoom,
        tileSize: TILE_SIZE,
        seed: (seed ^ 0x51f15e) >>> 0
    });
    const repeated = hazards.createPlan({
        grid: dungeon.grid,
        rooms: dungeon.rooms,
        connections: dungeon.connections,
        startRoom: dungeon.startRoom,
        portal: dungeon.portal,
        portalRoom: dungeon.portalRoom,
        tileSize: TILE_SIZE,
        seed: (seed ^ 0x51f15e) >>> 0
    });

    assert.deepEqual(plan, repeated, 'same level seed must reproduce the exact wall-dart plan');
    assert.ok(plan.targetDensity >= 0.10 && plan.targetDensity <= 0.30);
    assert.ok(plan.selectedZoneCount <= Math.floor(plan.eligibleZoneCount * 0.30 + 1e-9) ||
        plan.eligibleZoneCount < 4);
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
    return plan;
}

let trapCount = 0;
let eligibleZones = 0;
for (let seed = 1; seed <= 250; seed++) {
    const plan = validatePlan((seed * 7919) >>> 0);
    trapCount += plan.traps.length;
    eligibleZones += plan.eligibleZoneCount;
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

console.log(
    'PASS: 250 deterministic dungeons; ' + trapCount +
    ' wall-dart instances planned from ' + eligibleZones +
    ' eligible zones; exposed-wall, floor-lane, portal-clearance, seed and swept-hit checks passed.'
);

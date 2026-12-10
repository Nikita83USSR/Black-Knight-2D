const assert = require('node:assert/strict');
const { createPlan } = require('../dungeon-beams.js');
const { DungeonGenerator } = require('../dungeon-generator.js');

function makeGrid(width, height) {
    return Array.from({ length: height }, () => Array(width).fill(0));
}

function carveRoom(grid, room) {
    for (let y = room.y; y < room.y + room.h; y++) {
        for (let x = room.x; x < room.x + room.w; x++) grid[y][x] = 1;
    }
}

function makeHorizontalPassage() {
    const grid = makeGrid(28, 14);
    const rooms = [
        { id: 1, x: 2, y: 3, w: 5, h: 8 },
        { id: 2, x: 21, y: 3, w: 5, h: 8 }
    ];
    rooms.forEach(room => carveRoom(grid, room));
    for (let x = 7; x < 21; x++) {
        for (let y = 6; y <= 8; y++) grid[y][x] = 1;
    }
    return {
        grid, rooms,
        connections: [{ route: [{ x: 4, y: 7 }, { x: 23, y: 7 }] }]
    };
}

function makeVerticalPassage() {
    const grid = makeGrid(18, 28);
    const rooms = [
        { id: 3, x: 5, y: 2, w: 8, h: 5 },
        { id: 4, x: 5, y: 21, w: 8, h: 5 }
    ];
    rooms.forEach(room => carveRoom(grid, room));
    for (let y = 7; y < 21; y++) {
        for (let x = 7; x <= 9; x++) grid[y][x] = 1;
    }
    return {
        grid, rooms,
        connections: [{ route: [{ x: 8, y: 4 }, { x: 8, y: 23 }] }]
    };
}

const horizontal = makeHorizontalPassage();
const horizontalPlan = createPlan({
    ...horizontal,
    tileSize: 64,
    seed: 12345,
    config: { decorateChance: 1 }
});
assert.ok(horizontalPlan.placements.length > 0);
assert.ok(horizontalPlan.placements.every(item => item.axis === 'horizontal'));
assert.ok(horizontalPlan.placements.every(item => item.yaw > 0));
assert.ok(horizontalPlan.placements.every(item => item.variantId.startsWith('beam_')));
for (const item of horizontalPlan.placements) {
    assert.equal(horizontal.grid[item.tileY]?.[item.tileX], 1);
    assert.equal(horizontal.rooms.some(room =>
        item.tileX >= room.x && item.tileX < room.x + room.w &&
        item.tileY >= room.y && item.tileY < room.y + room.h
    ), false);
}

const vertical = makeVerticalPassage();
const verticalPlan = createPlan({
    ...vertical,
    tileSize: 64,
    seed: 67890,
    config: { decorateChance: 1 }
});
assert.ok(verticalPlan.placements.length > 0);
assert.ok(verticalPlan.placements.every(item => item.axis === 'vertical'));
assert.ok(verticalPlan.placements.every(item => item.yaw === 0));
assert.ok(verticalPlan.placements.every(item => item.variantId.startsWith('arch_')));
for (const item of verticalPlan.placements) {
    assert.equal(vertical.grid[item.tileY]?.[item.tileX], 1);
    assert.equal(vertical.rooms.some(room =>
        item.tileX >= room.x && item.tileX < room.x + room.w &&
        item.tileY >= room.y && item.tileY < room.y + room.h
    ), false);
}

const repeatPlan = createPlan({
    ...vertical,
    tileSize: 64,
    seed: 67890,
    config: { decorateChance: 1 }
});
assert.deepEqual(repeatPlan, verticalPlan,
    'the same dungeon seed must reproduce identical beam variants and positions');

const differentSeedPlan = createPlan({
    ...vertical,
    tileSize: 64,
    seed: 67891,
    config: { decorateChance: 1 }
});
assert.notEqual(differentSeedPlan.seed, verticalPlan.seed,
    'the plan records its independent decoration seed');

const clearances = createPlan({
    ...horizontal,
    tileSize: 64,
    seed: 12345,
    torchAnchors: [{ kind: 'corridor', x: 11.5 * 64, z: 7.5 * 64 }],
    hazards: [{ tileX: 13, tileY: 7 }],
    config: { decorateChance: 1 }
});
assert.ok(clearances.placements.every(item =>
    Math.abs(item.x - 11.5 * 64) >= 64 * 0.95
));
assert.ok(clearances.placements.every(item =>
    Math.abs(item.tileX - 13) > 1
));

let generatedPlacementCount = 0;
for (let seed = 1; seed <= 120; seed++) {
    const dungeon = new DungeonGenerator(96, 54, {
        seed: seed * 7919,
        tileSize: 64
    }).generate();
    const plan = createPlan({
        grid: dungeon.grid,
        rooms: dungeon.rooms,
        connections: dungeon.connections,
        tileSize: 64,
        seed: dungeon.seed ^ 0x4245414d
    });
    generatedPlacementCount += plan.placements.length;

    const occupied = new Set();
    for (const item of plan.placements) {
        const key = item.tileX + ':' + item.tileY;
        assert.equal(occupied.has(key), false,
            'a centerline tile must never receive duplicate beams');
        occupied.add(key);
        assert.equal(dungeon.grid[item.tileY]?.[item.tileX], 1,
            'beam anchor must sit on a walkable centerline cell');
        assert.equal(dungeon.rooms.some(room =>
            item.tileX >= room.x && item.tileX < room.x + room.w &&
            item.tileY >= room.y && item.tileY < room.y + room.h
        ), false, 'beam anchor must not be inside a room');
        if (item.axis === 'horizontal') {
            assert.equal(dungeon.grid[item.tileY - 1]?.[item.tileX], 1);
            assert.equal(dungeon.grid[item.tileY + 1]?.[item.tileX], 1);
            assert.notEqual(dungeon.grid[item.tileY - 2]?.[item.tileX], 1);
            assert.notEqual(dungeon.grid[item.tileY + 2]?.[item.tileX], 1);
        } else {
            assert.equal(dungeon.grid[item.tileY]?.[item.tileX - 1], 1);
            assert.equal(dungeon.grid[item.tileY]?.[item.tileX + 1], 1);
            assert.notEqual(dungeon.grid[item.tileY]?.[item.tileX - 2], 1);
            assert.notEqual(dungeon.grid[item.tileY]?.[item.tileX + 2], 1);
        }
    }
}
assert.ok(generatedPlacementCount > 0,
    'sampled generated dungeons should produce wooden support placements');

console.log('PASS: wooden beams use clear, seeded corridor segments and preserve room entrances and junctions.');

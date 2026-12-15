const assert = require('node:assert/strict');
const { DungeonGenerator } = require('../dungeon-generator.js');
const spawning = require('../monster-spawning.js');
const WORLD_SCALE = require('../world-scale.js');

const TILE_SIZE = WORLD_SCALE.TILE_SIZE;
assert.equal(spawning.getRoomTargetCount({ w: 6, h: 6 }), 1, 'compact rooms should receive one skeleton');
assert.equal(spawning.getRoomTargetCount({ w: 6, h: 10 }), 1, 'rooms below the usable area threshold should remain single-monster rooms');
assert.equal(spawning.getRoomTargetCount({ w: 8, h: 8 }), 2, 'rooms with 64 floor cells should receive two skeletons');
assert.equal(spawning.getRoomTargetCount({ w: 10, h: 11 }), 2, 'medium rooms should receive two skeletons');
assert.equal(spawning.getRoomTargetCount({ w: 14, h: 8 }), 3, 'rooms with 112 floor cells should receive three skeletons');
assert.equal(spawning.getRoomTargetCount({ w: 16, h: 13 }), 3, 'large rooms should receive up to three skeletons');
assert.equal(spawning.getRoomTargetCount({ w: 16, h: 13 }, 2), 2, 'per-room maximum must still cap population');

const cases = [
    { width: 64, height: 42, seeds: 120 },
    { width: 68, height: 42, seeds: 120 },
    { width: 96, height: 54, seeds: 120 },
    { width: 80, height: 50, seeds: 120 }
];
let checkedLevels = 0;
let totalMonsters = 0;
let minimumMonsters = Infinity;
let maximumMonsters = 0;
let checkedRooms = 0;
let multiMonsterRooms = 0;
let tripleMonsterRooms = 0;

for (const testCase of cases) {
    for (let seed = 1; seed <= testCase.seeds; seed++) {
        const dungeonSeed = seed * 7919 + testCase.width * 31;
        const dungeon = new DungeonGenerator(testCase.width, testCase.height,
            { seed: dungeonSeed, tileSize: TILE_SIZE }).generate();
        const options = {
            grid: dungeon.grid, rooms: dungeon.rooms, startRoom: dungeon.startRoom,
            tileSize: TILE_SIZE, seed: (dungeon.seed ^ 0x9e3779b9) >>> 0
        };
        const spawns = spawning.createSpawnPlan(options);
        const excludedPortalRoomPlan = spawning.createSpawnPlan({
            ...options,
            excludedRoomIds: [dungeon.portalRoom.id]
        });
        assert.ok(excludedPortalRoomPlan.length > 0,
            'seed ' + dungeonSeed + ': boss room reservation must not remove the rest of the level');
        assert.ok(excludedPortalRoomPlan.every(spawn =>
            spawn.roomId !== dungeon.portalRoom.id
        ), 'seed ' + dungeonSeed + ': portal room must not receive regular mobs');

        const bossSpawnOptions = {
            grid: dungeon.grid,
            room: dungeon.portalRoom,
            portal: dungeon.portal,
            tileSize: TILE_SIZE,
            seed: (dungeon.seed ^ 0x43525953) >>> 0
        };
        const bossSpawn = spawning.createBossSpawn(bossSpawnOptions);
        assert.equal(bossSpawn.roomId, dungeon.portalRoom.id);
        assert.equal(bossSpawn.isBoss, true);
        assert.equal(bossSpawn.monsterType, 'crystal-penitent');
        assert.equal(bossSpawn.footprintWidthTiles, 2);
        assert.equal(bossSpawn.footprintHeightTiles, 2);
        for (let offsetY = 0; offsetY <= 2; offsetY++) {
            for (let offsetX = 0; offsetX <= 2; offsetX++) {
                assert.equal(dungeon.grid[bossSpawn.tileY + offsetY]?.[bossSpawn.tileX + offsetX], 1,
                    'seed ' + dungeonSeed + ': boss requires a safe 3x3 floor patch');
            }
        }
        assert.deepEqual(spawning.createBossSpawn(bossSpawnOptions), bossSpawn,
            'seed ' + dungeonSeed + ': portal boss placement must be deterministic');
        assert.deepEqual(spawning.createSpawnPlan(options), spawns,
            'seed ' + dungeonSeed + ': skeleton placement must be deterministic');
        assert.ok(spawns.length > 0, 'seed ' + dungeonSeed + ': generated level has no skeletons');

        const byRoom = new Map();
        for (const spawn of spawns) {
            assert.notEqual(spawn.roomId, dungeon.startRoom.id,
                'seed ' + dungeonSeed + ': starting room must remain empty');
            assert.equal(dungeon.grid[spawn.tileY]?.[spawn.tileX], 1,
                'seed ' + dungeonSeed + ': spawn must be on walkable floor');
            const room = dungeon.rooms.find(candidate => candidate.id === spawn.roomId);
            assert.ok(room, 'seed ' + dungeonSeed + ': spawn references an unknown room');
            assert.ok(spawn.tileX > room.x && spawn.tileX < room.x + room.w - 1 &&
                spawn.tileY > room.y && spawn.tileY < room.y + room.h - 1,
                'seed ' + dungeonSeed + ': spawn must stay away from room walls');
            assert.ok(Math.hypot(spawn.tileX - room.cx, spawn.tileY - room.cy) >= 2,
                'seed ' + dungeonSeed + ': door / room center clearance was violated');
            for (let offsetY = -1; offsetY <= 1; offsetY++) {
                for (let offsetX = -1; offsetX <= 1; offsetX++) {
                    assert.equal(dungeon.grid[spawn.tileY + offsetY]?.[spawn.tileX + offsetX], 1,
                        'seed ' + dungeonSeed + ': monster has an unsafe 3x3 spawn patch');
                }
            }
            const group = byRoom.get(spawn.roomId) || [];
            group.push(spawn);
            byRoom.set(spawn.roomId, group);
        }

        for (const room of dungeon.rooms) {
            if (room.id === dungeon.startRoom.id) continue;
            const roomSpawns = byRoom.get(room.id) || [];
            const area = room.w * room.h;
            assert.ok(roomSpawns.length >= 1,
                'seed ' + dungeonSeed + ': room ' + room.id + ' was left empty');
            assert.ok(roomSpawns.length <= spawning.getRoomTargetCount(room),
                'seed ' + dungeonSeed + ': room is overpopulated');
            if (area >= 64) {
                assert.ok(roomSpawns.length >= 2,
                    'seed ' + dungeonSeed + ': room ' + room.id + ' has enough area for two skeletons');
            }
            if (area >= 112) {
                assert.equal(roomSpawns.length, 3,
                    'seed ' + dungeonSeed + ': large room ' + room.id + ' should receive three skeletons');
            }
            if (roomSpawns.length >= 2) multiMonsterRooms++;
            if (roomSpawns.length >= 3) tripleMonsterRooms++;
            checkedRooms++;
            for (let first = 0; first < roomSpawns.length; first++) {
                for (let second = first + 1; second < roomSpawns.length; second++) {
                    const a = roomSpawns[first];
                    const b = roomSpawns[second];
                    assert.ok(Math.hypot(a.tileX - b.tileX, a.tileY - b.tileY) >= 2.4,
                        'seed ' + dungeonSeed + ': monsters overlap or spawn too close');
                }
            }
        }
        totalMonsters += spawns.length;
        minimumMonsters = Math.min(minimumMonsters, spawns.length);
        maximumMonsters = Math.max(maximumMonsters, spawns.length);
        checkedLevels++;
    }
}

assert.ok(multiMonsterRooms / checkedRooms >= 0.45,
    'at least 45% of populated rooms should hold multiple skeletons');
assert.ok(tripleMonsterRooms > 0, 'large rooms should receive groups of three skeletons');


const reinforcementDungeon = new DungeonGenerator(64, 42, { seed: 918273, tileSize: TILE_SIZE }).generate();
const reinforcementBossSpawn = spawning.createBossSpawn({
    grid: reinforcementDungeon.grid,
    room: reinforcementDungeon.portalRoom,
    portal: reinforcementDungeon.portal,
    tileSize: TILE_SIZE,
    seed: 88
});
const reinforcementPlayer = {
    x: reinforcementDungeon.portal.x - TILE_SIZE / 2,
    y: reinforcementDungeon.portal.y - TILE_SIZE / 2,
    width: TILE_SIZE,
    height: TILE_SIZE
};
const reinforcementBoss = {
    x: reinforcementBossSpawn.x, y: reinforcementBossSpawn.y,
    width: TILE_SIZE * 2, height: TILE_SIZE * 2
};
const reinforcementOptions = {
    grid: reinforcementDungeon.grid,
    room: reinforcementDungeon.portalRoom,
    player: reinforcementPlayer,
    boss: reinforcementBoss,
    tileSize: TILE_SIZE,
    seed: 0x5245494e
};
const reinforcementPlan = spawning.createBossReinforcementSpawns(reinforcementOptions);
assert.equal(reinforcementPlan.length, 3, 'boss awakening should have one ghost and two skeleton reinforcements');
assert.deepEqual(reinforcementPlan.map(spawn => spawn.monsterType),
    ['floating-ghost', 'ashenWarden', 'ashenWarden']);
assert.deepEqual(spawning.createBossReinforcementSpawns(reinforcementOptions), reinforcementPlan,
    'boss reinforcement positions must be deterministic');
for (const spawn of reinforcementPlan) {
    assert.equal(spawn.roomId, reinforcementDungeon.portalRoom.id);
    assert.equal(spawn.isBossReinforcement, true);
    assert.equal(reinforcementDungeon.grid[spawn.tileY]?.[spawn.tileX], 1);
    assert.ok(spawn.tileX > reinforcementDungeon.portalRoom.x &&
        spawn.tileX < reinforcementDungeon.portalRoom.x + reinforcementDungeon.portalRoom.w - 1);
    assert.ok(spawn.tileY > reinforcementDungeon.portalRoom.y &&
        spawn.tileY < reinforcementDungeon.portalRoom.y + reinforcementDungeon.portalRoom.h - 1);
    for (let oy = -1; oy <= 1; oy++) for (let ox = -1; ox <= 1; ox++) {
        assert.equal(reinforcementDungeon.grid[spawn.tileY + oy]?.[spawn.tileX + ox], 1,
            'reinforcement must have a safe 3x3 floor patch');
    }
}
for (let first = 0; first < reinforcementPlan.length; first++) {
    for (let second = first + 1; second < reinforcementPlan.length; second++) {
        const a = reinforcementPlan[first], b = reinforcementPlan[second];
        assert.ok(Math.hypot(a.tileX - b.tileX, a.tileY - b.tileY) >= 1.25,
            'reinforcements must not overlap or stack');
    }
}


for (let seed = 1; seed <= 24; seed++) {
    const generated = new DungeonGenerator(64, 42, {
        seed: seed * 7919 + 4321,
        tileSize: TILE_SIZE
    }).generate();
    const bossSpawn = spawning.createBossSpawn({
        grid: generated.grid,
        room: generated.portalRoom,
        portal: generated.portal,
        tileSize: TILE_SIZE,
        seed: generated.seed ^ 0x43525953
    });
    const plan = spawning.createBossReinforcementSpawns({
        grid: generated.grid,
        room: generated.portalRoom,
        player: {
            x: generated.portal.x - TILE_SIZE / 2,
            y: generated.portal.y - TILE_SIZE / 2,
            width: TILE_SIZE,
            height: TILE_SIZE
        },
        boss: { x: bossSpawn.x, y: bossSpawn.y, width: TILE_SIZE * 2, height: TILE_SIZE * 2 },
        tileSize: TILE_SIZE,
        seed: generated.seed ^ 0x5245494e
    });
    assert.equal(plan.length, 3,
        'seed ' + generated.seed + ': boss must have one ghost and two skeleton reinforcements');
}

console.log('PASS: ' + checkedLevels + ' procedural levels; start rooms empty; ' +
    checkedRooms + ' populated rooms; ' + multiMonsterRooms + ' rooms with 2+ skeletons; ' +
    tripleMonsterRooms + ' rooms with 3 skeletons; ' + minimumMonsters + '-' + maximumMonsters +
    ' skeletons per level (avg ' + (totalMonsters / checkedLevels).toFixed(1) + ').');

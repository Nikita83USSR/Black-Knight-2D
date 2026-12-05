const assert = require('node:assert/strict');
const { DungeonGenerator } = require('../dungeon-generator.js');
const { isBlockedPosition } = require('../dungeon-collision.js');

const TILE_SIZE = 40;
const PLAYER_SIZE = 48;
const WALL_FACE_VISIBLE_HEIGHT = 64;
const WALL_FOOT_COLLISION_HEIGHT = 6;
const EPSILON = 0.001;
const STEP = 4;

// Mirrors the runtime AABB test: the whole player must stay on the walkable
// 2D floor. Render-only wall faces never become collision meshes.
function isPlayerBlocked(grid, x, y) {
    return isBlockedPosition(x, y, PLAYER_SIZE, PLAYER_SIZE, grid, {
        tileSize: TILE_SIZE,
        upperWallFaceDepth: WALL_FACE_VISIBLE_HEIGHT,
        upperWallFootContact: WALL_FOOT_COLLISION_HEIGHT,
        lowerWallFootContact: WALL_FOOT_COLLISION_HEIGHT,
        epsilon: EPSILON
    });
}


const upperWallFixture = [
    [0, 0, 0, 0, 0, 0],
    [0, 1, 1, 1, 1, 0],
    [0, 1, 1, 1, 1, 0],
    [0, 1, 1, 1, 1, 0],
    [0, 1, 1, 1, 1, 0],
    [0, 1, 1, 1, 1, 0],
    [0, 1, 1, 1, 1, 0],
    [0, 0, 0, 0, 0, 0]
];
assert.equal(isPlayerBlocked(upperWallFixture, 60, 80), false,
    'the upper wall must allow the character body to overlap its inner face');
assert.equal(isPlayerBlocked(upperWallFixture, 60, 62), false,
    'the character must reach the upper wall until the 6px foot strip touches it');
assert.equal(isPlayerBlocked(upperWallFixture, 60, 61.9), true,
    'the upper wall must stop upward movement when the 6px foot strip enters');
assert.equal(isPlayerBlocked(upperWallFixture, 60, 226), false,
    'the player may approach the lower wall until the 6px foot strip reaches it');
assert.equal(isPlayerBlocked(upperWallFixture, 60, 227), true,
    'the lower wall must stop the player before the outward wall volume');
assert.equal(isPlayerBlocked(upperWallFixture, 60, 233), true,
    'the outer floor boundary must still block leaving the dungeon');

function reachableRoomAnchors(width, height, seed) {
    const result = new DungeonGenerator(width, height, { seed, tileSize: TILE_SIZE }).generate();
    const { grid, rooms, startRoom } = result;
    const nx = Math.floor((width * TILE_SIZE - PLAYER_SIZE) / STEP) + 1;
    const ny = Math.floor((height * TILE_SIZE - PLAYER_SIZE) / STEP) + 1;
    const visited = new Uint8Array(nx * ny);
    const queue = new Int32Array(nx * ny);

    const startX = Math.round(((startRoom.cx + 0.5) * TILE_SIZE - PLAYER_SIZE / 2) / STEP);
    const startY = Math.round(((startRoom.cy + 0.5) * TILE_SIZE - PLAYER_SIZE / 2) / STEP);
    const startId = startY * nx + startX;
    assert.ok(!isPlayerBlocked(grid, startX * STEP, startY * STEP),
        'seed ' + seed + ': player spawn is blocked by wall depth');

    let head = 0;
    let tail = 0;
    queue[tail++] = startId;
    visited[startId] = 1;

    while (head < tail) {
        const id = queue[head++];
        const ix = id % nx;
        const iy = Math.floor(id / nx);
        const neighbours = [
            ix > 0 ? id - 1 : -1,
            ix + 1 < nx ? id + 1 : -1,
            iy > 0 ? id - nx : -1,
            iy + 1 < ny ? id + nx : -1
        ];

        for (const nextId of neighbours) {
            if (nextId < 0 || visited[nextId]) continue;
            const x = (nextId % nx) * STEP;
            const y = Math.floor(nextId / nx) * STEP;
            if (isPlayerBlocked(grid, x, y)) continue;
            visited[nextId] = 1;
            queue[tail++] = nextId;
        }
    }

    for (const room of rooms) {
        const x = Math.round(((room.cx + 0.5) * TILE_SIZE - PLAYER_SIZE / 2) / STEP);
        const y = Math.round(((room.cy + 0.5) * TILE_SIZE - PLAYER_SIZE / 2) / STEP);
        assert.ok(visited[y * nx + x],
            'seed ' + seed + ': room ' + room.id + ' is unreachable with the 48x48 player hitbox');
    }

    return { rooms: rooms.length, visited: tail };
}

const cases = [
    { width: 64, height: 42, seeds: 10 },
    { width: 68, height: 42, seeds: 10 },
    { width: 96, height: 54, seeds: 10 },
    { width: 80, height: 50, seeds: 10 }
];

let totalRooms = 0;
let totalVisited = 0;
for (const testCase of cases) {
    for (let seed = 1; seed <= testCase.seeds; seed++) {
        const result = reachableRoomAnchors(
            testCase.width,
            testCase.height,
            seed * 7919 + testCase.width * 31
        );
        totalRooms += result.rooms;
        totalVisited += result.visited;
    }
}

console.log(
    'PASS: ' + cases.reduce((sum, item) => sum + item.seeds, 0) +
    ' dungeons; all room anchors reachable with 48x48 floor AABB and 6px upper- and lower-wall foot contact. ' +
    'Rooms checked: ' + totalRooms + '; average player positions explored: ' +
    Math.round(totalVisited / cases.reduce((sum, item) => sum + item.seeds, 0)) + '.'
);

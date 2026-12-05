const assert = require('node:assert/strict');
const { DungeonGenerator } = require('../dungeon-generator.js');
const { isBlockedPosition } = require('../dungeon-collision.js');

const TILE_SIZE = 40;
const PLAYER_SIZE = 48;
const STEP = 4;

const upperAndLowerBoundary = [
    [0, 0, 0, 0, 0, 0],
    [0, 1, 1, 1, 1, 0],
    [0, 1, 1, 1, 1, 0],
    [0, 1, 1, 1, 1, 0],
    [0, 1, 1, 1, 1, 0],
    [0, 1, 1, 1, 1, 0],
    [0, 1, 1, 1, 1, 0],
    [0, 0, 0, 0, 0, 0]
];

function blocked(grid, x, y) {
    return isBlockedPosition(grid, x, y, PLAYER_SIZE, PLAYER_SIZE, {
        tileSize: TILE_SIZE,
        epsilon: 0.001
    });
}

assert.equal(blocked(upperAndLowerBoundary, 60, 40), false,
    'the player may stand at the upper edge and overlap its shallow visible strip');
assert.equal(blocked(upperAndLowerBoundary, 60, 39.9), true,
    'the player cannot leave the walkable grid beyond the upper wall');
assert.equal(blocked(upperAndLowerBoundary, 60, 232), false,
    'the player may reach the lower edge from inside the room');
assert.equal(blocked(upperAndLowerBoundary, 60, 232.1), true,
    'the player cannot step beyond the lower wall');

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
    assert.ok(!blocked(grid, startX * STEP, startY * STEP),
        'seed ' + seed + ': player spawn is blocked by the floor grid');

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
            if (blocked(grid, x, y)) continue;
            visited[nextId] = 1;
            queue[tail++] = nextId;
        }
    }

    for (const room of rooms) {
        const x = Math.round(((room.cx + 0.5) * TILE_SIZE - PLAYER_SIZE / 2) / STEP);
        const y = Math.round(((room.cy + 0.5) * TILE_SIZE - PLAYER_SIZE / 2) / STEP);
        assert.ok(visited[y * nx + x],
            'seed ' + seed + ': room ' + room.id + ' is unreachable with the 48x48 player AABB');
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
    ' dungeons; all rooms reachable using one 48x48 floor AABB and no directional wall exceptions. ' +
    'Rooms checked: ' + totalRooms + '; average player positions explored: ' +
    Math.round(totalVisited / cases.reduce((sum, item) => sum + item.seeds, 0)) + '.'
);

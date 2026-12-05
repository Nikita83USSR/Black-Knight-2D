const assert = require('node:assert/strict');
const { DungeonGenerator } = require('../dungeon-generator.js');

const TILE_SIZE = 40;
const PLAYER_SIZE = 48;
const WALL_FACE_VISIBLE_HEIGHT = 64;
const WALL_FOOT_COLLISION_HEIGHT = 6;
const EPSILON = 0.001;
const STEP = 4;

// Mirrors the runtime AABB test: the whole player must stay on the walkable
// 2D floor. Render-only wall faces never become collision meshes.
function isPlayerBlocked(grid, x, y) {
    const height = grid.length;
    const width = grid[0].length;
    const left = Math.floor((x + EPSILON) / TILE_SIZE);
    const right = Math.floor((x + PLAYER_SIZE - EPSILON) / TILE_SIZE);
    const top = Math.floor((y + EPSILON) / TILE_SIZE);
    const bottom = Math.floor((y + PLAYER_SIZE - EPSILON) / TILE_SIZE);

    for (let ty = top; ty <= bottom; ty++) {
        for (let tx = left; tx <= right; tx++) {
            if (ty < 0 || ty >= height || tx < 0 || tx >= width) return true;
            if (grid[ty][tx] !== 1) return true;
        }
    }

    // Match runtime: only the bottom 6px foot strip contacts the upper
    // wall face, allowing the rest of the sprite to overlap its rendering.
    // The lower wall stays render-only; the full floor AABB remains authoritative.
    const feetTop = y + PLAYER_SIZE - WALL_FOOT_COLLISION_HEIGHT;
    const feetBottom = y + PLAYER_SIZE;
    const firstWallRow = Math.max(0, Math.floor((feetTop - WALL_FACE_VISIBLE_HEIGHT) / TILE_SIZE));
    const lastWallRow = Math.min(height - 1, Math.floor((feetBottom - EPSILON) / TILE_SIZE));
    for (let wallY = firstWallRow; wallY <= lastWallRow; wallY++) {
        const row = grid[wallY];
        const above = wallY > 0 ? grid[wallY - 1] : null;
        if (!row) continue;

        const faceTop = wallY * TILE_SIZE;
        const faceBottom = faceTop + WALL_FACE_VISIBLE_HEIGHT;
        if (feetTop >= faceBottom || feetBottom <= faceTop) continue;

        for (let tx = left; tx <= right; tx++) {
            if (row[tx] !== 1 || (above && above[tx] === 1)) continue;
            const cellLeft = tx * TILE_SIZE;
            const cellRight = cellLeft + TILE_SIZE;
            if (x < cellRight && x + PLAYER_SIZE > cellLeft) return true;
        }
    }
    return false;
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
assert.equal(isPlayerBlocked(upperWallFixture, 60, 232), false,
    'the lower wall must not add a collision before the outer floor boundary');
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
    ' dungeons; all room anchors reachable with 48x48 floor AABB and 6px upper-wall foot contact. ' +
    'Rooms checked: ' + totalRooms + '; average player positions explored: ' +
    Math.round(totalVisited / cases.reduce((sum, item) => sum + item.seeds, 0)) + '.'
);

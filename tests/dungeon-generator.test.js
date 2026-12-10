const assert = require('node:assert/strict');
const WORLD_SCALE = require('../world-scale.js');
const { DungeonGenerator } = require('../dungeon-generator.js');

function countLongVerticalRuns(result) {
    return result.connections.filter(connection => {
        const [start, corner] = connection.route || [];
        if (!start || !corner || start.x !== corner.x) return false;
        const minY = Math.min(start.y, corner.y);
        const maxY = Math.max(start.y, corner.y);
        let freeTiles = 0;
        for (let y = minY; y <= maxY; y++) {
            if (!result.rooms.some(room =>
                start.x >= room.x && start.x < room.x + room.w &&
                y >= room.y && y < room.y + room.h
            )) freeTiles++;
        }
        return freeTiles >= 8;
    }).length;
}

const TILE_SIZE = WORLD_SCALE.TILE_SIZE;
const PLAYER_SIZE = WORLD_SCALE.CHARACTER_WORLD_SIZE;
const COLLISION_INSET = PLAYER_SIZE * 0.0625;

function playerCanOccupyTileCenter(grid, tileX, tileY) {
    const centerX = (tileX + 0.5) * TILE_SIZE;
    const centerY = (tileY + 0.5) * TILE_SIZE;
    const left = centerX - PLAYER_SIZE / 2 + COLLISION_INSET;
    const right = centerX + PLAYER_SIZE / 2 - COLLISION_INSET;
    const top = centerY - PLAYER_SIZE / 2 + COLLISION_INSET;
    const bottom = centerY + PLAYER_SIZE / 2 - COLLISION_INSET;
    const minX = Math.floor(left / TILE_SIZE);
    const maxX = Math.floor((right - 1e-6) / TILE_SIZE);
    const minY = Math.floor(top / TILE_SIZE);
    const maxY = Math.floor((bottom - 1e-6) / TILE_SIZE);

    for (let y = minY; y <= maxY; y++) {
        for (let x = minX; x <= maxX; x++) {
            if (!grid[y] || grid[y][x] !== 1) return false;
        }
    }
    return true;
}

function floodFillWalkable(grid, startX, startY) {
    const height = grid.length;
    const width = grid[0].length;
    const visited = Array.from({ length: height }, () => Array(width).fill(false));
    const queue = [[startX, startY]];
    visited[startY][startX] = true;
    let head = 0;
    let count = 0;

    while (head < queue.length) {
        const [x, y] = queue[head++];
        count++;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const nx = x + dx;
            const ny = y + dy;
            if (nx < 0 || nx >= width || ny < 0 || ny >= height) continue;
            if (visited[ny][nx] || grid[ny][nx] !== 1) continue;
            visited[ny][nx] = true;
            queue.push([nx, ny]);
        }
    }
    return { visited, count };
}

function assertDungeon(width, height, seed) {
    const result = new DungeonGenerator(width, height, {
        seed,
        tileSize: TILE_SIZE,
        enableLongVerticalLinks: true
    }).generate();
    const { grid, rooms, startRoom, portalRoom, portal } = result;

    assert.ok(rooms.length >= 8, "seed " + seed + ": expected >=8 rooms, got " + rooms.length);
    assert.ok(rooms.every(room => room.shape === "rectangle"),
        "seed " + seed + ": room is not a clean rectangle");
    assert.ok(result.connections.some(edge => edge.kind === "loop"), "seed " + seed + ": no alternate route was created");
    const experimentalLinks = result.connections.filter(edge =>
        edge.routeStyle === "long-vertical"
    );
    assert.ok(experimentalLinks.length <= 2,
        "seed " + seed + ": no more than two experimental vertical links per level");
    for (const edge of experimentalLinks) {
        assert.equal(edge.kind, "loop");
        assert.equal(edge.route[0].x, edge.route[1].x,
            "seed " + seed + ": experimental route must begin with a vertical leg");
        assert.equal(countLongVerticalRuns({
            rooms: result.rooms,
            connections: [edge]
        }), 1,
        "seed " + seed + ": experimental route must expose a long clear vertical run");
    }
    for (const edge of result.connections) {
        assert.equal(edge.route.length, 3, "seed " + seed + ": corridor should have one clean elbow");
        for (let i = 1; i < edge.route.length; i++) {
            const a = edge.route[i - 1], b = edge.route[i];
            assert.ok(a.x === b.x || a.y === b.y, "seed " + seed + ": corridor segment is not axis-aligned");
        }
    }
    assert.ok(startRoom.id !== portalRoom.id, "seed " + seed + ": portal overlaps start room");
    assert.ok(Math.hypot(startRoom.cx - portalRoom.cx, startRoom.cy - portalRoom.cy) >= 8,
        "seed " + seed + ": portal is too close to spawn");
    assert.equal(grid.length, height);
    assert.ok(grid.every(row => row.length === width));

    const { visited, count } = floodFillWalkable(grid, startRoom.cx, startRoom.cy);
    const totalFloor = grid.reduce((sum, row) => sum + row.filter(cell => cell === 1).length, 0);
    assert.equal(count, totalFloor, "seed " + seed + ": there are isolated floor cells");

    for (const room of rooms) {
        assert.equal(grid[room.cy][room.cx], 1, "seed " + seed + ": room " + room.id + " anchor is not floor");
        assert.ok(visited[room.cy][room.cx], "seed " + seed + ": room " + room.id + " is disconnected");
        assert.ok(playerCanOccupyTileCenter(grid, room.cx, room.cy),
            "seed " + seed + ": 64x64 player cannot stand in room " + room.id);
    }

    assert.ok(visited[portalRoom.cy][portalRoom.cx], "seed " + seed + ": portal room is unreachable");
    assert.ok(playerCanOccupyTileCenter(grid, portalRoom.cx, portalRoom.cy),
        "seed " + seed + ": player cannot stand at portal");
    assert.equal(portal.x, (portalRoom.cx + 0.5) * TILE_SIZE);
    assert.equal(portal.y, (portalRoom.cy + 0.5) * TILE_SIZE);

    // A second generation with the same seed must be byte-for-byte identical.
    const repeat = new DungeonGenerator(width, height, {
        seed,
        tileSize: TILE_SIZE,
        enableLongVerticalLinks: true
    }).generate();
    assert.deepEqual(repeat.grid, grid, "seed " + seed + ": generation is not deterministic");
    assert.deepEqual(repeat.connections, result.connections, "seed " + seed + ": topology is not deterministic");

    // The experiment can reroute optional loops, but cannot alter room placement,
    // the spanning tree, or the number of additional loop connections.
    const legacy = new DungeonGenerator(width, height, {
        seed,
        tileSize: TILE_SIZE,
        enableLongVerticalLinks: false
    }).generate();
    assert.deepEqual(legacy.rooms, rooms,
        "seed " + seed + ": the experiment must not change room placement");
    assert.equal(legacy.connections.length, result.connections.length,
        "seed " + seed + ": the experiment must preserve the connection count");
    assert.equal(
        legacy.connections.filter(edge => edge.kind === "tree").length,
        result.connections.filter(edge => edge.kind === "tree").length,
        "seed " + seed + ": the spanning tree must remain unchanged"
    );
    assert.equal(
        legacy.connections.filter(edge => edge.kind === "loop").length,
        result.connections.filter(edge => edge.kind === "loop").length,
        "seed " + seed + ": the amount of optional loops must remain unchanged"
    );
    return {
        rooms: rooms.length,
        experimentalLinks: experimentalLinks.length,
        longVerticalRuns: countLongVerticalRuns(result),
        legacyLongVerticalRuns: countLongVerticalRuns(legacy)
    };
}

const cases = [
    { width: 64, height: 42, seeds: 300 },
    { width: 68, height: 42, seeds: 300 },
    { width: 96, height: 54, seeds: 200 },
    { width: 80, height: 50, seeds: 200 }
];

let totalSeeds = 0;
let minRooms = Infinity;
let maxRooms = 0;
let roomSum = 0;
let experimentalLinkSum = 0;
let longVerticalRunSum = 0;
let legacyLongVerticalRunSum = 0;
for (const testCase of cases) {
    for (let seed = 1; seed <= testCase.seeds; seed++) {
        const metrics = assertDungeon(
            testCase.width, testCase.height, seed * 7919 + testCase.width * 31
        );
        minRooms = Math.min(minRooms, metrics.rooms);
        maxRooms = Math.max(maxRooms, metrics.rooms);
        roomSum += metrics.rooms;
        experimentalLinkSum += metrics.experimentalLinks;
        longVerticalRunSum += metrics.longVerticalRuns;
        legacyLongVerticalRunSum += metrics.legacyLongVerticalRuns;
        totalSeeds++;
    }
}
assert.ok(experimentalLinkSum > 0,
    "the 1000-seed sample should produce safe experimental vertical links");
assert.ok(longVerticalRunSum > legacyLongVerticalRunSum,
    "the experiment should increase long vertical runs compared with the legacy generator");

console.log("PASS: " + totalSeeds + " seeded dungeons; " + cases.length +
    " world sizes; " + minRooms + "-" + maxRooms + " rooms (avg " +
    (roomSum / totalSeeds).toFixed(1) + ").");
console.log("PASS: " + experimentalLinkSum + " safe long-vertical links; " +
    longVerticalRunSum + " total long vertical runs vs " +
    legacyLongVerticalRunSum + " in legacy mode.");
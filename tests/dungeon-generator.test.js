"use strict";
const assert = require("node:assert/strict");
const { DungeonGenerator } = require("../dungeon-generator.js");
const TILE = 40;
const PLAYER_W = 48;
const PLAYER_H = 48;

function validateConnected(grid, start) {
    const h = grid.length, w = grid[0].length;
    const seen = new Uint8Array(w * h);
    const queue = [start.y * w + start.x];
    seen[queue[0]] = 1;
    let head = 0, floor = 0, reached = 0;
    for (const row of grid) for (const cell of row) if (cell !== 0) floor++;
    while (head < queue.length) {
        const index = queue[head++];
        reached++;
        const x = index % w, y = Math.floor(index / w);
        for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
            const nx = x + dx, ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            const ni = ny * w + nx;
            if (seen[ni] || grid[ny][nx] === 0) continue;
            seen[ni] = 1;
            queue.push(ni);
        }
    }
    return { connected: reached === floor, floor, reached };
}
function make(width, height, seed) {
    return new DungeonGenerator(width, height, 8, 14, { seed, tileSize: TILE }).generate();
}

const dimensions = [[96,54],[104,60],[128,72],[80,48]];
let runs = 0, minRooms = Infinity, maxRooms = 0, minPortalDistance = Infinity, minLoops = Infinity;
for (const [width, height] of dimensions) {
    for (let seed = 1; seed <= 250; seed++) {
        const result = make(width, height, seed);
        runs++;
        assert.ok(result.rooms.length >= 6, "too few rooms at " + width + "x" + height + ", seed " + seed);
        assert.notEqual(result.startRoom.id, result.portalRoom.id, "start and portal room are identical at seed " + seed);
        assert.ok(result.stats.portalDistanceTiles >= 24, "portal is too close to spawn at seed " + seed);
        assert.equal(result.startRoom.role, "start", "start-room role missing at seed " + seed);
        assert.equal(result.portalRoom.role, "portal", "portal-room role missing at seed " + seed);
        assert.equal(result.stats.roomCount, result.rooms.length, "room count metadata mismatch at seed " + seed);
        assert.ok(result.connections.length >= result.rooms.length - 1, "room graph disconnected at seed " + seed);

        for (let i = 0; i < result.rooms.length; i++) {
            for (let j = i + 1; j < result.rooms.length; j++) {
                const a = result.rooms[i];
                const b = result.rooms[j];
                const separated = a.x + a.w <= b.x || b.x + b.w <= a.x ||
                    a.y + a.h <= b.y || b.y + b.h <= a.y;
                assert.ok(separated, "rooms overlap at seed " + seed);
            }
        }
        assert.ok(result.stats.loopCount >= 1, "no alternate loop at seed " + seed);
        assert.equal(result.stats.floorTiles, result.stats.reachableTiles, "isolated floor at seed " + seed);
        assert.ok(validateConnected(result.grid, result.startTile).connected, "grid disconnected at seed " + seed);
        assert.notEqual(result.grid[result.startTile.y][result.startTile.x], 0, "start in wall at seed " + seed);
        assert.notEqual(result.grid[result.portal.tileY][result.portal.tileX], 0, "portal in wall at seed " + seed);
        const route = DungeonGenerator.validatePlayerRoute(result, PLAYER_W, PLAYER_H, TILE);
        assert.ok(route.reachable, "player AABB cannot reach portal at " + width + "x" + height + ", seed " + seed);
        minRooms = Math.min(minRooms, result.rooms.length);
        maxRooms = Math.max(maxRooms, result.rooms.length);
        minPortalDistance = Math.min(minPortalDistance, result.stats.portalDistanceTiles);
        minLoops = Math.min(minLoops, result.stats.loopCount);
    }
}
for (const [width, height] of dimensions) {
    const a = make(width, height, 0xB1AC + width);
    const b = make(width, height, 0xB1AC + width);
    assert.deepEqual(a.grid, b.grid);
    assert.deepEqual(a.portal, b.portal);
    assert.deepEqual(a.rooms, b.rooms);
}
console.log(JSON.stringify({
    status: "PASS", runs, dimensions, minRooms, maxRooms,
    minPortalDistanceTiles: minPortalDistance, minExtraLoops: minLoops,
    deterministicSeeds: "PASS"
}, null, 2));

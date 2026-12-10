const assert = require('node:assert/strict');
const {
    getNorthWallTorchAnchors,
    getSouthWallTorchAnchors,
    getCorridorWallTorchAnchors
} = require('../dungeon-decoration.js');

function makeGrid(width, height) {
    return Array.from({ length: height }, () => Array(width).fill(0));
}

// A room with a three-tile doorway through its upper edge. The two remaining
// wall segments must receive fixtures at their centers, never over the opening.
const splitGrid = makeGrid(16, 12);
for (let y = 3; y < 9; y++) {
    for (let x = 2; x < 14; x++) splitGrid[y][x] = 1;
}
for (let x = 7; x <= 9; x++) splitGrid[2][x] = 1;
const splitRoom = { id: 4, x: 2, y: 3, w: 12, h: 6, cx: 8, cy: 6 };
const splitAnchors = getNorthWallTorchAnchors(splitGrid, [splitRoom], 40, 43);
assert.equal(splitAnchors.length, 2);
assert.deepEqual(splitAnchors.map(anchor => anchor.tileX), [4, 11]);
assert.ok(splitAnchors.every(anchor => splitGrid[2][anchor.tileX] !== 1));
assert.ok(splitAnchors.every(anchor => anchor.z === 163));
assert.ok(splitAnchors.every(anchor => anchor.direction === 'south_front'));
assert.equal(splitAnchors.filter(anchor => anchor.primary).length, 1);

// A long uninterrupted wall gets a balanced pair.
const longGrid = makeGrid(16, 12);
for (let y = 2; y < 8; y++) {
    for (let x = 2; x < 14; x++) longGrid[y][x] = 1;
}
const longRoom = { id: 8, x: 2, y: 2, w: 12, h: 6, cx: 8, cy: 5 };
const longAnchors = getNorthWallTorchAnchors(longGrid, [longRoom], 40, 43);
assert.equal(longAnchors.length, 2);
assert.deepEqual(longAnchors.map(anchor => anchor.tileX), [5, 9]);
assert.equal(longAnchors[1].x - longAnchors[0].x, 160);

// South-wall sconces mirror the north-wall layout.
const splitSouthAnchors = getSouthWallTorchAnchors(splitGrid, [splitRoom], 40);
assert.equal(splitSouthAnchors.length, 2);
assert.deepEqual(splitSouthAnchors.map(anchor => anchor.tileX), [5, 9]);
assert.ok(splitSouthAnchors.every(anchor => anchor.z === 360));
assert.ok(splitSouthAnchors.every(anchor => anchor.wallSide === 'south'));
assert.ok(splitSouthAnchors.every(anchor => anchor.glowOnly === true));
assert.ok(splitSouthAnchors.every(anchor => anchor.direction === 'south_front'));
assert.ok(splitSouthAnchors.every(anchor => anchor.key.startsWith('room:south:')));
assert.equal(splitSouthAnchors.filter(anchor => anchor.primary).length, 1);

const longSouthAnchors = getSouthWallTorchAnchors(longGrid, [longRoom], 40);
assert.equal(longSouthAnchors.length, 2);
assert.deepEqual(longSouthAnchors.map(anchor => anchor.tileX), [5, 9]);

// A fully open north edge is not a wall.
const openGrid = makeGrid(16, 12);
for (let y = 1; y < 8; y++) {
    for (let x = 2; x < 14; x++) openGrid[y][x] = 1;
}
const openRoom = { id: 9, x: 2, y: 2, w: 12, h: 6, cx: 8, cy: 5 };
assert.deepEqual(getNorthWallTorchAnchors(openGrid, [openRoom], 40, 43), []);

// A fully open south edge must not receive lower-wall fixtures.
const openSouthGrid = makeGrid(16, 12);
for (let y = 2; y < 8; y++) {
    for (let x = 2; x < 14; x++) openSouthGrid[y][x] = 1;
}
for (let x = 2; x < 14; x++) openSouthGrid[8][x] = 1;
const openSouthRoom = { id: 10, x: 2, y: 2, w: 12, h: 6 };
assert.deepEqual(getSouthWallTorchAnchors(openSouthGrid, [openSouthRoom], 40), []);

// Horizontal corridor between two rooms: only the camera-visible north side
// receives front-facing fixtures, evenly spaced, with room cells excluded.
const horizontalGrid = makeGrid(24, 10);
const horizontalRooms = [
    { id: 1, x: 2, y: 2, w: 4, h: 6 },
    { id: 2, x: 18, y: 2, w: 4, h: 6 }
];
for (const room of horizontalRooms) {
    for (let y = room.y; y < room.y + room.h; y++) {
        for (let x = room.x; x < room.x + room.w; x++) horizontalGrid[y][x] = 1;
    }
}
for (let y = 4; y <= 6; y++) {
    for (let x = 6; x < 18; x++) horizontalGrid[y][x] = 1;
}
const horizontalAnchors = getCorridorWallTorchAnchors(
    horizontalGrid, horizontalRooms, 64,
    { northFaceDepth: 43, sideFaceInset: 5, spacingTiles: 5 }
);
assert.equal(horizontalAnchors.length, 2);
assert.deepEqual(horizontalAnchors.map(anchor => anchor.tile), [10, 15]);
assert.ok(horizontalAnchors.every(anchor => anchor.wallSide === 'top'));
assert.ok(horizontalAnchors.every(anchor => anchor.direction === 'south_front'));
assert.ok(horizontalAnchors.every(anchor => anchor.x > 6 * 64 && anchor.x < 18 * 64));
assert.ok(horizontalAnchors.every(anchor => horizontalGrid[Math.floor(anchor.z / 64)]?.[Math.floor(anchor.x / 64)] === 1));
assert.ok(horizontalAnchors.every(anchor => !horizontalRooms.some(room =>
    anchor.x >= room.x * 64 && anchor.x < (room.x + room.w) * 64 &&
    anchor.z >= room.y * 64 && anchor.z < (room.y + room.h) * 64
)));

const horizontalBeamAvoidance = getCorridorWallTorchAnchors(
    horizontalGrid, horizontalRooms, 64,
    {
        northFaceDepth: 43,
        sideFaceInset: 5,
        spacingTiles: 5,
        avoidBeamPlacements: [{
            axis: 'horizontal',
            x: 10.5 * 64,
            z: 5 * 64,
            width: 28,
            height: 144,
            yaw: 0
        }]
    }
);
assert.equal(horizontalBeamAvoidance.length, horizontalAnchors.length,
    'relocating a corridor torch must preserve the fixture count when a clear wall tile exists');
assert.ok(!horizontalBeamAvoidance.some(anchor => anchor.tile === 10),
    'a torch must not remain directly behind a vertical beam support');
assert.ok(horizontalBeamAvoidance.some(anchor =>
    anchor.relocatedFromTile === 10 && anchor.tile !== 10
), 'the blocked torch must move to a nearby tile on the same wall run');
assert.ok(horizontalBeamAvoidance.every(anchor => anchor.wallSide === 'top' &&
    anchor.wallLine === horizontalAnchors[0].wallLine
), 'torch relocation must preserve the exposed wall face and its run');

// Vertical corridor: the left wall faces east and the right wall faces west.
// The ends are joined to rooms, so no front/back cap fixtures are created.
const verticalGrid = makeGrid(24, 24);
const verticalRooms = [
    { id: 3, x: 8, y: 2, w: 7, h: 5 },
    { id: 4, x: 8, y: 18, w: 7, h: 5 }
];
for (const room of verticalRooms) {
    for (let y = room.y; y < room.y + room.h; y++) {
        for (let x = room.x; x < room.x + room.w; x++) verticalGrid[y][x] = 1;
    }
}
for (let y = 7; y < 18; y++) {
    for (let x = 10; x <= 12; x++) verticalGrid[y][x] = 1;
}
const verticalAnchors = getCorridorWallTorchAnchors(
    verticalGrid, verticalRooms, 64,
    { northFaceDepth: 43, sideFaceInset: 5, spacingTiles: 5 }
);
assert.ok(verticalAnchors.length >= 2);
assert.ok(verticalAnchors.every(anchor => anchor.wallSide === 'left' || anchor.wallSide === 'right'));
assert.ok(verticalAnchors.some(anchor => anchor.direction === 'east_right_side'));
assert.ok(verticalAnchors.some(anchor => anchor.direction === 'west_left_side'));
assert.ok(verticalAnchors.every(anchor => verticalGrid[Math.floor(anchor.z / 64)]?.[Math.floor(anchor.x / 64)] === 1));

const blockedVerticalTorch = verticalAnchors[0];
const verticalBeamAvoidance = getCorridorWallTorchAnchors(
    verticalGrid, verticalRooms, 64,
    {
        northFaceDepth: 43,
        sideFaceInset: 5,
        spacingTiles: 5,
        avoidBeamPlacements: [{
            axis: 'vertical',
            x: blockedVerticalTorch.x,
            z: (blockedVerticalTorch.tile + 0.5) * 64,
            width: 160,
            height: 36,
            edgeAlignment: 'center',
            yaw: 0
        }]
    }
);
assert.equal(verticalBeamAvoidance.length, verticalAnchors.length,
    'side-wall torches should relocate without reducing their count where space exists');
assert.ok(!verticalBeamAvoidance.some(anchor =>
    anchor.wallSide === blockedVerticalTorch.wallSide &&
    anchor.tile === blockedVerticalTorch.tile
), 'a side-wall torch must move away from a horizontal beam crossing');
assert.ok(verticalBeamAvoidance.some(anchor =>
    anchor.relocatedFromTile === blockedVerticalTorch.tile
), 'the side-wall torch must be relocated along its original wall run');


// Smoke-test the placement rules against repeatable generated dungeons.
// Every returned point must sit on an actual exposed corridor/room edge.
const { DungeonGenerator } = require('../dungeon-generator.js');
const TILE_SIZE = 64;
for (let seed = 1; seed <= 80; seed++) {
    const dungeon = new DungeonGenerator(96, 54, { seed: seed * 7919, tileSize: TILE_SIZE }).generate();
    const roomPoints = getNorthWallTorchAnchors(
        dungeon.grid, dungeon.rooms, TILE_SIZE, 43
    );
    const southRoomPoints = getSouthWallTorchAnchors(
        dungeon.grid, dungeon.rooms, TILE_SIZE
    );
    const corridorPoints = getCorridorWallTorchAnchors(
        dungeon.grid, dungeon.rooms, TILE_SIZE,
        { northFaceDepth: 43, sideFaceInset: 5.5, spacingTiles: 5, minRunTiles: 5 }
    );

    for (const point of roomPoints) {
        const tileX = Math.floor(point.x / TILE_SIZE);
        const tileY = Math.floor(point.z / TILE_SIZE);
        assert.equal(dungeon.grid[tileY]?.[tileX], 1, 'room anchor must be over floor');
        assert.notEqual(dungeon.grid[tileY - 1]?.[tileX], 1,
            'room anchor must stay on an exposed north wall, never an opening');
    }

    for (const point of southRoomPoints) {
        const tileX = Math.floor(point.x / TILE_SIZE);
        const tileY = Math.floor(point.z / TILE_SIZE);
        assert.equal(dungeon.grid[tileY - 1]?.[tileX], 1,
            'south glow centre must sit directly after the final room floor tile');
        assert.notEqual(dungeon.grid[tileY]?.[tileX], 1,
            'south glow centre must be on an exposed lower contour, not a corridor opening');
        assert.equal(point.wallSide, 'south');
        assert.equal(point.direction, 'south_front');
    }

    for (const point of corridorPoints) {
        const tileX = Math.floor(point.x / TILE_SIZE);
        const tileY = Math.floor(point.z / TILE_SIZE);
        assert.equal(dungeon.grid[tileY]?.[tileX], 1,
            'corridor anchor must project onto walkable floor');
        assert.equal(dungeon.rooms.some(room =>
            tileX >= room.x && tileX < room.x + room.w &&
            tileY >= room.y && tileY < room.y + room.h
        ), false, 'corridor fixtures must not be placed inside a room');
        if (point.wallSide === 'top') {
            assert.notEqual(dungeon.grid[tileY - 1]?.[tileX], 1,
                'front-facing corridor torch must have an exposed north wall');
            assert.equal(point.direction, 'south_front');
        } else if (point.wallSide === 'left') {
            assert.notEqual(dungeon.grid[tileY]?.[tileX - 1], 1,
                'left corridor torch must sit at an exposed west edge');
            assert.equal(point.direction, 'east_right_side');
        } else {
            assert.notEqual(dungeon.grid[tileY]?.[tileX + 1], 1,
                'right corridor torch must sit at an exposed east edge');
            assert.equal(point.direction, 'west_left_side');
        }
    }
}

console.log('PASS: room and corridor torches use exposed walls, fixed spacing and camera-correct views.');

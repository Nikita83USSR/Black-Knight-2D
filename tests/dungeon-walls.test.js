const assert = require('node:assert/strict');
const WORLD_SCALE = require('../world-scale.js');
const { getRuns, getUpperWallSegments, getGothicCameraFraming } = require('../dungeon-walls.js');

const { TILE_SIZE } = WORLD_SCALE;
const grid = [
    [0, 0, 0, 0],
    [0, 1, 1, 0],
    [0, 1, 1, 0],
    [0, 0, 0, 0]
];

const runs = getRuns(grid, TILE_SIZE);
assert.equal(runs.length, 4, 'a 2x2 room has exactly four straight edge runs');
assert.deepEqual(
    runs.map(({ side, startTile, endTile, orientation, length }) =>
        [side, startTile, endTile, orientation, length]),
    [
        ['top', 1, 3, 'horizontal', TILE_SIZE * 2],
        ['right', 1, 3, 'vertical', TILE_SIZE * 2],
        ['bottom', 1, 3, 'horizontal', TILE_SIZE * 2],
        ['left', 1, 3, 'vertical', TILE_SIZE * 2]
    ]
);
assert.deepEqual(
    runs.map(run => run.boundary),
    [TILE_SIZE, TILE_SIZE * 3, TILE_SIZE * 3, TILE_SIZE]
);
assert.ok(runs.every(run =>
    run.length > 0 &&
    Number.isFinite(run.boundary) &&
    !('depth' in run) &&
    !('centerX' in run) &&
    !('centerZ' in run)
), 'wall runs contain only exposed grid edges, not 3D volume dimensions');

const brokenRunGrid = [
    [0, 0, 0, 0, 0],
    [0, 1, 0, 1, 0],
    [0, 1, 0, 1, 0],
    [0, 0, 0, 0, 0]
];
const brokenRuns = getRuns(brokenRunGrid, TILE_SIZE);
assert.equal(brokenRuns.filter(run => run.side === 'top' && run.line === 1).length, 2,
    'a gap in the grid must remain a gap between flat dividers');


const archGrid = Array.from({ length: 22 }, () => Array(18).fill(0));
const rooms = [
    { id: 0, x: 2, y: 2, w: 4, h: 8 },
    { id: 1, x: 10, y: 2, w: 4, h: 7 },
    { id: 2, x: 2, y: 13, w: 4, h: 5 }
];
for (const room of rooms) {
    for (let y = room.y; y < room.y + room.h; y++) {
        for (let x = room.x; x < room.x + room.w; x++) archGrid[y][x] = 1;
    }
}
const upperSegments = getUpperWallSegments(archGrid, 10, {
    maxDepth: 20,
    dividerDepth: 4,
    halfBrickDepth: 2,
    rooms,
    gothicHeightMultiplier: 2.5
});
const gothicSegments = upperSegments.filter(segment => segment.style === 'gothic-arch');
assert.equal(gothicSegments.length, 2,
    'all rooms tied for the smallest north-side Y coordinate receive Gothic walls');
assert.ok(gothicSegments.every(segment => segment.wallDepth === 50),
    'Gothic upper walls keep their original 2.5x visual depth');
assert.ok(gothicSegments.every(segment => segment.wallDepthMultiplier === 2.5));
assert.ok(gothicSegments.every(segment => segment.wallStart === segment.wallFaceEnd - segment.wallDepth),
    'the complete Gothic wall plane is moved north of the room boundary');
assert.ok(gothicSegments.every(segment => segment.wallFaceEnd === rooms[0].y * 10),
    'the room-facing edge of each Gothic wall aligns with the upper room boundary');
assert.ok(gothicSegments.every(segment => segment.footContactLine === rooms[0].y * 10 + 2),
    'the hero stops at the real room edge plus the small masonry overlap');

const cameraWall = {
    ...gothicSegments[0],
    startX: 0,
    endX: 100,
    wallStart: -30,
    wallFaceEnd: 20,
    wallDepth: 50,
    halfBrickDepth: 2,
    footContactLine: 22
};
const cameraPlayerAtWall = { x: 25, y: 12, width: 10, height: 10 };
const cameraFramingAtWall = getGothicCameraFraming(
    [cameraWall], cameraPlayerAtWall, 20, 10, { padding: 2 }
);
assert.equal(cameraFramingAtWall.minTargetZ, -32,
    'the camera limit extends beyond the wall top so it never pins the player below the wall');
assert.equal(cameraFramingAtWall.lookAhead, 29,
    'at the wall, camera look-ahead compensates for the arch height and viewport depth');
const cameraTargetAtWall = cameraPlayerAtWall.y +
    cameraPlayerAtWall.height / 2 - cameraFramingAtWall.lookAhead;
assert.equal(cameraTargetAtWall, -12,
    'the camera target follows the hero with the calculated northward look-ahead');
assert.ok(cameraTargetAtWall > cameraFramingAtWall.minTargetZ,
    'the map limit must not clamp the camera before it can follow the hero');
assert.ok(cameraTargetAtWall - 20 <= cameraWall.wallStart - 2,
    'the full Gothic wall top fits inside the viewport with the requested margin');
const cameraPlayerOneTileAway = { ...cameraPlayerAtWall, y: 22 };
const cameraFramingOneTileAway = getGothicCameraFraming(
    [cameraWall], cameraPlayerOneTileAway, 20, 10, { padding: 2 }
);
assert.ok(cameraFramingOneTileAway.lookAhead > 0 &&
    cameraFramingOneTileAway.lookAhead < cameraFramingAtWall.lookAhead,
    'the camera eases north gradually during the final approach');
const cameraPlayerFarAway = { ...cameraPlayerAtWall, y: 32 };
const cameraFramingFarAway = getGothicCameraFraming(
    [cameraWall], cameraPlayerFarAway, 20, 10, { padding: 2 }
);
assert.equal(cameraFramingFarAway.lookAhead, 0,
    'the camera retains its normal framing until the player approaches the arch');
const cameraPlayerOutsideWall = { ...cameraPlayerAtWall, x: 140 };
assert.equal(getGothicCameraFraming(
    [cameraWall], cameraPlayerOutsideWall, 20, 10, { padding: 2 }
).lookAhead, 0, 'camera look-ahead is restricted to the Gothic wall horizontal span');
const lowerRoomWall = upperSegments.find(segment =>
    segment.line === rooms[2].y && segment.startTile === rooms[2].x
);
assert.equal(lowerRoomWall.style, 'standard',
    'rooms below the map top retain ordinary upper walls');
assert.equal(lowerRoomWall.wallDepth, 20);

assert.deepEqual(getGothicCameraFraming(
    [lowerRoomWall], cameraPlayerAtWall, 20, 10, { padding: 2 }
), { minTargetZ: 20, lookAhead: 0, northmostWallStart: null },
'ordinary walls do not change camera framing');
assert.equal(gothicSegments[0].footContactLine, gothicSegments[0].wallFaceEnd + 2,
    'the walk-on stop line follows the full Gothic wall footprint');

const collision = require('../dungeon-collision.js');
const gothicMove = collision.moveWithWallSlide(
    { x: 25, y: 75, width: 10, height: 10 },
    { dx: 0, dy: -70 },
    archGrid,
    { tileSize: 10, upperWallSegments: [gothicSegments[0]] }
);
assert.equal(gothicMove.y, 12,
    'the hero can use the full room and stops at the Gothic wall on its north boundary');
const ordinarySegments = getUpperWallSegments(archGrid, 10, {
    maxDepth: 20,
    dividerDepth: 4,
    halfBrickDepth: 2
});
const ordinaryTop = ordinarySegments.find(segment =>
    segment.line === rooms[0].y && segment.startTile === rooms[0].x
);
const ordinaryMove = collision.moveWithWallSlide(
    { x: 25, y: 75, width: 10, height: 10 },
    { dx: 0, dy: -70 },
    archGrid,
    { tileSize: 10, upperWallSegments: [ordinaryTop] }
);
assert.equal(ordinaryMove.y, 32,
    'ordinary upper-wall movement remains unchanged');

console.log('PASS: exposed wall runs, topmost Gothic arches, extended walk-on clearance and ordinary walls.');

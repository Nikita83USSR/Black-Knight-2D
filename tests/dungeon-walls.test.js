const assert = require('node:assert/strict');
const WORLD_SCALE = require('../world-scale.js');
const { getRuns, getUpperWallSegments } = require('../dungeon-walls.js');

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
    rooms
});
const gothicSegments = upperSegments.filter(segment => segment.style === 'gothic-arch');
assert.equal(gothicSegments.length, 3,
    'every room with an exposed north wall receives Gothic windows, not only the map top');
assert.ok(gothicSegments.every(segment => segment.wallDepth === 20),
    'Gothic wall depth must remain the same as an ordinary upper wall');
assert.ok(gothicSegments.every(segment => !('wallDepthMultiplier' in segment)),
    'Gothic decoration must not expand the collision or movement footprint');
const lowerRoomWall = upperSegments.find(segment =>
    segment.line === rooms[2].y && segment.startTile === rooms[2].x
);
assert.equal(lowerRoomWall.style, 'gothic-arch',
    'a lower room also receives windows when its north boundary is exposed');
assert.equal(lowerRoomWall.wallDepth, 20);
assert.equal(gothicSegments[0].footContactLine, gothicSegments[0].wallFaceEnd + 2,
    'the walk-on stop line follows the ordinary upper-wall footprint');

const collision = require('../dungeon-collision.js');
const gothicMove = collision.moveWithWallSlide(
    { x: 25, y: 75, width: 10, height: 10 },
    { dx: 0, dy: -60 },
    archGrid,
    { tileSize: 10, upperWallSegments: [gothicSegments[0]] }
);
assert.equal(gothicMove.y, gothicSegments[0].footContactLine - 10,
    'the hero stops at the ordinary upper-wall edge, with no enlarged Gothic strip');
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
    { dx: 0, dy: -60 },
    archGrid,
    { tileSize: 10, upperWallSegments: [ordinaryTop] }
);
assert.equal(gothicMove.y, ordinaryMove.y,
    'Gothic windows must not reduce movement space compared with an ordinary room wall');

console.log('PASS: exposed wall runs, per-room Gothic arches, unchanged wall depth and walkable room area.');

const assert = require('node:assert/strict');
const WORLD_SCALE = require('../world-scale.js');
const { isBlockedPosition, moveWithWallSlide } = require('../dungeon-collision.js');

const TILE_SIZE = WORLD_SCALE.TILE_SIZE;
const PLAYER_SIZE = WORLD_SCALE.CHARACTER_WORLD_SIZE;
const CAMERA_DISTANCE = Math.hypot(WORLD_SCALE.CAMERA_HEIGHT, WORLD_SCALE.CAMERA_DEPTH);
const CAMERA_COS_PITCH = WORLD_SCALE.CAMERA_HEIGHT / CAMERA_DISTANCE;
const settings = { tileSize: TILE_SIZE, epsilon: 0.001 };
const fixture = Array.from({ length: 8 }, (_, y) =>
    Array.from({ length: 6 }, (_, x) => (y >= 1 && y <= 6 && x >= 1 && x <= 5 ? 1 : 0))
);

const insideX = TILE_SIZE * 1.5 - PLAYER_SIZE / 2;
assert.equal(isBlockedPosition(insideX, TILE_SIZE, PLAYER_SIZE, PLAYER_SIZE, fixture, settings), false);
assert.equal(isBlockedPosition(insideX, TILE_SIZE - 0.1, PLAYER_SIZE, PLAYER_SIZE, fixture, settings), true);

const wallDepth = PLAYER_SIZE * WORLD_SCALE.UPPER_WALL_DEPTH_OVER_CHARACTER / CAMERA_COS_PITCH;
const halfBrickDepth = wallDepth / 8 / 2;
const wallFaceEnd = TILE_SIZE + wallDepth;
const wallLine = wallFaceEnd + halfBrickDepth;
assert.ok(Math.abs(wallLine - wallFaceEnd - halfBrickDepth) < 1e-9,
    'the foot stop is half a masonry course below the visible wall face');
const upperWallSegments = [{
    startX: TILE_SIZE * 2 - TILE_SIZE / 12,
    endX: TILE_SIZE * 5 + TILE_SIZE / 12,
    wallStart: TILE_SIZE,
    wallFaceEnd: TILE_SIZE + wallDepth,
    footContactLine: wallLine
}];
const upperWallSettings = { ...settings, upperWallSegments };

// The face begins at the exposed top edge and extends down across the floor.
// The knight reaches its lower visible edge with the feet, while the sprite
// overlaps the masonry face.
const nearWallX = TILE_SIZE * 1.6;
const startY = wallLine + 2 - PLAYER_SIZE;
const approach = moveWithWallSlide(
    { x: nearWallX, y: startY, width: PLAYER_SIZE, height: PLAYER_SIZE },
    { dx: 0, dy: -5 },
    fixture,
    upperWallSettings
);
assert.ok(Math.abs(approach.y - (wallLine - PLAYER_SIZE)) < 1e-9,
    'heels stop half a brick course below the lower visible edge');

const largeStepApproach = moveWithWallSlide(
    { x: nearWallX, y: startY, width: PLAYER_SIZE, height: PLAYER_SIZE },
    { dx: 0, dy: -20 },
    fixture,
    upperWallSettings
);
assert.ok(Math.abs(largeStepApproach.y - (wallLine - PLAYER_SIZE)) < 1e-9,
    'a large frame step still clamps to the lowered heel-contact line');

const retreat = moveWithWallSlide(
    { x: nearWallX, y: wallLine - PLAYER_SIZE, width: PLAYER_SIZE, height: PLAYER_SIZE },
    { dx: 0, dy: 8 },
    fixture,
    upperWallSettings
);
assert.equal(retreat.y, wallLine - PLAYER_SIZE + 8,
    'the knight can retreat from the wall face');

const alongWall = moveWithWallSlide(
    { x: nearWallX, y: wallLine - PLAYER_SIZE, width: PLAYER_SIZE, height: PLAYER_SIZE },
    { dx: 8, dy: 0 },
    fixture,
    upperWallSettings
);
assert.equal(alongWall.x, nearWallX + 8,
    'the knight can move parallel to the wall face');

// The collision span follows the visible run, not the whole AABB width.
// A lateral approach from either side cannot slip into the upper-wall strip.
const sideFootY = upperWallSegments[0].wallStart + PLAYER_SIZE + 4;
const sideStartLeftX = upperWallSegments[0].startX - PLAYER_SIZE / 2 - 10;
const sideEntryLeft = moveWithWallSlide(
    { x: sideStartLeftX, y: sideFootY - PLAYER_SIZE, width: PLAYER_SIZE, height: PLAYER_SIZE },
    { dx: 20, dy: 0 },
    fixture,
    upperWallSettings
);
assert.equal(sideEntryLeft.x, upperWallSegments[0].startX - PLAYER_SIZE / 2,
    'the character cannot enter the wall face laterally from the left');

const sideStartRightX = upperWallSegments[0].endX - PLAYER_SIZE / 2 + 10;
const sideEntryRight = moveWithWallSlide(
    { x: sideStartRightX, y: sideFootY - PLAYER_SIZE, width: PLAYER_SIZE, height: PLAYER_SIZE },
    { dx: -20, dy: 0 },
    fixture,
    upperWallSettings
);
assert.equal(sideEntryRight.x, upperWallSegments[0].endX - PLAYER_SIZE / 2,
    'the character cannot enter the wall face laterally from the right');

const frontSideFootY = wallLine + 20;
const frontSideMovement = moveWithWallSlide(
    { x: sideStartLeftX, y: frontSideFootY - PLAYER_SIZE, width: PLAYER_SIZE, height: PLAYER_SIZE },
    { dx: 20, dy: 0 },
    fixture,
    upperWallSettings
);
assert.equal(frontSideMovement.x, sideStartLeftX + 20,
    'the player can still move around the wall from its room-facing side');

const alreadyInsideWall = moveWithWallSlide(
    { x: nearWallX, y: sideFootY - PLAYER_SIZE, width: PLAYER_SIZE, height: PLAYER_SIZE },
    { dx: 0, dy: -8 },
    fixture,
    upperWallSettings
);
assert.equal(alreadyInsideWall.y, wallLine - PLAYER_SIZE,
    'an existing position inside the wall strip is returned to the room-side contact line');

const outsideRunX = TILE_SIZE * 4.6;
const outsideRun = moveWithWallSlide(
    { x: outsideRunX, y: startY, width: PLAYER_SIZE, height: PLAYER_SIZE },
    { dx: 0, dy: -5 },
    fixture,
    upperWallSettings
);
assert.equal(outsideRun.y, startY - 5,
    'the collision ends with the visible wall run when the player centre leaves it');

const gothicBoundary = TILE_SIZE * 2;
const gothicWallDepth = wallDepth * 2.5;
const gothicWallStart = gothicBoundary - gothicWallDepth;
const gothicFootLine = gothicBoundary + halfBrickDepth;
const gothicGrid = Array.from({ length: 8 }, (_, y) =>
    Array.from({ length: 6 }, (_, x) =>
        (y >= 2 && y <= 6 && x >= 1 && x <= 4 ? 1 : 0)
    )
);
const gothicWall = {
    startX: TILE_SIZE * 2,
    endX: TILE_SIZE * 5,
    wallStart: gothicWallStart,
    wallFaceEnd: gothicBoundary,
    footContactLine: gothicFootLine
};
const gothicSettings = { ...settings, upperWallSegments: [gothicWall] };
const gothicStart = {
    x: TILE_SIZE * 2 + (TILE_SIZE - PLAYER_SIZE) / 2,
    y: gothicBoundary + 20,
    width: PLAYER_SIZE,
    height: PLAYER_SIZE
};
let gothicPosition = { ...gothicStart };
for (let step = 0; step < 60; step++) {
    const next = moveWithWallSlide(
        gothicPosition,
        { dx: 0, dy: -4 },
        gothicGrid,
        gothicSettings
    );
    if (next.y === gothicPosition.y) break;
    gothicPosition = { ...gothicPosition, x: next.x, y: next.y };
}
assert.ok(Math.abs(gothicPosition.y - (gothicFootLine - PLAYER_SIZE)) < 1e-9,
    "small movement steps let the hero's head overlap the Gothic face before the heels reach their contact line");
assert.ok(gothicPosition.y < gothicBoundary,
    'the upper part of the character must visibly overlap the Gothic wall face');
assert.equal(isBlockedPosition(
    gothicPosition.x, gothicPosition.y, PLAYER_SIZE, PLAYER_SIZE,
    gothicGrid, gothicSettings
), false, 'wall-covered grid cells remain traversable while the hero overlaps the facade');
assert.equal(isBlockedPosition(
    gothicPosition.x, gothicWallStart - PLAYER_SIZE - 1, PLAYER_SIZE, PLAYER_SIZE,
    gothicGrid, gothicSettings
), true, 'the hero cannot move fully beyond the far edge of the wall face');

const sideEntryWhileOverlapping = moveWithWallSlide(
    {
        x: gothicWall.startX - PLAYER_SIZE / 2 - 4,
        y: gothicPosition.y,
        width: PLAYER_SIZE,
        height: PLAYER_SIZE
    },
    { dx: 10, dy: 0 },
    gothicGrid,
    gothicSettings
);
assert.equal(sideEntryWhileOverlapping.x, gothicWall.startX - PLAYER_SIZE / 2 - 4,
    'a small lateral step cannot slip into the Gothic wall through uncovered grid cells');

const lowerY = TILE_SIZE * 7 - PLAYER_SIZE;
assert.equal(isBlockedPosition(insideX, lowerY, PLAYER_SIZE, PLAYER_SIZE, fixture, settings), false);
assert.equal(isBlockedPosition(insideX, lowerY + 0.1, PLAYER_SIZE, PLAYER_SIZE, fixture, settings), true);

const verticalWallGrid = Array.from({ length: 8 }, (_, y) =>
    Array.from({ length: 8 }, (_, x) => (y >= 1 && y <= 6 && x >= 1 && x <= 3 ? 1 : 0))
);
const verticalSlide = moveWithWallSlide(
    { x: TILE_SIZE * 2, y: TILE_SIZE * 2, width: PLAYER_SIZE, height: PLAYER_SIZE },
    { dx: TILE_SIZE + 1, dy: 10 },
    verticalWallGrid,
    settings
);
assert.deepEqual(
    { x: verticalSlide.x, y: verticalSlide.y, movedX: verticalSlide.movedX, movedY: verticalSlide.movedY },
    { x: TILE_SIZE * 2, y: TILE_SIZE * 2 + 10, movedX: false, movedY: true }
);

const horizontalWallGrid = Array.from({ length: 8 }, (_, y) =>
    Array.from({ length: 8 }, (_, x) => (y >= 1 && y <= 3 && x >= 1 && x <= 6 ? 1 : 0))
);
const horizontalSlide = moveWithWallSlide(
    { x: TILE_SIZE * 2, y: TILE_SIZE, width: PLAYER_SIZE, height: PLAYER_SIZE },
    { dx: 10, dy: -1 },
    horizontalWallGrid,
    settings
);
assert.deepEqual(
    { x: horizontalSlide.x, y: horizontalSlide.y, movedX: horizontalSlide.movedX, movedY: horizontalSlide.movedY },
    { x: TILE_SIZE * 2 + 10, y: TILE_SIZE, movedX: true, movedY: false }
);

console.log('PASS: upper wall front/side collision, exact heel contact, retreat, along-wall movement and grid collision.');

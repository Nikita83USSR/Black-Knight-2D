const assert = require('node:assert/strict');
const { boundaryRect, faceRect, getSegments, getCorners } = require('../dungeon-walls.js');

assert.deepEqual(boundaryRect(2, 3, 'top'), {
    x: 80, y: 110, width: 40, height: 10
});
assert.deepEqual(boundaryRect(2, 3, 'bottom'), {
    x: 80, y: 160, width: 40, height: 10
});
assert.deepEqual(boundaryRect(2, 3, 'left'), {
    x: 70, y: 120, width: 10, height: 40
});
assert.deepEqual(boundaryRect(2, 3, 'right'), {
    x: 120, y: 120, width: 10, height: 40
});

assert.deepEqual(faceRect(2, 3, 'top'), {
    x: 80, y: 120, width: 40, height: 64,
    direction: 'inner', renderLayer: 'back'
});
assert.deepEqual(faceRect(2, 3, 'bottom'), {
    x: 80, y: 160, width: 40, height: 64,
    direction: 'outer', renderLayer: 'front'
});
assert.equal(faceRect(2, 3, 'left'), null);
assert.equal(faceRect(2, 3, 'right'), null);

const grid = [
    [0, 0, 0, 0],
    [0, 1, 1, 0],
    [0, 1, 1, 0],
    [0, 0, 0, 0]
];
const segments = getSegments(grid);
assert.deepEqual(
    segments.map(({ tileX, tileY, side }) => [tileX, tileY, side]),
    [
        [1, 1, 'top'], [1, 1, 'left'],
        [2, 1, 'top'], [2, 1, 'right'],
        [1, 2, 'bottom'], [1, 2, 'left'],
        [2, 2, 'right'], [2, 2, 'bottom']
    ]
);
assert.ok(segments.filter(item => item.side === 'top').every(item =>
    item.face && item.face.direction === 'inner'
));
assert.ok(segments.filter(item => item.side === 'bottom').every(item =>
    item.face && item.face.direction === 'outer'
));
assert.ok(segments.filter(item => item.side === 'left' || item.side === 'right').every(item =>
    item.face === null
));
assert.ok(segments.every(item => !('fade' in item) && !('shadow' in item)));

console.log('PASS: original wall perimeter, faces, corner blocks and no shadow/fade geometry.');


const corners = getCorners(grid);
assert.deepEqual(
    corners.map(({ tileX, tileY, horizontalSide, verticalSide }) =>
        [tileX, tileY, horizontalSide, verticalSide]
    ),
    [
        [1, 1, 'top', 'left'],
        [2, 1, 'top', 'right'],
        [1, 2, 'bottom', 'left'],
        [2, 2, 'bottom', 'right']
    ]
);
assert.ok(corners.every(corner => corner.width === 10 && corner.height === 10));


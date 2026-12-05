const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const drawCalls = [];
const canvasContext = {
    imageSmoothingEnabled: false,
    fillStyle: '', strokeStyle: '', lineWidth: 1, shadowBlur: 0, shadowColor: '', font: '',
    fillRect(...args) { drawCalls.push(args); }, clearRect() {}, save() {}, restore() {}, translate() {}, scale() {},
    drawImage() {}, beginPath() {}, rect() {}, clip() {}, arc() {}, fill() {}, stroke() {}, fillText() {}
};
const elements = {
    gameCanvas: { width: 0, height: 0, getContext: () => canvasContext },
    'hp-fill': { style: {} },
    'gold-count': { innerText: '' },
    'menu-screen': { classList: { add() {} } },
    'start-btn': { addEventListener(type, handler) { this.clickHandler = handler; } }
};
const windowHandlers = {};
const rafQueue = [];

class MockImage {
    constructor() {
        this.complete = false;
        this.onload = null;
        this.src = '';
    }
}

const context = {
    document: { getElementById: id => elements[id] },
    window: {
        innerWidth: 1366,
        innerHeight: 768,
        addEventListener(type, handler) { windowHandlers[type] = handler; }
    },
    Image: MockImage,
    requestAnimationFrame(callback) { rafQueue.push(callback); },
    alert() {},
    location: { reload() {} },
    console
};

vm.createContext(context);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'dungeon-generator.js'), 'utf8'), context);
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'main.js'), 'utf8'), context);

assert.equal(rafQueue.length, 1, 'game loop did not start');
rafQueue.shift()(1000);
const initialY = vm.runInContext('gameState.player.y', context);
const startRoom = vm.runInContext('gameState.startRoom', context);
const portal = vm.runInContext('gameState.portal', context);
const player = vm.runInContext('gameState.player', context);

assert.ok(startRoom && portal, 'start room or portal was not generated');

const wallFixture = [
    [0, 0, 0, 0],
    [0, 1, 1, 0],
    [0, 1, 1, 0],
    [0, 0, 0, 0]
];
assert.equal(
    vm.runInContext('JSON.stringify(wallEdgesForCell(' + JSON.stringify(wallFixture) + ', 1, 1))', context),
    JSON.stringify(['top', 'left']),
    'walls should exist only on the exposed top and left edges of a floor cell'
);
assert.equal(
    vm.runInContext('JSON.stringify(wallEdgesForCell(' + JSON.stringify(wallFixture) + ', 1, 0))', context),
    JSON.stringify([]),
    'empty space must not generate wall geometry of its own'
);
assert.equal(vm.runInContext('typeof drawWallTile', context), 'undefined',
    'the old solid wall-tile renderer must be removed');

assert.deepEqual(
    JSON.parse(vm.runInContext("JSON.stringify(wallBoundaryRectForSide(2, 3, 'top'))", context)),
    { x: 80, y: 118, width: 40, height: 4 },
    'upper wall boundary/cap must be restored on the perimeter'
);
assert.deepEqual(
    JSON.parse(vm.runInContext("JSON.stringify(wallBoundaryRectForSide(2, 3, 'bottom'))", context)),
    { x: 80, y: 158, width: 40, height: 4 },
    'lower wall boundary/cap must be restored on the perimeter'
);
assert.deepEqual(
    JSON.parse(vm.runInContext("JSON.stringify(wallBoundaryRectForSide(2, 3, 'left'))", context)),
    { x: 78, y: 120, width: 4, height: 40 },
    'left wall boundary must remain visible without a side face'
);
assert.deepEqual(
    JSON.parse(vm.runInContext("JSON.stringify(wallBoundaryRectForSide(2, 3, 'right'))", context)),
    { x: 118, y: 120, width: 4, height: 40 },
    'right wall boundary must remain visible without a side face'
);
assert.deepEqual(
    JSON.parse(vm.runInContext("JSON.stringify(wallFaceRectForSide(2, 3, 'top'))", context)),
    { x: 80, y: 122, width: 40, height: 10, view: 'inner' },
    'upper wall must add its inner side face alongside its restored boundary'
);
assert.deepEqual(
    JSON.parse(vm.runInContext("JSON.stringify(wallFaceRectForSide(2, 3, 'bottom'))", context)),
    { x: 80, y: 162, width: 40, height: 10, view: 'outer' },
    'lower wall must add its outer side face alongside its restored boundary'
);
assert.equal(vm.runInContext("wallFaceRectForSide(2, 3, 'left')", context), null);
assert.equal(vm.runInContext("wallFaceRectForSide(2, 3, 'right')", context), null);

const beforeWallDraw = drawCalls.length;
vm.runInContext("drawWallEdge(2, 3, 'top')", context);
const topWallCalls = drawCalls.slice(beforeWallDraw);
assert.deepEqual(topWallCalls[topWallCalls.length - 1], [80, 118, 40, 4],
    'upper wall boundary must be drawn over the inner face and remain visible');
const beforeSideDraw = drawCalls.length;
vm.runInContext("drawWallEdge(2, 3, 'left')", context);
const sideWallCalls = drawCalls.slice(beforeSideDraw);
assert.deepEqual(sideWallCalls[0], [78, 120, 4, 40],
    'side wall must keep its boundary cap but have no perspective face');
assert.equal(vm.runInContext('gameState.camera.zoom', context), 2, 'camera zoom must be 2x');
assert.notEqual(startRoom.id, vm.runInContext('dungeonData.portalRoom.id', context));
assert.ok(
    Math.hypot(player.x + player.width / 2 - portal.x, player.y + player.height / 2 - portal.y) > 40,
    'portal is too close to the spawn point'
);

elements['start-btn'].clickHandler();
windowHandlers.keydown({ code: 'KeyW' });
for (let frame = 0; frame < 8; frame++) {
    const callback = rafQueue.shift();
    assert.ok(callback, 'game loop did not schedule the next frame');
    callback(1016 + frame * 16);
}

const movedY = vm.runInContext('gameState.player.y', context);
assert.ok(movedY < initialY, 'player did not move after keyboard input');
assert.ok(vm.runInContext('gameState.camera.x', context) <= 0, 'camera escaped left world bound');
assert.ok(vm.runInContext('gameState.camera.y', context) <= 0, 'camera escaped top world bound');

console.log('PASS: game scripts boot, Canvas frame draws, Start works, WASD movement and camera update.');
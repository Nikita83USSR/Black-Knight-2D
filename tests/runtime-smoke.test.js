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
function mockClassList(initial = []) {
    const values = new Set(initial);
    return {
        add(value) { values.add(value); },
        remove(value) { values.delete(value); },
        contains(value) { return values.has(value); }
    };
}

function mockButton() {
    return { addEventListener(type, handler) { this.clickHandler = handler; } };
}

const elements = {
    gameCanvas: { width: 0, height: 0, getContext: () => canvasContext },
    'hp-fill': { style: {} },
    'gold-count': { innerText: '' },
    hud: { classList: mockClassList(['hidden']) },
    'menu-screen': { classList: mockClassList() },
    'main-menu-options': { classList: mockClassList() },
    'settings-screen': { classList: mockClassList(['hidden']) },
    'start-btn': mockButton(),
    'settings-btn': mockButton(),
    'back-btn': mockButton()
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
assert.equal(elements['menu-screen'].classList.contains('hidden'), false,
    'the main menu must be visible on page load');
assert.equal(elements.hud.classList.contains('hidden'), true,
    'the HUD must stay hidden until Start is clicked');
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
    { x: 80, y: 110, width: 40, height: 10 },
    'upper wall perimeter strip must be restored outside the room'
);
assert.deepEqual(
    JSON.parse(vm.runInContext("JSON.stringify(wallBoundaryRectForSide(2, 3, 'bottom'))", context)),
    { x: 80, y: 160, width: 40, height: 10 },
    'lower wall perimeter strip must be restored outside the room'
);
assert.deepEqual(
    JSON.parse(vm.runInContext("JSON.stringify(wallBoundaryRectForSide(2, 3, 'left'))", context)),
    { x: 70, y: 120, width: 10, height: 40 },
    'left wall perimeter must remain visible'
);
assert.deepEqual(
    JSON.parse(vm.runInContext("JSON.stringify(wallBoundaryRectForSide(2, 3, 'right'))", context)),
    { x: 120, y: 120, width: 10, height: 40 },
    'right wall perimeter must remain visible'
);
assert.deepEqual(
    JSON.parse(vm.runInContext("JSON.stringify(wallFaceRectForSide(2, 3, 'top'))", context)),
    { x: 80, y: 120, width: 40, height: 64, fadeY: 84, visibleHeight: 64, fadeHeight: 36, fadeDirection: 'down', view: 'inner' },
    'upper inner wall must project down into the room below its boundary line'
);
assert.deepEqual(
    JSON.parse(vm.runInContext("JSON.stringify(wallFaceRectForSide(2, 3, 'bottom'))", context)),
    { x: 80, y: 160, width: 40, height: 64, fadeY: 224, visibleHeight: 64, fadeHeight: 36, fadeDirection: 'up', view: 'outer' },
    'lower outer wall must start at the boundary and project below it'
);
assert.ok(
    vm.runInContext('WALL_FACE_VISIBLE_HEIGHT > gameState.player.height', context),
    'visible wall height must exceed the character height'
);

const collisionFixture = [
    [0, 0, 0, 0, 0, 0],
    [0, 1, 1, 1, 1, 0],
    [0, 1, 1, 1, 1, 0],
    [0, 1, 1, 1, 1, 0],
    [0, 1, 1, 1, 1, 0],
    [0, 1, 1, 1, 1, 0],
    [0, 1, 1, 1, 1, 0],
    [0, 0, 0, 0, 0, 0]
];
assert.equal(
    vm.runInContext('isBlockedPosition(60, 80, 48, 48, ' + JSON.stringify(collisionFixture) + ')', context),
    false,
    'the hero body may visually overlap the upper wall while the feet remain clear'
);
assert.equal(
    vm.runInContext('isBlockedPosition(60, 62, 48, 48, ' + JSON.stringify(collisionFixture) + ')', context),
    false,
    'the hero may reach the upper wall until the feet touch its far edge'
);
assert.equal(
    vm.runInContext('isBlockedPosition(60, 61.9, 48, 48, ' + JSON.stringify(collisionFixture) + ')', context),
    true,
    'the upper wall stops upward movement as soon as the 6px foot strip enters it'
);
assert.equal(
    vm.runInContext('WALL_FOOT_COLLISION_HEIGHT', context),
    6,
    'upper wall contact must be resolved with the bottom 6px of the hero hitbox'
);
assert.equal(
    vm.runInContext('isBlockedPosition(60, 232, 48, 48, ' + JSON.stringify(collisionFixture) + ')', context),
    false,
    'the lower wall adds no collision beyond the flat floor boundary'
);
assert.equal(
    vm.runInContext('isBlockedPosition(60, 233, 48, 48, ' + JSON.stringify(collisionFixture) + ')', context),
    true,
    'the flat floor boundary still prevents leaving the dungeon'
);
assert.equal(vm.runInContext("wallFaceRectForSide(2, 3, 'left')", context), null);
assert.equal(vm.runInContext("wallFaceRectForSide(2, 3, 'right')", context), null);

const beforeWallDraw = drawCalls.length;
vm.runInContext("drawWallEdge(2, 3, 'top')", context);
const topWallCalls = drawCalls.slice(beforeWallDraw);
assert.ok(topWallCalls.some(call => JSON.stringify(call) === JSON.stringify([80, 110, 40, 10])),
    'upper boundary cap must be drawn in addition to the inner face');
assert.ok(topWallCalls.some(call => JSON.stringify(call) === JSON.stringify([80, 120, 40, 64])),
    'upper inner wall must draw below its boundary line into the room');
assert.ok(topWallCalls.some(call => call[0] === 80 && call[1] >= 84 && call[1] < 120 && call[2] === 40),
    'upper wall shadow must fade above the upper boundary line');
const beforeBottomDraw = drawCalls.length;
vm.runInContext("drawWallEdge(2, 3, 'bottom')", context);
const bottomWallCalls = drawCalls.slice(beforeBottomDraw);
assert.ok(bottomWallCalls.some(call => JSON.stringify(call) === JSON.stringify([80, 160, 40, 64])),
    'lower outer wall must begin at its boundary line and extend downward');
assert.ok(bottomWallCalls.some(call => call[0] === 80 && call[1] >= 224 && call[1] < 260 && call[2] === 40),
    'lower wall continuation must fade farther below the lower boundary');

const beforeSideDraw = drawCalls.length;
vm.runInContext("drawWallEdge(2, 3, 'left')", context);
const sideWallCalls = drawCalls.slice(beforeSideDraw);
assert.ok(sideWallCalls.some(call => JSON.stringify(call) === JSON.stringify([70, 120, 10, 40])),
    'side walls must keep the full perimeter masonry but no extra perspective face');
assert.equal(vm.runInContext('gameState.camera.zoom', context), 2, 'camera zoom must be 2x');
assert.notEqual(startRoom.id, vm.runInContext('dungeonData.portalRoom.id', context));
assert.ok(
    Math.hypot(player.x + player.width / 2 - portal.x, player.y + player.height / 2 - portal.y) > 40,
    'portal is too close to the spawn point'
);

elements['settings-btn'].clickHandler();
assert.equal(elements['main-menu-options'].classList.contains('hidden'), true,
    'opening settings should hide the main menu options');
assert.equal(elements['settings-screen'].classList.contains('hidden'), false,
    'opening settings should show the empty settings screen');

elements['back-btn'].clickHandler();
assert.equal(elements['settings-screen'].classList.contains('hidden'), true,
    'Back should close the settings screen');
assert.equal(elements['main-menu-options'].classList.contains('hidden'), false,
    'Back should restore the main menu options');

elements['start-btn'].clickHandler();
assert.equal(elements['menu-screen'].classList.contains('hidden'), true,
    'Start should hide the menu');
assert.equal(elements.hud.classList.contains('hidden'), false,
    'Start should reveal the game HUD');
assert.equal(vm.runInContext('gameState.running', context), true,
    'Start should activate the game loop');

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
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');

const canvasContext = {
    imageSmoothingEnabled: false,
    fillStyle: '', strokeStyle: '', lineWidth: 1, shadowBlur: 0, shadowColor: '', font: '',
    fillRect() {}, clearRect() {}, save() {}, restore() {}, translate() {}, scale() {},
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
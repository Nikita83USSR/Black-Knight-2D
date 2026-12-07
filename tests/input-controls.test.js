const assert = require('node:assert/strict');
const controls = require('../input-controls.js');

assert.deepEqual(controls.sanitizeSettings(), {
    positionX: 9,
    positionY: 7,
    size: 152,
    opacity: 68
});
assert.deepEqual(controls.sanitizeSettings({
    positionX: -50, positionY: 100, size: 500, opacity: 0
}), {
    positionX: 4,
    positionY: 24,
    size: 188,
    opacity: 35
});
assert.deepEqual(controls.sanitizeSettings({
    positionX: '21', positionY: '12', size: '168', opacity: '92'
}), {
    positionX: 21,
    positionY: 12,
    size: 168,
    opacity: 85
});

assert.equal(controls.sanitizeSettings({ opacity: 100 }).opacity, 85,
    'the controls remain semi-transparent even at the maximum setting');

assert.deepEqual(controls.normalizeMovement(0, 0), { x: 0, y: 0 });
assert.deepEqual(controls.normalizeMovement(0.05, 0.02, 0.12), { x: 0, y: 0 });
const fullRight = controls.normalizeMovement(1, 0, 0.12);
assert.equal(fullRight.x, 1);
assert.equal(fullRight.y, 0);
const diagonal = controls.normalizeMovement(1, 1, 0.12);
assert.ok(Math.abs(Math.hypot(diagonal.x, diagonal.y) - 1) < 1e-9,
    'diagonal input must not move faster than a cardinal direction');
const leftDown = controls.normalizeMovement(-0.7, 0.7, 0.12);
assert.ok(leftDown.x < 0 && leftDown.y > 0);

const smoothed = controls.smoothVector(
    { x: 0, y: 0 }, { x: 1, y: 0 }, 16, 60
);
assert.ok(smoothed.x > 0 && smoothed.x < 1,
    'movement should ramp in smoothly rather than jump to full speed');
const returned = controls.smoothVector(
    smoothed, { x: 0, y: 0 }, 100, 60
);
assert.ok(Math.abs(returned.x) < Math.abs(smoothed.x),
    'the stick should ease back to its neutral position');

const gamepad = {
    connected: true,
    axes: [0.9, 0],
    buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }))
};
gamepad.buttons[0] = { pressed: true, value: 1 };
let state = controls.readGamepadState([gamepad], false);
assert.equal(state.connected, true);
assert.equal(state.attackDown, true);
assert.equal(state.attackPressed, true);
assert.ok(state.movement.x > 0.8);
state = controls.readGamepadState([gamepad], true);
assert.equal(state.attackPressed, false,
    'a held attack button must not auto-repeat');

const dpad = {
    connected: true,
    axes: [0, 0],
    buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }))
};
dpad.buttons[12] = { pressed: true, value: 1 };
dpad.buttons[15] = { pressed: true, value: 1 };
state = controls.readGamepadState([dpad], false);
assert.ok(state.movement.x > 0 && state.movement.y < 0,
    'D-pad should provide movement when the left stick is neutral');
assert.equal(controls.readGamepadState([], false).connected, false);

console.log('PASS: mobile control settings, dead-zone normalization, smooth stick response and gamepad input.');

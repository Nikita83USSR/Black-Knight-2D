const assert = require('node:assert/strict');
const { canMoveDuringAttack, canChainAttack } = require('../player-animation.js');

// Nine-frame PixelLab attack: opening and recovery move; impact frames plant.
assert.deepEqual(
    Array.from({ length: 9 }, (_, frame) => canMoveDuringAttack(frame, 9)),
    [true, true, false, false, false, false, false, true, true]
);

// The five-frame fallback has a single central planted frame.
assert.deepEqual(
    Array.from({ length: 5 }, (_, frame) => canMoveDuringAttack(frame, 5)),
    [true, true, false, true, true]
);

// Tiny/unknown clips must not leave locomotion locked.
assert.deepEqual(
    Array.from({ length: 4 }, (_, frame) => canMoveDuringAttack(frame, 4)),
    [true, true, true, true]
);
assert.equal(canMoveDuringAttack(0, 0), true);
assert.equal(canMoveDuringAttack(100, 9), true);

assert.deepEqual(
    Array.from({ length: 9 }, (_, frame) => canChainAttack(frame, 9)),
    [false, false, false, false, false, false, false, true, true]
);
assert.equal(canChainAttack(2, 5), false,
    'the compact fallback clip cannot chain before its final two frames');
assert.equal(canChainAttack(3, 5), true,
    'the compact fallback clip can chain during its final two frames');
assert.equal(canChainAttack(0, 0), false);

console.log('PASS: attack locomotion windows and faster combo chaining.');

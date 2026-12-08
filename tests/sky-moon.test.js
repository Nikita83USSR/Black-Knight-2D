const assert = require('node:assert/strict');
const { findMoonWindow, CONFIG, getMotionState, getHaloAlpha } = require('../sky-moon.js');

function run() {
    const grid = Array.from({ length: 12 }, () => Array(14).fill(0));
    const room = { x: 5, y: 4, w: 4, h: 4, cx: 6, cy: 5 };
    for (let y = room.y; y < room.y + room.h; y++) {
        for (let x = room.x; x < room.x + room.w; x++) grid[y][x] = 1;
    }

    const selected = findMoonWindow(grid, room);
    assert.ok(selected, 'an empty background cell should be selected');
    assert.equal(grid[selected.cellY][selected.cellX], 0,
        'Moon must be behind a non-walkable cell');
    assert.ok(selected.cellY < room.y,
        'Moon should prefer a background window behind the starting room');

    assert.deepEqual(findMoonWindow(grid, room), selected,
        'Moon anchor must be deterministic');

    const fullGrid = Array.from({ length: 8 }, () => Array(8).fill(1));
    assert.equal(findMoonWindow(fullGrid, { x: 2, y: 2, w: 3, h: 3 }), null,
        'the module must handle a grid with no empty cells');

    assert.equal(CONFIG.widthSegments, 48);
    assert.equal(CONFIG.heightSegments, 32);
    assert.ok(CONFIG.radius <= 32);
    assert.ok(CONFIG.reliefStrength >= 5.0 && CONFIG.reliefStrength <= 5.5);
    assert.ok(CONFIG.cameraParallaxFollow >= 0.92 && CONFIG.cameraParallaxFollow < 1);
    assert.equal(CONFIG.spinCycleMs, 60 * 1000);
    assert.equal(CONFIG.phaseCycleMs, 5 * 60 * 1000);
    assert.ok(CONFIG.moonRenderOrder > 9.2 && CONFIG.moonRenderOrder < 9.5);
    assert.ok(CONFIG.haloRenderOrder > CONFIG.moonRenderOrder && CONFIG.haloRenderOrder < 9.5);

    const fullMoon = getMotionState(0);
    assert.ok(Math.abs(fullMoon.lightX) < 1e-9);
    assert.ok(Math.abs(fullMoon.lightY) < 1e-9);
    assert.ok(Math.abs(fullMoon.lightZ - 1) < 1e-9,
        'the cycle should begin at full Moon');

    const quarterSpin = getMotionState(CONFIG.spinCycleMs / 4);
    assert.ok(Math.abs(quarterSpin.spinAngle - Math.PI / 2) < 1e-9,
        'one quarter of a minute should rotate the lunar surface by 90 degrees');
    const completedSpin = getMotionState(CONFIG.spinCycleMs);
    assert.ok(Math.abs(completedSpin.spinAngle) < 1e-9,
        'the surface should complete one full rotation per minute');

    const waningQuarter = getMotionState(CONFIG.phaseCycleMs / 4);
    assert.ok(waningQuarter.lightX < -0.999,
        'the first quarter-cycle should illuminate the left side');
    assert.ok(Math.abs(waningQuarter.lightZ) < 1e-9);

    const newMoon = getMotionState(CONFIG.phaseCycleMs / 2);
    assert.ok(Math.abs(newMoon.lightX) < 1e-9);
    assert.ok(Math.abs(newMoon.lightZ + 1) < 1e-9,
        'half a cycle should reach new Moon');

    const waxingQuarter = getMotionState(CONFIG.phaseCycleMs * 3 / 4);
    assert.ok(waxingQuarter.lightX > 0.999,
        'the final quarter-cycle should illuminate the right side');
    assert.ok(Math.abs(waxingQuarter.lightZ) < 1e-9);

    assert.ok(getHaloAlpha(0.67) > 0.55,
        'the halo should peak just outside the visible lunar limb');
    assert.ok(getHaloAlpha(0.95) > 0,
        'the broad outer glow should remain visible beyond the lunar limb');
    assert.equal(getHaloAlpha(1.1), 0,
        'the halo must fade fully at the edge of its sprite');
    assert.ok(CONFIG.axisTiltRadians > 0.11 && CONFIG.axisTiltRadians < 0.12,
        'the lunar axis should use the approximately 6.68-degree tilt');
}

run();
console.log('Sky moon tests passed.');

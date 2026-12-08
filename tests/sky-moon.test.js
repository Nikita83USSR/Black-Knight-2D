const assert = require('node:assert/strict');
const { findMoonWindow, CONFIG, getMotionState } = require('../sky-moon.js');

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
    assert.ok(CONFIG.reliefStrength <= 3.0);

    const fullMoon = getMotionState(0);
    assert.ok(Math.abs(fullMoon.lightX) < 1e-9);
    assert.ok(Math.abs(fullMoon.lightY) < 1e-9);
    assert.ok(Math.abs(fullMoon.lightZ - 1) < 1e-9,
        'the cycle should begin at full Moon');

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

    const librationPeakTime =
        CONFIG.phaseCycleMs * CONFIG.librationPeriodRatio / 4;
    const librationPeak = getMotionState(librationPeakTime);
    assert.ok(Math.abs(librationPeak.librationAngle -
        CONFIG.librationAmplitude) < 1e-9,
        'libration should remain small and bounded');
    assert.ok(CONFIG.axisTiltRadians > 0.11 && CONFIG.axisTiltRadians < 0.12,
        'the lunar axis should use the approximately 6.68-degree tilt');
}

run();
console.log('Sky moon tests passed.');

const assert = require('node:assert/strict');
const { findMoonWindow, CONFIG } = require('../sky-moon.js');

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
}

run();
console.log('Sky moon tests passed.');

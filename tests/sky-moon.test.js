const test = require('node:test');
const assert = require('node:assert/strict');
const { findMoonWindow, CONFIG } = require('../sky-moon.js');

test('Moon selects an empty cell immediately beyond the starting room', () => {
    const grid = Array.from({ length: 12 }, () => Array(14).fill(0));
    const room = { x: 5, y: 4, w: 4, h: 4, cx: 6, cy: 5 };
    for (let y = room.y; y < room.y + room.h; y++) {
        for (let x = room.x; x < room.x + room.w; x++) grid[y][x] = 1;
    }

    const result = findMoonWindow(grid, room);
    assert.ok(result);
    assert.equal(grid[result.cellY][result.cellX], 0);
    assert.ok(result.cellY < room.y, 'the selected window should be behind the room');
});

test('Moon window selection is deterministic', () => {
    const grid = Array.from({ length: 10 }, () => Array(10).fill(0));
    const room = { x: 3, y: 3, w: 3, h: 3, cx: 4, cy: 4 };
    for (let y = 3; y < 6; y++) {
        for (let x = 3; x < 6; x++) grid[y][x] = 1;
    }

    assert.deepEqual(findMoonWindow(grid, room), findMoonWindow(grid, room));
});

test('Moon gracefully reports when no empty background cell exists', () => {
    const grid = Array.from({ length: 8 }, () => Array(8).fill(1));
    assert.equal(findMoonWindow(grid, { x: 2, y: 2, w: 3, h: 3 }), null);
});

test('Moon configuration stays within the lightweight rendering budget', () => {
    assert.equal(CONFIG.widthSegments, 48);
    assert.equal(CONFIG.heightSegments, 32);
    assert.ok(CONFIG.radius <= 32);
    assert.ok(CONFIG.bumpScale <= 0.3);
});

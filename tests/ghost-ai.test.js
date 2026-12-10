'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const ghostAI = require('../ghost-ai.js');

function makeManifest() {
    const directions = ['south', 'south-east', 'east', 'north-east', 'north', 'north-west', 'west', 'south-west'];
    return {
        character: { size: { width: 64, height: 64 } },
        spritesheet: {
            path: 'ghost.webp',
            cell_size: { width: 88, height: 88 },
            sheet_size: { width: 792, height: 440 },
            columns: 9,
            rows: [
                { row: 0, type: 'rotations', frame_count: 8, directions },
                { row: 1, type: 'animation', frame_count: 9, direction: 'south' },
                { row: 2, type: 'animation', frame_count: 9, direction: 'east' },
                { row: 3, type: 'animation', frame_count: 9, direction: 'north' },
                { row: 4, type: 'animation', frame_count: 9, direction: 'west' }
            ]
        }
    };
}

function openWorld() {
    const grid = Array.from({ length: 32 }, () => Array(32).fill(1));
    return { grid, tileSize: 64, epsilon: 0.001 };
}

test('ghost has a separate ranged preset and no run animation', () => {
    assert.equal(ghostAI.PRESET.id, 'floating-ghost');
    assert.equal(ghostAI.PRESET.maxHp, 30);
    assert.equal(ghostAI.PRESET.projectileDamage, 9);
    assert.ok(ghostAI.PRESET.teleportCooldownMinMs > 4000);
    const set = ghostAI.createAnimationSet(makeManifest());
    assert.equal(Object.keys(set.idle.byDirection).length, 8);
    assert.deepEqual(Object.keys(set.shoot.byDirection).sort(), ['east', 'north', 'south', 'west']);
    assert.equal(set.shoot.length, 9);
    assert.equal(set.run, undefined);
});

test('ghost waits outside its independent detection radius until provoked', () => {
    const world = openWorld();
    const player = { x: 20 * 64, y: 20 * 64, width: 64, height: 64 };
    const ghost = ghostAI.createGhost(2 * 64, 2 * 64, { tileSize: 64, seed: 9 });
    ghost.attackCooldownRemainingMs = 0;
    const result = ghostAI.updateGhost(ghost, player, 100, world);
    assert.equal(result.fireProjectile, false);
    assert.equal(ghost.state, 'hover');
    assert.equal(ghost.lastKnownTarget, null);
    ghostAI.interruptOnHit(ghost, player);
    assert.equal(ghost.provoked, true);
    assert.ok(ghost.lastKnownTarget);
});

test('ghost replacement chance scales with the number of monsters in each room', () => {
    assert.equal(ghostAI.getRoomReplacementChance(0), 0);
    assert.equal(ghostAI.getRoomReplacementChance(1), 0.20);
    assert.equal(ghostAI.getRoomReplacementChance(2), 0.30);
    assert.equal(ghostAI.getRoomReplacementChance(3), 0.50);
    assert.equal(ghostAI.getRoomReplacementChance(4), 1);
    assert.equal(ghostAI.getRoomReplacementChance(8), 1);

    const spawns = [];
    const roomCount = 1000;
    const roomSizes = [1, 2, 3, 4, 5];
    for (let index = 0; index < roomCount; index++) {
        const roomSize = roomSizes[index % roomSizes.length];
        for (let monsterIndex = 0; monsterIndex < roomSize; monsterIndex++) {
            spawns.push({
                roomId: index,
                roomSpawnIndex: monsterIndex,
                tileX: (index * 7 + monsterIndex) % 64,
                tileY: 3
            });
        }
    }
    const first = ghostAI.selectReplacementSpawns(spawns, 0x47484f53);
    const second = ghostAI.selectReplacementSpawns(spawns, 0x47484f53);
    assert.deepEqual(first, second, 'the same dungeon seed must choose the same ghosts');

    const perRoom = new Map();
    for (const spawn of first) perRoom.set(spawn.roomId, (perRoom.get(spawn.roomId) || 0) + 1);
    assert.ok(Array.from(perRoom.values()).every(count => count === 1),
        'at most one skeleton is replaced in each room');

    const rates = new Map();
    for (const size of roomSizes) {
        const roomIds = Array.from({ length: roomCount / roomSizes.length }, (_, i) =>
            i * roomSizes.length + roomSizes.indexOf(size));
        const selected = roomIds.filter(roomId => perRoom.has(roomId)).length;
        rates.set(size, selected / roomIds.length);
    }
    assert.ok(rates.get(1) > 0.15 && rates.get(1) < 0.25, 'one monster: approximately 20%');
    assert.ok(rates.get(2) > 0.24 && rates.get(2) < 0.36, 'two monsters: approximately 30%');
    assert.ok(rates.get(3) > 0.44 && rates.get(3) < 0.56, 'three monsters: approximately 50%');
    assert.equal(rates.get(4), 1, 'four monsters: always one ghost');
    assert.equal(rates.get(5), 1, 'five monsters: always one ghost');
});

test('ghost glides into a vertical lane and releases only one bolt in the shot', () => {
    const world = openWorld();
    const player = { x: 10 * 64, y: 10 * 64, width: 64, height: 64 };
    const ghost = ghostAI.createGhost(10 * 64, 6 * 64, { tileSize: 64, playerMoveSpeed: 300, seed: 11 });
    ghost.aimAxis = 'vertical';
    ghost.aimSign = -1;
    ghost.attackCooldownRemainingMs = 0;
    let result = ghostAI.updateGhost(ghost, player, 16, world);
    assert.equal(ghost.state, 'shooting');
    assert.equal(ghost.currentAnimation, 'shoot');
    assert.equal(result.fireProjectile, false);
    let fireCount = 0;
    for (let frame = 0; frame < 12; frame++) {
        result = ghostAI.updateGhost(ghost, player, 100, world);
        if (result.fireProjectile) fireCount++;
    }
    assert.equal(fireCount, 1);
    assert.equal(ghost.state, 'hover');
    assert.equal(ghost.currentAnimation, 'idle');
});

test('teleport fades away, relocates above or diagonally, and reappears', () => {
    const world = openWorld();
    const player = { x: 10 * 64, y: 10 * 64, width: 64, height: 64 };
    const ghost = ghostAI.createGhost(10 * 64 + 10, 10 * 64 + 10, { tileSize: 64, playerMoveSpeed: 300, seed: 42 });
    ghost.teleportCooldownRemainingMs = 0;
    ghost.teleportTimerRemainingMs = 0;
    const before = { x: ghost.x, y: ghost.y };
    const started = ghostAI.updateGhost(ghost, player, 16, world);
    assert.equal(started.teleportStarted, true);
    assert.equal(ghost.teleportPhase, 'vanishing');
    ghostAI.updateGhost(ghost, player, 100, world);
    ghostAI.updateGhost(ghost, player, 100, world);
    assert.equal(ghost.teleportPhase, 'appearing');
    assert.ok(Math.hypot(ghost.x - before.x, ghost.y - before.y) > 64 * 2);
    const deltaX = Math.abs(ghost.x + ghost.width / 2 - (player.x + player.width / 2));
    const deltaY = Math.abs(ghost.y + ghost.height / 2 - (player.y + player.height / 2));
    assert.ok(deltaY >= deltaX * 0.7);
    ghostAI.updateGhost(ghost, player, 100, world);
    assert.ok(ghostAI.getVisualOpacity(ghost) > 0 && ghostAI.getVisualOpacity(ghost) < 1);
    ghostAI.updateGhost(ghost, player, 100, world);
    ghostAI.updateGhost(ghost, player, 100, world);
    assert.equal(ghost.teleportPhase, null);
});

test('ghost movement is eased and speed bounded', () => {
    const world = openWorld();
    const player = { x: 10 * 64, y: 10 * 64, width: 64, height: 64 };
    const ghost = ghostAI.createGhost(16 * 64, 10 * 64, { tileSize: 64, playerMoveSpeed: 300, seed: 7 });
    ghost.aimAxis = 'horizontal';
    ghost.aimSign = 1;
    ghost.attackCooldownRemainingMs = 1000;
    const before = { x: ghost.x, y: ghost.y };
    ghostAI.updateGhost(ghost, player, 100, world);
    const moved = Math.hypot(ghost.x - before.x, ghost.y - before.y);
    assert.ok(moved > 0 && moved < ghost.moveSpeed * 0.1 + 0.1);
});

test('ghost death is a separate timed dissolve and disables further damage', () => {
    const world = openWorld();
    const player = { x: 10 * 64, y: 10 * 64, width: 64, height: 64 };
    const ghost = ghostAI.createGhost(12 * 64, 8 * 64, { tileSize: 64, seed: 1 });
    assert.equal(ghostAI.beginDissolve(ghost), true);
    assert.equal(ghost.canReceiveDamage, false);
    for (let step = 0; step < 4; step++) ghostAI.updateGhost(ghost, player, 100, world);
    assert.ok(ghostAI.getVisualOpacity(ghost) > 0 && ghostAI.getVisualOpacity(ghost) < 1);
    let result;
    for (let step = 0; step < 5; step++) result = ghostAI.updateGhost(ghost, player, 100, world);
    assert.equal(result.dissolved, true);
    assert.equal(ghostAI.getVisualOpacity(ghost), 0);
});
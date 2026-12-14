const assert = require('node:assert/strict');
const combat = require('../combat-system.js');
const bossAI = require('../crystal-penitent-ai.js');

const tile = 64;
const room = { x: 2, y: 2, w: 10, h: 10 };
const boss = bossAI.createBoss(3 * tile, 3 * tile, {
    tileSize: tile, playerMoveSpeed: 300, room
});
assert.equal(boss.name, 'Кристальный кающийся');
assert.equal(boss.width, 128);
assert.equal(boss.height, 128);
assert.equal(boss.visualScale, 2);
assert.equal(boss.maxHp, 300);
assert.equal(boss.moveSpeed, 165);
assert.equal(boss.detectionRadius, 5 * tile);
assert.equal(boss.hitboxes.body.width, 128 * 0.68);

const grid = Array.from({ length: 16 }, () => Array(16).fill(0));
for (let y = 2; y <= 10; y++) {
    for (let x = 4; x <= 6; x++) grid[y][x] = 1;
}
for (let y = 8; y <= 10; y++) {
    for (let x = 4; x <= 13; x++) grid[y][x] = 1;
}
const navWorld = { tileSize: tile, room: { x: 4, y: 2, w: 10, h: 9 } };
assert.equal(bossAI.isFootprintWalkable(grid, 4, 3, boss, navWorld), true);
assert.equal(bossAI.isFootprintWalkable(grid, 6, 3, boss, navWorld), false,
    'a 2x2 boss footprint must not overhang a 3-wide corridor');
const turnPath = bossAI.findFootprintPath(grid, 4, 3, 9, 8, boss, navWorld);
assert.ok(turnPath.length > 1, 'the boss must navigate a 3-wide corridor turn');
assert.deepEqual(turnPath[0], { x: 4, y: 3 });
assert.deepEqual(turnPath[turnPath.length - 1], { x: 9, y: 8 });

const narrow = Array.from({ length: 8 }, () => Array(8).fill(0));
for (let y = 1; y < 7; y++) narrow[y][3] = 1;
assert.equal(bossAI.isFootprintWalkable(narrow, 3, 2, boss, {
    tileSize: tile,
    room: { x: 0, y: 0, w: 8, h: 8 }
}), false, 'the boss must not enter a one-tile corridor');

const combatWorld = {
    tileSize: tile,
    grid: Array.from({ length: 14 }, () => Array(14).fill(1)),
    room: { x: 1, y: 1, w: 12, h: 12 },
    combat,
    collision: {
        moveWithWallSlide: (entity, delta) => ({
            x: entity.x + delta.dx,
            y: entity.y + delta.dy
        })
    }
};

const comboBoss = bossAI.createBoss(4 * tile, 4 * tile, {
    tileSize: tile, playerMoveSpeed: 300, room: combatWorld.room
});
comboBoss.direction = 'south';
comboBoss.state = 'chase';
comboBoss.slamCooldownRemainingMs = bossAI.PRESET.slamCooldownMs;
const nearbyPlayer = {
    x: 4.25 * tile, y: 5.8 * tile, width: tile, height: tile
};
const comboStart = bossAI.updateBoss(comboBoss, nearbyPlayer, 16, combatWorld);
assert.equal(comboBoss.state, 'combo');
assert.equal(comboBoss.currentAnimation, 'combo');
assert.equal(comboBoss.comboHitFlags.length, 2);
assert.equal(comboStart.attackHitbox, null);

let firstWindowSeen = false;
let secondWindowSeen = false;
for (let i = 0; i < 14; i++) {
    const result = bossAI.updateBoss(comboBoss, nearbyPlayer, 100, combatWorld);
    if (result.attackHitIndex === 0) firstWindowSeen = true;
    if (result.attackHitIndex === 1) secondWindowSeen = true;
}
assert.equal(firstWindowSeen, true, 'first punch must have its own active window');
assert.equal(secondWindowSeen, true, 'second punch must have its own active window');
assert.equal(bossAI.markComboHit(comboBoss, 0), true);
assert.equal(comboBoss.comboHitFlags[0], true);
assert.equal(bossAI.markComboHit(comboBoss, 1), true);
assert.equal(comboBoss.comboHitFlags[1], true);

// Taking a sword hit during the slam must not rotate the sprite and restart its tell.
const lockedDirectionBoss = bossAI.createBoss(4 * tile, 4 * tile, {
    tileSize: tile, playerMoveSpeed: 300, room: combatWorld.room
});
lockedDirectionBoss.direction = 'south';
lockedDirectionBoss.attackDirection = 'south';
lockedDirectionBoss.state = 'slam';
assert.equal(bossAI.provoke(lockedDirectionBoss, {
    x: 2 * tile, y: 4 * tile, width: tile, height: tile
}), true);
assert.equal(lockedDirectionBoss.direction, 'south',
    'boss direction remains locked during the ground-slam tell');

const slamBoss = bossAI.createBoss(4 * tile, 4 * tile, {
    tileSize: tile, playerMoveSpeed: 300, room: combatWorld.room
});
slamBoss.direction = 'south';
slamBoss.state = 'chase';
const slamPlayer = {
    x: 4.25 * tile, y: 6.7 * tile, width: tile, height: tile
};
const slamStart = bossAI.updateBoss(slamBoss, slamPlayer, 16, combatWorld);
assert.equal(slamBoss.state, 'slam');
assert.equal(slamBoss.currentAnimation, 'slam');
assert.equal(slamStart.slamCircle, null);
let impact = null;
for (let i = 0; i < 11; i++) {
    const result = bossAI.updateBoss(slamBoss, slamPlayer, 100, combatWorld);
    if (result.slamCircle) impact = result.slamCircle;
}
assert.ok(impact, 'ground slam must resolve a delayed impact');
assert.equal(impact.radius, tile * bossAI.PRESET.slamRadiusTiles);
assert.equal(bossAI.intersectsCircleAabb(impact, {
    x: impact.x - 12, y: impact.y - 12, width: 24, height: 24
}), true);
assert.equal(bossAI.intersectsCircleAabb(impact, {
    x: impact.x + impact.radius + 4, y: impact.y, width: 20, height: 20
}), false, 'a player outside the slam radius can dodge the impact');

const deathBoss = bossAI.createBoss(3 * tile, 3 * tile, {
    tileSize: tile, playerMoveSpeed: 300, room
});
deathBoss.isDead = true;
const deadResult = bossAI.updateBoss(deathBoss, nearbyPlayer, 16, combatWorld);
assert.equal(deadResult.attackHitbox, null);
assert.equal(deathBoss.currentAnimation, 'death');
assert.equal(deathBoss.state, 'dead');

console.log('PASS: Crystal Penitent stats, 2x footprint navigation, two-hit combo, delayed slam and death state.');
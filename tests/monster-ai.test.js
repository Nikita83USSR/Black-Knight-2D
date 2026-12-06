const assert = require('node:assert/strict');
const ai = require('../monster-ai.js');
const combat = require('../combat-system.js');

const tile = 64;
const grid = Array.from({ length: 9 }, () => Array(12).fill(1));
const monster = ai.createMonster('ashenWarden', 3 * tile, 3 * tile, {
    tileSize: tile,
    playerMoveSpeed: 300
});
assert.equal(monster.name, 'Пепельный страж');
assert.equal(monster.aggressionMode, 'aggressive');
assert.equal(monster.maxHp, 40);
assert.equal(monster.moveSpeed, 225);
assert.equal(monster.detectionRadius, 5 * tile);
assert.equal(monster.leashRadius, 8 * tile);

assert.equal(ai.hasLineOfSight(grid, 1, 1, 5, 1), true);
grid[1][3] = 0;
assert.equal(ai.hasLineOfSight(grid, 1, 1, 5, 1), false);
grid[1][3] = 1;
const path = ai.findPath(grid, 1, 1, 5, 1);
assert.equal(path[0].x, 1);
assert.equal(path[0].y, 1);
assert.equal(path[path.length - 1].x, 5);
assert.equal(path[path.length - 1].y, 1);

const player = {
    x: monster.x + tile * 2, y: monster.y, width: tile, height: tile
};
monster.direction = 'east';
assert.equal(ai.isPlayerVisible(monster, player, grid, tile), true);
grid[3][4] = 0;
assert.equal(ai.isPlayerVisible(monster, player, grid, tile), false);
grid[3][4] = 1;

const neutral = ai.createMonster('ashenWarden', tile, tile, { tileSize: tile });
neutral.aggressionMode = 'neutral';
const farPlayer = { x: 9 * tile, y: tile, width: tile, height: tile };
const neutralWorld = {
    tileSize: tile, grid, combat,
    collision: { moveWithWallSlide: (entity, delta) => ({ x: entity.x + delta.dx, y: entity.y + delta.dy }) }
};
ai.updateMonster(neutral, farPlayer, 16, neutralWorld);
assert.equal(neutral.state, 'idle');
assert.equal(ai.provoke(neutral), true);
assert.equal(neutral.provoked, true);
assert.equal(neutral.state, 'alert');

const attacker = ai.createMonster('ashenWarden', tile, tile, { tileSize: tile });
const nearbyPlayer = { x: tile * 2.3, y: tile, width: tile, height: tile };
attacker.direction = 'east';
attacker.state = 'chase';
const world = {
    tileSize: tile, grid, combat,
    collision: { moveWithWallSlide: (entity) => ({ x: entity.x, y: entity.y }) }
};
const result = ai.updateMonster(attacker, nearbyPlayer, 16, world);
assert.equal(attacker.state, 'attack');
assert.equal(attacker.attackPhase, 'windup');
for (let i = 0; i < 5; i++) ai.updateMonster(attacker, nearbyPlayer, 100, world);
assert.equal(attacker.attackPhase, 'active');
assert.ok(ai.PRESETS.ashenWarden.attackActiveMs > 0);


const leashGuard = ai.createMonster('ashenWarden', tile, tile, { tileSize: tile });
leashGuard.x = 6 * tile;
leashGuard.y = tile;
leashGuard.direction = 'east';
leashGuard.state = 'chase';
const playerBeyondHome = { x: 9 * tile, y: tile, width: tile, height: tile };
ai.updateMonster(leashGuard, playerBeyondHome, 16, world);
assert.equal(leashGuard.state, 'chase',
    'leash uses monster distance from its spawn, not player distance from spawn');

const overextendedGuard = ai.createMonster('ashenWarden', tile, tile, { tileSize: tile });
overextendedGuard.x = 10 * tile;
overextendedGuard.y = tile;
overextendedGuard.direction = 'east';
overextendedGuard.state = 'chase';
const nearbyPlayerForLeash = { x: 11 * tile, y: tile, width: tile, height: tile };
ai.updateMonster(overextendedGuard, nearbyPlayerForLeash, 16, world);
assert.equal(overextendedGuard.state, 'return');
assert.equal(overextendedGuard.leashReturning, true);
overextendedGuard.isDead = true;
ai.updateMonster(overextendedGuard, nearbyPlayerForLeash, 16, world);
assert.equal(overextendedGuard.currentAnimation, 'death',
    'a dead monster switches to its death animation state before returning early');

console.log('PASS: monster preset, vision, pathfinding, neutral provocation and attack phases.');

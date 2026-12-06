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
assert.equal(monster.hitboxes.attack.originAtCenter, true,
    'monster attack zones begin at the center of the monster body');
assert.equal(monster.attackRange, tile * 0.475,
    'monster attack hitbox length must be half the original 0.95-tile range');
assert.equal(monster.attackApproachRange, tile * 0.95,
    'monster approach and reposition distance stays unchanged');
const centeredMonsterAttack = combat.createDirectionalAttackHitbox(
    monster, 'east', monster.hitboxes.attack
);
assert.equal(centeredMonsterAttack.x, monster.x + monster.width / 2);
assert.equal(centeredMonsterAttack.width, monster.attackRange);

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
const nearbyPlayer = { x: tile * 1.8, y: tile, width: tile, height: tile };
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

// When diagonal proximity is inside scalar attack range but no cardinal
// swing intersects, the skeleton must move to a reachable flank before attacking.
const flankGuard = ai.createMonster('ashenWarden', 3 * tile, 3 * tile, { tileSize: tile });
flankGuard.direction = 'east';
flankGuard.state = 'chase';
const diagonalTarget = { x: 4 * tile, y: 4 * tile, width: tile, height: tile };
const repositionWorld = {
    tileSize: tile, grid, combat,
    collision: {
        moveWithWallSlide: (entity, delta) => ({
            x: entity.x + delta.dx,
            y: entity.y + delta.dy
        })
    }
};
assert.ok(combat.gapBetween(
    combat.getBodyHitbox(flankGuard),
    combat.getBodyHitbox(diagonalTarget)
) <= flankGuard.attackApproachRange);
const flankPosition = ai.findAttackPosition(
    flankGuard, diagonalTarget, repositionWorld
);
assert.ok(flankPosition);
assert.equal(flankPosition.currentPosition, false);
const flankSimulation = {
    ...flankGuard,
    x: flankPosition.x,
    y: flankPosition.y,
    direction: flankPosition.direction
};
assert.equal(combat.intersects(
    combat.createDirectionalAttackHitbox(
        flankSimulation, flankSimulation.direction, flankSimulation.hitboxes.attack
    ),
    combat.getBodyHitbox(diagonalTarget)
), true);
assert.equal(combat.intersects(
    combat.getBodyHitbox(flankSimulation),
    combat.getBodyHitbox(diagonalTarget)
), false, 'the close reposition point must not overlap the damage body');
ai.updateMonster(flankGuard, diagonalTarget, 16, repositionWorld);
assert.equal(flankGuard.state, 'reposition');
assert.ok(flankGuard.repositionTarget);

// After returning home, the guard scans its cardinal sight directions and
// reacquires an aggressive target that re-enters its view.
const returningGuard = ai.createMonster('ashenWarden', 3 * tile, 3 * tile, { tileSize: tile });
returningGuard.homeDirection = 'south';
returningGuard.direction = 'north';
returningGuard.idleScanIndex = 0;
returningGuard.state = 'return';
returningGuard.leashReturning = true;
const reenteringPlayer = { x: 4 * tile, y: 3 * tile, width: tile, height: tile };
ai.updateMonster(returningGuard, reenteringPlayer, 16, world);
assert.equal(returningGuard.state, 'idle');
assert.equal(returningGuard.leashReturning, false);
for (let i = 0; i < 22 && returningGuard.state === 'idle'; i++) {
    ai.updateMonster(returningGuard, reenteringPlayer, 100, world);
}
assert.equal(returningGuard.state, 'alert',
    'guard must reacquire a visible player after returning to its post');
assert.equal(returningGuard.direction, 'east');



// A hit from outside the current sight cone must wake the guard after it has
// returned to its post, face the attacker and retain the attacker's position.
const postHitGuard = ai.createMonster('ashenWarden', 3 * tile, 3 * tile, { tileSize: tile });
postHitGuard.homeDirection = 'south';
postHitGuard.direction = 'south';
postHitGuard.state = 'idle';
const attackerBehindGuard = { x: 3 * tile, y: tile, width: tile, height: tile };
assert.equal(ai.provoke(postHitGuard, attackerBehindGuard), true);
assert.equal(postHitGuard.state, 'alert');
assert.equal(postHitGuard.direction, 'north',
    'a hit must turn the guard toward the attacker, even from behind');
assert.deepEqual(postHitGuard.lastKnownTarget, {
    x: attackerBehindGuard.x + attackerBehindGuard.width / 2,
    y: attackerBehindGuard.y + attackerBehindGuard.height / 2
});
assert.equal(postHitGuard.targetMemoryRemainingMs, postHitGuard.targetMemoryMs);
for (let i = 0; i < 3; i++) ai.updateMonster(postHitGuard, attackerBehindGuard, 100, world);
assert.equal(postHitGuard.state, 'chase',
    'a guard hit at its post must start pursuing the attacker');

const returningHitGuard = ai.createMonster('ashenWarden', 3 * tile, 3 * tile, { tileSize: tile });
returningHitGuard.state = 'return';
returningHitGuard.leashReturning = true;
assert.equal(ai.provoke(returningHitGuard, attackerBehindGuard), true);
assert.equal(returningHitGuard.state, 'alert',
    'a hit close to home must interrupt the return state');
assert.equal(returningHitGuard.leashReturning, false,
    'a hit close to home must clear the leash-return lock');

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

// A player hit must cancel an already active skeleton swing immediately,
// lock the AI for 300 ms and push the skeleton a short distance away.
const stunnedGuard = ai.createMonster('ashenWarden', 3 * tile, 3 * tile, { tileSize: tile });
stunnedGuard.state = 'attack';
stunnedGuard.attackPhase = 'active';
stunnedGuard.attackTimerMs = 90;
stunnedGuard.attackHasHit = false;
const stunAttacker = { x: tile, y: 3 * tile, width: tile, height: tile };
const stunWorld = {
    tileSize: tile, grid, combat,
    collision: { moveWithWallSlide: (entity, delta) => ({
        x: entity.x + delta.dx, y: entity.y + delta.dy
    }) }
};
const stunnedStartX = stunnedGuard.x;
assert.equal(ai.applyHitStun(stunnedGuard, stunAttacker), true);
assert.equal(stunnedGuard.state, 'hitstun');
assert.equal(stunnedGuard.attackPhase, null, 'hit-stun must cancel an active attack immediately');
assert.equal(stunnedGuard.hitStunRemainingMs, 300);
const stunFrameOne = ai.updateMonster(stunnedGuard, stunAttacker, 100, stunWorld);
assert.equal(stunFrameOne.hitStunned, true);
assert.equal(stunFrameOne.attackHitbox, null, 'stunned monsters cannot deal damage');
assert.ok(stunnedGuard.x > stunnedStartX, 'knockback must move the monster away from its attacker');
ai.updateMonster(stunnedGuard, stunAttacker, 100, stunWorld);
const stunFrameThree = ai.updateMonster(stunnedGuard, stunAttacker, 100, stunWorld);
assert.equal(stunFrameThree.attackHitbox, null);
assert.equal(stunnedGuard.hitStunRemainingMs, 0);
assert.equal(stunnedGuard.state, 'chase', 'monster resumes chasing after the 300 ms stun');

const wallStunnedGuard = ai.createMonster('ashenWarden', 3 * tile, 3 * tile, { tileSize: tile });
const wallStartX = wallStunnedGuard.x;
assert.equal(ai.applyHitStun(wallStunnedGuard, stunAttacker), true);
ai.updateMonster(wallStunnedGuard, stunAttacker, 100, {
    ...stunWorld,
    collision: { moveWithWallSlide: entity => ({ x: entity.x, y: entity.y }) }
});
assert.equal(wallStunnedGuard.x, wallStartX, 'knockback must respect wall collision');

console.log('PASS: monster preset, pathfinding, combat phases, 300-ms hit-stun and collision-safe knockback.');

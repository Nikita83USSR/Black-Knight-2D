const assert = require('node:assert/strict');
const combat = require('../combat-system.js');
const bossAI = require('../crystal-penitent-ai.js');
const tile = 64, room = { x: 2, y: 2, w: 10, h: 10 };
const boss = bossAI.createBoss(3 * tile, 3 * tile, { tileSize: tile, playerMoveSpeed: 300, room });
assert.equal(boss.name, 'Кристальный кающийся');
assert.equal(boss.width, 128); assert.equal(boss.height, 128); assert.equal(boss.visualScale, 2);
assert.equal(boss.maxHp, 300); assert.equal(boss.moveSpeed, 195); assert.equal(boss.detectionRadius, 7 * tile);
assert.equal(bossAI.PRESET.slamRadiusTiles, 2);
assert.equal(bossAI.PRESET.slamWaveDurationMs, 520);
assert.equal(bossAI.PRESET.slideDamage, 4);
assert.equal(bossAI.PRESET.slideFinisherDamage, 5);
assert.equal(bossAI.PRESET.slideMinimumRangeTiles, 2.65,
    'slide must be reserved for medium range so Ground Smash remains a distinct close-range choice');
assert.equal(boss.hitboxes.body.width, 128 * 0.68);
const grid = Array.from({ length: 16 }, () => Array(16).fill(0));
for (let y = 2; y <= 10; y++) for (let x = 4; x <= 6; x++) grid[y][x] = 1;
for (let y = 8; y <= 10; y++) for (let x = 4; x <= 13; x++) grid[y][x] = 1;
const navWorld = { tileSize: tile, room: { x: 4, y: 2, w: 10, h: 9 } };
assert.equal(bossAI.isFootprintWalkable(grid, 4, 3, boss, navWorld), true);
assert.equal(bossAI.isFootprintWalkable(grid, 6, 3, boss, navWorld), false);
const turnPath = bossAI.findFootprintPath(grid, 4, 3, 9, 8, boss, navWorld);
assert.ok(turnPath.length > 1); assert.deepEqual(turnPath[0], { x: 4, y: 3 }); assert.deepEqual(turnPath.at(-1), { x: 9, y: 8 });
const narrow = Array.from({ length: 8 }, () => Array(8).fill(0));
for (let y = 1; y < 7; y++) narrow[y][3] = 1;
assert.equal(bossAI.isFootprintWalkable(narrow, 3, 2, boss, { tileSize: tile, room: { x: 0, y: 0, w: 8, h: 8 } }), false);
const combatWorld = { tileSize: tile, grid: Array.from({ length: 14 }, () => Array(14).fill(1)), room: { x: 1, y: 1, w: 12, h: 12 }, combat, collision: { moveWithWallSlide: (entity, delta) => ({ x: entity.x + delta.dx, y: entity.y + delta.dy }) } };
const nearbyPlayer = { x: 4.25 * tile, y: 5.8 * tile, width: tile, height: tile };
const comboBoss = bossAI.createBoss(4 * tile, 4 * tile, { tileSize: tile, playerMoveSpeed: 300, room: combatWorld.room });
comboBoss.direction = 'south'; comboBoss.state = 'chase'; comboBoss.slamCooldownRemainingMs = bossAI.PRESET.slamCooldownMs;
const comboStart = bossAI.updateBoss(comboBoss, nearbyPlayer, 16, combatWorld);
assert.equal(comboBoss.state, 'combo'); assert.equal(comboBoss.currentAnimation, 'combo'); assert.equal(comboBoss.comboHitFlags.length, 2); assert.equal(comboStart.comboStarted, true);
comboBoss.currentFrame = 3; assert.equal(bossAI.getComboAttack(comboBoss, nearbyPlayer, combatWorld), null);
comboBoss.currentFrame = 4; const firstPunch = bossAI.getComboAttack(comboBoss, nearbyPlayer, combatWorld);
assert.equal(firstPunch.attackHitIndex, 0); assert.equal(firstPunch.soundStarted, true);
comboBoss.currentFrame = 5; const firstPunchTail = bossAI.getComboAttack(comboBoss, nearbyPlayer, combatWorld);
assert.equal(firstPunchTail.attackHitIndex, 0); assert.equal(firstPunchTail.soundStarted, false);
assert.equal(bossAI.markComboHit(comboBoss, 0), true); assert.equal(bossAI.getComboAttack(comboBoss, nearbyPlayer, combatWorld), null);
comboBoss.currentFrame = 10; const secondPunch = bossAI.getComboAttack(comboBoss, nearbyPlayer, combatWorld);
assert.equal(secondPunch.attackHitIndex, 1); assert.equal(secondPunch.soundStarted, true);
comboBoss.currentFrame = 11; assert.equal(bossAI.getComboAttack(comboBoss, nearbyPlayer, combatWorld).attackHitIndex, 1); assert.equal(bossAI.markComboHit(comboBoss, 1), true);
const locked = bossAI.createBoss(4 * tile, 4 * tile, { tileSize: tile, playerMoveSpeed: 300, room: combatWorld.room });
locked.direction = 'south'; locked.attackDirection = 'south'; locked.state = 'slam';
assert.equal(bossAI.provoke(locked, { x: 2 * tile, y: 4 * tile, width: tile, height: tile }), true); assert.equal(locked.direction, 'south');
const slamBoss = bossAI.createBoss(4 * tile, 4 * tile, { tileSize: tile, playerMoveSpeed: 300, room: combatWorld.room });
slamBoss.direction = 'south'; slamBoss.state = 'chase';
const slamStart = bossAI.updateBoss(slamBoss, { x: 4.25 * tile, y: 6.7 * tile, width: tile, height: tile }, 16, combatWorld);
assert.equal(slamBoss.state, 'slam'); assert.equal(slamStart.slamStarted, true); slamBoss.currentFrame = 4;
assert.equal(bossAI.resolveSlamImpact(slamBoss), null); slamBoss.currentFrame = bossAI.PRESET.slamImpactFrame;
const impact = bossAI.resolveSlamImpact(slamBoss);
assert.ok(impact); assert.equal(impact.radius, tile * bossAI.PRESET.slamRadiusTiles); assert.equal(bossAI.resolveSlamImpact(slamBoss), null);
const wave = { x: impact.x, y: impact.y, previousRadius: 40, radius: 78, halfWidth: 15 };
assert.equal(bossAI.intersectsExpandingWave(wave, { x: impact.x + 65, y: impact.y - 10, width: 24, height: 24 }), true);
assert.equal(bossAI.intersectsExpandingWave(wave, { x: impact.x + 115, y: impact.y - 10, width: 20, height: 20 }), false);
const enrageBoss = bossAI.createBoss(4 * tile, 4 * tile, { tileSize: tile, playerMoveSpeed: 300, room: combatWorld.room });
enrageBoss.state = 'chase'; enrageBoss.slamCooldownRemainingMs = 12000; enrageBoss.comboCooldownRemainingMs = 12000; enrageBoss.slideCooldownRemainingMs = 12000; enrageBoss.hp = 100;
const enrage = bossAI.updateBoss(enrageBoss, { x: enrageBoss.x + tile * 4, y: enrageBoss.y + tile * 4, width: tile, height: tile }, 16, combatWorld);
assert.equal(enrageBoss.enraged, true); assert.equal(enrage.enteredEnrage, true);
assert.equal(enrageBoss.comboCooldownRemainingMs, bossAI.PRESET.lowHealthComboCooldownMs);
assert.equal(enrageBoss.slamCooldownRemainingMs, bossAI.PRESET.lowHealthSlamCooldownMs);
assert.equal(enrageBoss.slideCooldownRemainingMs, bossAI.PRESET.lowHealthSlideCooldownMs);
assert.equal(enrageBoss.moveSpeed, 195);

const rearBoss = bossAI.createBoss(4 * tile, 4 * tile, { tileSize: tile, playerMoveSpeed: 300, room: combatWorld.room });
rearBoss.direction = 'south'; rearBoss.state = 'chase';
rearBoss.comboCooldownRemainingMs = 20000; rearBoss.slamCooldownRemainingMs = 20000;
const playerBehind = { x: rearBoss.x + tile * 0.5, y: rearBoss.y - tile * 3, width: tile, height: tile };
const rearResult = bossAI.updateBoss(rearBoss, playerBehind, 16, combatWorld);
assert.equal(rearResult.seesPlayer, true,
    'boss must retain visual awareness when player is behind its current facing direction');
assert.equal(rearBoss.state, 'slide', 'boss should choose a lunge when the player is at medium range');
assert.ok(rearResult.slideStarted);
assert.equal(rearBoss.slidePhase, 'windup');
assert.equal(rearResult.slidePath.width, tile * bossAI.PRESET.slideLaneWidthTiles);
assert.equal(bossAI.getSlideLane(rearBoss), null, 'lane damage must not start during the warning tell');
for (let i = 0; i < 4 && rearBoss.slidePhase === 'windup'; i++) {
    bossAI.updateBoss(rearBoss, playerBehind, 100, combatWorld);
}
assert.equal(rearBoss.slidePhase, 'travel');
assert.equal(rearBoss.currentAnimation, 'slide');
bossAI.updateBoss(rearBoss, playerBehind, 100, combatWorld);
const laneDuringSlide = bossAI.getSlideLane(rearBoss);
assert.ok(laneDuringSlide);
assert.ok(laneDuringSlide.x2 !== laneDuringSlide.x1 || laneDuringSlide.y2 !== laneDuringSlide.y1);
assert.equal(bossAI.intersectsSlideLane(laneDuringSlide, {
    x: (laneDuringSlide.x1 + laneDuringSlide.x2) / 2 - 10,
    y: (laneDuringSlide.y1 + laneDuringSlide.y2) / 2 - 10,
    width: 20, height: 20
}), true, 'the full swept lane must register a player standing along its path');
assert.equal(bossAI.markSlideHit(rearBoss), true);
assert.equal(bossAI.markSlideHit(rearBoss), false, 'the lane can damage the player only once per lunge');
for (let i = 0; i < 8 && rearBoss.state === 'slide'; i++) bossAI.updateBoss(rearBoss, playerBehind, 100, combatWorld);
assert.equal(rearBoss.state, 'slide-finisher', 'lunge should end in the second hand strike');
assert.equal(rearBoss.currentAnimation, 'slideFinisher');
rearBoss.currentFrame = 1;
const slideFinisher = bossAI.getSlideFinisherAttack(rearBoss, combatWorld);
assert.ok(slideFinisher);
assert.equal(slideFinisher.attackDamage, 5);
assert.equal(bossAI.markSlideFinisherHit(rearBoss), true);
assert.equal(bossAI.getSlideFinisherAttack(rearBoss, combatWorld), null);

const deathBoss = bossAI.createBoss(3 * tile, 3 * tile, { tileSize: tile, playerMoveSpeed: 300, room });
deathBoss.isDead = true; const dead = bossAI.updateBoss(deathBoss, nearbyPlayer, 16, combatWorld);
assert.equal(dead.attackHitbox, null); assert.equal(deathBoss.currentAnimation, 'death'); assert.equal(deathBoss.state, 'dead');
console.log('PASS: Crystal Penitent footprint pathing, frame-locked combo, frame-locked shockwave, one-hit wave and low-HP enrage.');
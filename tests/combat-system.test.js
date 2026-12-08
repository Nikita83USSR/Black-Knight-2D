const assert = require('node:assert/strict');
const combat = require('../combat-system.js');

const player = {
    x: 100, y: 100, width: 64, height: 64,
    hitboxes: { body: { width: 36, height: 44, offsetY: 4 } }
};
const body = combat.getBodyHitbox(player);
assert.deepEqual(body, { x: 114, y: 114, width: 36, height: 44 });
assert.deepEqual(combat.getMovementHitbox(player),
    { x: 100, y: 100, width: 64, height: 64 });

const eastAttack = combat.createDirectionalAttackHitbox(
    player, 'east', { range: 48, crossWidth: 32 }
);
assert.deepEqual(eastAttack, { x: 164, y: 116, width: 48, height: 32 });
const centeredEastAttack = combat.createDirectionalAttackHitbox(
    player, 'east', { range: 48, crossWidth: 32, originAtCenter: true }
);
assert.deepEqual(centeredEastAttack, { x: 132, y: 116, width: 48, height: 32 });
const centeredWestAttack = combat.createDirectionalAttackHitbox(
    player, 'west', { range: 48, crossWidth: 32, originAtCenter: true }
);
assert.deepEqual(centeredWestAttack, { x: 84, y: 116, width: 48, height: 32 });
const centeredNorthAttack = combat.createDirectionalAttackHitbox(
    player, 'north', { range: 48, crossWidth: 32, originAtCenter: true }
);
assert.deepEqual(centeredNorthAttack, { x: 116, y: 84, width: 32, height: 48 });
const centeredSouthAttack = combat.createDirectionalAttackHitbox(
    player, 'south', { range: 48, crossWidth: 32, originAtCenter: true }
);
assert.deepEqual(centeredSouthAttack, { x: 116, y: 132, width: 32, height: 48 });
assert.equal(combat.intersects(eastAttack, { x: 170, y: 120, width: 12, height: 12 }), true);
assert.equal(combat.intersects(eastAttack, { x: 220, y: 120, width: 12, height: 12 }), false);

const diagonalAttack = combat.createDirectionalAttackHitbox(
    player, 'south-east', { range: 48, crossWidth: 32, originAtCenter: true }
);
assert.ok(diagonalAttack.oriented,
    'diagonal attacks must retain an oriented rectangle for narrow-phase checks');
assert.ok(diagonalAttack.width > 48 && diagonalAttack.height > 32,
    'the diagonal hitbox AABB must account for its rotated rectangle');
assert.equal(combat.intersects(
    diagonalAttack, { x: 164, y: 164, width: 16, height: 16 }
), true, 'targets along the diagonal sword direction must be hit');
assert.equal(combat.intersects(
    diagonalAttack, { x: 150, y: 118, width: 16, height: 16 }
), false, 'the diagonal hitbox must not hit targets outside its rotated width');
const diagonalWestAttack = combat.createDirectionalAttackHitbox(
    player, 'north-west', { range: 48, crossWidth: 32, originAtCenter: true }
);
assert.equal(combat.intersects(
    diagonalWestAttack, { x: 92, y: 92, width: 16, height: 16 }
), true, 'north-west attacks must mirror the oriented hitbox correctly');

assert.equal(combat.gapBetween(
    { x: 0, y: 0, width: 10, height: 10 },
    { x: 15, y: 0, width: 10, height: 10 }
), 5);
assert.deepEqual(
    Array.from({ length: 9 }, (_, frame) => combat.isAttackFrameActive(frame, 9)),
    [false, false, true, true, true, true, true, false, false]
);
assert.equal(combat.isAttackFrameActive(2, 5), true);

assert.equal(combat.HIT_FLASH_DURATION_MS, 100);

const target = { hp: 30, maxHp: 30, canReceiveDamage: true };
assert.deepEqual(combat.applyDamage(target, 12),
    { applied: true, killed: false, hp: 18, damage: 12 });
assert.equal(target.hitFlashMs, combat.HIT_FLASH_DURATION_MS);
target.canReceiveDamage = false;
assert.deepEqual(combat.applyDamage(target, 12),
    { applied: false, killed: false, hp: 18 });
target.canReceiveDamage = true;
assert.equal(combat.applyDamage(target, 99).killed, true);
assert.equal(target.isDead, true);
assert.equal(target.canReceiveDamage, false);

const practiceTarget = {
    hp: 40,
    maxHp: 40,
    canReceiveDamage: true,
    debugNoHpLoss: true
};
assert.deepEqual(combat.applyDamage(practiceTarget, 12), {
    applied: true,
    killed: false,
    hp: 40,
    damage: 0,
    hpPreserved: true
}, 'debug HP lock must still register a real hit event');
assert.equal(practiceTarget.hp, 40);
assert.equal(practiceTarget.hitFlashMs, combat.HIT_FLASH_DURATION_MS);
assert.equal(practiceTarget.isDead, undefined);
assert.equal(practiceTarget.canReceiveDamage, true);

practiceTarget.debugNoHpLoss = false;
assert.deepEqual(combat.applyDamage(practiceTarget, 12), {
    applied: true,
    killed: false,
    hp: 28,
    damage: 12
}, 'normal damage must resume immediately after the debug HP lock is disabled');

console.log('PASS: combat body/attack hitboxes, attack windows and damage immunity.');

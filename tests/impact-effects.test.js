const assert = require('node:assert/strict');
const effects = require('../impact-effects.js');

assert.equal(effects.CONFIG.PARTICLES_PER_HIT, 5);
assert.equal(effects.CONFIG.MAX_PARTICLES_PER_BURST, 12);

const attacker = { x: 0, y: 0, width: 64, height: 64 };
const target = { x: 64, y: 0, width: 64, height: 64 };
const burst = effects.createBurst(target, attacker, {}, () => 0.5);

assert.equal(burst.length, 5);
for (const particle of burst) {
    assert.ok(particle.position.x > 64);
    assert.equal(particle.position.z, 32);
    assert.ok(particle.position.y > 0);
    assert.ok(particle.velocity.x > 0, 'blood should spray away from the attacker');
    assert.ok(particle.velocity.y > 0, 'droplets should initially rise');
    assert.ok(particle.radius > 0);
    assert.equal(particle.bounced, false);
}
assert.equal(effects.createBurst(target, attacker, { count: 8, intensity: 1.3 }).length, 8);
assert.equal(effects.createBurst(target, attacker, { count: 99 }).length, 12);

const particle = {
    position: { x: 0, y: 2, z: 0 },
    velocity: { x: 0, y: -45, z: 0 },
    radius: 1,
    groundY: 0,
    ageMs: 0,
    maxAgeMs: 1000,
    bounced: false,
    active: true
};
assert.equal(effects.updateParticle(particle, 50), 'bounce');
assert.equal(particle.bounced, true);
assert.ok(particle.velocity.y > 0);
let state = 'active';
for (let step = 0; step < 20 && state !== 'impact'; step++) {
    state = effects.updateParticle(particle, 50);
}
assert.equal(state, 'impact');
assert.equal(particle.active, false);
assert.equal(effects.updateParticle(particle, 16), 'expired');

const deathBurst = effects.createBurst(target, attacker, { count: 8, intensity: 1.28 });
assert.equal(deathBurst.length, 8);
assert.ok(deathBurst.every(drop => drop.velocity.y > 0));

console.log('PASS: bounded blood bursts, directed 3D physics, bounce and puddle impact.');

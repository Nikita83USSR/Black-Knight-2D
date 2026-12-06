const assert = require('node:assert/strict');
const effects = require('../impact-effects.js');

assert.equal(effects.CONFIG.PARTICLES_PER_HIT, 8);
const attacker = { x: 0, y: 0, width: 64, height: 64 };
const target = { x: 64, y: 0, width: 64, height: 64 };
const burst = effects.createBurst(target, attacker, () => 0.5);

assert.equal(burst.length, 8);
for (const particle of burst) {
    assert.equal(particle.position.x, 96);
    assert.equal(particle.position.z, 32);
    assert.ok(particle.position.y > 0);
    assert.ok(particle.velocity.x > 0, 'blood should spray away from the attacker');
    assert.ok(particle.velocity.y > 0, 'blood droplets should initially rise');
    assert.ok(particle.radius > 0);
    assert.equal(particle.bounced, false);
}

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
assert.ok(particle.velocity.y > 0, 'the first ground contact should produce a small bounce');
let result = 'active';
for (let step = 0; step < 8 && result === 'active'; step++) {
    result = effects.updateParticle(particle, 50);
}
assert.equal(result, 'impact', 'the bounced drop should settle on the dungeon floor');
assert.equal(particle.active, false);
assert.equal(effects.updateParticle(particle, 16), 'expired');

const shortLived = {
    position: { x: 0, y: 40, z: 0 },
    velocity: { x: 0, y: 0, z: 0 },
    radius: 1,
    groundY: 0,
    ageMs: 0,
    maxAgeMs: 10,
    bounced: false,
    active: true
};
assert.equal(effects.updateParticle(shortLived, 16), 'expired');

console.log('PASS: blood burst direction, 3D gravity, bounce and floor impact.');

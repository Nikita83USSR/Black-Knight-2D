const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
    CONFIG,
    createEventTracks,
    getEventState,
    calculateLayerPosition
} = require('../sky-phenomena.js');

function run() {
    const source = fs.readFileSync(path.join(__dirname, '..', 'sky-phenomena.js'), 'utf8');
    const tracksA = createEventTracks(123456);
    const tracksB = createEventTracks(123456);
    assert.deepEqual(tracksA, tracksB,
        'transient sky events must be deterministic for a dungeon seed');
    assert.ok(tracksA.comet.period >= CONFIG.cometPeriodMin &&
        tracksA.comet.period <= CONFIG.cometPeriodMax &&
        tracksA.meteor.period >= CONFIG.meteorPeriodMin &&
        tracksA.meteor.period <= CONFIG.meteorPeriodMax &&
        tracksA.fireball.period >= CONFIG.fireballPeriodMin &&
        tracksA.fireball.period <= CONFIG.fireballPeriodMax,
        'each astronomical event must have a separate sparse recurrence interval');
    assert.ok(tracksA.comet.duration >= CONFIG.cometDurationMin &&
        tracksA.comet.duration <= CONFIG.cometDurationMax &&
        tracksA.meteor.duration < 1 &&
        tracksA.fireball.duration < 1.5,
        'comets, meteors and fireballs must retain their distinct timescales');

    const comet = getEventState(
        tracksA.comet.startDelay + tracksA.comet.duration * 0.5, tracksA.comet
    );
    assert.ok(comet.active && comet.opacity > 0.7 &&
        comet.u > tracksA.comet.startU && comet.u < tracksA.comet.endU,
        'a comet must travel slowly across the sky with a fading head and two trailing tails');
    assert.ok(source.includes('float isDustTail') && source.includes('float isIonTail') &&
        source.includes('float isCometHead') && source.includes('float cometTailWidth'),
        'a comet must use separate broad dust, narrow ion and coma sprites');

    const meteor = getEventState(
        tracksA.meteor.startDelay + tracksA.meteor.duration * 0.5, tracksA.meteor
    );
    assert.ok(meteor.active && meteor.opacity > 0.7 && Number.isFinite(meteor.angle) &&
        tracksA.meteor.startU >= 0.30 && tracksA.meteor.startU <= 0.70 &&
        tracksA.meteor.startV >= 0.30 && tracksA.meteor.startV <= 0.70,
        'a sporadic meteor must form a sharp, short-lived streak inside the visible sky');

    const fireball = getEventState(
        tracksA.fireball.startDelay + tracksA.fireball.duration * 0.5, tracksA.fireball
    );
    assert.ok(fireball.active && fireball.opacity > 0.95 &&
        tracksA.fireball.startU >= 0.30 && tracksA.fireball.startU <= 0.70 &&
        tracksA.fireball.startV >= 0.30 && tracksA.fireball.startV <= 0.70,
        'a fireball must briefly peak brightly within the visible sky');
    const train = getEventState(
        tracksA.fireball.startDelay + tracksA.fireball.duration +
            tracksA.fireball.trainDuration * 0.35, tracksA.fireball
    );
    assert.ok(!train.active && train.train && train.opacity > 0 && train.opacity < 0.44,
        'the fireball may leave a separate luminous train which quickly fades');
    const expired = getEventState(
        tracksA.fireball.startDelay + tracksA.fireball.duration +
            tracksA.fireball.trainDuration + 0.1, tracksA.fireball
    );
    assert.equal(expired.opacity, 0,
        'the meteor train must fully disappear rather than remain as a permanent line');

    assert.ok(source.includes('points.renderOrder = -1080') &&
        source.includes('THREE.AdditiveBlending') &&
        source.includes('depthWrite: false') &&
        source.includes('geometry.attributes.position.needsUpdate = true'),
        'transient effects must be GPU-batched, additive, depth-safe and updated without new meshes');
    assert.ok(source.includes('gl_PointSize = min(220.0') &&
        source.includes('spriteSizes: Object.freeze([176, 176, 62, 92, 120, 150])'),
        'all comet and meteor elements must stay within a controlled GPU point size');

    const start = calculateLayerPosition({
        targetX: 500, targetZ: 600,
        startTargetX: 500, startTargetZ: 600,
        endTargetX: 3500, endTargetZ: 2600,
        halfViewWidth: 480, halfViewHeight: 270,
        layerDepth: CONFIG.depth, parallaxFactor: CONFIG.parallax,
        cameraHeight: 800, cameraDepth: 600
    });
    assert.equal(start.x, 500);
    assert.equal(start.progressX, 0);
    assert.equal(start.progressY, 0);
    const end = calculateLayerPosition({
        targetX: 3500, targetZ: 2600,
        startTargetX: 500, startTargetZ: 600,
        endTargetX: 3500, endTargetZ: 2600,
        halfViewWidth: 480, halfViewHeight: 270,
        layerDepth: CONFIG.depth, parallaxFactor: CONFIG.parallax,
        cameraHeight: 800, cameraDepth: 600
    });
    assert.equal(end.progressX, 1);
    assert.equal(end.progressY, 1);
    assert.equal(end.x, 3500 + 480 * CONFIG.parallax);
    assert.equal(calculateLayerPosition({}), null,
        'invalid map/camera data must not create NaN transforms');
}
run();
console.log('Sky phenomena tests passed.');

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
    CONFIG,
    RIBBON_SPECS,
    createEventTracks,
    getEventState,
    getCometTailOrientation,
    createCometTailGeometry,
    calculateLayerPosition
} = require('../sky-phenomena.js');

function run() {
    const source = fs.readFileSync(path.join(__dirname, '..', 'sky-phenomena.js'), 'utf8');
    const tracksA = createEventTracks(123456);
    const tracksB = createEventTracks(123456);
    assert.deepEqual(tracksA, tracksB,
        'sky events must remain deterministic for a dungeon seed');

    assert.ok(tracksA.comet.period >= CONFIG.cometPeriodMin &&
        tracksA.comet.period <= CONFIG.cometPeriodMax &&
        tracksA.meteor.period >= CONFIG.meteorPeriodMin &&
        tracksA.meteor.period <= CONFIG.meteorPeriodMax &&
        tracksA.fireball.period >= CONFIG.fireballPeriodMin &&
        tracksA.fireball.period <= CONFIG.fireballPeriodMax,
        'comet, meteor and bolide events must have separate recurrence periods');
    assert.ok(tracksA.comet.duration >= CONFIG.cometDurationMin &&
        tracksA.comet.duration <= CONFIG.cometDurationMax &&
        tracksA.meteor.duration > 0.55 && tracksA.meteor.duration < 0.9 &&
        tracksA.fireball.duration > 1 && tracksA.fireball.duration < 1.4,
        'the comet must drift slowly while meteors and bolides cross the sky quickly');

    const comet = getEventState(
        tracksA.comet.startDelay + tracksA.comet.duration * 0.5, tracksA.comet
    );
    assert.ok(comet.active && comet.opacity > 0.7 &&
        comet.u > tracksA.comet.startU && comet.u < tracksA.comet.endU &&
        Number.isFinite(comet.velocity.u) && Number.isFinite(comet.velocity.v),
        'the comet head must follow a curved, smooth path');
    const solar = getCometTailOrientation(comet.u, comet.v, CONFIG.sunPosition, comet.velocity);
    const awayFromSun = Math.atan2(comet.v - CONFIG.sunPosition.v, comet.u - CONFIG.sunPosition.u);
    assert.ok(Math.abs(Math.atan2(
        Math.sin(solar.ionAngle - awayFromSun),
        Math.cos(solar.ionAngle - awayFromSun)
    )) < 1e-8,
    'the ion tail must point directly away from the Sun rather than behind the motion vector');
    assert.ok(Number.isFinite(solar.dustAngle) && Math.abs(solar.dustAngle - solar.ionAngle) < 0.23,
        'the broad dust tail must curve gently near the anti-solar direction');
    assert.ok(source.includes('createCometModel') &&
        source.includes('createCometTailGeometry') &&
        source.includes('createComaMaterial') &&
        source.includes('createCometTailMaterial') &&
        source.includes('uBaseOpacity') &&
        source.includes('density * uOpacity * uBaseOpacity') &&
        source.includes('new THREE.SphereGeometry') &&
        source.includes('new THREE.IcosahedronGeometry') &&
        source.includes('Broad curved dust plume') &&
        source.includes('Narrow anti-solar ion tail'),
        'the comet must be built from volumetric 3D coma, rough nucleus, dust plume and ion-tail meshes');
    assert.ok(source.includes('angleOffset: Math.PI') &&
        source.includes('angleOffset: Math.PI - 0.22') &&
        source.includes('angleOffset: Math.PI + 0.34'),
        'meteor and bolide trails must extend behind the head, not in front of it');
    assert.ok(source.includes('writeHead(1, fireball.active ? fireball : null, 1)'),
        'the bolide head must vanish before its persistent atmospheric train');

    const meteor = getEventState(
        tracksA.meteor.startDelay + tracksA.meteor.duration * 0.48, tracksA.meteor
    );
    assert.ok(meteor.active && meteor.opacity > 0.65 &&
        Number.isFinite(meteor.angle) && meteor.u > 0 && meteor.u < 1 &&
        meteor.v > 0 && meteor.v < 1,
        'the meteor must be a fast, clearly visible atmospheric streak across the sky');

    const bolide = getEventState(
        tracksA.fireball.startDelay + tracksA.fireball.duration * 0.90, tracksA.fireball
    );
    assert.ok(bolide.active && bolide.terminalFlash > 0.4 &&
        bolide.fragmentation > 0.5 && bolide.opacity > 0.2,
        'a bolide must brighten sharply, fragment and produce a terminal flash');
    const train = getEventState(
        tracksA.fireball.startDelay + tracksA.fireball.duration +
            tracksA.fireball.trainDuration * 0.35, tracksA.fireball
    );
    assert.ok(!train.active && train.train && train.opacity > 0 && train.opacity < 0.48,
        'the bolide head must disappear before its wind-distorted luminous train fades');
    const expired = getEventState(
        tracksA.fireball.startDelay + tracksA.fireball.duration +
            tracksA.fireball.trainDuration + 0.1, tracksA.fireball
    );
    assert.equal(expired.opacity, 0,
        'the persistent atmospheric train must eventually disappear');

    assert.ok(RIBBON_SPECS.length === 6 &&
        source.includes('new THREE.Mesh(ribbonBatch.geometry, ribbonMaterial)') &&
        source.includes('depthWrite: false') &&
        source.includes('THREE.AdditiveBlending') &&
        source.includes('geometry.attributes.position.needsUpdate = true'),
        'only meteor, bolide, fragments and atmospheric train remain in the batched ribbon mesh');
    assert.ok(source.includes('headCount: headSizes.length') &&
        source.includes('cometRendering: \'volumetric-3d-meshes\'') &&
        source.includes('fragmentation') && source.includes('terminalFlash') &&
        source.includes('persistentTrain'),
        'the separate meteor and bolide head layer must retain fragments and terminal flash without replacing the 3D comet');
    assert.ok(source.includes('Math.sin(t * Math.PI)') &&
        source.includes('const dirX = Math.cos(angle) * coverageWidth'),
        'the remaining meteor and bolide ribbons must support curved view-aspect-correct trails');

    class FakeBufferAttribute {
        constructor(array, itemSize) {
            this.array = array;
            this.itemSize = itemSize;
            this.count = array.length / itemSize;
        }
    }
    class FakeBufferGeometry {
        constructor() { this.attributes = {}; this.index = null; }
        setAttribute(name, attribute) { this.attributes[name] = attribute; }
        setIndex(index) { this.index = index; }
        computeVertexNormals() {}
        computeBoundingSphere() {}
    }
    const fakeThree = {
        BufferGeometry: FakeBufferGeometry,
        BufferAttribute: FakeBufferAttribute
    };
    const tailGeometry = createCometTailGeometry(fakeThree, {
        segments: 24, radialSegments: 12, maxRadius: 8,
        thicknessRatio: 0.25, curve: 1.2
    });
    const tailPositions = tailGeometry.attributes.position.array;
    assert.equal(tailGeometry.attributes.uv.count, 25 * 13);
    assert.equal(tailGeometry.index.length, 24 * 12 * 6);
    assert.ok(tailPositions.every(Number.isFinite),
        'the volumetric comet tail mesh must contain only finite 3D vertices');
    const firstRingFront = tailPositions[(0 * 13 + 3) * 3 + 2];
    const firstRingBack = tailPositions[(0 * 13 + 9) * 3 + 2];
    const lastRingFront = tailPositions[(24 * 13 + 3) * 3 + 2];
    const lastRingBack = tailPositions[(24 * 13 + 9) * 3 + 2];
    assert.ok(Math.abs(lastRingFront - lastRingBack) >
        Math.abs(firstRingFront - firstRingBack) * 20,
        'the comet dust and ion envelopes must physically widen away from the nucleus');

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

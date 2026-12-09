const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
    CONFIG,
    RIBBON_SPECS,
    createEventTracks,
    getEventState,
    calculateLayerPosition,
    createRibbonBatch
} = require('../sky-phenomena.js');

function run() {
    const source = fs.readFileSync(path.join(__dirname, '..', 'sky-phenomena.js'), 'utf8');

    // The sky event module must contain no comet path, particle model or scheduler.
    assert.ok(!/comet/i.test(source),
        'the comet system must be fully removed from the runtime module');

    const tracksA = createEventTracks(123456);
    const tracksB = createEventTracks(123456);
    assert.deepEqual(tracksA, tracksB,
        'meteor and bolide events must remain deterministic for a dungeon seed');
    assert.deepEqual(Object.keys(tracksA).sort(), ['fireball', 'meteor'],
        'only meteor and bolide tracks may be created');

    assert.ok(tracksA.meteor.period >= CONFIG.meteorPeriodMin &&
        tracksA.meteor.period <= CONFIG.meteorPeriodMax &&
        tracksA.fireball.period >= CONFIG.fireballPeriodMin &&
        tracksA.fireball.period <= CONFIG.fireballPeriodMax,
        'meteor and bolide events must have separate recurrence periods');
    assert.ok(tracksA.meteor.duration > 0.55 && tracksA.meteor.duration < 0.9 &&
        tracksA.fireball.duration > 1 && tracksA.fireball.duration < 1.4,
        'meteors must cross quickly while bolides remain visible slightly longer');

    const meteor = getEventState(
        tracksA.meteor.startDelay + tracksA.meteor.duration * 0.48, tracksA.meteor
    );
    assert.ok(meteor.active && meteor.opacity > 0.65 &&
        Number.isFinite(meteor.angle) && meteor.u > 0 && meteor.u < 1 &&
        meteor.v > 0 && meteor.v < 1,
        'the meteor must be a fast, clearly visible streak across the sky');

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

    assert.equal(RIBBON_SPECS.length, 6,
        'the renderer must retain meteor, bolide, three fragment trails and one persistent train');
    assert.ok(source.includes('new THREE.Mesh(ribbonBatch.geometry, ribbonMaterial)') &&
        source.includes('depthWrite: false') &&
        source.includes('THREE.AdditiveBlending') &&
        source.includes('geometry.attributes.position.needsUpdate = true'),
        'event trails must remain batched depth-safe additive triangle ribbons');
    assert.ok(source.includes('fragmentation') && source.includes('terminalFlash') &&
        source.includes('persistentTrain'),
        'bolide fragments, terminal flash and persistent train must remain in the renderer');
    assert.ok(source.includes('heads.name = \'Meteor heads, bolide fragments and terminal flare\''),
        'the point layer must be dedicated to meteors and bolide fragments');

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
    }
    class FakeSphere {
        constructor(center, radius) { this.center = center; this.radius = radius; }
    }
    class FakeVector3 {}
    const fakeThree = {
        BufferGeometry: FakeBufferGeometry,
        BufferAttribute: FakeBufferAttribute,
        Sphere: FakeSphere,
        Vector3: FakeVector3
    };
    const batch = createRibbonBatch(fakeThree, 1920, 1080);
    const expectedVertices = CONFIG.ribbonSegments.reduce(
        (sum, segments) => sum + (segments + 1) * 2, 0
    );
    assert.equal(batch.positions.length / 3, expectedVertices);
    assert.equal(batch.ribbons.length, 6);
    assert.ok(batch.geometry.index.length > expectedVertices,
        'the shared trail mesh must contain indexed triangles for all six retained event trails');
    assert.ok(batch.positions.every(Number.isFinite),
        'the preallocated trail mesh must start with finite positions');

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
console.log('Sky meteor and bolide tests passed.');

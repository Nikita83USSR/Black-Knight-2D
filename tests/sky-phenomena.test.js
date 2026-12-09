const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {
    CONFIG,
    RIBBON_SPECS,
    HEAD_COLORS,
    createEventTracks,
    getEventState,
    calculateLayerPosition,
    createRibbonBatch,
    writeRibbon
} = require('../sky-phenomena.js');

function run() {
    const source = fs.readFileSync(path.join(__dirname, '..', 'sky-phenomena.js'), 'utf8');

    assert.ok(!/comet/i.test(source),
        'the removed comet system must not return');
    assert.ok(!/terminalFlash|persistentTrain|fireballTrain|fragmentation|cometModel|createComet/i.test(source),
        'meteor and bolide visuals must not contain explosions, a comet or long fireball trains');

    const tracksA = createEventTracks(123456);
    const tracksB = createEventTracks(123456);
    assert.deepEqual(tracksA, tracksB,
        'meteor and bolide variation must be deterministic per dungeon seed');
    assert.equal(tracksA.meteors.length, CONFIG.meteorCount);
    assert.deepEqual(Object.keys(tracksA).sort(), ['bolide', 'meteors'],
        'the event system must expose only meteor tracks and one bolide');

    assert.ok(tracksA.meteors.every(track =>
        track.kind === 'meteor' &&
        track.period >= CONFIG.meteorPeriodMin &&
        track.period <= CONFIG.meteorPeriodMax &&
        track.duration >= CONFIG.meteorDurationMin &&
        track.duration <= CONFIG.meteorDurationMax &&
        track.tailLength >= CONFIG.meteorTailLengthMin &&
        track.tailLength <= CONFIG.meteorTailLengthMax &&
        track.tailWidth >= CONFIG.meteorTailWidthMin &&
        track.tailWidth <= CONFIG.meteorTailWidthMax
    ), 'each meteor must use its own short duration, fine tail and recurrence');

    const meteorStyles = tracksA.meteors.map(track => [
        track.angle, track.startV, track.size, track.tailLength, track.tailWidth, track.opacity
    ]);
    assert.ok(new Set(meteorStyles.map(style => style.join(':'))).size > 1,
        'meteors must visibly differ in trajectory, size, tail and brightness');

    const bolideTrack = tracksA.bolide;
    assert.equal(bolideTrack.kind, 'bolide');
    assert.ok(bolideTrack.period >= CONFIG.bolidePeriodMin &&
        bolideTrack.period <= CONFIG.bolidePeriodMax &&
        bolideTrack.duration >= CONFIG.bolideDurationMin &&
        bolideTrack.duration <= CONFIG.bolideDurationMax &&
        bolideTrack.tailLength >= CONFIG.bolideTailLengthMin &&
        bolideTrack.tailLength <= CONFIG.bolideTailLengthMax &&
        bolideTrack.tailWidth >= CONFIG.bolideTailWidthMin &&
        bolideTrack.tailWidth <= CONFIG.bolideTailWidthMax &&
        bolideTrack.size > 1,
        'the bolide must be rarer and slightly larger/brighter, but retain a narrow tail');

    for (const track of [...tracksA.meteors, bolideTrack]) {
        const inactive = getEventState(track.startDelay - 0.01, track);
        assert.equal(inactive.active, false);
        const state = getEventState(track.startDelay + track.duration * 0.48, track);
        assert.ok(state.active && state.opacity > 0.2 && state.opacity <= 1 &&
            Number.isFinite(state.angle) &&
            Number.isFinite(state.u) && Number.isFinite(state.v) &&
            state.size > 0 && state.tailLength > 0 && state.tailWidth > 0,
            'each event must move as a small luminous point with a thin trail');
        const ended = getEventState(track.startDelay + track.duration + 0.01, track);
        assert.equal(ended.active, false);
        assert.equal(ended.opacity, 0,
            'the thin tail must disappear with the moving point rather than leaving a long train');
    }

    assert.equal(RIBBON_SPECS.length, CONFIG.meteorCount + 1);
    assert.equal(HEAD_COLORS.length, CONFIG.meteorCount + 1);
    assert.ok(source.includes("visualStyle: 'small-points-thin-tails'") &&
        source.includes('gl_PointSize = min(9.0') &&
        source.includes('const halfWidth = maxWidth * Math.pow(t, 1.35) * 0.5'),
        'the renderer must cap point size and taper every fine tail towards its tip');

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

    const batch = createRibbonBatch(fakeThree, 2000, 1000);
    const expectedVertices = CONFIG.ribbonSegments.reduce(
        (sum, segments) => sum + (segments + 1) * 2, 0
    );
    assert.equal(batch.positions.length / 3, expectedVertices);
    assert.equal(batch.ribbons.length, CONFIG.meteorCount + 1);
    assert.ok(batch.geometry.index.length > expectedVertices);
    assert.ok(batch.positions.every(Number.isFinite));

    const thinBatch = {
        ribbons: [{ segments: 4, startVertex: 0 }],
        positions: new Float32Array(30),
        opacities: new Float32Array(10),
        coverageWidth: 2000,
        coverageDepth: 1000
    };
    writeRibbon(thinBatch, 0, {
        active: true, u: 0.75, v: 0.45, angle: 0, opacity: 0.8
    }, {
        length: 0.08, width: 0.0012, curve: 0
    });
    assert.ok(thinBatch.positions.every(Number.isFinite));
    const tailTipX = thinBatch.positions[0];
    const headX = thinBatch.positions[24];
    assert.ok(tailTipX < headX,
        'the tail must trail behind the moving head rather than lead it');
    const tailTipWidth = Math.hypot(
        thinBatch.positions[0] - thinBatch.positions[3],
        thinBatch.positions[2] - thinBatch.positions[5]
    );
    const headWidth = Math.hypot(
        thinBatch.positions[24] - thinBatch.positions[27],
        thinBatch.positions[26] - thinBatch.positions[29]
    );
    assert.ok(tailTipWidth < 1e-6 && headWidth > 0 && headWidth <= 1.21,
        'the tail tip must taper to a fine line with a width around one world pixel');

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
console.log('Fine meteor and bolide streak tests passed.');

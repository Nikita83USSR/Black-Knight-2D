const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '..', 'sky-structures.js'), 'utf8');
const {
    CONFIG,
    CONSTELLATION_LAYOUTS,
    createRandom,
    createStarRecords,
    getMapProgress,
    calculateLayerPosition
} = require('../sky-structures.js');

function run() {
    assert.equal(CONSTELLATION_LAYOUTS.length, 8,
        'the sky map should contain eight recognizable main constellations');
    const required = [
        'Большая Медведица', 'Кассиопея', 'Орион', 'Лебедь',
        'Лира', 'Скорпион', 'Лев', 'Пегас'
    ];
    assert.deepEqual(CONSTELLATION_LAYOUTS.map(item => item.name), required);
    assert.ok(CONSTELLATION_LAYOUTS.every(item => item.points.length >= 4),
        'each constellation must remain recognizable from its anchor-star arrangement');
    assert.ok(CONSTELLATION_LAYOUTS.every(item => !Object.prototype.hasOwnProperty.call(item, 'edges')),
        'constellation outlines and connector lines must be removed');
    assert.ok(!source.includes('new THREE.LineSegments') &&
        !source.includes('new THREE.LineBasicMaterial') &&
        source.includes('uCrossStyle') && source.includes('crossGlow'),
        'constellations should render only larger stars with a subtle four-point cross');
    assert.ok(source.includes('points.onBeforeRender = () =>') &&
        source.includes('constellationStars.onBeforeRender = () =>') &&
        source.includes('uniforms.uTime.value = frameClock()'),
        'binary stars, clusters and constellations must animate on every render without camera movement');
    assert.ok(source.includes('float pulse = clamp(1.0 + aTwinkle * wave, 0.45, 1.60)') &&
        source.includes('aSize * uPixelRatio * (0.72 + 0.28 * pulse)'),
        'the special sky objects must show visible brightness and size shimmer');

    assert.ok(CONFIG.binaryPairCount >= 24,
        'the sky should contain enough visual double-star systems');
    assert.ok(CONFIG.binaryDepth < -400 && CONFIG.clusterDepth < CONFIG.binaryDepth &&
        CONFIG.constellationDepth < CONFIG.clusterDepth,
        'all sky structures must stay behind the Moon and become progressively deeper');
    assert.ok(CONFIG.binaryParallax > CONFIG.clusterParallax &&
        CONFIG.clusterParallax > CONFIG.constellationParallax,
        'constellation chart must move less than clusters and binary stars');
    const recordsA = createStarRecords(123456, 480, 300);
    const recordsB = createStarRecords(123456, 480, 300);
    assert.deepEqual(recordsA, recordsB,
        'binary systems and cluster stars must be deterministic for a dungeon seed');
    assert.equal(recordsA.binaryStars.length, CONFIG.binaryPairCount * 2);
    assert.equal(recordsA.clusterStars.length, 71,
        'compact open clusters should contain a restrained number of individual stars');
    assert.ok(recordsA.binaryStars.every(star => star.twinkle >= 0.19),
        'double stars should show visible time-driven shimmer');
    assert.ok(recordsA.clusterStars.every(star => star.twinkle >= 0.16),
        'cluster stars should also shimmer gently');
    for (let index = 0; index < recordsA.binaryStars.length; index += 2) {
        const a = recordsA.binaryStars[index];
        const b = recordsA.binaryStars[index + 1];
        const separation = Math.hypot(a.x - b.x, a.z - b.z);
        assert.ok(separation >= 4.49 && separation <= 8.51,
            'each binary pair must have a stable close separation');
    }

    const bounds = {
        startTargetX: 500, startTargetZ: 600,
        endTargetX: 3500, endTargetZ: 2600
    };
    const start = getMapProgress({
        ...bounds, targetX: bounds.startTargetX, targetZ: bounds.startTargetZ
    });
    assert.deepEqual(start, { progressX: 0, progressY: 0 });
    const end = calculateLayerPosition({
        ...bounds,
        targetX: bounds.endTargetX,
        targetZ: bounds.endTargetZ,
        halfViewWidth: 480,
        halfViewHeight: 270,
        layerDepth: CONFIG.constellationDepth,
        parallaxFactor: CONFIG.constellationParallax,
        cameraHeight: 800,
        cameraDepth: 600
    });
    assert.equal(end.progressX, 1);
    assert.equal(end.progressY, 1);
    assert.ok(end.screenOffsetX < 480 * CONFIG.clusterParallax);
    assert.ok(end.screenOffsetY < 270 * CONFIG.clusterParallax);
    assert.equal(calculateLayerPosition({}), null,
        'invalid view data must not create NaN transforms');
}
run();
console.log('Sky structures tests passed.');

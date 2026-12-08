const assert = require('node:assert/strict');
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
    assert.ok(CONSTELLATION_LAYOUTS.every(item => item.points.length >= 4 && item.edges.length >= 3),
        'each constellation must have a useful connected star pattern');
    for (const item of CONSTELLATION_LAYOUTS) {
        for (const [from, to] of item.edges) {
            assert.ok(from >= 0 && to >= 0 && from < item.points.length && to < item.points.length,
                item.name + ' must only connect existing guide stars');
            assert.notEqual(from, to, item.name + ' must not contain zero-length links');
        }
    }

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

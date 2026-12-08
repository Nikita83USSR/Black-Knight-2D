const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const source = fs.readFileSync(path.join(__dirname, '..', 'sky-structures.js'), 'utf8');
const {
    CONFIG,
    STAR_CATALOG,
    CONSTELLATION_LAYOUTS,
    getStarColorFromBv,
    getStarSizeFromMagnitude,
    getStarBrightnessFromMagnitude,
    projectConstellationStars,
    createRandom,
    createStarRecords,
    getEclipseVisibility,
    getMapProgress,
    calculateLayerPosition
} = require('../sky-structures.js');

function run() {
    assert.equal(CONSTELLATION_LAYOUTS.length, 10,
        'the sky map should contain ten real constellation patterns');
    const required = [
        'Большая Медведица', 'Кассиопея', 'Орион', 'Лебедь', 'Лира',
        'Скорпион', 'Лев', 'Пегас', 'Малая Медведица', 'Большой Пёс'
    ];
    assert.deepEqual(CONSTELLATION_LAYOUTS.map(item => item.name), required);
    assert.equal(STAR_CATALOG.reduce((sum, item) => sum + item.stars.length, 0), 79,
        'the constellation chart should contain 79 individually catalogued stars');
    assert.ok(CONSTELLATION_LAYOUTS.every(item => item.stars.length >= 5),
        'each constellation must include enough real anchor stars to remain recognizable');
    assert.ok(CONSTELLATION_LAYOUTS.every(item => !Object.prototype.hasOwnProperty.call(item, 'edges')),
        'constellation outlines and connector lines must remain removed');
    const catalogStars = STAR_CATALOG.flatMap(item => item.stars);
    assert.ok(catalogStars.every(star => Number.isFinite(star.ra) &&
        Number.isFinite(star.dec) && Number.isFinite(star.mag) &&
        Number.isFinite(star.bv) && typeof star.spectral === 'string' &&
        typeof star.designation === 'string' && Number.isFinite(star.hip)),
        'every real constellation star must retain J2000 coordinates, V magnitude, B-V, spectral type and catalogue ID');
    const polaris = catalogStars.find(star => star.name === 'Polaris');
    const sirius = catalogStars.find(star => star.name === 'Sirius');
    assert.ok(polaris && polaris.poleStar && polaris.ra === 2.52975 &&
        polaris.dec > 89.2 && polaris.mag === 1.97,
        'Polaris must be included at its real northern-sky coordinates and apparent magnitude');
    assert.ok(sirius && sirius.brightest && sirius.mag === -1.44 &&
        STAR_CATALOG.find(item => item.id === 'canis-major').stars.includes(sirius),
        'Sirius must be represented in Canis Major with its real brightest-star magnitude');
    assert.ok(getStarSizeFromMagnitude(sirius.mag) > getStarSizeFromMagnitude(polaris.mag) &&
        getStarBrightnessFromMagnitude(sirius.mag) > getStarBrightnessFromMagnitude(polaris.mag),
        'apparent magnitude must influence star size and brightness');
    assert.equal(getStarColorFromBv(sirius.bv).length, 3,
        'catalogue B-V colour indices must map to a visible RGB star colour');
    for (const constellation of STAR_CATALOG) {
        const projected = projectConstellationStars(constellation.stars);
        assert.equal(projected.length, constellation.stars.length,
            'all catalogue stars must project into their real constellation pattern');
        assert.ok(projected.every(star => Number.isFinite(star.x) && Number.isFinite(star.z) &&
            Math.abs(star.x) <= 1 && Math.abs(star.z) <= 1),
            'gnomonic constellation projection must produce finite normalized sky coordinates');
    }
    assert.ok(!source.includes('new THREE.LineSegments') &&
        !source.includes('new THREE.LineBasicMaterial') &&
        source.includes('uCrossStyle') && source.includes('crossGlow') &&
        source.includes('aCrossLength') && source.includes('aCrossThickness') &&
        source.includes('aCrossFlashStrength'),
        'constellation crosses must remain GPU-batched with individually varied line length and thickness');
    assert.ok(source.includes("aApparentMagnitude") && source.includes("aBvColorIndex"),
        'rendered constellation points must retain their real apparent magnitude and B-V metadata');
    assert.ok(source.includes('function setAnimationTime(timestampMs)') &&
        source.includes('material.uniforms.uTime.value = timeSeconds') &&
        source.includes('setAnimationTime,'),
        'binary stars, clusters and constellations must receive the current rendered-frame time');
    assert.ok(source.includes('float rayLimit = mix(0.34, 0.42, clamp(vCrossLength, 0.0, 1.0))') &&
        source.includes('float rayHalfWidth = mix(0.055, 0.075, clamp(vCrossThickness, 0.0, 1.0))') &&
        source.includes('(0.38 + 0.62 * vCrossFlash)') &&
        source.includes('smoothstep(0.955, 0.965, crossCycle)') &&
        source.includes('crossFlashStrength: 0.72') &&
        source.includes('22 + ((Number(star.hip) || 0) % 17)') &&
        !source.includes('vCrossPulse'),
        'constellation crosses must remain visible at rest, be moderately shortened, and flash independently at staggered intervals');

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
    assert.equal(recordsA.eclipsingPairIndexes.length, CONFIG.eclipsingBinaryPairCount,
        'only the configured small number of double-star systems should eclipse');
    const eclipsePairs = new Set(recordsA.eclipsingPairIndexes);
    assert.equal(eclipsePairs.size, CONFIG.eclipsingBinaryPairCount,
        'eclipsing pair selection must not duplicate a binary system');
    for (let pairIndex = 0; pairIndex < CONFIG.binaryPairCount; pairIndex++) {
        const pair = recordsA.binaryStars.slice(pairIndex * 2, pairIndex * 2 + 2);
        const eclipsingComponents = pair.filter(star => star.behavior === 5);
        assert.equal(eclipsingComponents.length, eclipsePairs.has(pairIndex) ? 1 : 0,
            'an eclipsing system must dim only one component while its companion remains visible');
    }
    assert.ok(getEclipseVisibility(0, 44, 0) > 0.99);
    assert.ok(getEclipseVisibility(22, 44, 0) < 0.20,
        'the eclipsing component should fade deeply for a short, repeatable interval');
    assert.ok(getEclipseVisibility(44, 44, 0) > 0.99,
        'the eclipsing component should recover after the event');
    assert.ok(source.includes('aBehavior') && source.includes('aEventPeriod') &&
        source.includes('eclipseEnvelope') && source.includes('visibility = 1.0 - eclipse * 0.86'),
        'eclipses must be calculated in the GPU shader without extra star meshes');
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

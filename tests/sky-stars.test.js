const assert = require('node:assert/strict');
const {
    CONFIG,
    STAR_ANIMATION_BEHAVIOR_NAMES,
    STAR_ANIMATION_PROFILES,
    chooseStarAnimationBehavior,
    getStarBehaviorPulse,
    getMapProgress,
    calculateLayerPosition,
    createRandom,
    equatorialToGalactic,
    galacticToEquatorial,
    sampleSkyDirection,
    getMilkyWayNorthExtension,
    createMilkyWayNebulaGeometry
} = require('../sky-stars.js');

function run() {
    const source = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'sky-stars.js'), 'utf8');
    assert.equal(CONFIG.layers.length, 3,
        'the initial starfield should use three distinct depth layers');
    const [near, middle, far] = CONFIG.layers;
    assert.ok(near.depth < -400 && middle.depth < near.depth && far.depth < middle.depth,
        'every star layer must stay behind the Moon, with the far layer deepest');
    assert.ok(near.parallax > middle.parallax && middle.parallax > far.parallax,
        'nearer background stars must move more than distant stars');
    assert.ok(near.parallax < 1,
        'even the nearest star layer must have less parallax than the Moon');
    assert.ok(CONFIG.layers.every(layer => layer.count > 0),
        'every depth layer must contain stars');
    assert.equal(near.count, 720, 'the near layer should contain three times its original 240 stars');
    assert.equal(middle.count, 2880, 'the middle layer should contain three times its original 960 stars');
    assert.equal(far.count, 9000, 'the far layer should contain three times its original 3000 stars');
    assert.equal(CONFIG.layers.reduce((sum, layer) => sum + layer.count, 0), 12600,
        'the sky should have a dense base field with more even coverage');
    assert.ok(near.sizeMin >= 1.5 && middle.sizeMin >= 1.2 && far.sizeMin >= 1.0,
        'stars must have a visible minimum pixel size');
    assert.ok(near.brightnessMin > middle.brightnessMin &&
        middle.brightnessMin > far.brightnessMin,
        'nearer stars should be brighter than the deeper layers');
    assert.equal(require('../sky-stars.js').STAR_TYPE_NAMES.length, 7,
        'the starfield must provide seven visually distinct star classes');
    assert.deepEqual(require('../sky-stars.js').STAR_TYPE_NAMES, [
        'distant-pinpoint', 'white', 'ice-blue', 'warm-gold',
        'variable', 'halo', 'diffraction'
    ]);
    assert.deepEqual(STAR_ANIMATION_BEHAVIOR_NAMES, [
        'subtle', 'gentle', 'fast-scintillation', 'slow-pulsation', 'rare-flash'
    ]);
    assert.deepEqual(STAR_ANIMATION_PROFILES.map(profile => [
        profile.speedMin, profile.speedMax, profile.amplitudeMin, profile.amplitudeMax
    ]), [
        [0.25, 0.75, 0.025, 0.075],
        [0.65, 1.35, 0.14, 0.25],
        [7.5, 13.5, 0.20, 0.36],
        [0.28, 0.55, 0.30, 0.44],
        [0.45, 0.90, 0.06, 0.12]
    ]);
    const behaviorRandom = createRandom(4152026);
    const behaviorCounts = Array.from({ length: STAR_ANIMATION_BEHAVIOR_NAMES.length }, () => 0);
    for (let index = 0; index < 20000; index++) {
        behaviorCounts[chooseStarAnimationBehavior(behaviorRandom)]++;
    }
    const expectedBehaviorShares = [0.60, 0.25, 0.10, 0.04, 0.01];
    assert.ok(behaviorCounts.every((count, index) =>
        Math.abs(count / 20000 - expectedBehaviorShares[index]) < 0.012
    ), 'the generated sky must follow the approved 60/25/10/4/1 animation distribution');
    const fastSamples = Array.from({ length: 180 }, (_, index) =>
        getStarBehaviorPulse(index * 0.035, 0.31, 10.5, 0.30, 2)
    );
    assert.ok(Math.max(...fastSamples) - Math.min(...fastSamples) > 0.35,
        'fast scintillation must visibly fluctuate at a higher rate than the ordinary twinkle');
    const flareBaseline = getStarBehaviorPulse(0, 0, 0.7, 0.08, 4, 60, 0);
    const flarePeak = getStarBehaviorPulse(58.38, 0, 0.7, 0.08, 4, 60, 0);
    assert.ok(flarePeak > flareBaseline + 1.0,
        'rare-flash stars must produce a brief, bright event rather than continuous flicker');
    assert.ok(source.includes('aBehavior') && source.includes('aEventPeriod') &&
        source.includes('fastWave') && source.includes('pulseWave') &&
        source.includes('eventFlash') && source.includes('flashGlow'),
        'the GPU shader must implement independent fast, pulsating and rare-flash behavior');
    assert.ok(source.includes('[1.00, 0.88, 0.58]') &&
        source.includes('[1.00, 0.68, 0.40]') &&
        source.includes('[0.92, 0.48, 0.34]'),
        'yellow, orange and orange-red color variants must all exist');
    assert.ok(CONFIG.layers.every(layer => layer.flareChance > 0 && layer.flareChance < 0.1),
        'rare diffraction stars must be present in every layer but remain uncommon');
    const seededTypes = require('../sky-stars.js').chooseStarType;
    const typeRandom = createRandom(77123);
    const typeCounts = Array.from({ length: 7 }, () => 0);
    for (let index = 0; index < 20000; index++) {
        typeCounts[seededTypes(typeRandom, 0.01)]++;
    }
    assert.ok(typeCounts.every(count => count > 0),
        'a large generated field must contain every star type');
    assert.ok(typeCounts[0] > typeCounts[6] && typeCounts[1] > typeCounts[5],
        'faint and standard stars should dominate; special stars must remain rare');
    assert.ok(source.includes("geometry.setAttribute('aType'"),
        'each point must retain its stable visual class in the GPU geometry');
    assert.ok(source.includes("geometry.setAttribute('aMagnitude'"),
        'each star must retain its apparent-magnitude class as stable metadata');
    const chooseMagnitude = require('../sky-stars.js').chooseApparentMagnitude;
    const magnitudeRandom = createRandom(99102);
    const magnitudeCounts = Array.from({ length: 6 }, () => 0);
    for (let index = 0; index < 20000; index++) {
        magnitudeCounts[chooseMagnitude(magnitudeRandom) - 1]++;
    }
    assert.ok(magnitudeCounts.every(count => count > 0),
        'the field should contain stars spanning apparent magnitudes one through six');
    assert.ok(magnitudeCounts[4] > magnitudeCounts[0],
        'fainter magnitude classes should be more numerous than the brightest class');
    const magnitudeBrightness = require('../sky-stars.js').getMagnitudeBrightness;
    assert.deepEqual([1,2,3,4,5,6].map(magnitudeBrightness), [1,0.94,0.87,0.79,0.70,0.61],
        'lower magnitude numbers must map to brighter visible stars');
    const chooseColor = require('../sky-stars.js').getStarColor;
    const warmColor = chooseColor(3, () => 0.99);
    assert.deepEqual(warmColor, [0.92,0.48,0.34],
        'the warm-star class must include an orange-red naked-eye appearance');
    assert.ok(source.includes('haloGlow') && source.includes('horizontalRay') &&
        source.includes('verticalRay'),
        'halo and diffraction classes need distinct shader treatments');
    assert.ok(STAR_ANIMATION_PROFILES[0].amplitudeMax < STAR_ANIMATION_PROFILES[1].amplitudeMin,
        'the quietest stars must remain visibly calmer than gently twinkling stars');
    const pulse = require('../sky-stars.js').getStarPulse;
    const pulseSamples = Array.from({ length: 80 }, (_, index) =>
        pulse(index * 0.19, 0.73, 0.91, 0.4)
    );
    assert.ok(Math.max(...pulseSamples) - Math.min(...pulseSamples) > 0.40,
        'star brightness must visibly breathe as elapsed time advances');
    assert.ok(pulseSamples.every(value => value >= 0.55 && value <= 1.45),
        'twinkle must never extinguish stars or produce runaway flashes');
    assert.equal(pulse(NaN, 0, 1, 0.2), 1,
        'invalid animation time must safely preserve constant brightness');
    assert.ok(source.includes('aFlareAngle') && source.includes('horizontalRay') &&
        source.includes('verticalRay'),
        'rare diffraction stars should have soft four-point rays');
    assert.ok(source.includes('uTime * aSpeed'),
        'twinkle must be time-driven rather than tied to camera coordinates');
    assert.ok(source.includes('function setAnimationTime(timestampMs)') &&
        source.includes('layer.material.uniforms.uTime.value = timeSeconds') &&
        source.includes('setAnimationTime,'),
        'star shader time must be explicitly set from each rendered frame, independently of camera movement');
    assert.ok(source.includes('float pulse = clamp(1.0 + aTwinkle * wave + eventFlash * 1.35, 0.50, 2.15)') &&
        source.includes('float pulseGlow') && source.includes('sizePulse'),
        'star behavior must drive brightness, halo and size, including short flash peaks');
    assert.ok(!source.includes('material.uniforms.uTime.value += elapsedSeconds'),
        'camera updates must not be responsible for advancing the star shader clock');
    assert.ok(source.includes('pulseGlow') && source.includes('float sizePulse = 0.72 + 0.28 * pulse'),
        'star brightness, size and halo must respond to the same animated pulse');
    assert.ok(source.includes('speedMin: 7.5, speedMax: 13.5') &&
        source.includes('sizePulse'),
        'fast atmospheric scintillation should use a distinct higher-frequency profile');
    const milkyWayGeometryFactory = source.slice(
        source.indexOf('function createMilkyWayNebulaGeometry'),
        source.indexOf('function configureMilkyWayTexture')
    );
    assert.ok(source.includes('function sampleSkyDirection(') &&
        !source.includes('galacticStarFraction') &&
        source.includes('Black Knight 2D — Milky Way JPEG texture (70% darker)') &&
        source.includes('assets/milkyway.jpg?v=milkyway-photo-dark-01') &&
        source.includes('const MILKY_WAY_DIM_TINT = 0x4d4d4d') &&
        source.includes('color: MILKY_WAY_DIM_TINT') &&
        source.includes('createMilkyWayNebulaGeometry') &&
        source.includes('THREE.TextureLoader') &&
        source.includes('texture.wrapS = THREE.ClampToEdgeWrapping') &&
        source.includes('texture.wrapT = THREE.ClampToEdgeWrapping') &&
        source.includes('ready: milkyWayReady'),
        'the custom Milky Way JPEG must load from the local assets folder and be dimmed by 70%');
    assert.ok(milkyWayGeometryFactory.includes('new THREE.PlaneGeometry(width, height + extension)') &&
        milkyWayGeometryFactory.includes('geometry.translate(0, 0, -extension / 2)') &&
        !milkyWayGeometryFactory.includes('equatorialToGalactic'),
        'the rectangular Milky Way artwork retains planar UVs and extends north without shifting its southern edge');
    assert.equal(CONFIG.milkyWayNorthExtensionRatio, 0.16);
    assert.equal(CONFIG.milkyWayNorthExtensionMinTiles, 4);
    const northExtension = getMilkyWayNorthExtension(1200, 64);
    assert.equal(northExtension, 256,
        'the background must gain at least four tile widths of northern coverage');
    assert.ok(getMilkyWayNorthExtension(2400, 64) > northExtension,
        'larger viewports receive a proportionally larger northward extension');

    class FakePlaneGeometry {
        constructor(width, height) {
            this.width = width;
            this.height = height;
            this.rotationX = 0;
            this.translation = [0, 0, 0];
        }
        rotateX(value) { this.rotationX = value; return this; }
        translate(x, y, z) { this.translation = [x, y, z]; return this; }
    }
    const extendedGeometry = createMilkyWayNebulaGeometry(
        { PlaneGeometry: FakePlaneGeometry }, 800, 1200, 256
    );
    assert.equal(extendedGeometry.width, 800);
    assert.equal(extendedGeometry.height, 1456);
    assert.deepEqual(extendedGeometry.translation, [0, 0, -128],
        'the sky texture extends upward while preserving the original southern edge');
    const milkyWayAssetPath = require('node:path').join(__dirname, '..', 'assets', 'milkyway.jpg');
    assert.ok(require('node:fs').statSync(milkyWayAssetPath).size > 0,
        'the custom Milky Way JPEG must exist in the repository');
    assert.ok(!source.includes('https://upload.wikimedia.org') &&
        !source.includes('cdn.eso.org/images/large/eso0932a.jpg'),
        'the old star-bearing external panorama must no longer be loaded');

    const galacticCenter = equatorialToGalactic(266.4051, -28.936175);
    assert.ok(galacticCenter && Math.min(galacticCenter.longitudeDegrees, 360 - galacticCenter.longitudeDegrees) < 0.02 &&
        Math.abs(galacticCenter.latitudeDegrees) < 0.02,
        'the ICRS Galactic-centre reference must transform to l=0°, b=0°');
    const northGalacticPole = equatorialToGalactic(192.85948, 27.12825);
    assert.ok(northGalacticPole && Math.abs(northGalacticPole.latitudeDegrees - 90) < 0.02,
        'the IAU north Galactic pole must transform to b=+90°');
    const centerRoundTrip = galacticToEquatorial(0, 0);
    assert.ok(Math.abs(centerRoundTrip.raDegrees - 266.4051) < 0.02 &&
        Math.abs(centerRoundTrip.decDegrees + 28.936175) < 0.02,
        'the Galactic-to-ICRS inverse must recover the Galactic-centre reference');

    const directionRandomA = createRandom(82173);
    const directionRandomB = createRandom(82173);
    const directionsA = Array.from({ length: 4200 }, () => sampleSkyDirection(directionRandomA));
    const directionsB = Array.from({ length: 4200 }, () => sampleSkyDirection(directionRandomB));
    assert.deepEqual(directionsA, directionsB,
        'the uniformly distributed starfield must remain deterministic for the dungeon seed');
    assert.ok(directionsA.every(direction => direction.inMilkyWayBand === false &&
        Number.isFinite(direction.raDegrees) && direction.raDegrees >= 0 &&
        direction.raDegrees < 360 && Number.isFinite(direction.decDegrees) &&
        direction.decDegrees >= -90 && direction.decDegrees <= 90),
        'procedural stars must be independent of the Milky Way band and cover the full screen rectangle');
    const screenBuckets = new Array(12 * 6).fill(0);
    for (const direction of directionsA) {
        const column = Math.min(11, Math.floor(direction.raDegrees / 360 * 12));
        const row = Math.min(5, Math.floor((direction.decDegrees + 90) / 180 * 6));
        screenBuckets[row * 12 + column]++;
    }
    assert.ok(Math.min(...screenBuckets) > 20 && Math.max(...screenBuckets) < 100,
        'random stars must fill every screen region without forming a narrow galactic stripe');
    const meanAbsoluteScreenLatitude = directionsA.reduce(
        (sum, direction) => sum + Math.abs(direction.decDegrees), 0
    ) / directionsA.length;
    assert.ok(meanAbsoluteScreenLatitude > 43 && meanAbsoluteScreenLatitude < 47,
        'random star positions must remain evenly spread from the top to the bottom of the screen');
    assert.match(source, /gl_FragColor = vec4\(color, alpha\)/,
        'additive blending must receive un-premultiplied RGB so alpha is not applied twice');
    assert.doesNotMatch(source, /gl_FragColor = vec4\(color \* alpha, alpha\)/,
        'the previous double-alpha multiplication must not return');
    assert.match(source, /gl_PointSize = max\(3\.0, aSize \* uPixelRatio \* typeSizeScale \* flareScale \* sizePulse \* \(1\.0 \+ vFlash \* 0\.65\)\)/,
        'star sprites must remain larger than sub-pixel size while twinkling gently');
    assert.match(source, /smoothstep\(0\.04, 0\.34, radius\)/,
        'stars need a defined bright core with a soft halo');
    assert.match(source, /float haloSpread = 1\.35 \/ max\(0\.55, vPulse\)/,
        'bright halo stars need a pulse-responsive glow spread');
    assert.ok(source.includes('pulseGlow'),
        'the shader should visibly brighten the halo as the star pulses');
    assert.match(source, /float softGlow = exp\(-radius \* radius \* 5\.5\) \* 0\.22/,
        'a soft glow must support the antialiased star core');

    const map = { startTargetX: 500, startTargetZ: 600, endTargetX: 3500, endTargetZ: 2600 };
    const start = getMapProgress({
        ...map, targetX: map.startTargetX, targetZ: map.startTargetZ
    });
    assert.deepEqual(start, { progressX: 0, progressY: 0 });
    const middleProgress = getMapProgress({ ...map, targetX: 2000, targetZ: 1600 });
    assert.equal(middleProgress.progressX, 0.5);
    assert.equal(middleProgress.progressY, 0.5);
    const end = getMapProgress({
        ...map, targetX: map.endTargetX + 1000, targetZ: map.endTargetZ + 1000
    });
    assert.deepEqual(end, { progressX: 1, progressY: 1 },
        'progress must clamp at the far map boundaries');

    const positionInput = {
        ...map,
        targetX: map.startTargetX,
        targetZ: map.startTargetZ,
        halfViewWidth: 480,
        halfViewHeight: 270,
        layerDepth: near.depth,
        parallaxFactor: near.parallax,
        cameraHeight: 800,
        cameraDepth: 600
    };
    const startPosition = calculateLayerPosition(positionInput);
    assert.equal(startPosition.x, map.startTargetX,
        'the initial starfield composition must not jump at the start');
    assert.equal(startPosition.screenOffsetX, 0);
    assert.equal(startPosition.screenOffsetY, 0);
    assert.equal(startPosition.y, near.depth);

    const endPosition = calculateLayerPosition({
        ...positionInput, targetX: map.endTargetX, targetZ: map.endTargetZ
    });
    assert.equal(endPosition.progressX, 1);
    assert.equal(endPosition.progressY, 1);
    assert.equal(endPosition.screenOffsetX, 480 * near.parallax);
    assert.equal(endPosition.screenOffsetY, 270 * near.parallax);

    const farPosition = calculateLayerPosition({
        ...positionInput,
        layerDepth: far.depth,
        parallaxFactor: far.parallax,
        targetX: map.endTargetX,
        targetZ: map.endTargetZ
    });
    assert.ok(farPosition.screenOffsetX < endPosition.screenOffsetX);
    assert.ok(farPosition.screenOffsetY < endPosition.screenOffsetY,
        'far stars must drift less than stars behind the Moon');

    const randomA = createRandom(12345);
    const randomB = createRandom(12345);
    assert.deepEqual(
        Array.from({ length: 8 }, () => randomA()),
        Array.from({ length: 8 }, () => randomB()),
        'procedural star positions must be deterministic for a fixed seed'
    );
    assert.equal(calculateLayerPosition({}), null,
        'invalid camera/map inputs must not produce NaN transforms');
}
run();
console.log('Sky stars tests passed.');

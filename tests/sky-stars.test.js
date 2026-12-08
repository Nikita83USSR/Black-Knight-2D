const assert = require('node:assert/strict');
const { CONFIG, getMapProgress, calculateLayerPosition, createRandom } = require('../sky-stars.js');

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
    assert.equal(CONFIG.layers.reduce((sum, layer) => sum + layer.count, 0), 4200,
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
    assert.ok(CONFIG.layers.every(layer => layer.twinkleMin >= 0.1),
        'ordinary stars should have a visible but gentle base twinkle');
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
    assert.ok(source.includes('float pulse = clamp(1.0 + aTwinkle * wave, 0.45, 1.60)') &&
        source.includes('float pulseGlow') && source.includes('sizePulse'),
        'ordinary star brightness, halo and size must visibly breathe together');
    assert.ok(!source.includes('material.uniforms.uTime.value += elapsedSeconds'),
        'camera updates must not be responsible for advancing the star shader clock');
    assert.ok(source.includes('pulseGlow') && source.includes('float sizePulse = 0.72 + 0.28 * pulse'),
        'star brightness, size and halo must respond to the same animated pulse');
    assert.ok(source.includes('randomBetween(random, 0.80, 1.80)') &&
        source.includes('sizePulse'),
        'the time-driven twinkle should be both faster and visible in brightness and size');
    assert.ok(source.includes('const columns = Math.max(1, Math.ceil(') &&
        source.includes('const cellWidth = (coverageWidth * 2) / columns'),
        'stars should use even spatial coverage rather than pure random clustering');
    assert.match(source, /gl_FragColor = vec4\(color, alpha\)/,
        'additive blending must receive un-premultiplied RGB so alpha is not applied twice');
    assert.doesNotMatch(source, /gl_FragColor = vec4\(color \* alpha, alpha\)/,
        'the previous double-alpha multiplication must not return');
    assert.match(source, /gl_PointSize = max\(3\.0, aSize \* uPixelRatio \* typeSizeScale \* flareScale \* sizePulse\)/,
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

/* Black Knight — layered starfield with a photographed 360-degree Milky Way panorama.
 * The Milky Way texture is ESO/S. Brunier (CC BY 4.0); the procedural 4,200-star field
 * and catalogue constellations remain independent GPU layers.
 */
(function attachBlackKnightStars(root) {
    const CONFIG = Object.freeze({
        coverageScale: 2.4,
        galacticStarFraction: 0.62,
        milkyWayDepth: -1440,
        milkyWayParallax: 0.015,
        // The Moon reaches approximately Y=-400 at its back edge. Every star layer is farther away.
        layers: Object.freeze([
            Object.freeze({
                id: 'near', name: 'Near stars behind Moon',
                depth: -520, parallax: 0.28, count: 240,
                sizeMin: 1.7, sizeMax: 3.4,
                brightnessMin: 0.68, brightnessMax: 0.98,
                twinkleMin: 0.22, twinkleMax: 0.38, flareChance: 0.045
            }),
            Object.freeze({
                id: 'middle', name: 'Middle starfield',
                depth: -760, parallax: 0.16, count: 960,
                sizeMin: 1.35, sizeMax: 2.75,
                brightnessMin: 0.58, brightnessMax: 0.92,
                twinkleMin: 0.20, twinkleMax: 0.35, flareChance: 0.025
            }),
            Object.freeze({
                id: 'far', name: 'Distant starfield',
                depth: -1040, parallax: 0.07, count: 3000,
                sizeMin: 1.15, sizeMax: 2.35,
                brightnessMin: 0.50, brightnessMax: 0.86,
                twinkleMin: 0.17, twinkleMax: 0.30, flareChance: 0.012
            })
        ])
    });

    function clamp(value, min, max) {
        return Math.max(min, Math.min(max, value));
    }


    function getMapProgress(options = {}) {
        const { targetX, targetZ, startTargetX, startTargetZ, endTargetX, endTargetZ } = options;
        const values = [targetX, targetZ, startTargetX, startTargetZ, endTargetX, endTargetZ];
        if (!values.every(Number.isFinite)) return null;
        const progress = (value, start, end) => {
            const range = end - start;
            if (range <= 1e-6) return 0;
            return clamp((value - start) / range, 0, 1);
        };
        return {
            progressX: progress(targetX, startTargetX, endTargetX),
            progressY: progress(targetZ, startTargetZ, endTargetZ)
        };
    }

    function calculateLayerPosition(options = {}) {
        const {
            targetX, targetZ, startTargetX, startTargetZ, endTargetX, endTargetZ,
            halfViewWidth, halfViewHeight, layerDepth, parallaxFactor,
            cameraHeight, cameraDepth
        } = options;
        const values = [
            targetX, targetZ, startTargetX, startTargetZ, endTargetX, endTargetZ,
            halfViewWidth, halfViewHeight, layerDepth, parallaxFactor,
            cameraHeight, cameraDepth
        ];
        if (!values.every(Number.isFinite) || cameraHeight <= 0 ||
            halfViewWidth < 0 || halfViewHeight < 0 || parallaxFactor < 0) return null;

        const progress = getMapProgress(options);
        if (!progress) return null;
        // Every background layer follows the map less than the Moon.
        const screenOffsetX = halfViewWidth * parallaxFactor * progress.progressX;
        const screenOffsetY = halfViewHeight * parallaxFactor * progress.progressY;
        const cameraDistance = Math.hypot(cameraHeight, cameraDepth);
        return {
            x: targetX + screenOffsetX,
            y: layerDepth,
            z: targetZ + (screenOffsetY * cameraDistance + layerDepth * cameraDepth) / cameraHeight,
            progressX: progress.progressX,
            progressY: progress.progressY,
            screenOffsetX,
            screenOffsetY
        };
    }

    function createRandom(seed) {
        let state = (Number(seed) >>> 0) || 0x9e3779b9;
        return function random() {
            state += 0x6D2B79F5;
            let value = state;
            value = Math.imul(value ^ (value >>> 15), value | 1);
            value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
            return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
        };
    }

    function randomBetween(random, min, max) {
        return min + (max - min) * random();
    }

    // ICRS/J2000 -> Galactic rotation adopted by the IAU (equatorial to Galactic frame).
    const ICRS_TO_GALACTIC = Object.freeze([
        Object.freeze([-0.0548755604162154, -0.8734370902348850, -0.4838350155487132]),
        Object.freeze([ 0.4941094278755837, -0.4448296299600112,  0.7469822444972189]),
        Object.freeze([-0.8676661490190047, -0.1980763734312015,  0.4559837761750669])
    ]);

    function equatorialToGalactic(raDegrees, decDegrees) {
        if (!Number.isFinite(raDegrees) || !Number.isFinite(decDegrees) ||
            decDegrees < -90 || decDegrees > 90) return null;
        const ra = raDegrees * Math.PI / 180;
        const dec = decDegrees * Math.PI / 180;
        const cosDec = Math.cos(dec);
        const x = cosDec * Math.cos(ra);
        const y = cosDec * Math.sin(ra);
        const z = Math.sin(dec);
        const galX = ICRS_TO_GALACTIC[0][0] * x +
            ICRS_TO_GALACTIC[0][1] * y + ICRS_TO_GALACTIC[0][2] * z;
        const galY = ICRS_TO_GALACTIC[1][0] * x +
            ICRS_TO_GALACTIC[1][1] * y + ICRS_TO_GALACTIC[1][2] * z;
        const galZ = ICRS_TO_GALACTIC[2][0] * x +
            ICRS_TO_GALACTIC[2][1] * y + ICRS_TO_GALACTIC[2][2] * z;
        return {
            longitudeDegrees: (Math.atan2(galY, galX) * 180 / Math.PI + 360) % 360,
            latitudeDegrees: Math.asin(clamp(galZ, -1, 1)) * 180 / Math.PI
        };
    }

    function galacticToEquatorial(longitudeDegrees, latitudeDegrees) {
        if (!Number.isFinite(longitudeDegrees) || !Number.isFinite(latitudeDegrees) ||
            latitudeDegrees < -90 || latitudeDegrees > 90) return null;
        const longitude = longitudeDegrees * Math.PI / 180;
        const latitude = latitudeDegrees * Math.PI / 180;
        const cosLatitude = Math.cos(latitude);
        const galX = cosLatitude * Math.cos(longitude);
        const galY = cosLatitude * Math.sin(longitude);
        const galZ = Math.sin(latitude);
        // The inverse of an orthonormal rotation is its transpose.
        const x = ICRS_TO_GALACTIC[0][0] * galX +
            ICRS_TO_GALACTIC[1][0] * galY + ICRS_TO_GALACTIC[2][0] * galZ;
        const y = ICRS_TO_GALACTIC[0][1] * galX +
            ICRS_TO_GALACTIC[1][1] * galY + ICRS_TO_GALACTIC[2][1] * galZ;
        const z = ICRS_TO_GALACTIC[0][2] * galX +
            ICRS_TO_GALACTIC[1][2] * galY + ICRS_TO_GALACTIC[2][2] * galZ;
        return {
            raDegrees: (Math.atan2(y, x) * 180 / Math.PI + 360) % 360,
            decDegrees: Math.asin(clamp(z, -1, 1)) * 180 / Math.PI
        };
    }

    function randomNormal(random) {
        const u1 = Math.max(1e-7, random());
        const u2 = random();
        return Math.sqrt(-2 * Math.log(u1)) * Math.cos(Math.PI * 2 * u2);
    }

    function sampleSkyDirection(random, index = 0, count = 1) {
        if (typeof random !== 'function') return null;
        const safeCount = Math.max(1, Math.floor(Number(count) || 1));
        const safeIndex = Math.max(0, Math.floor(Number(index) || 0));
        if (random() < CONFIG.galacticStarFraction) {
            // Galactic stars concentrate around b=0°, with a broad scale-height
            // so the band is natural rather than a razor-thin mathematical line.
            const longitudeDegrees = ((safeIndex + random()) / safeCount) * 360;
            const latitudeDegrees = clamp(randomNormal(random) * 11, -34, 34);
            const equatorial = galacticToEquatorial(longitudeDegrees, latitudeDegrees);
            return { ...equatorial, inMilkyWayBand: true };
        }
        // Remaining stars fill the whole celestial sphere; sin(Dec) is uniform
        // so equal sky areas receive equal sampling instead of crowding the poles.
        const raDegrees = ((safeIndex + random()) / safeCount) * 360;
        const sinDeclination = -1 + 2 * random();
        return {
            raDegrees,
            decDegrees: Math.asin(clamp(sinDeclination, -1, 1)) * 180 / Math.PI,
            inMilkyWayBand: false
        };
    }

    // CPU-side reference for tests; the GPU shader uses the same two-frequency wave.
    function getStarPulse(elapsedSeconds, phase, speed, amplitude) {
        const values = [elapsedSeconds, phase, speed, amplitude];
        if (!values.every(Number.isFinite)) return 1;
        const wave = Math.sin(elapsedSeconds * speed + phase) * 0.72 +
            Math.sin(elapsedSeconds * speed * 0.63 + phase * 1.71) * 0.28;
        return clamp(1 + amplitude * wave, 0.55, 1.45);
    }

    const STAR_TYPE_NAMES = Object.freeze([
        'distant-pinpoint',
        'white',
        'ice-blue',
        'warm-gold',
        'variable',
        'halo',
        'diffraction'
    ]);

    const STAR_ANIMATION_BEHAVIOR_NAMES = Object.freeze([
        'subtle', 'gentle', 'fast-scintillation', 'slow-pulsation', 'rare-flash'
    ]);
    const STAR_ANIMATION_PROFILES = Object.freeze([
        Object.freeze({ speedMin: 0.25, speedMax: 0.75, amplitudeMin: 0.025, amplitudeMax: 0.075 }),
        Object.freeze({ speedMin: 0.65, speedMax: 1.35, amplitudeMin: 0.14, amplitudeMax: 0.25 }),
        Object.freeze({ speedMin: 7.5, speedMax: 13.5, amplitudeMin: 0.20, amplitudeMax: 0.36 }),
        Object.freeze({ speedMin: 0.28, speedMax: 0.55, amplitudeMin: 0.30, amplitudeMax: 0.44 }),
        Object.freeze({ speedMin: 0.45, speedMax: 0.90, amplitudeMin: 0.06, amplitudeMax: 0.12 })
    ]);

    function chooseStarAnimationBehavior(random) {
        const value = (typeof random === 'function' ? random() : Math.random());
        if (value < 0.60) return 0;
        if (value < 0.85) return 1;
        if (value < 0.95) return 2;
        if (value < 0.99) return 3;
        return 4;
    }

    function smoothStep(edge0, edge1, value) {
        const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
        return t * t * (3 - 2 * t);
    }

    function getStarBehaviorPulse(
        elapsedSeconds, phase, speed, amplitude, behavior, eventPeriod = 60, eventPhase = 0
    ) {
        const values = [elapsedSeconds, phase, speed, amplitude, behavior, eventPeriod, eventPhase];
        if (!values.every(Number.isFinite) || eventPeriod <= 0) return 1;
        const slowWave = Math.sin(elapsedSeconds * speed + phase) * 0.72 +
            Math.sin(elapsedSeconds * speed * 0.63 + phase * 1.71) * 0.28;
        const fastWave = Math.sin(elapsedSeconds * speed + phase) * 0.56 +
            Math.sin(elapsedSeconds * speed * 1.73 + phase * 2.11) * 0.29 +
            Math.sin(elapsedSeconds * speed * 2.91 + phase * 0.73) * 0.15;
        const pulseWave = Math.sin(elapsedSeconds * speed + phase) * 0.82 +
            Math.sin(elapsedSeconds * speed * 0.37 + phase * 0.62) * 0.18;
        const wave = behavior === 2 ? fastWave : behavior === 3 ? pulseWave : slowWave;
        const basePulse = clamp(1 + amplitude * wave, 0.50, 1.65);
        if (behavior !== 4) return basePulse;
        const cycle = ((elapsedSeconds + eventPhase) % eventPeriod + eventPeriod) % eventPeriod /
            eventPeriod;
        const flash = smoothStep(0.955, 0.970, cycle) *
            (1 - smoothStep(0.978, 0.992, cycle));
        return clamp(basePulse + flash * 1.35, 0.50, 2.15);
    }

    function chooseApparentMagnitude(random) {
        const value = random();
        if (value < 0.01) return 1;
        if (value < 0.045) return 2;
        if (value < 0.16) return 3;
        if (value < 0.42) return 4;
        if (value < 0.76) return 5;
        return 6;
    }

    function getMagnitudeBrightness(magnitude) {
        const brightness = [1.00, 0.94, 0.87, 0.79, 0.70, 0.61];
        const index = clamp(Math.round(magnitude) - 1, 0, 5);
        return brightness[index];
    }

    function chooseStarType(random, diffractionChance = 0.01) {
        const value = random();
        const safeChance = clamp(
            Number.isFinite(diffractionChance) ? diffractionChance : 0.01,
            0, 0.09
        );
        if (value < safeChance) return 6;
        const normalized = (value - safeChance) / Math.max(1e-6, 1 - safeChance);
        if (normalized < 0.42) return 0;
        if (normalized < 0.72) return 1;
        if (normalized < 0.84) return 2;
        if (normalized < 0.92) return 3;
        if (normalized < 0.98) return 4;
        return 5;
    }

    function getStarColor(type, random = Math.random) {
        const warmColors = [
            [1.00, 0.88, 0.58], // yellow
            [1.00, 0.68, 0.40], // orange
            [0.92, 0.48, 0.34]  // orange-red
        ];
        const colors = [
            [0.62, 0.72, 0.90], // distant, faint blue-white
            [0.92, 0.96, 1.00], // clean white
            [0.55, 0.77, 1.00], // ice blue
            warmColors[Math.min(2, Math.floor(random() * warmColors.length))],
            [0.84, 0.93, 1.00], // variable blue-white
            [0.91, 0.96, 1.00], // luminous halo
            [1.00, 0.97, 0.88]  // diffraction highlight
        ];
        return colors[clamp(Math.floor(type), 0, colors.length - 1)];
    }

    function createLayerGeometry(THREE, layerConfig, randomSeed, halfViewWidth, halfViewDepth) {
        const random = createRandom(randomSeed);
        const count = layerConfig.count;
        const positions = new Float32Array(count * 3);
        const colors = new Float32Array(count * 3);
        const sizes = new Float32Array(count);
        const brightness = new Float32Array(count);
        const phases = new Float32Array(count);
        const speeds = new Float32Array(count);
        const twinkle = new Float32Array(count);
        const behaviors = new Float32Array(count);
        const eventPeriods = new Float32Array(count);
        const eventPhases = new Float32Array(count);
        const flareStrength = new Float32Array(count);
        const flareAngles = new Float32Array(count);
        const starTypes = new Float32Array(count);
        const magnitudes = new Float32Array(count);
        const coverageWidth = halfViewWidth * CONFIG.coverageScale;
        const coverageDepth = halfViewDepth * CONFIG.coverageScale;
        const columns = Math.max(1, Math.ceil(
            Math.sqrt(count * coverageWidth / Math.max(1, coverageDepth))
        ));
        for (let index = 0; index < count; index++) {
            const offset = index * 3;
            const direction = sampleSkyDirection(random, index, count);
            positions[offset] = (direction.raDegrees / 360 * 2 - 1) * coverageWidth;
            positions[offset + 1] = 0;
            positions[offset + 2] = (direction.decDegrees / 90) * coverageDepth;
            const type = chooseStarType(random, layerConfig.flareChance);
            starTypes[index] = type;
            const color = getStarColor(type, random);
            colors[offset] = color[0];
            colors[offset + 1] = color[1];
            colors[offset + 2] = color[2];

            const magnitude = chooseApparentMagnitude(random);
            magnitudes[index] = magnitude;
            const magnitudeFactor = getMagnitudeBrightness(magnitude);
            const size = randomBetween(random, layerConfig.sizeMin, layerConfig.sizeMax);
            const sizeScale = [0.78, 0.92, 1.02, 0.98, 1.12, 1.38, 1.56][type];
            sizes[index] = size * sizeScale;
            const brightnessRanges = [
                [0.40, 0.58], [0.60, 0.80], [0.68, 0.90], [0.62, 0.84],
                [0.70, 0.92], [0.82, 0.99], [0.90, 1.00]
            ];
            const brightnessRange = brightnessRanges[type];
            const layerBrightness = randomBetween(
                random, layerConfig.brightnessMin, layerConfig.brightnessMax
            );
            brightness[index] = randomBetween(random, brightnessRange[0], brightnessRange[1]) *
                (0.88 + layerBrightness * 0.14) * magnitudeFactor;

            const behavior = chooseStarAnimationBehavior(random);
            const animationProfile = STAR_ANIMATION_PROFILES[behavior];
            behaviors[index] = behavior;
            phases[index] = random() * Math.PI * 2;
            speeds[index] = randomBetween(
                random, animationProfile.speedMin, animationProfile.speedMax
            );
            twinkle[index] = randomBetween(
                random, animationProfile.amplitudeMin, animationProfile.amplitudeMax
            );
            eventPeriods[index] = behavior === 4 ? randomBetween(random, 48, 86) : 60;
            eventPhases[index] = random() * eventPeriods[index];
            flareStrength[index] = type === 6 ? randomBetween(random, 0.72, 1.0) : 0;
            flareAngles[index] = random() * Math.PI * 0.25;
        }

        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
        geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
        geometry.setAttribute('aBrightness', new THREE.BufferAttribute(brightness, 1));
        geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
        geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
        geometry.setAttribute('aTwinkle', new THREE.BufferAttribute(twinkle, 1));
        geometry.setAttribute('aBehavior', new THREE.BufferAttribute(behaviors, 1));
        geometry.setAttribute('aEventPeriod', new THREE.BufferAttribute(eventPeriods, 1));
        geometry.setAttribute('aEventPhase', new THREE.BufferAttribute(eventPhases, 1));
        geometry.setAttribute('aFlare', new THREE.BufferAttribute(flareStrength, 1));
        geometry.setAttribute('aFlareAngle', new THREE.BufferAttribute(flareAngles, 1));
        geometry.setAttribute('aType', new THREE.BufferAttribute(starTypes, 1));
        geometry.setAttribute('aMagnitude', new THREE.BufferAttribute(magnitudes, 1));
        return geometry;
    }

    const MILKY_WAY_TEXTURE_URL =
        'https://upload.wikimedia.org/wikipedia/commons/6/60/ESO_-_Milky_Way.jpg';
    const MILKY_WAY_TEXTURE_FALLBACK_URL =
        'https://cdn.eso.org/images/large/eso0932a.jpg';
    const MILKY_WAY_CREDIT =
        'ESO/S. Brunier — The Milky Way panorama — CC BY 4.0';

    function createMilkyWayPhotoGeometry(THREE, width, height) {
        // Subdivision allows the real all-sky photograph to bend into the Galactic
        // coordinate orientation while remaining attached to the ICRS star map.
        const geometry = new THREE.PlaneGeometry(width, height, 256, 128);
        geometry.rotateX(Math.PI / 2);
        const uv = geometry.attributes.uv;
        for (let index = 0; index < uv.count; index++) {
            const rightAscension = uv.getX(index) * 360;
            const declination = (uv.getY(index) - 0.5) * 180;
            const galactic = equatorialToGalactic(rightAscension, declination);
            if (!galactic) continue;
            // The ESO panorama is a Galactic-centred equirectangular projection:
            // l=0° is in the middle, and b=+90° is the upper edge.
            const longitudeU = (galactic.longitudeDegrees / 360 + 0.5) % 1;
            const latitudeV = galactic.latitudeDegrees / 180 + 0.5;
            uv.setXY(index, longitudeU, latitudeV);
        }
        uv.needsUpdate = true;
        return geometry;
    }

    function configureMilkyWayTexture(texture, THREE) {
        if (THREE.SRGBColorSpace) texture.colorSpace = THREE.SRGBColorSpace;
        texture.wrapS = THREE.ClampToEdgeWrapping;
        texture.wrapT = THREE.ClampToEdgeWrapping;
        texture.magFilter = THREE.LinearFilter;
        // The source is 6000x3000 (non power of two). Disable mipmaps so it
        // remains valid on WebGL 1 as well as WebGL 2 devices.
        texture.minFilter = THREE.LinearFilter;
        texture.generateMipmaps = false;
        texture.needsUpdate = true;
        return texture;
    }

    function loadMilkyWayTexture(THREE, onLoad, onError) {
        const loader = new THREE.TextureLoader();
        loader.setCrossOrigin('anonymous');

        const load = (url, sourceName, fail) => loader.load(
            url,
            texture => onLoad(configureMilkyWayTexture(texture, THREE), sourceName),
            undefined,
            fail
        );

        return load(
            MILKY_WAY_TEXTURE_URL,
            'Wikimedia Commons / ESO',
            primaryError => {
                // Retry the source institution's CDN if a browser policy blocks Commons.
                load(
                    MILKY_WAY_TEXTURE_FALLBACK_URL,
                    'ESO CDN',
                    fallbackError => onError(fallbackError || primaryError)
                );
            }
        );
    }

    function createMaterial(THREE) {
        return new THREE.ShaderMaterial({
            uniforms: { uTime: { value: 0 }, uPixelRatio: { value: 1 } },
            vertexShader: [
                'attribute vec3 aColor;',
                'attribute float aSize;',
                'attribute float aBrightness;',
                'attribute float aPhase;',
                'attribute float aSpeed;',
                'attribute float aTwinkle;',
                'attribute float aFlare;',
                'attribute float aFlareAngle;',
                'attribute float aType;',
                'attribute float aBehavior;',
                'attribute float aEventPeriod;',
                'attribute float aEventPhase;',
                'uniform float uTime;',
                'uniform float uPixelRatio;',
                'varying vec3 vColor;',
                'varying float vBrightness;',
                'varying float vFlare;',
                'varying float vFlareAngle;',
                'varying float vStarType;',
                'varying float vPulse;',
                'varying float vFlash;',
                'varying float vFastWave;',
                'void main() {',
                '    float slowWave = 0.72 * sin(uTime * aSpeed + aPhase) +',
                '        0.28 * sin(uTime * aSpeed * 0.63 + aPhase * 1.71);',
                '    float fastWave = 0.56 * sin(uTime * aSpeed + aPhase) +',
                '        0.29 * sin(uTime * aSpeed * 1.73 + aPhase * 2.11) +',
                '        0.15 * sin(uTime * aSpeed * 2.91 + aPhase * 0.73);',
                '    float pulseWave = 0.82 * sin(uTime * aSpeed + aPhase) +',
                '        0.18 * sin(uTime * aSpeed * 0.37 + aPhase * 0.62);',
                '    float fastMask = step(1.5, aBehavior) * (1.0 - step(2.5, aBehavior));',
                '    float pulseMask = step(2.5, aBehavior) * (1.0 - step(3.5, aBehavior));',
                '    float wave = mix(slowWave, fastWave, fastMask);',
                '    wave = mix(wave, pulseWave, pulseMask);',
                '    float eventPeriod = max(aEventPeriod, 1.0);',
                '    float eventCycle = mod(uTime + aEventPhase, eventPeriod) / eventPeriod;',
                '    float flash = smoothstep(0.955, 0.970, eventCycle) *',
                '        (1.0 - smoothstep(0.978, 0.992, eventCycle));',
                '    float flashMask = step(3.5, aBehavior);',
                '    float eventFlash = flash * flashMask;',
                '    float pulse = clamp(1.0 + aTwinkle * wave + eventFlash * 1.35, 0.50, 2.15);',
                '    vColor = aColor;',
                '    vBrightness = aBrightness * pulse;',
                '    vPulse = pulse;',
                '    vFlash = eventFlash;',
                '    vFastWave = fastWave * fastMask;',
                '    vFlare = aFlare;',
                '    vFlareAngle = aFlareAngle;',
                '    vStarType = aType;',
                '    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);',
                '    // Twinkle now changes brightness, apparent point size and halo spread.',
                '    float typeSizeScale = 1.0 + 0.30 * step(4.5, aType) +',
                '        0.18 * step(5.5, aType);',
                '    float flareScale = 1.0 + aFlare * 0.65;',
                '    float sizePulse = 0.72 + 0.28 * pulse;',
                '    gl_PointSize = max(3.0, aSize * uPixelRatio * typeSizeScale * flareScale * sizePulse * (1.0 + vFlash * 0.65));',
                '    gl_Position = projectionMatrix * mvPosition;',
                '}'
            ].join('\n'),
            fragmentShader: [
                'varying vec3 vColor;',
                'varying float vBrightness;',
                'varying float vFlare;',
                'varying float vFlareAngle;',
                'varying float vStarType;',
                'varying float vPulse;',
                'varying float vFlash;',
                'varying float vFastWave;',
                'void main() {',
                '    vec2 centered = gl_PointCoord - vec2(0.5);',
                '    float radius = length(centered) * 2.0;',
                '    float core = 1.0 - smoothstep(0.04, 0.34, radius);',
                '    float softGlow = exp(-radius * radius * 5.5) * 0.22;',
                '    float haloType = 1.0 - smoothstep(4.5, 5.5, vStarType);',
                '    float haloSpread = 1.35 / max(0.55, vPulse);',
                '    float haloGlow = exp(-radius * radius * haloSpread) *',
                '        (0.22 + 0.18 * vPulse) * haloType;',
                '    float pulseGlow = exp(-radius * radius * 2.6) *',
                '        max(0.0, vPulse - 0.75) * 0.16;',
                '    float cosine = cos(vFlareAngle);',
                '    float sine = sin(vFlareAngle);',
                '    vec2 flarePoint = vec2(',
                '        centered.x * cosine - centered.y * sine,',
                '        centered.x * sine + centered.y * cosine',
                '    );',
                '    float horizontalRay = exp(-abs(flarePoint.y) * 96.0) *',
                '        exp(-abs(flarePoint.x) * 4.2);',
                '    float verticalRay = exp(-abs(flarePoint.x) * 96.0) *',
                '        exp(-abs(flarePoint.y) * 4.2);',
                '    float diffraction = max(horizontalRay, verticalRay) * vFlare * 0.25;',
                '    float flareHalo = exp(-radius * radius * 4.2) * vFlare * 0.20;',
                '    float flashGlow = exp(-radius * radius * 3.2) * vFlash * 0.52;',
                '    float alpha = clamp(max(core, softGlow) + haloGlow + pulseGlow + diffraction + flareHalo + flashGlow, 0.0, 1.0) * vBrightness;',
                '    vec3 scintillationColor = mix(vec3(0.72, 0.84, 1.0), vec3(1.0, 0.82, 0.65), 0.5 + 0.5 * clamp(vFastWave, -1.0, 1.0));',
                '    vec3 color = mix(vColor, scintillationColor, abs(vFastWave) * 0.16) * (0.62 + vBrightness * 0.55);',
                '    color = mix(color, vec3(1.0, 0.96, 0.86), vFlash * 0.38);',
                '    // AdditiveBlending applies source alpha; keep RGB un-premultiplied to avoid alpha squared.',
                '    gl_FragColor = vec4(color, alpha);',
                '}'
            ].join('\n'),
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthTest: true,
            depthWrite: false,
            toneMapped: false
        });
    }
    function create(THREE, parent, camera, options = {}) {
        if (!THREE || !parent || !camera) {
            throw new TypeError('BlackKnightStars.create requires THREE, parent and camera.');
        }
        if (!Array.isArray(options.grid) || options.grid.length === 0) {
            console.warn('[BlackKnightStars] Dungeon grid is unavailable; starfield was skipped.');
            return Object.freeze({
                available: false,
                update() {},
                setAnimationTime() {},
                setLayerVisible() { return false; },
                dispose() {},
                getStatus: () => ({ available: false, layerCount: 0 })
            });
        }

        const tileSize = Math.max(1, Number(options.tileSize) || 64);
        const gridHeight = options.grid.length;
        const gridWidth = Math.max(0, ...options.grid.map(row => Array.isArray(row) ? row.length : 0));
        const worldWidth = gridWidth * tileSize;
        const worldDepth = gridHeight * tileSize;
        const cameraHeight = Math.max(1, Number(options.cameraHeight) || 900);
        const cameraDepth = Math.max(1, Number(options.cameraDepth) || 520);
        const cameraDistance = Math.hypot(cameraHeight, cameraDepth);
        const halfViewWidth = Math.max(1, Math.abs(Number(camera.right) - Number(camera.left)) * 0.5);
        const halfViewHeight = Math.max(1, Math.abs(Number(camera.top) - Number(camera.bottom)) * 0.5);
        const halfViewDepth = halfViewHeight * cameraDistance / cameraHeight;
        const minTargetX = halfViewWidth;
        const maxTargetX = Math.max(minTargetX, worldWidth - halfViewWidth);
        const minTargetZ = halfViewDepth;
        const maxTargetZ = Math.max(minTargetZ, worldDepth - halfViewDepth);
        const initialTarget = options.initialTarget || {};
        const startTargetX = clamp(
            Number.isFinite(initialTarget.x) ? initialTarget.x : worldWidth * 0.5,
            minTargetX, maxTargetX
        );
        const startTargetZ = clamp(
            Number.isFinite(initialTarget.z) ? initialTarget.z : worldDepth * 0.5,
            minTargetZ, maxTargetZ
        );
        const seed = Number.isFinite(options.seed) ? options.seed : 0x4b4e4947;
        const layers = [];
        const layerVisibility = new Map([
            ['milkyWay', true],
            ...CONFIG.layers.map(layer => [layer.id, true])
        ]);
        let disposed = false;

        const milkyWayGroup = new THREE.Group();
        milkyWayGroup.name = 'Black Knight — photographed ESO Milky Way panorama';
        const milkyWayGeometry = createMilkyWayPhotoGeometry(
            THREE,
            halfViewWidth * CONFIG.coverageScale * 2,
            halfViewDepth * CONFIG.coverageScale * 2
        );
        const milkyWayPhoto = new THREE.Mesh(
            milkyWayGeometry,
            new THREE.MeshBasicMaterial({
                color: 0xffffff,
                transparent: false,
                side: THREE.DoubleSide,
                depthTest: true,
                depthWrite: false,
                toneMapped: false
            })
        );
        milkyWayPhoto.name = 'ESO/S. Brunier — real 360-degree Milky Way photograph';
        milkyWayPhoto.renderOrder = -1300;
        milkyWayPhoto.frustumCulled = false;
        milkyWayPhoto.visible = false;
        milkyWayGroup.add(milkyWayPhoto);
        milkyWayGroup.position.set(
            startTargetX,
            CONFIG.milkyWayDepth,
            startTargetZ + CONFIG.milkyWayDepth * cameraDepth / cameraHeight
        );
        parent.add(milkyWayGroup);

        let milkyWayPhotoLoaded = false;
        let milkyWayPhotoFailed = false;
        let milkyWayTexture = loadMilkyWayTexture(
            THREE,
            texture => {
                milkyWayTexture = texture;
                milkyWayPhoto.material.map = texture;
                milkyWayPhoto.material.needsUpdate = true;
                milkyWayPhotoLoaded = true;
                milkyWayPhoto.visible = layerVisibility.get('milkyWay') === true;
            },
            error => {
                milkyWayPhotoFailed = true;
                console.warn('[BlackKnightStars] ESO Milky Way panorama could not be loaded.', error);
            }
        );

        CONFIG.layers.forEach((layerConfig, index) => {
            const group = new THREE.Group();
            group.name = 'Black Knight — ' + layerConfig.name;
            const geometry = createLayerGeometry(
                THREE, layerConfig,
                (seed + Math.imul(index + 1, 0x6D2B79F5)) >>> 0,
                halfViewWidth, halfViewDepth
            );
            const material = createMaterial(THREE);
            const points = new THREE.Points(geometry, material);
            points.name = layerConfig.name;
            points.renderOrder = -1200 + index * 10;
            points.frustumCulled = false;
            group.add(points);
            parent.add(group);
            layers.push({ config: layerConfig, group, geometry, material });
        });

        function setAnimationTime(timestampMs) {
            const value = Number(timestampMs);
            if (!Number.isFinite(value)) return;
            const timeSeconds = Math.max(0, value) / 1000;
            for (const layer of layers) {
                layer.material.uniforms.uTime.value = timeSeconds;
            }
        }

        function update(cameraTargetX, cameraTargetZ, deltaMs = 0, pixelRatio = 1) {
            if (disposed) return;
            const targetX = Number(cameraTargetX);
            const targetZ = Number(cameraTargetZ);
            if (!Number.isFinite(targetX) || !Number.isFinite(targetZ)) return;
            const halfWidth = Math.abs(camera.right - camera.left) * 0.5;
            const halfHeight = Math.abs(camera.top - camera.bottom) * 0.5;
            const viewDepth = halfHeight * cameraDistance / cameraHeight;
            const endTargetX = Math.max(halfWidth, worldWidth - halfWidth);
            const endTargetZ = Math.max(viewDepth, worldDepth - viewDepth);
            const safePixelRatio = clamp(Number.isFinite(pixelRatio) ? pixelRatio : 1, 0.5, 3);

            for (const layer of layers) {
                const position = calculateLayerPosition({
                    targetX, targetZ, startTargetX, startTargetZ, endTargetX, endTargetZ,
                    halfViewWidth: halfWidth, halfViewHeight: halfHeight,
                    layerDepth: layer.config.depth, parallaxFactor: layer.config.parallax,
                    cameraHeight, cameraDepth
                });
                if (position) layer.group.position.set(position.x, position.y, position.z);
                layer.material.uniforms.uPixelRatio.value = safePixelRatio;
            }
            const galaxyPosition = calculateLayerPosition({
                targetX, targetZ, startTargetX, startTargetZ, endTargetX, endTargetZ,
                halfViewWidth: halfWidth, halfViewHeight: halfHeight,
                layerDepth: CONFIG.milkyWayDepth,
                parallaxFactor: CONFIG.milkyWayParallax,
                cameraHeight, cameraDepth
            });
            if (galaxyPosition) {
                milkyWayGroup.position.set(
                    galaxyPosition.x, galaxyPosition.y, galaxyPosition.z
                );
            }
        }

        function setLayerVisible(layerId, enabled) {
            const key = String(layerId);
            if (disposed || !layerVisibility.has(key)) return false;
            const visible = Boolean(enabled);
            layerVisibility.set(key, visible);
            if (key === 'milkyWay') {
                milkyWayPhoto.visible = visible && milkyWayPhotoLoaded;
            } else {
                const layer = layers.find(item => item.config.id === key);
                if (!layer) return false;
                layer.group.visible = visible;
            }
            return true;
        }

        function dispose() {
            if (disposed) return;
            disposed = true;
            for (const layer of layers) {
                parent.remove(layer.group);
                layer.geometry.dispose();
                layer.material.dispose();
            }
            parent.remove(milkyWayGroup);
            milkyWayGeometry.dispose();
            milkyWayPhoto.material.map = null;
            milkyWayPhoto.material.dispose();
            milkyWayTexture?.dispose?.();
        }

        return Object.freeze({
            available: true,
            update,
            setAnimationTime,
            setLayerVisible,
            dispose,
            getStatus: () => Object.freeze({
                available: !disposed,
                layerCount: layers.length + 1,
                starCount: CONFIG.layers.reduce((sum, layer) => sum + layer.count, 0),
                milkyWay: true,
                milkyWayPhotoLoaded,
                milkyWayPhotoFailed,
                layerVisibility: Object.fromEntries(layerVisibility),
                milkyWayCredit: MILKY_WAY_CREDIT,
                galacticStarFraction: CONFIG.galacticStarFraction
            })
        });
    }

    const api = Object.freeze({
        CONFIG, STAR_TYPE_NAMES, STAR_ANIMATION_BEHAVIOR_NAMES, STAR_ANIMATION_PROFILES,
        getMapProgress, calculateLayerPosition,
        createRandom, chooseStarType, chooseStarAnimationBehavior, chooseApparentMagnitude,
        getMagnitudeBrightness, getStarColor, getStarPulse, getStarBehaviorPulse,
        equatorialToGalactic, galacticToEquatorial, sampleSkyDirection,
        createMilkyWayPhotoGeometry, MILKY_WAY_TEXTURE_URL,
        MILKY_WAY_TEXTURE_FALLBACK_URL, MILKY_WAY_CREDIT, create
    });
    root.BlackKnightStars = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

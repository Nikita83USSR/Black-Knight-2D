/* Black Knight — lightweight layered procedural starfield.
 * GPU point layers sit behind the entire NASA Moon and remain occluded by dungeon geometry.
 */
(function attachBlackKnightStars(root) {
    const CONFIG = Object.freeze({
        coverageScale: 2.4,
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

    function createFrameClock() {
        const now = typeof root.performance?.now === 'function'
            ? () => root.performance.now()
            : () => Date.now();
        const start = now();
        return () => Math.max(0, (now() - start) / 1000);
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
        const flareStrength = new Float32Array(count);
        const flareAngles = new Float32Array(count);
        const starTypes = new Float32Array(count);
        const magnitudes = new Float32Array(count);
        const coverageWidth = halfViewWidth * CONFIG.coverageScale;
        const coverageDepth = halfViewDepth * CONFIG.coverageScale;
        const columns = Math.max(1, Math.ceil(
            Math.sqrt(count * coverageWidth / Math.max(1, coverageDepth))
        ));
        const rows = Math.ceil(count / columns);
        const cellWidth = (coverageWidth * 2) / columns;
        const cellDepth = (coverageDepth * 2) / rows;

        for (let index = 0; index < count; index++) {
            const offset = index * 3;
            // Stratified sampling gives every part of the sky its share of stars.
            // Random-in-cell jitter keeps the field organic without large accidental voids.
            const column = index % columns;
            const row = Math.floor(index / columns);
            positions[offset] = -coverageWidth + (column + random()) * cellWidth;
            positions[offset + 1] = 0;
            positions[offset + 2] = -coverageDepth + (row + random()) * cellDepth;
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

            phases[index] = random() * Math.PI * 2;
            speeds[index] = randomBetween(random, 0.80, 1.80);
            const twinkleRanges = [
                [0.13, 0.22], [0.23, 0.34], [0.25, 0.37], [0.21, 0.32],
                [0.40, 0.52], [0.30, 0.43], [0.26, 0.39]
            ];
            const twinkleRange = twinkleRanges[type];
            twinkle[index] = randomBetween(random, twinkleRange[0], twinkleRange[1]);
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
        geometry.setAttribute('aFlare', new THREE.BufferAttribute(flareStrength, 1));
        geometry.setAttribute('aFlareAngle', new THREE.BufferAttribute(flareAngles, 1));
        geometry.setAttribute('aType', new THREE.BufferAttribute(starTypes, 1));
        geometry.setAttribute('aMagnitude', new THREE.BufferAttribute(magnitudes, 1));
        return geometry;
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
                'uniform float uTime;',
                'uniform float uPixelRatio;',
                'varying vec3 vColor;',
                'varying float vBrightness;',
                'varying float vFlare;',
                'varying float vFlareAngle;',
                'varying float vStarType;',
                'varying float vPulse;',
                'void main() {',
                '    float wave = 0.72 * sin(uTime * aSpeed + aPhase) +',
                '        0.28 * sin(uTime * aSpeed * 0.63 + aPhase * 1.71);',
                '    float pulse = clamp(1.0 + aTwinkle * wave, 0.45, 1.60);',
                '    vColor = aColor;',
                '    vBrightness = aBrightness * pulse;',
                '    vPulse = pulse;',
                '    vFlare = aFlare;',
                '    vFlareAngle = aFlareAngle;',
                '    vStarType = aType;',
                '    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);',
                '    // Twinkle now changes brightness, apparent point size and halo spread.',
                '    float typeSizeScale = 1.0 + 0.30 * step(4.5, aType) +',
                '        0.18 * step(5.5, aType);',
                '    float flareScale = 1.0 + aFlare * 0.65;',
                '    float sizePulse = 0.72 + 0.28 * pulse;',
                '    gl_PointSize = max(3.0, aSize * uPixelRatio * typeSizeScale * flareScale * sizePulse);',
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
                '    float alpha = clamp(max(core, softGlow) + haloGlow + pulseGlow + diffraction + flareHalo, 0.0, 1.0) * vBrightness;',
                '    vec3 color = vColor * (0.62 + vBrightness * 0.55);',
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
        const frameClock = createFrameClock();
        let disposed = false;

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
            // Three.js invokes this once per rendered frame, even while the camera is still.
            points.onBeforeRender = () => {
                material.uniforms.uTime.value = frameClock();
            };
            group.add(points);
            parent.add(group);
            layers.push({ config: layerConfig, group, geometry, material });
        });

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
        }

        function dispose() {
            if (disposed) return;
            disposed = true;
            for (const layer of layers) {
                parent.remove(layer.group);
                layer.geometry.dispose();
                layer.material.dispose();
            }
        }

        return Object.freeze({
            available: true,
            update,
            dispose,
            getStatus: () => Object.freeze({
                available: !disposed,
                layerCount: layers.length,
                starCount: CONFIG.layers.reduce((sum, layer) => sum + layer.count, 0)
            })
        });
    }

    const api = Object.freeze({
        CONFIG, STAR_TYPE_NAMES, getMapProgress, calculateLayerPosition,
        createRandom, chooseStarType, chooseApparentMagnitude,
        getMagnitudeBrightness, getStarColor, getStarPulse, create
    });
    root.BlackKnightStars = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

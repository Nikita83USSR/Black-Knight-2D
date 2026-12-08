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
                depth: -520, parallax: 0.28, count: 160,
                sizeMin: 1.7, sizeMax: 3.4,
                brightnessMin: 0.68, brightnessMax: 0.98,
                twinkleMin: 0.05, twinkleMax: 0.15
            }),
            Object.freeze({
                id: 'middle', name: 'Middle starfield',
                depth: -760, parallax: 0.16, count: 700,
                sizeMin: 1.35, sizeMax: 2.75,
                brightnessMin: 0.58, brightnessMax: 0.92,
                twinkleMin: 0.04, twinkleMax: 0.12
            }),
            Object.freeze({
                id: 'far', name: 'Distant starfield',
                depth: -1040, parallax: 0.07, count: 2400,
                sizeMin: 1.15, sizeMax: 2.35,
                brightnessMin: 0.46, brightnessMax: 0.84,
                twinkleMin: 0.025, twinkleMax: 0.10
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

    function chooseStarColor(random) {
        const value = random();
        if (value < 0.72) return [0.88, 0.93, 1.0];
        if (value < 0.86) return [0.72, 0.83, 1.0];
        if (value < 0.94) return [1.0, 0.9, 0.77];
        return [0.97, 0.98, 1.0];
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
        const coverageWidth = halfViewWidth * CONFIG.coverageScale;
        const coverageDepth = halfViewDepth * CONFIG.coverageScale;

        for (let index = 0; index < count; index++) {
            const offset = index * 3;
            positions[offset] = randomBetween(random, -coverageWidth, coverageWidth);
            positions[offset + 1] = 0;
            positions[offset + 2] = randomBetween(random, -coverageDepth, coverageDepth);
            const color = chooseStarColor(random);
            colors[offset] = color[0];
            colors[offset + 1] = color[1];
            colors[offset + 2] = color[2];
            const rareBrightStar = random() < 0.025;
            const size = randomBetween(random, layerConfig.sizeMin, layerConfig.sizeMax);
            sizes[index] = rareBrightStar ? size * 1.55 : size;
            brightness[index] = rareBrightStar
                ? randomBetween(random, 0.84, 1.0)
                : randomBetween(random, layerConfig.brightnessMin, layerConfig.brightnessMax);
            phases[index] = random() * Math.PI * 2;
            speeds[index] = randomBetween(random, 0.35, 1.25);
            twinkle[index] = randomBetween(random, layerConfig.twinkleMin, layerConfig.twinkleMax);
        }

        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
        geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
        geometry.setAttribute('aBrightness', new THREE.BufferAttribute(brightness, 1));
        geometry.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
        geometry.setAttribute('aSpeed', new THREE.BufferAttribute(speeds, 1));
        geometry.setAttribute('aTwinkle', new THREE.BufferAttribute(twinkle, 1));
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
                'uniform float uTime;',
                'uniform float uPixelRatio;',
                'varying vec3 vColor;',
                'varying float vBrightness;',
                'void main() {',
                '    float pulse = 1.0 + aTwinkle * sin(uTime * aSpeed + aPhase);',
                '    vColor = aColor;',
                '    vBrightness = aBrightness * clamp(pulse, 0.72, 1.12);',
                '    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);',
                '    // Keep stars above the sub-pixel range to prevent camera-motion scintillation.',
                '    gl_PointSize = max(3.0, aSize * uPixelRatio);',
                '    gl_Position = projectionMatrix * mvPosition;',
                '}'
            ].join('\n'),
            fragmentShader: [
                'varying vec3 vColor;',
                'varying float vBrightness;',
                'void main() {',
                '    vec2 centered = gl_PointCoord - vec2(0.5);',
                '    float radius = length(centered) * 2.0;',
                '    // A broad soft core keeps the visible star stable between sub-pixel camera steps.',
                '    float core = 1.0 - smoothstep(0.52, 0.98, radius);',
                '    float softGlow = exp(-radius * radius * 3.2) * 0.16;',
                '    float alpha = max(core, softGlow) * vBrightness;',
                '    vec3 color = vColor * (0.82 + vBrightness * 0.35);',
                '    // AdditiveBlending applies source alpha; keep RGB un-premultiplied to avoid alpha squared.\n' +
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
            const frameDelta = Number(deltaMs);
            const elapsedSeconds = Number.isFinite(frameDelta) && frameDelta > 0
                ? Math.min(frameDelta, 100) / 1000 : 0;
            const safePixelRatio = clamp(Number.isFinite(pixelRatio) ? pixelRatio : 1, 0.5, 3);

            for (const layer of layers) {
                const position = calculateLayerPosition({
                    targetX, targetZ, startTargetX, startTargetZ, endTargetX, endTargetZ,
                    halfViewWidth: halfWidth, halfViewHeight: halfHeight,
                    layerDepth: layer.config.depth, parallaxFactor: layer.config.parallax,
                    cameraHeight, cameraDepth
                });
                if (position) layer.group.position.set(position.x, position.y, position.z);
                layer.material.uniforms.uTime.value += elapsedSeconds;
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

    const api = Object.freeze({ CONFIG, getMapProgress, calculateLayerPosition, createRandom, create });
    root.BlackKnightStars = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

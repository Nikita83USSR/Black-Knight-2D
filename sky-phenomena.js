/* Black Knight — comet, meteor and bolide rendering.
 * All luminous trails are tapered GPU ribbon meshes; heads are a separate batched
 * point layer. These are artistic events, not date/location-specific ephemerides.
 */
(function attachBlackKnightSkyPhenomena(root) {
    'use strict';

    const CONFIG = Object.freeze({
        depth: -470,
        parallax: 0.34,
        cometPeriodMin: 230,
        cometPeriodMax: 310,
        cometDurationMin: 25,
        cometDurationMax: 34,
        cometStartDelayMin: 12,
        cometStartDelayMax: 19,
        meteorPeriodMin: 38,
        meteorPeriodMax: 58,
        meteorDurationMin: 0.58,
        meteorDurationMax: 0.86,
        meteorStartDelayMin: 4,
        meteorStartDelayMax: 9,
        fireballPeriodMin: 175,
        fireballPeriodMax: 245,
        fireballDurationMin: 1.0,
        fireballDurationMax: 1.38,
        fireballStartDelayMin: 30,
        fireballStartDelayMax: 44,
        fireballTrainDuration: 3.8,
        cometDustTailLength: 0.39,
        cometIonTailLength: 0.46,
        meteorTailLength: 0.22,
        fireballTailLength: 0.30,
        ribbonSegments: Object.freeze([36, 30, 28, 24, 28, 18, 18, 18, 44]),
        sunPosition: Object.freeze({ u: 0.50, v: -0.34 })
    });

    const RIBBON_SPECS = Object.freeze([
        Object.freeze({ key: 'cometDustMain', color: [0.86, 0.82, 0.73] }),
        Object.freeze({ key: 'cometDustStrand', color: [0.69, 0.72, 0.79] }),
        Object.freeze({ key: 'cometIon', color: [0.48, 0.72, 1.00] }),
        Object.freeze({ key: 'meteor', color: [0.78, 0.90, 1.00] }),
        Object.freeze({ key: 'bolide', color: [1.00, 0.78, 0.48] }),
        Object.freeze({ key: 'fragmentA', color: [1.00, 0.84, 0.58] }),
        Object.freeze({ key: 'fragmentB', color: [1.00, 0.66, 0.38] }),
        Object.freeze({ key: 'fragmentC', color: [1.00, 0.91, 0.72] }),
        Object.freeze({ key: 'persistentTrain', color: [0.92, 0.52, 0.31] })
    ]);

    function clamp(value, min, max) {
        return Math.max(min, Math.min(max, value));
    }

    function smoothStep(edge0, edge1, value) {
        const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
        return t * t * (3 - 2 * t);
    }

    function positiveModulo(value, divisor) {
        return ((value % divisor) + divisor) % divisor;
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

    function createEventTracks(seed) {
        const random = createRandom((Number(seed) ^ 0x4B4E4556) >>> 0);

        const comet = {
            kind: 'comet',
            period: randomBetween(random, CONFIG.cometPeriodMin, CONFIG.cometPeriodMax),
            duration: randomBetween(random, CONFIG.cometDurationMin, CONFIG.cometDurationMax),
            startDelay: randomBetween(random, CONFIG.cometStartDelayMin, CONFIG.cometStartDelayMax),
            startU: randomBetween(random, 0.12, 0.25),
            startV: randomBetween(random, 0.35, 0.68),
            controlU: randomBetween(random, 0.42, 0.62),
            controlV: randomBetween(random, 0.78, 0.92),
            endU: randomBetween(random, 0.78, 0.90),
            endV: randomBetween(random, 0.50, 0.82)
        };

        const meteorDirection = random() < 0.5 ? 1 : -1;
        const meteor = {
            kind: 'meteor',
            period: randomBetween(random, CONFIG.meteorPeriodMin, CONFIG.meteorPeriodMax),
            duration: randomBetween(random, CONFIG.meteorDurationMin, CONFIG.meteorDurationMax),
            startDelay: randomBetween(random, CONFIG.meteorStartDelayMin, CONFIG.meteorStartDelayMax),
            startU: meteorDirection > 0 ? 0.08 : 0.92,
            startV: randomBetween(random, 0.30, 0.88),
            angle: meteorDirection > 0
                ? randomBetween(random, -0.48, 0.32)
                : randomBetween(random, Math.PI - 0.32, Math.PI + 0.48),
            distance: randomBetween(random, 0.24, 0.34)
        };

        const fireballDirection = random() < 0.5 ? 1 : -1;
        const fireball = {
            kind: 'fireball',
            period: randomBetween(random, CONFIG.fireballPeriodMin, CONFIG.fireballPeriodMax),
            duration: randomBetween(random, CONFIG.fireballDurationMin, CONFIG.fireballDurationMax),
            startDelay: randomBetween(random, CONFIG.fireballStartDelayMin, CONFIG.fireballStartDelayMax),
            trainDuration: CONFIG.fireballTrainDuration,
            startU: fireballDirection > 0 ? 0.08 : 0.92,
            startV: randomBetween(random, 0.34, 0.88),
            angle: fireballDirection > 0
                ? randomBetween(random, -0.78, 0.34)
                : randomBetween(random, Math.PI - 0.34, Math.PI + 0.78),
            distance: randomBetween(random, 0.28, 0.39),
            windAngle: randomBetween(random, -0.10, 0.10)
        };

        return Object.freeze({
            comet: Object.freeze(comet),
            meteor: Object.freeze(meteor),
            fireball: Object.freeze(fireball)
        });
    }

    function quadraticPoint(start, control, end, t) {
        const inverse = 1 - t;
        return {
            u: inverse * inverse * start.u + 2 * inverse * t * control.u + t * t * end.u,
            v: inverse * inverse * start.v + 2 * inverse * t * control.v + t * t * end.v
        };
    }

    function getCometTailOrientation(u, v, sun = CONFIG.sunPosition, velocity = { u: 0, v: 0 }) {
        if (![u, v, sun?.u, sun?.v, velocity?.u, velocity?.v].every(Number.isFinite)) {
            return { ionAngle: -Math.PI / 2, dustAngle: -Math.PI / 2 };
        }
        // The ion tail points directly away from the Sun, not backwards along
        // the comet's direction of travel. The dust tail is gently curved.
        const awayU = u - sun.u;
        const awayV = v - sun.v;
        const ionAngle = Math.atan2(awayV, awayU);
        const solarDistance = Math.max(0.001, Math.hypot(awayU, awayV));
        const lateralVelocity = (velocity.u * -awayV + velocity.v * awayU) / solarDistance;
        const dustAngle = ionAngle + clamp(lateralVelocity * 0.10, -0.11, 0.11) - 0.06;
        return { ionAngle, dustAngle };
    }

    function getEventState(elapsedSeconds, track) {
        if (!Number.isFinite(elapsedSeconds) || !track ||
            !Number.isFinite(track.period) || track.period <= 0 ||
            !Number.isFinite(track.duration) || track.duration <= 0 ||
            !Number.isFinite(track.startDelay)) {
            return { active: false, train: false, opacity: 0, u: 0.5, v: 0.5, angle: 0 };
        }

        if (elapsedSeconds < track.startDelay) {
            return { active: false, train: false, opacity: 0, u: 0.5, v: 0.5, angle: 0 };
        }

        const cycle = positiveModulo(elapsedSeconds - track.startDelay, track.period);
        if (cycle <= track.duration) {
            const raw = clamp(cycle / track.duration, 0, 1);

            if (track.kind === 'comet') {
                const point = quadraticPoint(
                    { u: track.startU, v: track.startV },
                    { u: track.controlU, v: track.controlV },
                    { u: track.endU, v: track.endV },
                    raw
                );
                const next = quadraticPoint(
                    { u: track.startU, v: track.startV },
                    { u: track.controlU, v: track.controlV },
                    { u: track.endU, v: track.endV },
                    Math.min(1, raw + 0.002)
                );
                const previous = quadraticPoint(
                    { u: track.startU, v: track.startV },
                    { u: track.controlU, v: track.controlV },
                    { u: track.endU, v: track.endV },
                    Math.max(0, raw - 0.002)
                );
                const fadeIn = smoothStep(0.0, 0.08, raw);
                const fadeOut = 1 - smoothStep(0.88, 1.0, raw);
                return {
                    active: true, train: false, progress: raw,
                    u: point.u, v: point.v,
                    velocity: { u: next.u - previous.u, v: next.v - previous.v },
                    angle: Math.atan2(next.v - previous.v, next.u - previous.u),
                    opacity: 0.88 * fadeIn * fadeOut
                };
            }

            const progress = Math.pow(raw, track.kind === 'fireball' ? 0.86 : 0.94);
            const curve = Math.sin(progress * Math.PI) * (track.kind === 'fireball' ? 0.018 : 0.010);
            const perpendicularU = -Math.sin(track.angle);
            const perpendicularV = Math.cos(track.angle);
            const distance = track.distance * progress;
            const u = track.startU + Math.cos(track.angle) * distance + perpendicularU * curve;
            const v = track.startV + Math.sin(track.angle) * distance + perpendicularV * curve;

            if (track.kind === 'meteor') {
                const lightCurve = Math.pow(Math.max(0, Math.sin(progress * Math.PI)), 0.34);
                return {
                    active: true, train: false, progress,
                    u, v, angle: track.angle,
                    opacity: 0.96 * lightCurve,
                    terminalFlash: 0,
                    fragmentation: 0
                };
            }

            const maximum = Math.exp(-Math.pow((progress - 0.74) / 0.21, 2));
            const terminalFlash = smoothStep(0.80, 0.94, progress) *
                (1 - smoothStep(0.965, 1.0, progress));
            const fragmentation = smoothStep(0.64, 0.86, progress);
            const fadeOut = 1 - smoothStep(0.94, 1.0, progress);
            const opacity = clamp((0.40 + maximum * 0.70 + terminalFlash * 0.90) * fadeOut, 0, 1);
            return {
                active: true, train: false, progress,
                u, v, angle: track.angle,
                opacity,
                terminalFlash,
                fragmentation,
                windAngle: track.windAngle
            };
        }

        if (track.kind === 'fireball' && Number.isFinite(track.trainDuration)) {
            const trainAge = cycle - track.duration;
            if (trainAge >= 0 && trainAge < track.trainDuration) {
                const fade = 1 - smoothStep(0, track.trainDuration, trainAge);
                const displacement = trainAge * 0.003;
                return {
                    active: false,
                    train: true,
                    progress: 1,
                    u: track.startU + Math.cos(track.angle) * track.distance,
                    v: track.startV + Math.sin(track.angle) * track.distance,
                    angle: track.angle + track.windAngle,
                    opacity: 0.48 * fade,
                    trainAge,
                    windAngle: track.windAngle,
                    fragmentation: 1,
                    terminalFlash: 0,
                    displacement
                };
            }
        }

        return { active: false, train: false, opacity: 0, u: 0.5, v: 0.5, angle: 0 };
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
        const progressX = endTargetX - startTargetX <= 1e-6
            ? 0 : clamp((targetX - startTargetX) / (endTargetX - startTargetX), 0, 1);
        const progressY = endTargetZ - startTargetZ <= 1e-6
            ? 0 : clamp((targetZ - startTargetZ) / (endTargetZ - startTargetZ), 0, 1);
        const cameraDistance = Math.hypot(cameraHeight, cameraDepth);
        const screenOffsetX = halfViewWidth * parallaxFactor * progressX;
        const screenOffsetY = halfViewHeight * parallaxFactor * progressY;
        return {
            x: targetX + screenOffsetX,
            y: layerDepth,
            z: targetZ + (screenOffsetY * cameraDistance + layerDepth * cameraDepth) / cameraHeight,
            progressX,
            progressY
        };
    }

    function createRibbonBatch(THREE, coverageWidth, coverageDepth) {
        const vertexCount = RIBBON_SPECS.reduce(
            (sum, _, index) => sum + (CONFIG.ribbonSegments[index] + 1) * 2, 0
        );
        const positions = new Float32Array(vertexCount * 3);
        const uvs = new Float32Array(vertexCount * 2);
        const colors = new Float32Array(vertexCount * 3);
        const opacities = new Float32Array(vertexCount);
        const indices = [];
        const ribbons = [];
        let vertexOffset = 0;

        for (let ribbonIndex = 0; ribbonIndex < RIBBON_SPECS.length; ribbonIndex++) {
            const spec = RIBBON_SPECS[ribbonIndex];
            const segments = CONFIG.ribbonSegments[ribbonIndex];
            const startVertex = vertexOffset;
            for (let segment = 0; segment <= segments; segment++) {
                const t = segment / segments;
                for (let side = 0; side < 2; side++) {
                    const vertex = vertexOffset++;
                    uvs[vertex * 2] = t;
                    uvs[vertex * 2 + 1] = side;
                    colors.set(spec.color, vertex * 3);
                }
                if (segment < segments) {
                    const a = startVertex + segment * 2;
                    const b = a + 1;
                    const c = a + 2;
                    const d = a + 3;
                    indices.push(a, b, c, b, d, c);
                }
            }
            ribbons.push({ key: spec.key, segments, startVertex, vertexCount: (segments + 1) * 2 });
        }

        const geometry = new THREE.BufferGeometry();
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
        geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
        geometry.setAttribute('aOpacity', new THREE.BufferAttribute(opacities, 1));
        geometry.setIndex(indices);
        geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity);

        return { geometry, positions, opacities, ribbons, coverageWidth, coverageDepth };
    }

    function createRibbonMaterial(THREE) {
        return new THREE.ShaderMaterial({
            vertexShader: [
                'attribute vec3 aColor;',
                'attribute float aOpacity;',
                'varying vec2 vUv;',
                'varying vec3 vColor;',
                'varying float vOpacity;',
                'void main() {',
                '    vUv = uv;',
                '    vColor = aColor;',
                '    vOpacity = aOpacity;',
                '    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
                '}'
            ].join('\n'),
            fragmentShader: [
                'varying vec2 vUv;',
                'varying vec3 vColor;',
                'varying float vOpacity;',
                'float hash11(float value) {',
                '    return fract(sin(value * 127.1) * 43758.5453);',
                '}',
                'void main() {',
                '    float side = abs(vUv.y * 2.0 - 1.0);',
                '    float edge = 1.0 - smoothstep(0.56, 1.0, side);',
                '    float longitudinal = smoothstep(0.0, 0.08, vUv.x) *',
                '        (0.18 + 0.82 * pow(vUv.x, 0.82));',
                '    float filament = 0.88 + 0.08 * sin(vUv.x * 43.0 + vUv.y * 11.0) +',
                '        0.04 * sin(vUv.x * 97.0 - vUv.y * 23.0);',
                '    float core = 1.0 - smoothstep(0.02, 0.52, side);',
                '    float softHalo = exp(-side * 4.8) * 0.26;',
                '    float alpha = edge * longitudinal * (0.60 * core + softHalo) *',
                '        filament * vOpacity;',
                '    gl_FragColor = vec4(vColor, clamp(alpha, 0.0, 1.0));',
                '}'
            ].join('\n'),
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthTest: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            toneMapped: false
        });
    }

    function createHeadMaterial(THREE) {
        return new THREE.ShaderMaterial({
            uniforms: { uPixelRatio: { value: 1 } },
            vertexShader: [
                'attribute float aSize;',
                'attribute float aOpacity;',
                'attribute vec3 aColor;',
                'attribute float aKind;',
                'uniform float uPixelRatio;',
                'varying float vOpacity;',
                'varying vec3 vColor;',
                'varying float vKind;',
                'void main() {',
                '    vOpacity = aOpacity;',
                '    vColor = aColor;',
                '    vKind = aKind;',
                '    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);',
                '    gl_PointSize = min(150.0, max(1.0, aSize * uPixelRatio));',
                '    gl_Position = projectionMatrix * mvPosition;',
                '}'
            ].join('\n'),
            fragmentShader: [
                'varying float vOpacity;',
                'varying vec3 vColor;',
                'varying float vKind;',
                'void main() {',
                '    vec2 p = (gl_PointCoord - vec2(0.5)) * 2.0;',
                '    float r = length(p);',
                '    float isComet = 1.0 - step(0.5, vKind);',
                '    float isMeteor = step(0.5, vKind) * (1.0 - step(1.5, vKind));',
                '    float isBolide = step(1.5, vKind) * (1.0 - step(2.5, vKind));',
                '    float isFragment = step(2.5, vKind) * (1.0 - step(3.5, vKind));',
                '    float isFlash = step(3.5, vKind);',
                '    float coma = exp(-r * r * 4.5) * isComet * 0.52;',
                '    float hardCore = 1.0 - smoothstep(0.035, 0.22, r);',
                '    float meteorGlow = exp(-r * r * 5.5) * isMeteor * 0.34;',
                '    float bolideGlow = exp(-r * r * 2.8) * isBolide * 0.64;',
                '    float fragmentGlow = exp(-r * r * 5.0) * isFragment * 0.56;',
                '    float flashGlow = exp(-r * r * 2.0) * isFlash * 0.58;',
                '    float radial = max(max(coma, meteorGlow), max(bolideGlow, max(fragmentGlow, flashGlow)));',
                '    float core = hardCore * (isComet + isMeteor + isBolide + isFragment + isFlash);',
                '    float alpha = clamp((radial + core) * vOpacity, 0.0, 1.0);',
                '    vec3 color = mix(vColor, vec3(1.0, 0.97, 0.87), core * 0.70);',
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

    function writeRibbon(batch, ribbonIndex, state, options = {}) {
        const ribbon = batch.ribbons[ribbonIndex];
        const { positions, opacities, coverageWidth, coverageDepth } = batch;
        const safeOpacity = state && Number.isFinite(state.opacity) ? state.opacity : 0;
        const angle = state && Number.isFinite(state.angle) ? state.angle + (options.angleOffset || 0) : 0;
        const dirX = Math.cos(angle) * coverageWidth;
        const dirZ = Math.sin(angle) * coverageDepth;
        const directionLength = Math.max(1e-6, Math.hypot(dirX, dirZ));
        const nx = dirX / directionLength;
        const nz = dirZ / directionLength;
        const sideX = -nz;
        const sideZ = nx;
        const headX = ((state?.u ?? 0.5) - 0.5) * coverageWidth;
        const headZ = ((state?.v ?? 0.5) - 0.5) * coverageDepth;
        const trailLength = Math.max(0, options.length || 0) * directionLength;
        const maxWidth = Math.max(0, options.width || 0) * Math.min(coverageWidth, coverageDepth);
        const curve = Number.isFinite(options.curve) ? options.curve : 0;
        const baseVertex = ribbon.startVertex;

        for (let segment = 0; segment <= ribbon.segments; segment++) {
            const t = segment / ribbon.segments; // 0 = far tail tip, 1 = luminous head
            const remaining = 1 - t;
            const curveOffset = Math.sin(t * Math.PI) * remaining * curve *
                Math.min(coverageWidth, coverageDepth);
            const centerX = headX + nx * trailLength * remaining + sideX * curveOffset;
            const centerZ = headZ + nz * trailLength * remaining + sideZ * curveOffset;
            let widthFactor = Math.pow(t, options.widthPower ?? 0.72);
            if (options.widthBell) {
                widthFactor *= 0.58 + 0.42 * Math.sin(t * Math.PI * 0.5);
            }
            const halfWidth = maxWidth * widthFactor * 0.5;
            const left = baseVertex + segment * 2;
            const right = left + 1;
            const leftOffset = left * 3;
            const rightOffset = right * 3;
            positions[leftOffset] = centerX - sideX * halfWidth;
            positions[leftOffset + 1] = 0;
            positions[leftOffset + 2] = centerZ - sideZ * halfWidth;
            positions[rightOffset] = centerX + sideX * halfWidth;
            positions[rightOffset + 1] = 0;
            positions[rightOffset + 2] = centerZ + sideZ * halfWidth;

            const fade = options.fade === 'train'
                ? (0.12 + 0.88 * t)
                : options.fade === 'comet'
                    ? (0.25 + 0.75 * t)
                    : (0.10 + 0.90 * t);
            opacities[left] = safeOpacity * fade;
            opacities[right] = safeOpacity * fade;
        }
    }

    function create(THREE, parent, camera, options = {}) {
        if (!THREE || !parent || !camera) {
            throw new TypeError('BlackKnightSkyPhenomena.create requires THREE, parent and camera.');
        }
        if (!Array.isArray(options.grid) || options.grid.length === 0) {
            console.warn('[BlackKnightSkyPhenomena] Dungeon grid unavailable; transient sky events skipped.');
            return Object.freeze({
                available: false, update() {}, setAnimationTime() {}, dispose() {},
                getStatus: () => ({ available: false, ribbonCount: 0, headCount: 0 })
            });
        }

        const tileSize = Math.max(1, Number(options.tileSize) || 64);
        const worldWidth = Math.max(0, ...options.grid.map(row =>
            Array.isArray(row) ? row.length : 0
        )) * tileSize;
        const worldDepth = options.grid.length * tileSize;
        const cameraHeight = Math.max(1, Number(options.cameraHeight) || 900);
        const cameraDepth = Math.max(1, Number(options.cameraDepth) || 520);
        const cameraDistance = Math.hypot(cameraHeight, cameraDepth);
        const halfViewWidth = Math.max(1, Math.abs(camera.right - camera.left) * 0.5);
        const halfViewHeight = Math.max(1, Math.abs(camera.top - camera.bottom) * 0.5);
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
        const tracks = createEventTracks(
            Number.isFinite(options.seed) ? options.seed : 0x424b4e53
        );
        const coverageWidth = halfViewWidth * 2 * 2.4;
        const coverageDepth = halfViewDepth * 2 * 2.4;

        const group = new THREE.Group();
        group.name = 'Black Knight — atmospheric sky events';
        group.position.set(
            startTargetX,
            CONFIG.depth,
            startTargetZ + CONFIG.depth * cameraDepth / cameraHeight
        );
        parent.add(group);

        const ribbonBatch = createRibbonBatch(THREE, coverageWidth, coverageDepth);
        const ribbonMaterial = createRibbonMaterial(THREE);
        const ribbonMesh = new THREE.Mesh(ribbonBatch.geometry, ribbonMaterial);
        ribbonMesh.name = 'Comet, meteor and bolide curved luminous trails';
        ribbonMesh.renderOrder = -1080;
        ribbonMesh.frustumCulled = false;
        group.add(ribbonMesh);

        const headPositions = new Float32Array(7 * 3);
        const headSizes = new Float32Array([32, 18, 34, 12, 12, 12, 92]);
        const headOpacities = new Float32Array(7);
        const headColors = new Float32Array([
            0.80, 0.91, 1.00,  // comet coma / nucleus
            0.91, 0.97, 1.00,  // meteor head
            1.00, 0.79, 0.51,  // bolide head
            1.00, 0.88, 0.65,  // fragment A
            1.00, 0.70, 0.42,  // fragment B
            1.00, 0.94, 0.79,  // fragment C
            1.00, 0.80, 0.52   // terminal flash
        ]);
        const headKinds = new Float32Array([0, 1, 2, 3, 3, 3, 4]);
        const headGeometry = new THREE.BufferGeometry();
        headGeometry.setAttribute('position', new THREE.BufferAttribute(headPositions, 3));
        headGeometry.setAttribute('aSize', new THREE.BufferAttribute(headSizes, 1));
        headGeometry.setAttribute('aOpacity', new THREE.BufferAttribute(headOpacities, 1));
        headGeometry.setAttribute('aColor', new THREE.BufferAttribute(headColors, 3));
        headGeometry.setAttribute('aKind', new THREE.BufferAttribute(headKinds, 1));
        const headMaterial = createHeadMaterial(THREE);
        const heads = new THREE.Points(headGeometry, headMaterial);
        heads.name = 'Comet nucleus, meteor heads, bolide fragments and terminal flare';
        heads.renderOrder = -1070;
        heads.frustumCulled = false;
        group.add(heads);

        let disposed = false;
        let currentPixelRatio = 1;

        function writeHead(index, state, sizeScale = 1, offsetU = 0, offsetV = 0) {
            const offset = index * 3;
            const u = Number.isFinite(state?.u) ? state.u + offsetU : 0.5;
            const v = Number.isFinite(state?.v) ? state.v + offsetV : 0.5;
            headPositions[offset] = (u - 0.5) * coverageWidth;
            headPositions[offset + 1] = 0;
            headPositions[offset + 2] = (v - 0.5) * coverageDepth;
            headOpacities[index] = clamp(
                (Number.isFinite(state?.opacity) ? state.opacity : 0) * sizeScale,
                0, 1
            );
        }

remove unused wrapper        function setAnimationTime(timestampMs) {
            if (disposed || !Number.isFinite(Number(timestampMs))) return;
            const elapsedSeconds = Math.max(0, Number(timestampMs)) / 1000;
            const comet = getEventState(elapsedSeconds, tracks.comet);
            const meteor = getEventState(elapsedSeconds, tracks.meteor);
            const fireball = getEventState(elapsedSeconds, tracks.fireball);

            const cometOrientation = comet.active
                ? getCometTailOrientation(comet.u, comet.v, CONFIG.sunPosition, comet.velocity)
                : { ionAngle: 0, dustAngle: 0 };

            // Broad dust tail: curved, diffuse and subtly layered.
            writeRibbon(ribbonBatch, 0, {
                ...comet, angle: cometOrientation.dustAngle
            }, {
                length: CONFIG.cometDustTailLength,
                width: 0.052, widthPower: 0.72, widthBell: true,
                curve: 0.11, fade: 'comet'
            });
            writeRibbon(ribbonBatch, 1, {
                ...comet, angle: cometOrientation.dustAngle - 0.07,
                opacity: comet.opacity * 0.56
            }, {
                length: CONFIG.cometDustTailLength * 0.82,
                width: 0.022, widthPower: 0.85,
                curve: 0.15, fade: 'comet'
            });
            // Narrow ion tail is straight and aligned with the anti-solar vector.
            writeRibbon(ribbonBatch, 2, {
                ...comet, angle: cometOrientation.ionAngle,
                opacity: comet.opacity * 0.92
            }, {
                length: CONFIG.cometIonTailLength,
                width: 0.009, widthPower: 0.9,
                curve: 0.0, fade: 'comet'
            });

            writeRibbon(ribbonBatch, 3, meteor, {
                length: CONFIG.meteorTailLength,
                width: 0.012, widthPower: 1.55,
                angleOffset: Math.PI,
                curve: 0.008, fade: 'event'
            });

            writeRibbon(ribbonBatch, 4, fireball, {
                length: CONFIG.fireballTailLength,
                width: 0.027, widthPower: 1.20,
                angleOffset: Math.PI,
                curve: 0.018, fade: 'event'
            });

            const fragment = fireball.active ? fireball.fragmentation : 0;
            const fragmentState = fireball.active ? fireball : {
                u: fireball.u, v: fireball.v, angle: fireball.angle, opacity: 0
            };
            writeRibbon(ribbonBatch, 5, fragmentState, {
                length: 0.10, width: 0.009, widthPower: 1.35,
                angleOffset: Math.PI - 0.22, curve: -0.045 * fragment,
                fade: 'event'
            });
            writeRibbon(ribbonBatch, 6, fragmentState, {
                length: 0.085, width: 0.007, widthPower: 1.35,
                angleOffset: Math.PI + 0.18, curve: 0.040 * fragment,
                fade: 'event'
            });
            writeRibbon(ribbonBatch, 7, fragmentState, {
                length: 0.065, width: 0.006, widthPower: 1.25,
                angleOffset: Math.PI + 0.34, curve: 0.055 * fragment,
                fade: 'event'
            });

            const train = fireball.train ? {
                ...fireball,
                angle: fireball.angle + (fireball.windAngle || 0),
                opacity: fireball.opacity
            } : {
                u: fireball.u, v: fireball.v, angle: fireball.angle, opacity: 0
            };
            writeRibbon(ribbonBatch, 8, train, {
                length: 0.32, width: 0.010,
                widthPower: 1.0, angleOffset: Math.PI,
                curve: Math.sin(elapsedSeconds * 1.4) * 0.06,
                fade: 'train'
            });

            writeHead(0, comet.active ? comet : null, 1);
            writeHead(1, meteor.active ? meteor : null, 1);
            writeHead(2, fireball.active ? fireball : null, 1);
            const spread = fireball.active ? 0.018 * fireball.fragmentation : 0;
            const fragmentHeads = fireball.active ? fireball : null;
            writeHead(3, fragmentHeads, 0.74, -spread * 0.72, spread * 0.35);
            writeHead(4, fragmentHeads, 0.66, spread * 0.88, -spread * 0.48);
            writeHead(5, fragmentHeads, 0.58, spread * 0.30, spread * 0.94);
            writeHead(6, fireball.active ? {
                ...fireball,
                opacity: fireball.terminalFlash * fireball.opacity
            } : null, 1);

            ribbonBatch.geometry.attributes.position.needsUpdate = true;
            ribbonBatch.geometry.attributes.aOpacity.needsUpdate = true;
            headGeometry.attributes.position.needsUpdate = true;
            headGeometry.attributes.aOpacity.needsUpdate = true;
            headMaterial.uniforms.uPixelRatio.value = currentPixelRatio;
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
            currentPixelRatio = clamp(Number.isFinite(pixelRatio) ? pixelRatio : 1, 0.5, 3);
            const position = calculateLayerPosition({
                targetX, targetZ, startTargetX, startTargetZ, endTargetX, endTargetZ,
                halfViewWidth: halfWidth, halfViewHeight: halfHeight,
                layerDepth: CONFIG.depth, parallaxFactor: CONFIG.parallax,
                cameraHeight, cameraDepth
            });
            if (position) group.position.set(position.x, position.y, position.z);
            headMaterial.uniforms.uPixelRatio.value = currentPixelRatio;
        }

        function dispose() {
            if (disposed) return;
            disposed = true;
            parent.remove(group);
            ribbonBatch.geometry.dispose();
            ribbonMaterial.dispose();
            headGeometry.dispose();
            headMaterial.dispose();
        }

        return Object.freeze({
            available: true,
            update,
            setAnimationTime,
            dispose,
            getStatus: () => Object.freeze({
                available: !disposed,
                cometPeriod: tracks.comet.period,
                meteorPeriod: tracks.meteor.period,
                fireballPeriod: tracks.fireball.period,
                ribbonCount: RIBBON_SPECS.length,
                headCount: headSizes.length
            })
        });
    }

    const api = Object.freeze({
        CONFIG,
        RIBBON_SPECS,
        createRandom,
        createEventTracks,
        getEventState,
        getCometTailOrientation,
        calculateLayerPosition,
        createRibbonBatch,
        create
    });
    root.BlackKnightSkyPhenomena = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

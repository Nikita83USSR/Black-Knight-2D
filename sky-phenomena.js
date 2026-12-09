/* Black Knight — restrained meteor and bolide streaks.
 * Small luminous points with fine tapered tails. No explosions, fragments or
 * broad glow effects. Event timing and variation are deterministic per dungeon.
 */
(function attachBlackKnightSkyPhenomena(root) {
    'use strict';

    const CONFIG = Object.freeze({
        depth: -470,
        parallax: 0.34,
        meteorCount: 3,
        meteorPeriodMin: 42,
        meteorPeriodMax: 72,
        meteorDurationMin: 0.48,
        meteorDurationMax: 0.82,
        meteorStartDelayMin: 3,
        meteorStartDelayMax: 25,
        bolidePeriodMin: 190,
        bolidePeriodMax: 285,
        bolideDurationMin: 0.72,
        bolideDurationMax: 1.02,
        bolideStartDelayMin: 32,
        bolideStartDelayMax: 52,
        meteorTailLengthMin: 0.060,
        meteorTailLengthMax: 0.105,
        bolideTailLengthMin: 0.105,
        bolideTailLengthMax: 0.150,
        meteorTailWidthMin: 0.00085,
        meteorTailWidthMax: 0.00135,
        bolideTailWidthMin: 0.00115,
        bolideTailWidthMax: 0.00175,
        ribbonSegments: Object.freeze([16, 16, 16, 20])
    });

    const RIBBON_SPECS = Object.freeze([
        Object.freeze({ key: 'meteorCool', color: [0.73, 0.85, 1.00] }),
        Object.freeze({ key: 'meteorWhite', color: [1.00, 0.97, 0.89] }),
        Object.freeze({ key: 'meteorBlue', color: [0.82, 0.91, 1.00] }),
        Object.freeze({ key: 'bolideWarm', color: [1.00, 0.80, 0.60] })
    ]);

    const HEAD_COLORS = Object.freeze([
        Object.freeze([0.76, 0.88, 1.00]),
        Object.freeze([1.00, 0.98, 0.92]),
        Object.freeze([0.84, 0.92, 1.00]),
        Object.freeze([1.00, 0.84, 0.67])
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

    function createMovingTrack(random, kind, index = 0) {
        const isBolide = kind === 'bolide';
        const direction = random() < 0.5 ? 1 : -1;
        const angle = direction > 0
            ? randomBetween(random, -0.46, 0.34)
            : randomBetween(random, Math.PI - 0.34, Math.PI + 0.46);

        return {
            kind,
            index,
            period: randomBetween(
                random,
                isBolide ? CONFIG.bolidePeriodMin : CONFIG.meteorPeriodMin,
                isBolide ? CONFIG.bolidePeriodMax : CONFIG.meteorPeriodMax
            ),
            duration: randomBetween(
                random,
                isBolide ? CONFIG.bolideDurationMin : CONFIG.meteorDurationMin,
                isBolide ? CONFIG.bolideDurationMax : CONFIG.meteorDurationMax
            ),
            startDelay: randomBetween(
                random,
                isBolide ? CONFIG.bolideStartDelayMin : CONFIG.meteorStartDelayMin,
                isBolide ? CONFIG.bolideStartDelayMax : CONFIG.meteorStartDelayMax
            ) + index * 7.3,
            startU: direction > 0 ? 0.075 : 0.925,
            startV: randomBetween(random, 0.27, 0.88),
            angle,
            distance: randomBetween(random, isBolide ? 0.22 : 0.19, isBolide ? 0.30 : 0.29),
            opacity: randomBetween(random, isBolide ? 0.78 : 0.58, isBolide ? 0.94 : 0.86),
            size: randomBetween(random, isBolide ? 1.14 : 0.76, isBolide ? 1.42 : 1.24),
            tailLength: randomBetween(
                random,
                isBolide ? CONFIG.bolideTailLengthMin : CONFIG.meteorTailLengthMin,
                isBolide ? CONFIG.bolideTailLengthMax : CONFIG.meteorTailLengthMax
            ),
            tailWidth: randomBetween(
                random,
                isBolide ? CONFIG.bolideTailWidthMin : CONFIG.meteorTailWidthMin,
                isBolide ? CONFIG.bolideTailWidthMax : CONFIG.meteorTailWidthMax
            ),
            curve: randomBetween(random, -0.004, 0.004)
        };
    }

    function createEventTracks(seed) {
        const random = createRandom((Number(seed) ^ 0x4B4E4556) >>> 0);
        const meteors = [];
        for (let i = 0; i < CONFIG.meteorCount; i++) {
            meteors.push(Object.freeze(createMovingTrack(random, 'meteor', i)));
        }
        const bolide = Object.freeze(createMovingTrack(random, 'bolide', 0));
        return Object.freeze({
            meteors: Object.freeze(meteors),
            bolide
        });
    }

    function getEventState(elapsedSeconds, track) {
        if (!Number.isFinite(elapsedSeconds) || !track ||
            !Number.isFinite(track.period) || track.period <= 0 ||
            !Number.isFinite(track.duration) || track.duration <= 0 ||
            !Number.isFinite(track.startDelay)) {
            return { active: false, opacity: 0, u: 0.5, v: 0.5, angle: 0 };
        }

        if (elapsedSeconds < track.startDelay) {
            return { active: false, opacity: 0, u: 0.5, v: 0.5, angle: 0 };
        }

        const cycle = positiveModulo(elapsedSeconds - track.startDelay, track.period);
        if (cycle > track.duration) {
            return { active: false, opacity: 0, u: 0.5, v: 0.5, angle: track.angle };
        }

        const raw = clamp(cycle / track.duration, 0, 1);
        const progress = raw * raw * (3 - 2 * raw);
        const perpendicularU = -Math.sin(track.angle);
        const perpendicularV = Math.cos(track.angle);
        const distance = track.distance * progress;
        const curve = Math.sin(progress * Math.PI) * track.curve;
        const u = track.startU + Math.cos(track.angle) * distance + perpendicularU * curve;
        const v = track.startV + Math.sin(track.angle) * distance + perpendicularV * curve;
        const fadeIn = smoothStep(0.0, 0.10, raw);
        const fadeOut = 1 - smoothStep(0.90, 1.0, raw);
        const gentlePulse = track.kind === 'bolide'
            ? 0.88 + 0.12 * Math.sin(progress * Math.PI)
            : 0.92 + 0.08 * Math.sin(progress * Math.PI);

        return {
            active: true,
            kind: track.kind,
            index: track.index,
            progress,
            u,
            v,
            angle: track.angle,
            opacity: track.opacity * gentlePulse * fadeIn * fadeOut,
            size: track.size,
            tailLength: track.tailLength,
            tailWidth: track.tailWidth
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
                'void main() {',
                '    float across = abs(vUv.y * 2.0 - 1.0);',
                '    float edge = 1.0 - smoothstep(0.62, 1.0, across);',
                '    float along = smoothstep(0.02, 0.20, vUv.x) *',
                '        (0.24 + 0.76 * pow(vUv.x, 1.15));',
                '    float core = 1.0 - smoothstep(0.02, 0.48, across);',
                '    float alpha = edge * along * (0.72 * core + 0.16) * vOpacity;',
                '    gl_FragColor = vec4(vColor, alpha);',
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
                'uniform float uPixelRatio;',
                'varying float vOpacity;',
                'varying vec3 vColor;',
                'void main() {',
                '    vOpacity = aOpacity;',
                '    vColor = aColor;',
                '    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);',
                '    gl_PointSize = min(9.0, max(1.0, aSize * uPixelRatio));',
                '    gl_Position = projectionMatrix * mvPosition;',
                '}'
            ].join('\n'),
            fragmentShader: [
                'varying float vOpacity;',
                'varying vec3 vColor;',
                'void main() {',
                '    vec2 p = (gl_PointCoord - vec2(0.5)) * 2.0;',
                '    float r2 = dot(p, p);',
                '    if (r2 > 1.0) discard;',
                '    float pin = 1.0 - smoothstep(0.08, 0.52, r2);',
                '    float faintHalo = exp(-r2 * 7.0) * 0.10;',
                '    float alpha = (0.82 * pin + faintHalo) * vOpacity;',
                '    gl_FragColor = vec4(vColor, alpha);',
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
        const baseOpacity = state && Number.isFinite(state.opacity) ? state.opacity : 0;
        const opacityScale = Number.isFinite(options.opacityScale) ? options.opacityScale : 1;
        const safeOpacity = baseOpacity * clamp(opacityScale, 0, 1);
        const angle = state && Number.isFinite(state.angle)
            ? state.angle + Math.PI + (options.angleOffset || 0)
            : Math.PI;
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
            const t = segment / ribbon.segments;
            const remaining = 1 - t;
            const curveOffset = Math.sin(t * Math.PI) * remaining * curve *
                Math.min(coverageWidth, coverageDepth);
            const centerX = headX + nx * trailLength * remaining + sideX * curveOffset;
            const centerZ = headZ + nz * trailLength * remaining + sideZ * curveOffset;
            const halfWidth = maxWidth * Math.pow(t, 1.35) * 0.5;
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
            const fade = 0.30 + 0.70 * t;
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
                available: false, update() {}, setAnimationTime() {},
                setLayerVisible() { return false; }, dispose() {},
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
        group.name = 'Black Knight — fine meteor and bolide streaks';
        group.position.set(
            startTargetX,
            CONFIG.depth,
            startTargetZ + CONFIG.depth * cameraDepth / cameraHeight
        );
        parent.add(group);

        const ribbonBatch = createRibbonBatch(THREE, coverageWidth, coverageDepth);
        const ribbonMaterial = createRibbonMaterial(THREE);
        const ribbonMesh = new THREE.Mesh(ribbonBatch.geometry, ribbonMaterial);
        ribbonMesh.name = 'Four fine tapered meteor and bolide tails';
        ribbonMesh.renderOrder = -1080;
        ribbonMesh.frustumCulled = false;
        group.add(ribbonMesh);

        const headPositions = new Float32Array(4 * 3);
        const headSizes = new Float32Array([2.0, 1.7, 2.35, 3.0]);
        const headOpacities = new Float32Array(4);
        const headColors = new Float32Array(HEAD_COLORS.flat());
        const headGeometry = new THREE.BufferGeometry();
        headGeometry.setAttribute('position', new THREE.BufferAttribute(headPositions, 3));
        headGeometry.setAttribute('aSize', new THREE.BufferAttribute(headSizes, 1));
        headGeometry.setAttribute('aOpacity', new THREE.BufferAttribute(headOpacities, 1));
        headGeometry.setAttribute('aColor', new THREE.BufferAttribute(headColors, 3));
        const headMaterial = createHeadMaterial(THREE);
        const heads = new THREE.Points(headGeometry, headMaterial);
        heads.name = 'Small meteor and bolide points';
        heads.renderOrder = -1070;
        heads.frustumCulled = false;
        group.add(heads);

        let disposed = false;
        let currentPixelRatio = 1;
        let lastAnimationTimestampMs = 0;
        const layerVisibility = { meteors: true, bolides: true };

        function writeHead(index, state, visible = true) {
            const offset = index * 3;
            const u = Number.isFinite(state?.u) ? state.u : 0.5;
            const v = Number.isFinite(state?.v) ? state.v : 0.5;
            headPositions[offset] = (u - 0.5) * coverageWidth;
            headPositions[offset + 1] = 0;
            headPositions[offset + 2] = (v - 0.5) * coverageDepth;
            headOpacities[index] = visible && state?.active
                ? clamp(state.opacity, 0, 1)
                : 0;
            headSizes[index] = (index === 3 ? 3.0 : [2.0, 1.7, 2.35][index]) *
                (Number.isFinite(state?.size) ? state.size : 1);
        }

        function setAnimationTime(timestampMs) {
            if (disposed || !Number.isFinite(Number(timestampMs))) return;
            lastAnimationTimestampMs = Math.max(0, Number(timestampMs));
            const elapsedSeconds = lastAnimationTimestampMs / 1000;
            const meteorStates = tracks.meteors.map(track => getEventState(elapsedSeconds, track));
            const bolideState = getEventState(elapsedSeconds, tracks.bolide);

            for (let i = 0; i < CONFIG.meteorCount; i++) {
                const state = meteorStates[i];
                writeRibbon(ribbonBatch, i, state, {
                    length: state.tailLength || 0,
                    width: state.tailWidth || 0,
                    curve: tracks.meteors[i].curve,
                    opacityScale: layerVisibility.meteors ? 1 : 0
                });
                writeHead(i, state, layerVisibility.meteors);
            }

            writeRibbon(ribbonBatch, 3, bolideState, {
                length: bolideState.tailLength || 0,
                width: bolideState.tailWidth || 0,
                curve: tracks.bolide.curve * 0.6,
                opacityScale: layerVisibility.bolides ? 1 : 0
            });
            writeHead(3, bolideState, layerVisibility.bolides);

            ribbonBatch.geometry.attributes.position.needsUpdate = true;
            ribbonBatch.geometry.attributes.aOpacity.needsUpdate = true;
            headGeometry.attributes.position.needsUpdate = true;
            headGeometry.attributes.aOpacity.needsUpdate = true;
            headGeometry.attributes.aSize.needsUpdate = true;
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

        function setLayerVisible(layerId, enabled) {
            const key = String(layerId);
            if (disposed || !Object.prototype.hasOwnProperty.call(layerVisibility, key)) return false;
            layerVisibility[key] = Boolean(enabled);
            setAnimationTime(lastAnimationTimestampMs);
            return true;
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
            setLayerVisible,
            dispose,
            getStatus: () => Object.freeze({
                available: !disposed,
                meteorCount: tracks.meteors.length,
                meteorPeriods: tracks.meteors.map(track => track.period),
                bolidePeriod: tracks.bolide.period,
                ribbonCount: RIBBON_SPECS.length,
                headCount: headSizes.length,
                visualStyle: 'small-points-thin-tails',
                layerVisibility: { ...layerVisibility }
            })
        });
    }

    const api = Object.freeze({
        CONFIG,
        RIBBON_SPECS,
        HEAD_COLORS,
        createRandom,
        createEventTracks,
        getEventState,
        calculateLayerPosition,
        createRibbonBatch,
        writeRibbon,
        create
    });
    root.BlackKnightSkyPhenomena = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

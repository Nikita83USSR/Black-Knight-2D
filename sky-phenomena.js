/* Black Knight — rare transient sky events.
 * Comet tails, meteors and fireballs are procedural visual events, not date-specific ephemerides.
 * All six sprites are batched into one GPU point system; no per-frame meshes are created.
 */
(function attachBlackKnightSkyPhenomena(root) {
    'use strict';

    const CONFIG = Object.freeze({
        depth: -470,
        parallax: 0.34,
        cometPeriodMin: 300,
        cometPeriodMax: 480,
        cometDurationMin: 24,
        cometDurationMax: 34,
        cometStartDelayMin: 14,
        cometStartDelayMax: 28,
        meteorPeriodMin: 78,
        meteorPeriodMax: 132,
        meteorDurationMin: 0.48,
        meteorDurationMax: 0.82,
        meteorStartDelayMin: 8,
        meteorStartDelayMax: 20,
        fireballPeriodMin: 360,
        fireballPeriodMax: 540,
        fireballDurationMin: 1.0,
        fireballDurationMax: 1.45,
        fireballStartDelayMin: 52,
        fireballStartDelayMax: 94,
        fireballTrainDuration: 2.6,
        // Dust tail, ion tail, coma, meteor, fireball, persistent fireball train.
        spriteSizes: Object.freeze([176, 176, 62, 92, 120, 150])
    });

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
            startU: randomBetween(random, 0.04, 0.14),
            startV: randomBetween(random, 0.78, 0.92),
            endU: randomBetween(random, 0.86, 0.96),
            endV: randomBetween(random, 0.30, 0.48)
        };
        comet.angle = Math.atan2(comet.endV - comet.startV, comet.endU - comet.startU);

        const meteor = {
            kind: 'meteor',
            period: randomBetween(random, CONFIG.meteorPeriodMin, CONFIG.meteorPeriodMax),
            duration: randomBetween(random, CONFIG.meteorDurationMin, CONFIG.meteorDurationMax),
            startDelay: randomBetween(random, CONFIG.meteorStartDelayMin, CONFIG.meteorStartDelayMax),
            // Spawn within the visible central sky window so short flashes are not wasted off-screen.
            startU: randomBetween(random, 0.30, 0.70),
            startV: randomBetween(random, 0.30, 0.70),
            angle: randomBetween(random, -Math.PI * 0.82, Math.PI * 0.82),
            distance: randomBetween(random, 0.18, 0.27)
        };

        const fireball = {
            kind: 'fireball',
            period: randomBetween(random, CONFIG.fireballPeriodMin, CONFIG.fireballPeriodMax),
            duration: randomBetween(random, CONFIG.fireballDurationMin, CONFIG.fireballDurationMax),
            startDelay: randomBetween(random, CONFIG.fireballStartDelayMin, CONFIG.fireballStartDelayMax),
            trainDuration: CONFIG.fireballTrainDuration,
            startU: randomBetween(random, 0.30, 0.70),
            startV: randomBetween(random, 0.30, 0.70),
            angle: randomBetween(random, -Math.PI * 0.84, Math.PI * 0.84),
            distance: randomBetween(random, 0.13, 0.21)
        };

        return Object.freeze({
            comet: Object.freeze(comet),
            meteor: Object.freeze(meteor),
            fireball: Object.freeze(fireball)
        });
    }

    function getEventState(elapsedSeconds, track) {
        if (!Number.isFinite(elapsedSeconds) || !track ||
            !Number.isFinite(track.period) || track.period <= 0 ||
            !Number.isFinite(track.duration) || track.duration <= 0 ||
            !Number.isFinite(track.startDelay)) {
            return { active: false, train: false, opacity: 0, u: 0.5, v: 0.5, angle: 0 };
        }

        const cycle = positiveModulo(elapsedSeconds - track.startDelay, track.period);
        if (elapsedSeconds >= track.startDelay && cycle <= track.duration) {
            const progress = clamp(cycle / track.duration, 0, 1);
            if (track.kind === 'comet') {
                const fadeIn = smoothStep(0.0, 0.10, progress);
                const fadeOut = 1.0 - smoothStep(0.86, 1.0, progress);
                return {
                    active: true,
                    train: false,
                    progress,
                    u: track.startU + (track.endU - track.startU) * progress,
                    v: track.startV + (track.endV - track.startV) * progress,
                    angle: track.angle,
                    opacity: 0.78 * fadeIn * fadeOut
                };
            }

            const fade = Math.pow(Math.max(0, Math.sin(progress * Math.PI)), 0.48);
            return {
                active: true,
                train: false,
                progress,
                u: track.startU + Math.cos(track.angle) * track.distance * progress,
                v: track.startV + Math.sin(track.angle) * track.distance * progress,
                angle: track.angle,
                opacity: (track.kind === 'fireball' ? 1.0 : 0.86) * fade
            };
        }

        if (track.kind === 'fireball' && Number.isFinite(track.trainDuration)) {
            const trainAge = cycle - track.duration;
            if (elapsedSeconds >= track.startDelay && trainAge >= 0 &&
                trainAge < track.trainDuration) {
                const fade = 1 - smoothStep(0, track.trainDuration, trainAge);
                return {
                    active: false,
                    train: true,
                    progress: 1,
                    u: track.startU + Math.cos(track.angle) * track.distance,
                    v: track.startV + Math.sin(track.angle) * track.distance,
                    angle: track.angle,
                    opacity: 0.44 * fade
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

    function createMaterial(THREE) {
        return new THREE.ShaderMaterial({
            uniforms: { uPixelRatio: { value: 1 } },
            vertexShader: [
                'attribute float aSize;',
                'attribute float aAngle;',
                'attribute float aKind;',
                'attribute float aOpacity;',
                'attribute vec3 aColor;',
                'uniform float uPixelRatio;',
                'varying float vAngle;',
                'varying float vKind;',
                'varying float vOpacity;',
                'varying vec3 vColor;',
                'void main() {',
                '    vAngle = aAngle;',
                '    vKind = aKind;',
                '    vOpacity = aOpacity;',
                '    vColor = aColor;',
                '    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);',
                '    gl_PointSize = min(220.0, max(1.0, aSize * uPixelRatio));',
                '    gl_Position = projectionMatrix * mvPosition;',
                '}'
            ].join('\n'),
            fragmentShader: [
                'varying float vAngle;',
                'varying float vKind;',
                'varying float vOpacity;',
                'varying vec3 vColor;',
                'void main() {',
                '    vec2 p = (gl_PointCoord - vec2(0.5)) * 2.0;',
                '    vec2 axis = vec2(cos(vAngle), sin(vAngle));',
                '    vec2 side = vec2(-axis.y, axis.x);',
                '    float along = dot(p, axis);',
                '    float across = abs(dot(p, side));',
                '    float isDustTail = 1.0 - step(0.5, vKind);',
                '    float isIonTail = step(0.5, vKind) * (1.0 - step(1.5, vKind));',
                '    float isCometHead = step(1.5, vKind) * (1.0 - step(2.5, vKind));',
                '    float isMeteor = step(2.5, vKind) * (1.0 - step(3.5, vKind));',
                '    float isFireball = step(3.5, vKind) * (1.0 - step(4.5, vKind));',
                '    float isTrain = step(4.5, vKind);',
                '    float cometTailMask = isDustTail + isIonTail;',
                '    float cometTailLength = mix(1.44, 1.62, isIonTail);',
                '    float cometTailWidth = mix(0.105, 0.040, isIonTail);',
                '    float cometTailProgress = clamp((along + cometTailLength) / cometTailLength, 0.0, 1.0);',
                '    float cometWidth = mix(cometTailWidth, cometTailWidth * 0.16, cometTailProgress);',
                '    float cometTail = (1.0 - smoothstep(cometWidth, cometWidth + 0.034, across)) *',
                '        smoothstep(-cometTailLength, -cometTailLength + 0.12, along) *',
                '        (1.0 - smoothstep(-0.09, 0.03, along));',
                '    float meteorTail = (1.0 - smoothstep(0.020, 0.050, across)) *',
                '        smoothstep(-0.96, -0.76, along) * (1.0 - smoothstep(-0.06, 0.08, along));',
                '    float fireballTail = (1.0 - smoothstep(0.060, 0.115, across)) *',
                '        smoothstep(-0.80, -0.56, along) * (1.0 - smoothstep(-0.11, 0.09, along));',
                '    float trainTail = (1.0 - smoothstep(0.032, 0.070, across)) *',
                '        smoothstep(-1.42, -1.14, along) * (1.0 - smoothstep(-0.12, 0.12, along));',
                '    float head = exp(-dot(p, p) * 28.0);',
                '    float coma = exp(-dot(p, p) * 5.2) * 0.27;',
                '    float fireballGlow = exp(-dot(p, p) * 3.8) * 0.48;',
                '    float tailGlow = cometTail * cometTailMask * 0.72;',
                '    float meteorGlow = meteorTail * isMeteor;',
                '    float fireballTrail = fireballTail * isFireball * 0.78;',
                '    float persistentTrail = trainTail * isTrain;',
                '    float headGlow = head * (isCometHead + isMeteor * 0.68 + isFireball);',
                '    float comaGlow = coma * isCometHead;',
                '    float luminousShape = tailGlow + meteorGlow + fireballTrail + persistentTrail +',
                '        headGlow + comaGlow + fireballGlow * isFireball;',
                '    float alpha = clamp(luminousShape * vOpacity, 0.0, 1.0);',
                '    vec3 color = vColor;',
                '    color = mix(color, vec3(0.92, 0.97, 1.0), isMeteor * 0.42);',
                '    color = mix(color, vec3(1.0, 0.88, 0.66), isFireball * 0.48);',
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
            throw new TypeError('BlackKnightSkyPhenomena.create requires THREE, parent and camera.');
        }
        if (!Array.isArray(options.grid) || options.grid.length === 0) {
            console.warn('[BlackKnightSkyPhenomena] Dungeon grid unavailable; transient sky events skipped.');
            return Object.freeze({
                available: false,
                update() {},
                setAnimationTime() {},
                dispose() {},
                getStatus: () => ({ available: false, spriteCount: 0 })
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

        const geometry = new THREE.BufferGeometry();
        const positions = new Float32Array(CONFIG.spriteSizes.length * 3);
        const angles = new Float32Array(CONFIG.spriteSizes.length);
        const opacities = new Float32Array(CONFIG.spriteSizes.length);
        const sizes = new Float32Array(CONFIG.spriteSizes);
        const kinds = new Float32Array([0, 1, 2, 3, 4, 5]);
        const colors = new Float32Array([
            0.82, 0.86, 0.94, // diffuse dust tail
            0.58, 0.76, 1.00, // narrow ion tail
            0.92, 0.97, 1.00, // icy coma and nucleus
            0.90, 0.96, 1.00, // meteor
            1.00, 0.74, 0.42, // fireball
            1.00, 0.54, 0.27  // fading persistent train
        ]);
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geometry.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
        geometry.setAttribute('aAngle', new THREE.BufferAttribute(angles, 1));
        geometry.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));
        geometry.setAttribute('aOpacity', new THREE.BufferAttribute(opacities, 1));
        geometry.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));

        const material = createMaterial(THREE);
        const points = new THREE.Points(geometry, material);
        points.name = 'Rare comet, meteor and fireball sprites';
        points.renderOrder = -1080;
        points.frustumCulled = false;
        const group = new THREE.Group();
        group.name = 'Black Knight — transient astronomical events';
        group.add(points);
        group.position.set(
            startTargetX,
            CONFIG.depth,
            startTargetZ + CONFIG.depth * cameraDepth / cameraHeight
        );
        parent.add(group);

        let disposed = false;
        let currentPixelRatio = 1;

        function writePoint(index, state, u = state.u, v = state.v) {
            const offset = index * 3;
            positions[offset] = (u - 0.5) * coverageWidth;
            positions[offset + 1] = 0;
            positions[offset + 2] = (v - 0.5) * coverageDepth;
            angles[index] = Number.isFinite(state.angle) ? state.angle : 0;
            opacities[index] = Number.isFinite(state.opacity) ? state.opacity : 0;
        }

        function setAnimationTime(timestampMs) {
            if (disposed || !Number.isFinite(Number(timestampMs))) return;
            const elapsedSeconds = Math.max(0, Number(timestampMs)) / 1000;
            const comet = getEventState(elapsedSeconds, tracks.comet);
            const meteor = getEventState(elapsedSeconds, tracks.meteor);
            const fireball = getEventState(elapsedSeconds, tracks.fireball);
            writePoint(0, comet);
            writePoint(1, comet);
            writePoint(2, comet);
            writePoint(3, meteor);
            writePoint(4, fireball);
            writePoint(5, fireball.train ? fireball : {
                u: fireball.u, v: fireball.v, angle: fireball.angle, opacity: 0
            });
            geometry.attributes.position.needsUpdate = true;
            geometry.attributes.aAngle.needsUpdate = true;
            geometry.attributes.aOpacity.needsUpdate = true;
            material.uniforms.uPixelRatio.value = currentPixelRatio;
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
            material.uniforms.uPixelRatio.value = currentPixelRatio;
        }

        function dispose() {
            if (disposed) return;
            disposed = true;
            parent.remove(group);
            geometry.dispose();
            material.dispose();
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
                spriteCount: CONFIG.spriteSizes.length
            })
        });
    }

    const api = Object.freeze({
        CONFIG,
        createRandom,
        createEventTracks,
        getEventState,
        calculateLayerPosition,
        create
    });
    root.BlackKnightSkyPhenomena = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

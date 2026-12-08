/* Black Knight — binary stars, compact clusters and quiet constellation guides.
 * Everything is deterministic per dungeon seed, GPU-batched, and kept behind the Moon.
 */
(function attachBlackKnightSkyStructures(root) {
    'use strict';

    const CONFIG = Object.freeze({
        binaryPairCount: 36,
        binaryDepth: -620,
        binaryParallax: 0.19,
        clusterDepth: -1140,
        clusterParallax: 0.045,
        constellationDepth: -1360,
        constellationParallax: 0.025,
        constellationLineOpacity: 0.14,
        coverageScale: 2.1
    });

    const CONSTELLATION_LAYOUTS = Object.freeze([
        Object.freeze({
            id: 'ursa-major',
            name: 'Большая Медведица',
            points: [[-1,-0.15],[-0.35,0.02],[0.20,0.20],[0.78,0.08],[0.96,0.62],[0.42,0.86],[-0.18,0.72]],
            edges: [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,3]]
        }),
        Object.freeze({
            id: 'cassiopeia',
            name: 'Кассиопея',
            points: [[-1,0.38],[-0.52,-0.42],[0,-0.02],[0.48,-0.48],[1,0.34]],
            edges: [[0,1],[1,2],[2,3],[3,4]]
        }),
        Object.freeze({
            id: 'orion',
            name: 'Орион',
            points: [[-0.78,0.75],[0.78,0.75],[-0.98,-0.70],[0.94,-0.70],[-0.34,0.02],[0,0.02],[0.34,0.02],[-0.10,-0.43],[0.18,-0.43]],
            edges: [[0,1],[0,4],[1,6],[0,2],[1,3],[2,3],[4,5],[5,6],[5,7],[7,8]]
        }),
        Object.freeze({
            id: 'cygnus',
            name: 'Лебедь',
            points: [[0,0],[-0.88,0.04],[0.88,-0.04],[0.04,0.92],[-0.04,-0.92]],
            edges: [[0,1],[0,2],[0,3],[0,4]]
        }),
        Object.freeze({
            id: 'lyra',
            name: 'Лира',
            points: [[0.02,0.92],[-0.70,0.12],[0.12,0.02],[0.65,-0.55],[-0.27,-0.62]],
            edges: [[0,1],[1,2],[2,3],[3,4],[4,1]]
        }),
        Object.freeze({
            id: 'scorpius',
            name: 'Скорпион',
            points: [[-0.92,0.75],[-0.60,0.38],[-0.18,0.20],[0.25,0.05],[0.62,-0.30],[0.88,-0.70],[0.45,-0.92]],
            edges: [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6]]
        }),
        Object.freeze({
            id: 'leo',
            name: 'Лев',
            points: [[-0.78,0.78],[-0.92,0.25],[-0.48,-0.10],[-0.05,0.34],[0.32,0.84],[0.86,0.48],[0.78,-0.38],[0.20,-0.78]],
            edges: [[0,1],[1,2],[2,3],[3,4],[4,5],[5,6],[6,7],[7,4]]
        }),
        Object.freeze({
            id: 'pegasus',
            name: 'Пегас',
            points: [[-0.78,0.72],[0.72,0.72],[0.72,-0.72],[-0.78,-0.72],[0.98,0.12]],
            edges: [[0,1],[1,2],[2,3],[3,0],[1,4]]
        })
    ]);

    function clamp(value, min, max) {
        return Math.max(min, Math.min(max, value));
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

    function getMapProgress(options = {}) {
        const {
            targetX, targetZ, startTargetX, startTargetZ, endTargetX, endTargetZ
        } = options;
        const values = [targetX, targetZ, startTargetX, startTargetZ, endTargetX, endTargetZ];
        if (!values.every(Number.isFinite)) return null;
        const progress = (value, start, end) => {
            const range = end - start;
            return range <= 1e-6 ? 0 : clamp((value - start) / range, 0, 1);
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

    function chooseColor(random) {
        const colors = [
            [0.91, 0.96, 1.00],
            [0.62, 0.80, 1.00],
            [1.00, 0.84, 0.58],
            [1.00, 0.68, 0.42]
        ];
        return colors[Math.floor(random() * colors.length)];
    }

    function createStarRecords(seed, halfViewWidth, halfViewDepth) {
        const random = createRandom(seed);
        const binaryStars = [];
        const coverageWidth = halfViewWidth * CONFIG.coverageScale;
        const coverageDepth = halfViewDepth * CONFIG.coverageScale;

        for (let pair = 0; pair < CONFIG.binaryPairCount; pair++) {
            const centerX = randomBetween(random, -coverageWidth, coverageWidth);
            const centerZ = randomBetween(random, -coverageDepth, coverageDepth);
            const angle = random() * Math.PI * 2;
            const separation = randomBetween(random, 4.5, 8.5);
            const dx = Math.cos(angle) * separation * 0.5;
            const dz = Math.sin(angle) * separation * 0.5;
            const firstColor = chooseColor(random);
            const secondColor = chooseColor(random);
            binaryStars.push({
                x: centerX - dx, z: centerZ - dz, color: firstColor,
                size: randomBetween(random, 1.8, 2.8),
                brightness: randomBetween(random, 0.68, 0.94),
                phase: random() * Math.PI * 2,
                speed: randomBetween(random, 0.35, 0.85),
                twinkle: randomBetween(random, 0.045, 0.12)
            });
            binaryStars.push({
                x: centerX + dx, z: centerZ + dz, color: secondColor,
                size: randomBetween(random, 1.7, 2.6),
                brightness: randomBetween(random, 0.62, 0.90),
                phase: random() * Math.PI * 2,
                speed: randomBetween(random, 0.35, 0.85),
                twinkle: randomBetween(random, 0.045, 0.12)
            });
        }

        const clusterStars = [];
        const clusterDefinitions = [
            { name: 'Pleiades-like open cluster', cx: -0.60, cz: -0.28, count: 19, radius: 28 },
            { name: 'Beehive-like open cluster', cx: 0.62, cz: -0.18, count: 22, radius: 42 },
            { name: 'Double cluster north', cx: -0.14, cz: 0.60, count: 15, radius: 27 },
            { name: 'Double cluster south', cx: 0.14, cz: 0.60, count: 15, radius: 27 }
        ];
        for (const cluster of clusterDefinitions) {
            const centerX = cluster.cx * halfViewWidth;
            const centerZ = cluster.cz * halfViewDepth;
            for (let index = 0; index < cluster.count; index++) {
                const angle = random() * Math.PI * 2;
                const radius = Math.sqrt(random()) * cluster.radius;
                const color = chooseColor(random);
                clusterStars.push({
                    x: centerX + Math.cos(angle) * radius,
                    z: centerZ + Math.sin(angle) * radius,
                    color,
                    size: randomBetween(random, 1.3, 2.4),
                    brightness: randomBetween(random, 0.48, 0.88),
                    phase: random() * Math.PI * 2,
                    speed: randomBetween(random, 0.22, 0.68),
                    twinkle: randomBetween(random, 0.025, 0.10)
                });
            }
        }

        return { binaryStars, clusterStars };
    }

    function createStarGeometry(THREE, records, yOffset = 0.35) {
        const count = records.length;
        const positions = new Float32Array(count * 3);
        const colors = new Float32Array(count * 3);
        const sizes = new Float32Array(count);
        const brightness = new Float32Array(count);
        const phases = new Float32Array(count);
        const speeds = new Float32Array(count);
        const twinkle = new Float32Array(count);

        for (let index = 0; index < count; index++) {
            const record = records[index];
            const offset = index * 3;
            positions[offset] = record.x;
            positions[offset + 1] = yOffset;
            positions[offset + 2] = record.z;
            colors[offset] = record.color[0];
            colors[offset + 1] = record.color[1];
            colors[offset + 2] = record.color[2];
            sizes[index] = record.size;
            brightness[index] = record.brightness;
            phases[index] = record.phase;
            speeds[index] = record.speed;
            twinkle[index] = record.twinkle;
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

    function createStarMaterial(THREE) {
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
                '    float wave = 0.72 * sin(uTime * aSpeed + aPhase) +',
                '        0.28 * sin(uTime * aSpeed * 0.63 + aPhase * 1.71);',
                '    vColor = aColor;',
                '    vBrightness = aBrightness * clamp(1.0 + aTwinkle * wave, 0.55, 1.45);',
                '    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);',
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
                '    float core = 1.0 - smoothstep(0.08, 0.55, radius);',
                '    float halo = exp(-radius * radius * 4.5) * 0.18;',
                '    float alpha = clamp(max(core, halo) * vBrightness, 0.0, 1.0);',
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

    function buildConstellationGeometry(THREE, halfViewWidth, halfViewDepth) {
        const linePositions = [];
        const records = [];
        const columnCenters = [-0.75, -0.25, 0.25, 0.75];
        const rowCenters = [-0.56, 0.56];
        const scaleX = halfViewWidth * 0.21;
        const scaleZ = halfViewDepth * 0.23;

        CONSTELLATION_LAYOUTS.forEach((layout, layoutIndex) => {
            const row = Math.floor(layoutIndex / 4);
            const column = layoutIndex % 4;
            const centerX = columnCenters[column] * halfViewWidth;
            const centerZ = rowCenters[row] * halfViewDepth;
            const points = layout.points.map(([x, z], pointIndex) => {
                const worldPoint = {
                    x: centerX + x * scaleX,
                    z: centerZ + z * scaleZ
                };
                const color = pointIndex === 0
                    ? [1.00, 0.91, 0.72]
                    : [0.82, 0.90, 1.00];
                records.push({
                    x: worldPoint.x,
                    z: worldPoint.z,
                    color,
                    size: pointIndex === 0 ? 2.8 : 2.0,
                    brightness: pointIndex === 0 ? 0.92 : 0.70,
                    phase: pointIndex * 0.71 + layoutIndex,
                    speed: 0.46 + (pointIndex % 3) * 0.08,
                    twinkle: 0.035
                });
                return worldPoint;
            });

            for (const [from, to] of layout.edges) {
                const a = points[from];
                const b = points[to];
                linePositions.push(
                    a.x, 0, a.z,
                    b.x, 0, b.z
                );
            }
        });

        const lineGeometry = new THREE.BufferGeometry();
        lineGeometry.setAttribute(
            'position',
            new THREE.BufferAttribute(new Float32Array(linePositions), 3)
        );
        const starGeometry = createStarGeometry(THREE, records, 0.45);
        return {
            lineGeometry,
            starGeometry,
            lineCount: linePositions.length / 6,
            anchorCount: records.length
        };
    }

    function create(THREE, parent, camera, options = {}) {
        if (!THREE || !parent || !camera) {
            throw new TypeError('BlackKnightSkyStructures.create requires THREE, parent and camera.');
        }
        if (!Array.isArray(options.grid) || options.grid.length === 0) {
            console.warn('[BlackKnightSkyStructures] Dungeon grid unavailable; sky structures skipped.');
            return Object.freeze({
                available: false, update() {}, dispose() {},
                getStatus: () => ({ available: false, binaryPairs: 0, clusterStars: 0, constellations: 0 })
            });
        }

        const tileSize = Math.max(1, Number(options.tileSize) || 64);
        const worldWidth = Math.max(0, ...options.grid.map(row => Array.isArray(row) ? row.length : 0)) * tileSize;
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
        const seed = Number.isFinite(options.seed) ? options.seed : 0x424b5354;
        const groups = [];
        const pointMaterials = [];
        const geometries = [];
        const lineMaterials = [];

        function addPointLayer(name, depth, parallax, records, renderOrder) {
            const group = new THREE.Group();
            group.name = 'Black Knight — ' + name;
            const geometry = createStarGeometry(THREE, records);
            const material = createStarMaterial(THREE);
            const points = new THREE.Points(geometry, material);
            points.name = name;
            points.renderOrder = renderOrder;
            points.frustumCulled = false;
            group.add(points);
            parent.add(group);
            groups.push({ group, depth, parallax });
            pointMaterials.push(material);
            geometries.push(geometry);
        }

        const records = createStarRecords(
            (seed ^ 0x5A17B1A2) >>> 0,
            halfViewWidth,
            halfViewDepth
        );
        addPointLayer(
            'Binary star pairs behind the Moon',
            CONFIG.binaryDepth,
            CONFIG.binaryParallax,
            records.binaryStars,
            -1140
        );
        addPointLayer(
            'Compact star clusters',
            CONFIG.clusterDepth,
            CONFIG.clusterParallax,
            records.clusterStars,
            -1130
        );

        const constellationGroup = new THREE.Group();
        constellationGroup.name = 'Black Knight — recognizable constellation guides';
        const constellation = buildConstellationGeometry(THREE, halfViewWidth, halfViewDepth);
        const lineMaterial = new THREE.LineBasicMaterial({
            color: 0x8faedb,
            transparent: true,
            opacity: CONFIG.constellationLineOpacity,
            blending: THREE.AdditiveBlending,
            depthTest: true,
            depthWrite: false,
            toneMapped: false
        });
        const lines = new THREE.LineSegments(constellation.lineGeometry, lineMaterial);
        lines.name = 'Subtle constellation connections';
        lines.renderOrder = -1125;
        lines.frustumCulled = false;
        const constellationStarsMaterial = createStarMaterial(THREE);
        const constellationStars = new THREE.Points(constellation.starGeometry, constellationStarsMaterial);
        constellationStars.name = 'Constellation anchor stars';
        constellationStars.renderOrder = -1120;
        constellationStars.frustumCulled = false;
        constellationGroup.add(lines);
        constellationGroup.add(constellationStars);
        parent.add(constellationGroup);
        groups.push({
            group: constellationGroup,
            depth: CONFIG.constellationDepth,
            parallax: CONFIG.constellationParallax
        });
        geometries.push(constellation.lineGeometry, constellation.starGeometry);
        lineMaterials.push(lineMaterial);
        pointMaterials.push(constellationStarsMaterial);

        let disposed = false;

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
            const elapsed = Number.isFinite(deltaMs) && deltaMs > 0
                ? Math.min(deltaMs, 100) / 1000
                : 0;
            const safePixelRatio = clamp(
                Number.isFinite(pixelRatio) ? pixelRatio : 1, 0.5, 3
            );

            for (const item of groups) {
                const position = calculateLayerPosition({
                    targetX,
                    targetZ,
                    startTargetX,
                    startTargetZ,
                    endTargetX,
                    endTargetZ,
                    halfViewWidth: halfWidth,
                    halfViewHeight: halfHeight,
                    layerDepth: item.depth,
                    parallaxFactor: item.parallax,
                    cameraHeight,
                    cameraDepth
                });
                if (position) item.group.position.set(position.x, position.y, position.z);
            }
            for (const material of pointMaterials) {
                material.uniforms.uTime.value += elapsed;
                material.uniforms.uPixelRatio.value = safePixelRatio;
            }
        }

        function dispose() {
            if (disposed) return;
            disposed = true;
            for (const item of groups) parent.remove(item.group);
            for (const geometry of geometries) geometry.dispose();
            for (const material of pointMaterials) material.dispose();
            for (const material of lineMaterials) material.dispose();
        }

        return Object.freeze({
            available: true,
            update,
            dispose,
            getStatus: () => Object.freeze({
                available: !disposed,
                binaryPairs: CONFIG.binaryPairCount,
                binaryStars: records.binaryStars.length,
                clusterStars: records.clusterStars.length,
                constellations: CONSTELLATION_LAYOUTS.length,
                constellationLines: constellation.lineCount,
                constellationAnchors: constellation.anchorCount
            })
        });
    }

    const api = Object.freeze({
        CONFIG,
        CONSTELLATION_LAYOUTS,
        createRandom,
        getMapProgress,
        calculateLayerPosition,
        createStarRecords,
        create
    });
    root.BlackKnightSkyStructures = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

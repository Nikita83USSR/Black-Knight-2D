(function attachDungeonBeams(root) {
    'use strict';

    const ATLAS_WIDTH = 1536;
    const ATLAS_HEIGHT = 1024;
    const SPRITES = Object.freeze({
        arch_simple: Object.freeze({ x: 16, y: 628, width: 248, height: 274 }),
        arch_braced: Object.freeze({ x: 294, y: 620, width: 263, height: 283 }),
        arch_reinforced: Object.freeze({ x: 600, y: 622, width: 274, height: 280 }),
        beam_double: Object.freeze({ x: 281, y: 35, width: 328, height: 153 }),
        beam_braced: Object.freeze({ x: 944, y: 34, width: 258, height: 154 }),
        beam_reinforced: Object.freeze({ x: 1228, y: 33, width: 294, height: 156 })
    });

    const DEFAULTS = Object.freeze({
        minSegmentTiles: 5,
        startClearanceTiles: 1,
        endClearanceTiles: 1,
        minSpacingTiles: 5,
        maxSpacingTiles: 7,
        maxPlacementsPerRun: 2,
        horizontalYaw: Math.PI * 0.32,
        verticalWidthTiles: 2.6,
        horizontalWidthTiles: 3.55,
        torchClearanceTiles: 0.95,
        hazardClearanceTiles: 1.35
    });

    function createRandom(seed) {
        let state = seed >>> 0;
        return function random() {
            state = (state + 0x6D2B79F5) >>> 0;
            let value = state;
            value = Math.imul(value ^ (value >>> 15), value | 1);
            value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
            return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
        };
    }

    function hashRunSeed(seed, key) {
        let hash = (2166136261 ^ (seed >>> 0)) >>> 0;
        for (let index = 0; index < key.length; index++) {
            hash ^= key.charCodeAt(index);
            hash = Math.imul(hash, 16777619) >>> 0;
        }
        return hash >>> 0;
    }

    function isFloor(grid, x, y) {
        return !!(grid[y] && grid[y][x] === 1);
    }

    function isRoomTile(rooms, x, y) {
        return rooms.some(room =>
            room && x >= room.x && x < room.x + room.w &&
            y >= room.y && y < room.y + room.h
        );
    }

    function hasClearThreeTileLane(grid, x, y, axis) {
        if (axis === 'horizontal') {
            return isFloor(grid, x, y) &&
                isFloor(grid, x, y - 1) &&
                isFloor(grid, x, y + 1) &&
                !isFloor(grid, x, y - 2) &&
                !isFloor(grid, x, y + 2);
        }
        return isFloor(grid, x, y) &&
            isFloor(grid, x - 1, y) &&
            isFloor(grid, x + 1, y) &&
            !isFloor(grid, x - 2, y) &&
            !isFloor(grid, x + 2, y);
    }

    function collectStraightRuns(grid, rooms, connections, minSegmentTiles) {
        const unique = new Map();

        for (let connectionIndex = 0; connectionIndex < connections.length; connectionIndex++) {
            const route = connections[connectionIndex]?.route;
            if (!Array.isArray(route) || route.length < 2) continue;

            for (let routeIndex = 1; routeIndex < route.length; routeIndex++) {
                const from = route[routeIndex - 1];
                const to = route[routeIndex];
                if (!from || !to) continue;

                const dx = Number(to.x) - Number(from.x);
                const dy = Number(to.y) - Number(from.y);
                const axis = Math.abs(dy) < 1e-6 && Math.abs(dx) >= 1
                    ? 'horizontal'
                    : Math.abs(dx) < 1e-6 && Math.abs(dy) >= 1
                        ? 'vertical'
                        : null;
                if (!axis) continue;

                const fixed = axis === 'horizontal' ? Number(from.y) : Number(from.x);
                const start = Math.min(axis === 'horizontal' ? from.x : from.y,
                    axis === 'horizontal' ? to.x : to.y);
                const end = Math.max(axis === 'horizontal' ? from.x : from.y,
                    axis === 'horizontal' ? to.x : to.y);
                if (![fixed, start, end].every(Number.isInteger) || end - start < minSegmentTiles) continue;

                let cells = [];
                const flush = () => {
                    if (cells.length >= minSegmentTiles) {
                        const first = cells[0];
                        const last = cells[cells.length - 1];
                        const key = axis + ':' + fixed + ':' +
                            (axis === 'horizontal' ? first.tileX : first.tileY) + ':' +
                            (axis === 'horizontal' ? last.tileX : last.tileY);
                        unique.set(key, {
                            key,
                            axis,
                            fixed,
                            cells: cells.slice()
                        });
                    }
                    cells = [];
                };

                for (let along = start; along <= end; along++) {
                    const x = axis === 'horizontal' ? along : fixed;
                    const y = axis === 'horizontal' ? fixed : along;
                    const eligible = !isRoomTile(rooms, x, y) &&
                        hasClearThreeTileLane(grid, x, y, axis);
                    if (!eligible) {
                        flush();
                        continue;
                    }
                    cells.push({ tileX: x, tileY: y });
                }
                flush();
            }
        }

        return Array.from(unique.values()).sort((a, b) =>
            a.axis.localeCompare(b.axis) ||
            a.fixed - b.fixed ||
            a.cells[0].tileY - b.cells[0].tileY ||
            a.cells[0].tileX - b.cells[0].tileX
        );
    }

    function weightedChoice(random, entries) {
        const total = entries.reduce((sum, entry) => sum + entry.weight, 0);
        let value = random() * total;
        for (const entry of entries) {
            value -= entry.weight;
            if (value <= 0) return entry.id;
        }
        return entries[entries.length - 1].id;
    }

    function isNearTorch(point, axis, tileSize, anchors, clearanceTiles) {
        const limit = tileSize * clearanceTiles;
        return anchors.some(anchor => {
            if (!anchor || anchor.kind !== 'corridor') return false;
            const alongDistance = axis === 'horizontal'
                ? Math.abs(point.x - Number(anchor.x))
                : Math.abs(point.z - Number(anchor.z));
            return alongDistance < limit;
        });
    }

    function isNearHazard(point, axis, hazards, clearanceTiles) {
        return hazards.some(hazard => {
            if (!hazard || !Number.isFinite(hazard.tileX) ||
                !Number.isFinite(hazard.tileY)) return false;
            const alongDistance = axis === 'horizontal'
                ? Math.abs(point.tileX - hazard.tileX)
                : Math.abs(point.tileY - hazard.tileY);
            const acrossDistance = axis === 'horizontal'
                ? Math.abs(point.tileY - hazard.tileY)
                : Math.abs(point.tileX - hazard.tileX);
            return alongDistance <= clearanceTiles && acrossDistance <= 2;
        });
    }

    function createPlan(options = {}) {
        const grid = options.grid;
        const rooms = Array.isArray(options.rooms) ? options.rooms : [];
        const connections = Array.isArray(options.connections) ? options.connections : [];
        const tileSize = Number(options.tileSize) || root.BlackKnightWorldScale?.TILE_SIZE || 64;
        const seed = (Number(options.seed) || 0) >>> 0;
        const config = { ...DEFAULTS, ...(options.config || {}) };
        if (!Array.isArray(grid) || !grid.length || tileSize <= 0) {
            return { seed, tileSize, segments: [], decoratedSegments: [], placements: [] };
        }

        const runs = collectStraightRuns(
            grid, rooms, connections, Math.max(3, Math.floor(config.minSegmentTiles))
        );
        const torchAnchors = Array.isArray(options.torchAnchors) ? options.torchAnchors : [];
        const hazards = Array.isArray(options.hazards) ? options.hazards : [];
        const placements = [];
        const decoratedSegments = [];

        for (const run of runs) {
            const random = createRandom(hashRunSeed(seed, run.key));
            const choices = run.axis === 'vertical'
                ? [
                    { id: 'arch_simple', weight: 0.48 },
                    { id: 'arch_braced', weight: 0.34 },
                    { id: 'arch_reinforced', weight: 0.18 }
                ]
                : [
                    { id: 'beam_double', weight: 0.36 },
                    { id: 'beam_braced', weight: 0.36 },
                    { id: 'beam_reinforced', weight: 0.28 }
                ];

            const firstUsableIndex = Math.max(0, Math.ceil(config.startClearanceTiles));
            const lastUsableIndex = Math.min(
                run.cells.length - 1,
                run.cells.length - Math.ceil(config.endClearanceTiles) - 1
            );
            const minSpacing = Math.max(0, Math.ceil(config.minSpacingTiles));
            const maxPlacements = Math.max(1, Math.floor(config.maxPlacementsPerRun));
            const placedIndices = [];
            const findNearestClearIndex = preferredIndex => {
                const maxSearchDistance = Math.max(
                    preferredIndex - firstUsableIndex,
                    lastUsableIndex - preferredIndex
                );
                for (let distance = 0; distance <= maxSearchDistance; distance++) {
                    const before = preferredIndex - distance;
                    const after = preferredIndex + distance;
                    const candidates = distance === 0
                        ? [before]
                        : random() < 0.5 ? [before, after] : [after, before];
                    for (const candidateIndex of candidates) {
                        if (candidateIndex < firstUsableIndex ||
                            candidateIndex > lastUsableIndex ||
                            placedIndices.some(index => Math.abs(index - candidateIndex) < minSpacing)) {
                            continue;
                        }
                        const tile = run.cells[candidateIndex];
                        const point = {
                            tileX: tile.tileX,
                            tileY: tile.tileY,
                            x: (tile.tileX + 0.5) * tileSize,
                            z: (tile.tileY + 0.5) * tileSize
                        };
                        if (isNearTorch(point, run.axis, tileSize, torchAnchors,
                            config.torchClearanceTiles) ||
                            isNearHazard(point, run.axis, hazards,
                                config.hazardClearanceTiles)) {
                            continue;
                        }
                        return candidateIndex;
                    }
                }
                return -1;
            };

            let cursor = firstUsableIndex + Math.floor(random() * 2);
            let placedInRun = 0;
            while (cursor <= lastUsableIndex && placedInRun < maxPlacements) {
                // If the preferred beam point is occupied by a torch/trap clearance
                // zone, slide to the nearest free tile instead of abandoning the run.
                const placementIndex = findNearestClearIndex(cursor);
                if (placementIndex >= 0) {
                    const tile = run.cells[placementIndex];
                    const point = {
                        tileX: tile.tileX,
                        tileY: tile.tileY,
                        x: (tile.tileX + 0.5) * tileSize,
                        z: (tile.tileY + 0.5) * tileSize
                    };
                    const variantId = weightedChoice(random, choices);
                    const region = SPRITES[variantId];
                    const width = tileSize * (run.axis === 'vertical'
                        ? config.verticalWidthTiles
                        : config.horizontalWidthTiles);
                    const height = width * region.height / region.width;
                    placements.push({
                        id: 'beam-' + run.key + '-' + placementIndex,
                        axis: run.axis,
                        variantId,
                        tileX: tile.tileX,
                        tileY: tile.tileY,
                        x: point.x,
                        z: point.z,
                        width,
                        height,
                        yaw: run.axis === 'horizontal' ? config.horizontalYaw : 0
                    });
                    placedIndices.push(placementIndex);
                    placedInRun++;
                }

                const spacingRange = Math.max(0,
                    Math.floor(config.maxSpacingTiles - config.minSpacingTiles));
                cursor += config.minSpacingTiles +
                    Math.floor(random() * (spacingRange + 1));
            }

            if (placedInRun > 0) decoratedSegments.push(run.key);
        }

        return {
            seed,
            tileSize,
            segments: runs.map(run => ({
                key: run.key,
                axis: run.axis,
                length: run.cells.length
            })),
            decoratedSegments,
            placements
        };
    }

    function createRuntime(THREE, scene, plan, options = {}) {
        const placements = Array.isArray(plan?.placements) ? plan.placements : [];
        const sprites = [];
        let loadedTexture = null;
        let disposed = false;

        // Shared by the asynchronous atlas callback and update() closure.
        const worldUp = new THREE.Vector3(0, 1, 0);
        const yawAxis = new THREE.Vector3(0, 1, 0);
        const yawQuaternion = new THREE.Quaternion();
        const screenUp = new THREE.Vector3();

        if (!placements.length) {
            return {
                ready: Promise.resolve({ loaded: true, count: 0 }),
                update() {},
                dispose() {},
                get count() { return 0; }
            };
        }

        const ready = new Promise(resolve => {
            const loader = new THREE.TextureLoader();
            loader.load(options.url, texture => {
                if (disposed) {
                    texture.dispose();
                    resolve({ loaded: false, count: 0 });
                    return;
                }

                texture.colorSpace = THREE.SRGBColorSpace;
                texture.magFilter = THREE.NearestFilter;
                texture.minFilter = THREE.NearestFilter;
                texture.generateMipmaps = false;
                texture.wrapS = THREE.ClampToEdgeWrapping;
                texture.wrapT = THREE.ClampToEdgeWrapping;
                texture.needsUpdate = true;
                loadedTexture = texture;

                const geometryCache = new Map();
                for (const placement of placements) {
                    const region = SPRITES[placement.variantId];
                    if (!region) continue;

                    const map = texture.clone();
                    map.repeat.set(
                        region.width / ATLAS_WIDTH,
                        region.height / ATLAS_HEIGHT
                    );
                    map.offset.set(
                        region.x / ATLAS_WIDTH,
                        1 - (region.y + region.height) / ATLAS_HEIGHT
                    );
                    map.colorSpace = THREE.SRGBColorSpace;
                    map.magFilter = THREE.NearestFilter;
                    map.minFilter = THREE.NearestFilter;
                    map.generateMipmaps = false;
                    map.wrapS = THREE.ClampToEdgeWrapping;
                    map.wrapT = THREE.ClampToEdgeWrapping;
                    map.updateMatrix();
                    map.needsUpdate = true;

                    const geometryKey = placement.width.toFixed(3) + ':' +
                        placement.height.toFixed(3);
                    let geometry = geometryCache.get(geometryKey);
                    if (!geometry) {
                        geometry = new THREE.PlaneGeometry(
                            placement.width, placement.height
                        );
                        geometryCache.set(geometryKey, geometry);
                    }

                    const material = new THREE.MeshBasicMaterial({
                        map,
                        color: 0xe7dfd0,
                        transparent: true,
                        alphaTest: 0.045,
                        side: THREE.DoubleSide,
                        depthWrite: false,
                        depthTest: false,
                        toneMapped: false
                    });
                    const mesh = new THREE.Mesh(geometry, material);
                    mesh.name = 'Wooden corridor beam ' + placement.id;
                    mesh.renderOrder = 10;
                    mesh.frustumCulled = false;
                    mesh.userData.dungeonBeam = {
                        axis: placement.axis,
                        variantId: placement.variantId,
                        tileX: placement.tileX,
                        tileY: placement.tileY,
                        seed: plan.seed
                    };
                    mesh.userData.excludeFromBloodReflection = true;

                    const anchor = new THREE.Vector3(
                        placement.x, 0.1, placement.z
                    );
                    sprites.push({
                        mesh,
                        geometry,
                        map,
                        material,
                        anchor,
                        height: placement.height,
                        yaw: placement.yaw
                    });
                    scene.add(mesh);
                    if (typeof options.registerDepthEntry === 'function') {
                        options.registerDepthEntry(mesh, anchor);
                    }
                }

                resolve({ loaded: true, count: sprites.length });
            }, undefined, error => {
                console.warn('Could not load wooden corridor beam atlas.', error);
                resolve({ loaded: false, count: 0, error });
            });
        });

        function update(camera) {
            if (disposed || !camera || !sprites.length) return;
            for (const sprite of sprites) {
                sprite.mesh.quaternion.copy(camera.quaternion);
                if (sprite.yaw) {
                    yawQuaternion.setFromAxisAngle(yawAxis, sprite.yaw);
                    sprite.mesh.quaternion.premultiply(yawQuaternion);
                }
                screenUp.copy(worldUp).applyQuaternion(sprite.mesh.quaternion).normalize();
                sprite.mesh.position.copy(sprite.anchor)
                    .addScaledVector(screenUp, sprite.height / 2);
            }
        }

        function dispose() {
            disposed = true;
            const geometries = new Set();
            for (const sprite of sprites) {
                scene.remove(sprite.mesh);
                geometries.add(sprite.geometry);
                sprite.material.dispose();
                sprite.map.dispose();
            }
            for (const geometry of geometries) geometry.dispose();
            sprites.length = 0;
            loadedTexture?.dispose?.();
        }

        return {
            ready,
            update,
            dispose,
            get count() { return sprites.length; }
        };
    }

    const api = Object.freeze({
        SPRITES,
        DEFAULTS,
        createPlan,
        createRuntime
    });
    root.DungeonBeams = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

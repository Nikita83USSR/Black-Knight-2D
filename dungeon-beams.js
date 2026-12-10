(function attachDungeonBeams(root) {
    'use strict';

    const ATLAS_WIDTH = 1536;
    const ATLAS_HEIGHT = 1024;
    const WOODEN_STRUCTURE_RENDER_ORDER = 1000;
    const SPRITES = Object.freeze({
        // Top row: horizontal cross-beams for passages running vertically.
        // Tight crops around the wooden pixels in the top atlas row; captions and
        // unused transparent padding are excluded from the resulting aspect ratio.
        beam_simple: Object.freeze({ x: 21, y: 47, width: 220, height: 47 }),
        beam_double: Object.freeze({ x: 284, y: 46, width: 322, height: 138 }),
        beam_old: Object.freeze({ x: 645, y: 46, width: 264, height: 139 }),
        beam_braced: Object.freeze({ x: 945, y: 46, width: 260, height: 138 }),
        beam_reinforced: Object.freeze({ x: 1225, y: 46, width: 295, height: 138 }),
        // Second row: vertical post used across the width of horizontal passages.
        // Tight crop around the wooden post only. The old atlas rectangle reached
        // into the caption directly beneath it, changing the sprite aspect ratio.
        support_vertical: Object.freeze({ x: 117, y: 292, width: 45, height: 224 }),
        // Bottom row: full gate frames. A gate is always placed as an entry/exit pair.
        arch_simple: Object.freeze({ x: 16, y: 628, width: 248, height: 274 }),
        arch_braced: Object.freeze({ x: 294, y: 620, width: 263, height: 283 }),
        arch_reinforced: Object.freeze({ x: 600, y: 622, width: 274, height: 280 })
    });

    const DEFAULTS = Object.freeze({
        minSegmentTiles: 5,
        startClearanceTiles: 1,
        endClearanceTiles: 1,
        beamSpacingTiles: 6,
        minSpacingTiles: 3,
        minHorizontalSupports: 2,
        maxHorizontalSupports: 4,
        maxBeamsPerRun: 5,
        gateChance: 0.28,
        minimumGateLengthTiles: 7,
        gateSeparationTiles: 3,
        gateWidthTiles: 2.6,
        beamSpanTiles: 2.8,
        fallbackVisibleUpperInsetTiles: 1.625,
        horizontalYaw: Math.PI * 0.32,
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
        const upperWallSegments = Array.isArray(options.upperWallSegments)
            ? options.upperWallSegments
            : [];
        const wallRuns = Array.isArray(options.wallRuns) ? options.wallRuns : [];
        const requestedProjectionScale = Number(options.crossAxisProjectionScale);
        const crossAxisProjectionScale = Number.isFinite(requestedProjectionScale) &&
            requestedProjectionScale > 0
            ? requestedProjectionScale
            : 1;
        const requestedLowerWallInset = Number(options.lowerWallVisibleInset);
        const lowerWallVisibleInset = Number.isFinite(requestedLowerWallInset) &&
            requestedLowerWallInset >= 0
            ? requestedLowerWallInset
            : 0;
        const requestedSideWallInset = Number(options.sideWallVisibleInset);
        const sideWallVisibleInset = Number.isFinite(requestedSideWallInset) &&
            requestedSideWallInset >= 0
            ? requestedSideWallInset
            : lowerWallVisibleInset;
        const requestedVerticalExitInset = Number(options.verticalExitInset);
        const verticalExitInset = Number.isFinite(requestedVerticalExitInset) &&
            requestedVerticalExitInset >= 0
            ? requestedVerticalExitInset
            : tileSize / 12;
        const placements = [];
        const decoratedSegments = [];
        const segmentLayouts = new Map();

        const gateChoices = [
            { id: 'arch_simple', weight: 0.48 },
            { id: 'arch_braced', weight: 0.34 },
            { id: 'arch_reinforced', weight: 0.18 }
        ];
        const verticalPassageBeamChoices = [
            { id: 'beam_simple', weight: 0.22 },
            { id: 'beam_double', weight: 0.22 },
            { id: 'beam_old', weight: 0.16 },
            { id: 'beam_braced', weight: 0.22 },
            { id: 'beam_reinforced', weight: 0.18 }
        ];

        for (const run of runs) {
            const random = createRandom(hashRunSeed(seed, run.key));
            const requestedMode = config.structureMode === 'gate' ||
                config.structureMode === 'beam' ? config.structureMode : 'auto';
            const useGate = requestedMode === 'gate' ||
                (requestedMode === 'auto' && random() < config.gateChance);
            const firstUsableIndex = Math.max(0, Math.ceil(config.startClearanceTiles));
            const lastUsableIndex = Math.min(
                run.cells.length - 1,
                run.cells.length - Math.ceil(config.endClearanceTiles) - 1
            );
            if (lastUsableIndex < firstUsableIndex) continue;

            const verticalCorridorStartZ = run.axis === 'vertical'
                ? run.cells[0].tileY * tileSize
                : null;
            const verticalCorridorEndZ = run.axis === 'vertical'
                ? (run.cells[run.cells.length - 1].tileY + 1) * tileSize
                : null;
            const verticalSupportEndZ = run.axis === 'vertical'
                ? verticalCorridorEndZ - verticalExitInset
                : null;
            // Gate exits are set one visible wall-face depth farther into the
            // destination room. This is independent of the beam endpoint.
            const requestedVerticalGateExitDrop = Number(options.verticalGateExitDrop);
            const verticalGateExitDrop = Number.isFinite(requestedVerticalGateExitDrop) &&
                requestedVerticalGateExitDrop >= 0
                ? requestedVerticalGateExitDrop
                : 0;
            const verticalGateExitZ = run.axis === 'vertical'
                ? verticalSupportEndZ + verticalGateExitDrop
                : null;

            const pointAt = index => {
                const first = run.cells[0];
                const alongTile = (run.axis === 'horizontal' ? first.tileX : first.tileY) + index;
                return {
                    tileX: run.axis === 'horizontal' ? Math.round(alongTile) : run.fixed,
                    tileY: run.axis === 'horizontal' ? run.fixed : Math.round(alongTile),
                    x: (run.axis === 'horizontal' ? alongTile + 0.5 : run.fixed + 0.5) * tileSize,
                    z: (run.axis === 'horizontal' ? run.fixed + 0.5 : alongTile + 0.5) * tileSize
                };
            };

            const findNearestClearIndex = (
                preferredIndex,
                reservedIndices = [],
                minSeparation = 0,
                ignoreTorchClearance = false
            ) => {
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
                            reservedIndices.some(index =>
                                Math.abs(index - candidateIndex) < minSeparation
                            )) {
                            continue;
                        }
                        const point = pointAt(candidateIndex);
                        if (isNearHazard(point, run.axis, hazards,
                            config.hazardClearanceTiles)) continue;
                        if (!ignoreTorchClearance &&
                            isNearTorch(point, run.axis, tileSize, torchAnchors,
                                config.torchClearanceTiles)) continue;
                        return candidateIndex;
                    }
                }
                return -1;
            };

            const addPlacement = (
                index,
                variantId,
                structureType,
                role,
                placementOptions = {}
            ) => {
                const point = pointAt(index);
                const region = SPRITES[variantId];
                let width;
                let height;
                let anchorX = point.x;
                let anchorZ = point.z;
                let centeredOnAnchor = false;
                let edgeAlignment = null;
                let crossSpanStartX = null;
                let crossSpanEndX = null;
                let crossSpanStartZ = null;
                let crossSpanEndZ = null;

                if (run.axis === 'horizontal') {
                    // The portrait second-row post spans the entire visible width
                    // from the far edge of the upper contour to the lower inner edge.
                    const upperWall = upperWallSegments.find(segment =>
                        segment?.side === 'top' &&
                        Number(segment.line) === run.fixed - 1 &&
                        point.tileX >= Number(segment.startTile) &&
                        point.tileX < Number(segment.endTile) &&
                        Number.isFinite(Number(segment.wallStart))
                    );
                    const lowerBoundaryZ =
                        (run.fixed + 2) * tileSize - lowerWallVisibleInset;
                    const fallbackUpperEdgeZ =
                        (run.fixed - 1 + config.fallbackVisibleUpperInsetTiles) * tileSize +
                        lowerWallVisibleInset;
                    const visibleUpperEdgeZ = upperWall
                        ? Number(upperWall.wallStart) + lowerWallVisibleInset
                        : fallbackUpperEdgeZ;
                    crossSpanStartZ = visibleUpperEdgeZ;
                    crossSpanEndZ = lowerBoundaryZ;

                    let crossSpanWorld = crossSpanEndZ - crossSpanStartZ;
                    if (!Number.isFinite(crossSpanWorld) || crossSpanWorld <= 0) {
                        crossSpanEndZ = lowerBoundaryZ;
                        crossSpanStartZ = lowerBoundaryZ - tileSize * 1.25;
                        crossSpanWorld = tileSize * 1.25;
                    }
                    anchorZ = (crossSpanStartZ + crossSpanEndZ) / 2;
                    height = crossSpanWorld * crossAxisProjectionScale;
                    width = height * region.width / region.height;
                    centeredOnAnchor = true;
                } else {
                    // Landscape top-row beams span exactly between both side-wall
                    // contours. Side wall geometry is centered on its grid boundary.
                    const leftWall = wallRuns.find(segment =>
                        segment?.side === 'left' &&
                        Number(segment.line) === run.fixed - 1 &&
                        point.tileY >= Number(segment.startTile) &&
                        point.tileY < Number(segment.endTile)
                    );
                    const rightWall = wallRuns.find(segment =>
                        segment?.side === 'right' &&
                        Number(segment.line) === run.fixed + 2 &&
                        point.tileY >= Number(segment.startTile) &&
                        point.tileY < Number(segment.endTile)
                    );
                    const leftBoundaryX = leftWall
                        ? Number(leftWall.boundary)
                        : (run.fixed - 1) * tileSize;
                    const rightBoundaryX = rightWall
                        ? Number(rightWall.boundary)
                        : (run.fixed + 2) * tileSize;
                    crossSpanStartX = leftBoundaryX + sideWallVisibleInset;
                    crossSpanEndX = rightBoundaryX - sideWallVisibleInset;
                    let crossSpanWorld = crossSpanEndX - crossSpanStartX;
                    if (!Number.isFinite(crossSpanWorld) || crossSpanWorld <= 0) {
                        crossSpanStartX = (run.fixed - 1) * tileSize + sideWallVisibleInset;
                        crossSpanEndX = (run.fixed + 2) * tileSize - sideWallVisibleInset;
                        crossSpanWorld = Math.max(tileSize, crossSpanEndX - crossSpanStartX);
                    }
                    anchorX = (crossSpanStartX + crossSpanEndX) / 2;
                    width = crossSpanWorld;
                    height = width * region.height / region.width;
                    const requestedEdgeAlignment = placementOptions.edgeAlignment;
                    edgeAlignment = requestedEdgeAlignment === 'start' ||
                        requestedEdgeAlignment === 'end'
                        ? requestedEdgeAlignment
                        : structureType === 'gate'
                            ? (role === 'entry' ? 'start' : 'end')
                            : 'center';
                    centeredOnAnchor = edgeAlignment === 'center';
                    if (Number.isFinite(placementOptions.anchorZ)) {
                        anchorZ = placementOptions.anchorZ;
                    }
                }

                // Vertical gate frames are also fitted wall-to-wall. Horizontal
                // gate orientation and dimensions remain unchanged.
                if (structureType === 'gate') {
                    if (run.axis === 'vertical') {
                        width = crossSpanEndX - crossSpanStartX;
                        height = width * region.height / region.width;
                    } else {
                        width = tileSize * config.gateWidthTiles;
                        height = width * region.height / region.width;
                    }
                }

                placements.push({
                    id: 'beam-' + run.key + '-' + index + '-' + role,
                    axis: run.axis,
                    structureType,
                    role,
                    variantId,
                    tileX: point.tileX,
                    tileY: point.tileY,
                    x: anchorX,
                    z: anchorZ,
                    width,
                    height,
                    centeredOnAnchor,
                    edgeAlignment,
                    crossSpanStartX,
                    crossSpanEndX,
                    crossSpanStartZ,
                    crossSpanEndZ,
                    yaw: structureType === 'beam' && run.axis === 'horizontal'
                        ? 0
                        : run.axis === 'horizontal' ? config.horizontalYaw : 0
                });
            };

            let placedInRun = 0;
            let layoutType = 'beam';

            if (useGate && run.cells.length >= config.minimumGateLengthTiles) {
                const gateStartIndex = findNearestClearIndex(
                    firstUsableIndex, [], config.gateSeparationTiles
                );
                const gateEndIndex = gateStartIndex >= 0
                    ? findNearestClearIndex(
                        lastUsableIndex, [gateStartIndex], config.gateSeparationTiles
                    )
                    : -1;

                // A gate is a frame, not a repeating decoration: it needs one instance
                // near each end. If a complete pair cannot fit, use cross-beams instead.
                if (gateStartIndex >= 0 && gateEndIndex >= 0 &&
                    gateEndIndex - gateStartIndex >= config.gateSeparationTiles) {
                    const gateVariant = weightedChoice(random, gateChoices);
                    if (run.axis === 'vertical') {
                        addPlacement(gateStartIndex, gateVariant, 'gate', 'entry', {
                            edgeAlignment: 'start',
                            anchorZ: verticalCorridorStartZ
                        });
                        addPlacement(gateEndIndex, gateVariant, 'gate', 'exit', {
                            edgeAlignment: 'end',
                            anchorZ: verticalGateExitZ
                        });
                    } else {
                        addPlacement(gateStartIndex, gateVariant, 'gate', 'entry');
                        addPlacement(gateEndIndex, gateVariant, 'gate', 'exit');
                    }
                    placedInRun = 2;
                    layoutType = 'gate-pair';
                }
            }

            if (placedInRun === 0) {
                // Both corridor orientations use the same symmetric 2/3/4 layout.
                // First and last available positions are always occupied; additional
                // supports divide the span into equal intervals.
                const span = lastUsableIndex - firstUsableIndex;
                const beamCount = Math.max(
                    config.minHorizontalSupports,
                    Math.min(
                        config.maxHorizontalSupports,
                        Math.ceil(span / config.beamSpacingTiles) + 1
                    )
                );
                const placedIndices = [];
                const variantId = run.axis === 'horizontal'
                    ? 'support_vertical'
                    : weightedChoice(random, verticalPassageBeamChoices);

                for (let placementIndex = 0; placementIndex < beamCount; placementIndex++) {
                    const fraction = placementIndex / (beamCount - 1);
                    const preferredIndex = firstUsableIndex + span * fraction;
                    let index = preferredIndex;
                    const point = pointAt(index);
                    const blocked = isNearHazard(
                        point, run.axis, hazards, config.hazardClearanceTiles
                    ) || isNearTorch(
                        point, run.axis, tileSize, torchAnchors, config.torchClearanceTiles
                    );
                    // End supports stay pinned; interior supports may move around torches.
                    if (blocked && placementIndex > 0 && placementIndex < beamCount - 1) {
                        const safeIndex = findNearestClearIndex(
                            Math.round(preferredIndex),
                            placedIndices,
                            config.minSpacingTiles,
                            true
                        );
                        if (safeIndex >= 0) index = safeIndex;
                    }

                    if (run.axis === 'vertical') {
                        const anchorZ = blocked && index !== preferredIndex
                            ? pointAt(index).z
                            : verticalCorridorStartZ +
                                (verticalSupportEndZ - verticalCorridorStartZ) * fraction;
                        const edgeAlignment = placementIndex === 0
                            ? 'start'
                            : placementIndex === beamCount - 1
                                ? 'end'
                                : 'center';
                        addPlacement(index, variantId, 'beam', 'support', {
                            edgeAlignment,
                            anchorZ
                        });
                    } else {
                        addPlacement(index, variantId, 'beam', 'support');
                    }
                    placedIndices.push(index);
                    placedInRun++;
                }
            }

            if (placedInRun > 0) {
                decoratedSegments.push(run.key);
                segmentLayouts.set(run.key, {
                    structureType: layoutType,
                    placementCount: placedInRun
                });
            }
        }

        return {
            seed,
            tileSize,
            segments: runs.map(run => ({
                key: run.key,
                axis: run.axis,
                length: run.cells.length,
                ...(segmentLayouts.get(run.key) || {})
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
        let activeLighting = options.lighting || null;

        function applyLightingToMaterial(material) {
            if (typeof activeLighting?.applyMaterialLighting === 'function') {
                activeLighting.applyMaterialLighting(material);
            }
        }

        function setLighting(lighting) {
            activeLighting = lighting &&
                typeof lighting.applyMaterialLighting === 'function'
                ? lighting
                : null;
            if (!activeLighting) return 0;
            for (const sprite of sprites) applyLightingToMaterial(sprite.material);
            return sprites.length;
        }

        // Shared by the asynchronous atlas callback and update() closure.
        const worldUp = new THREE.Vector3(0, 1, 0);
        const yawAxis = new THREE.Vector3(0, 1, 0);
        const yawQuaternion = new THREE.Quaternion();
        const screenUp = new THREE.Vector3();

        if (!placements.length) {
            return {
                ready: Promise.resolve({ loaded: true, count: 0 }),
                update() {},
                setLighting() { return 0; },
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
                    applyLightingToMaterial(material);
                    const mesh = new THREE.Mesh(geometry, material);
                    mesh.name = 'Wooden corridor beam ' + placement.id;
                    // These are foreground architectural sprites: character depth
                    // sorting must never move them behind the player or monsters.
                    mesh.renderOrder = WOODEN_STRUCTURE_RENDER_ORDER;
                    mesh.frustumCulled = false;
                    mesh.userData.dungeonBeam = {
                        axis: placement.axis,
                        structureType: placement.structureType,
                        role: placement.role,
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
                        yaw: placement.yaw,
                        centeredOnAnchor: Boolean(placement.centeredOnAnchor),
                        edgeAlignment: placement.edgeAlignment || null
                    });
                    scene.add(mesh);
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
                sprite.mesh.position.copy(sprite.anchor);
                if (sprite.edgeAlignment === 'start') {
                    // Align the top edge of the billboard with the corridor start:
                    // the image grows downward into the passage.
                    screenUp.copy(worldUp).applyQuaternion(sprite.mesh.quaternion).normalize();
                    sprite.mesh.position.addScaledVector(screenUp, -sprite.height / 2);
                } else if (sprite.edgeAlignment === 'end') {
                    // Align the bottom edge with the lower corridor end (minus the
                    // visible wall-course inset): the image grows upward into passage.
                    screenUp.copy(worldUp).applyQuaternion(sprite.mesh.quaternion).normalize();
                    sprite.mesh.position.addScaledVector(screenUp, sprite.height / 2);
                } else if (!sprite.centeredOnAnchor) {
                    // Preserve legacy anchoring for horizontal gate frames.
                    screenUp.copy(worldUp).applyQuaternion(sprite.mesh.quaternion).normalize();
                    sprite.mesh.position.addScaledVector(screenUp, sprite.height / 2);
                }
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
            setLighting,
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

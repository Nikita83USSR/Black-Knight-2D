(function attachDungeonNiches(root) {
    'use strict';

    function hash32(a, b, seed) {
        return (Math.imul(a + 31, 374761393) ^
            Math.imul(b + 17, 668265263) ^
            Math.imul(seed ^ 0x5bd1e995, 2246822519)) >>> 0;
    }

    function createRandom(seed) {
        let state = seed >>> 0;
        return function nextRandom() {
            state = (state + 0x6d2b79f5) >>> 0;
            let value = state;
            value = Math.imul(value ^ (value >>> 15), value | 1);
            value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
            return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
        };
    }

    function getWorldPoint(item, tileSize) {
        if (!item || typeof item !== 'object') return null;
        const source = item.origin && Number.isFinite(item.origin.x) &&
            Number.isFinite(item.origin.z) ? item.origin
            : item.center && Number.isFinite(item.center.x) &&
                Number.isFinite(item.center.z) ? item.center
                : null;
        if (source) return { x: source.x, z: source.z };
        if (Number.isInteger(item.tileX) && Number.isInteger(item.tileY)) {
            return {
                x: (item.tileX + 0.5) * tileSize,
                z: (item.tileY + 0.5) * tileSize
            };
        }
        return Number.isFinite(item.x) && Number.isFinite(item.z)
            ? { x: item.x, z: item.z }
            : null;
    }

    function overlapsReservedPoint(
        centerX, centerZ, halfWidth, halfHeight, point, extraX, extraZ
    ) {
        return Math.abs(centerX - point.x) <= halfWidth + extraX &&
            Math.abs(centerZ - point.z) <= halfHeight + extraZ;
    }

    function getWallRunKey(segment) {
        if (!segment || !Number.isFinite(segment.line) ||
            !Number.isFinite(segment.startTile) ||
            !Number.isFinite(segment.endTile)) return null;
        return segment.line + ':' + segment.startTile + ':' + segment.endTile;
    }

    function smoothStep01(value) {
        const t = Math.max(0, Math.min(1, value));
        return t * t * (3 - 2 * t);
    }

    function sampleOpeningNoise(x, y, seed) {
        const x0 = Math.floor(x), y0 = Math.floor(y);
        const fx = smoothStep01(x - x0), fy = smoothStep01(y - y0);
        const sample = (ix, iy) => hash32(ix, iy, seed) / 4294967295;
        const top = sample(x0, y0) * (1 - fx) + sample(x0 + 1, y0) * fx;
        const bottom = sample(x0, y0 + 1) * (1 - fx) + sample(x0 + 1, y0 + 1) * fx;
        return top * (1 - fy) + bottom * fy;
    }

    function createNicheStoneMaterialMapData(size = 128) {
        const dimension = Math.max(32, Math.min(512, Math.floor(Number(size) || 128)));
        const albedo = new Uint8Array(dimension * dimension * 4);
        const normal = new Uint8Array(dimension * dimension * 4);
        const roughness = new Uint8Array(dimension * dimension * 4);
        const heightAt = (u, v) => {
            const broad = sampleOpeningNoise(u * 4.2 + 2.7, v * 4.0 - 1.9, 0x53544f4e);
            const medium = sampleOpeningNoise(u * 11.0 - 4.1, v * 10.0 + 7.3, 0x4e494348);
            const fine = sampleOpeningNoise(u * 28.0 + 8.6, v * 25.0 - 5.2, 0x91e10da5);
            const grain = sampleOpeningNoise(u * 49.0 - 3.2, v * 46.0 + 11.4, 0x5a7e11);
            const micro = sampleOpeningNoise(u * 91.0 + 13.4, v * 83.0 - 6.7, 0x6d696372);
            return (broad - 0.5) * 0.105 + (medium - 0.5) * 0.067 +
                (fine - 0.5) * 0.029 + (grain - 0.5) * 0.013 +
                (micro - 0.5) * 0.005;
        };
        const step = 1 / dimension;
        for (let y = 0; y < dimension; y++) {
            const v = (y + 0.5) / dimension;
            for (let x = 0; x < dimension; x++) {
                const u = (x + 0.5) / dimension;
                const broad = sampleOpeningNoise(u * 4.2 + 2.7, v * 4.0 - 1.9, 0x53544f4e);
                const medium = sampleOpeningNoise(u * 11.0 - 4.1, v * 10.0 + 7.3, 0x4e494348);
                const fine = sampleOpeningNoise(u * 28.0 + 8.6, v * 25.0 - 5.2, 0x91e10da5);
                const grain = sampleOpeningNoise(u * 49.0 - 3.2, v * 46.0 + 11.4, 0x5a7e11);
                const micro = sampleOpeningNoise(u * 91.0 + 13.4, v * 83.0 - 6.7, 0x6d696372);
                const mineral = (broad - 0.5) * 17 + (medium - 0.5) * 12 +
                    (fine - 0.5) * 8 + (grain - 0.5) * 5 + (micro - 0.5) * 2;
                const offset = (y * dimension + x) * 4;
                albedo[offset] = Math.max(0, Math.min(255, Math.round(106 + mineral)));
                albedo[offset + 1] = Math.max(0, Math.min(255, Math.round(114 + mineral * 0.92)));
                albedo[offset + 2] = Math.max(0, Math.min(255, Math.round(120 + mineral * 0.88)));
                albedo[offset + 3] = 255;

                const dx = (heightAt(u + step, v) - heightAt(u - step, v)) * dimension * 0.5;
                const dy = (heightAt(u, v + step) - heightAt(u, v - step)) * dimension * 0.5;
                let nx = -dx * 1.35, ny = -dy * 1.35, nz = 1;
                const normalLength = Math.hypot(nx, ny, nz) || 1;
                nx /= normalLength; ny /= normalLength; nz /= normalLength;
                normal[offset] = Math.round((nx * 0.5 + 0.5) * 255);
                normal[offset + 1] = Math.round((ny * 0.5 + 0.5) * 255);
                normal[offset + 2] = Math.round((nz * 0.5 + 0.5) * 255);
                normal[offset + 3] = 255;

                const rough = Math.max(176, Math.min(255, Math.round(229 +
                    (broad - 0.5) * 20 + (medium - 0.5) * 14 +
                    (grain - 0.5) * 9 + (micro - 0.5) * 4)));
                roughness[offset] = rough;
                roughness[offset + 1] = rough;
                roughness[offset + 2] = rough;
                roughness[offset + 3] = 255;
            }
        }
        return Object.freeze({ width: dimension, height: dimension, albedo, normal, roughness });
    }

    // Tangent-space normal map follows the same cubic Bézier arch as the
    // actual inner edge of the masonry. The old power curve made the recess
    // look narrower and sharper than the opening framed by the stone blocks.
    function createOpeningNormalMapData(size = 128) {
        const dimension = Math.max(32, Math.min(512, Math.floor(Number(size) || 128)));
        const data = new Uint8Array(dimension * dimension * 4);
        const springV = 0.556;
        const rise = 1 - springV;
        const apexOffset = 0;
        const leftCurve = [
            { x: apexOffset, y: 1 },
            { x: apexOffset - 0.42, y: 1 - rise * 0.03 },
            { x: -1 + 0.05, y: springV + rise * 0.48 },
            { x: -1, y: springV }
        ];
        const rightCurve = [
            { x: apexOffset, y: 1 },
            { x: apexOffset + 0.42, y: 1 - rise * 0.03 },
            { x: 1 - 0.05, y: springV + rise * 0.48 },
            { x: 1, y: springV }
        ];

        const sampleCurveAtX = (curve, targetX, isLeft) => {
            let low = 0, high = 1;
            for (let iteration = 0; iteration < 20; iteration++) {
                const t = (low + high) * 0.5;
                const point = cubicPoint(curve, t);
                if (isLeft ? point.x > targetX : point.x < targetX) low = t;
                else high = t;
            }
            return cubicPoint(curve, (low + high) * 0.5).y;
        };
        const archTopAt = u => {
            if (u < 0 || u > 1) return 0;
            const x = u * 2 - 1;
            return x < apexOffset
                ? sampleCurveAtX(leftCurve, x, true)
                : sampleCurveAtX(rightCurve, x, false);
        };

        const archTopProfile = new Float32Array(dimension);
        const archSlopeProfile = new Float32Array(dimension);
        for (let x = 0; x < dimension; x++) {
            archTopProfile[x] = archTopAt((x + 0.5) / dimension);
        }
        for (let x = 0; x < dimension; x++) {
            const left = x > 0 ? archTopProfile[x - 1] : archTopProfile[x];
            const right = x + 1 < dimension
                ? archTopProfile[x + 1] : archTopProfile[x];
            archSlopeProfile[x] = (right - left) * dimension * 0.5;
        }

        const heightMap = new Float32Array(dimension * dimension);
        const bevelWidth = 0.045;
        for (let y = 0; y < dimension; y++) {
            const v = (y + 0.5) / dimension;
            for (let x = 0; x < dimension; x++) {
                const u = (x + 0.5) / dimension;
                const archTop = archTopProfile[x];
                if (v < 0 || v > archTop) continue;

                const slope = archSlopeProfile[x];
                const edgeDistance = Math.max(0, Math.min(
                    u, 1 - u, v,
                    (archTop - v) / Math.sqrt(1 + slope * slope)
                ));
                const bevel = smoothStep01(edgeDistance / bevelWidth);
                const broad = sampleOpeningNoise(
                    u * 13 + 5.7, v * 11 + 2.3, 0x4e494348
                ) - 0.5;
                const fine = sampleOpeningNoise(
                    u * 37 + 9.1, v * 31 + 4.8, 0x91e10da5
                ) - 0.5;
                const grain = sampleOpeningNoise(
                    u * 79 + 3.6, v * 73 - 8.2, 0x5a7e11
                ) - 0.5;
                heightMap[y * dimension + x] =
                    -0.17 * bevel + broad * 0.032 + fine * 0.014 + grain * 0.006;
            }
        }

        for (let y = 0; y < dimension; y++) {
            for (let x = 0; x < dimension; x++) {
                const offset = (y * dimension + x) * 4;
                const center = y * dimension + x;
                const left = x > 0 ? heightMap[center - 1] : 0;
                const right = x + 1 < dimension ? heightMap[center + 1] : 0;
                const down = y > 0 ? heightMap[center - dimension] : 0;
                const up = y + 1 < dimension ? heightMap[center + dimension] : 0;
                const dx = (right - left) * dimension * 0.5;
                const dy = (up - down) * dimension * 0.5;
                let nx = -dx * 1.45, ny = -dy * 1.45, nz = 1;
                const length = Math.hypot(nx, ny, nz) || 1;
                nx /= length; ny /= length; nz /= length;
                data[offset] = Math.round((nx * 0.5 + 0.5) * 255);
                data[offset + 1] = Math.round((ny * 0.5 + 0.5) * 255);
                data[offset + 2] = Math.round((nz * 0.5 + 0.5) * 255);
                data[offset + 3] = 255;
            }
        }
        return Object.freeze({ width: dimension, height: dimension, data });
    }

    // The wall face is in the XZ plane at wallLift. The frame's local +Z
    // extrusion is rotated -90° around X into world +Y, rising from a shallow
    // inset back toward the visible wall face without flipping the arch.
    function createReliefLayout(niche, wallLift = 0) {
        const plannedDepth = Number(niche?.recessDepth);
        const surfaceY = Number(wallLift);
        if (!Number.isFinite(plannedDepth) || plannedDepth <= 0 || !Number.isFinite(surfaceY)) {
            return null;
        }
        const frameTopY = surfaceY + 0.012;
        const extrusionDepth = Math.min(0.065, frameTopY * 0.58);
        const frameBaseY = frameTopY - extrusionDepth;
        const backingY = frameBaseY + Math.min(0.005, extrusionDepth * 0.12);
        if (frameBaseY <= 0 || backingY >= surfaceY || frameTopY <= surfaceY) return null;
        return Object.freeze({ frameBaseY, backingY, frameTopY, extrusionDepth });
    }

    function createPlan(options = {}) {
        const isBlockedArch = options.variant === 'blocked-arch';
        const variantSalt = isBlockedArch ? 0x41524348 : 0x4e494348;
        const segments = Array.isArray(options.upperWallSegments)
            ? options.upperWallSegments : [];
        const tileSize = Number(options.tileSize) > 0
            ? Number(options.tileSize) : root.BlackKnightWorldScale?.TILE_SIZE || 64;
        const seed = (Number(options.seed) || 0) >>> 0;
        const requestedRatio = Number.isFinite(options.targetRatio)
            ? Math.max(0, Math.min(1, options.targetRatio))
            : isBlockedArch ? 0.1 : 0.2;
        const torchAnchors = Array.isArray(options.torchAnchors)
            ? options.torchAnchors : [];
        const hazards = Array.isArray(options.hazards) ? options.hazards : [];
        const reservedPlacements = Array.isArray(options.reservedPlacements)
            ? options.reservedPlacements : [];
        const reservedWallKeys = new Set(
            reservedPlacements.map(getWallRunKey).filter(key => key !== null)
        );
        const eligible = segments.filter(segment =>
            !reservedWallKeys.has(getWallRunKey(segment)) &&
            segment?.side === 'top' &&
            segment?.style !== 'gothic-arch' &&
            Number.isFinite(segment.startTile) &&
            Number.isFinite(segment.endTile) &&
            segment.endTile > segment.startTile &&
            (segment.endTile - segment.startTile) * tileSize >= tileSize * 2.2 &&
            Number.isFinite(segment.wallStart) &&
            Number.isFinite(segment.wallDepth) &&
            segment.wallDepth >= tileSize * 0.72
        );
        const targetCount = Math.round(eligible.length * requestedRatio);
        if (!eligible.length || !targetCount) {
            return {
                seed, targetRatio: requestedRatio,
                eligibleCount: eligible.length, targetCount, placements: []
            };
        }

        const torchPoints = torchAnchors.map(anchor => getWorldPoint(anchor, tileSize))
            .filter(Boolean);
        const hazardPoints = hazards.map(hazard => getWorldPoint(hazard, tileSize))
            .filter(Boolean);
        const ranked = eligible.map(segment => {
            const rank = hash32(
                Number(segment.line) | 0,
                (Number(segment.startTile) | 0) ^ (Number(segment.endTile) << 8),
                seed ^ variantSalt
            );
            return { segment, rank };
        }).sort((a, b) => a.rank - b.rank);

        const placements = [];
        for (const { segment } of ranked) {
            if (placements.length >= targetCount) break;
            const runRandom = createRandom(hash32(
                Number(segment.line) | 0,
                Number(segment.startTile) | 0,
                seed ^ (isBlockedArch ? 0x424c4f43 : 0x91e10da5)
            ));
            // Door arches are taller and narrower than the existing window-like
            // recesses. Keep both silhouettes on the same upper-wall plane.
            const halfWidth = tileSize * (isBlockedArch
                ? 0.36 + runRandom() * 0.02
                : 0.315 + runRandom() * 0.035);
            const halfHeight = Math.min(
                segment.wallDepth * (isBlockedArch ? 0.44 : 0.30),
                tileSize * (isBlockedArch
                    ? 0.53 + runRandom() * 0.045
                    : 0.405 + runRandom() * 0.035)
            );
            const frameWidth = tileSize * (isBlockedArch
                ? 0.09 + runRandom() * 0.018
                : 0.09 + runRandom() * 0.025);
            const xMargin = halfWidth + tileSize * (isBlockedArch ? 0.27 : 0.22);
            const minCenterX = segment.startTile * tileSize + xMargin;
            const maxCenterX = segment.endTile * tileSize - xMargin;
            if (maxCenterX <= minCenterX) continue;

            const wallFaceEnd = Number.isFinite(segment.wallFaceEnd)
                ? segment.wallFaceEnd
                : segment.wallStart + segment.wallDepth;
            const centerZ = isBlockedArch
                ? wallFaceEnd - halfHeight
                : segment.wallStart + segment.wallDepth *
                    (0.485 + runRandom() * 0.045);
            const wallCenterZ = segment.wallStart + segment.wallDepth * 0.5;
            const centerLocalY = wallCenterZ - centerZ;
            const topY = centerLocalY + halfHeight;
            const bottomY = centerLocalY - halfHeight;
            const springY = centerLocalY + halfHeight *
                (isBlockedArch ? 0.10 + runRandom() * 0.06 : 0.12 + runRandom() * 0.06);
            // Keep the architectural silhouette centered. Consume the former
            // variation draw so all later deterministic placement decisions stay put.
            runRandom();
            const apexOffsetX = 0;
            const innerHalfWidth = halfWidth - frameWidth;
            const innerTopY = topY - frameWidth * 0.72;
            const innerBottomY = isBlockedArch
                ? bottomY
                : bottomY + frameWidth * 0.72;
            const innerSpringY = springY - frameWidth * 0.24;
            const innerApexOffsetX = 0;
            const attempts = 14;
            let placement = null;

            for (let attempt = 0; attempt < attempts; attempt++) {
                const centerX = minCenterX + (maxCenterX - minCenterX) * runRandom();
                const blockedByTorch = torchPoints.some(point =>
                    overlapsReservedPoint(
                        centerX, centerZ, halfWidth, halfHeight, point,
                        tileSize * (isBlockedArch ? 0.30 : 0.22),
                        tileSize * 0.20
                    )
                );
                if (blockedByTorch) continue;

                const blockedByTrap = hazardPoints.some(point =>
                    overlapsReservedPoint(
                        centerX, centerZ, halfWidth, halfHeight, point,
                        tileSize * 0.28, tileSize * 0.25
                    )
                );
                if (blockedByTrap) continue;

                const openingReservations = [...placements, ...reservedPlacements];
                const overlapsAnotherOpening = openingReservations.some(previous =>
                    overlapsReservedPoint(
                        centerX, centerZ, halfWidth, halfHeight,
                        { x: previous.centerX, z: previous.centerZ },
                        previous.halfWidth + tileSize * (isBlockedArch ? 0.28 : 0.24),
                        previous.halfHeight + tileSize * (isBlockedArch ? 0.18 : 0.16)
                    )
                );
                if (overlapsAnotherOpening) continue;

                placement = {
                    id: (isBlockedArch ? 'blocked-arch-' : 'niche-') +
                        segment.line + '-' + segment.startTile + '-' + segment.endTile,
                    ...(isBlockedArch ? {
                        kind: 'blocked-arch',
                        baseWorldZ: wallFaceEnd
                    } : {}),
                    line: segment.line,
                    startTile: segment.startTile,
                    endTile: segment.endTile,
                    centerX,
                    centerZ,
                    centerOffsetX: centerX -
                        (segment.startTile + segment.endTile) * tileSize * 0.5,
                    centerLocalY,
                    halfWidth,
                    halfHeight,
                    outerHalfWidth: halfWidth,
                    innerHalfWidth,
                    topY,
                    springY,
                    bottomY,
                    innerTopY,
                    innerSpringY,
                    innerBottomY,
                    apexOffsetX,
                    innerApexOffsetX,
                    frameWidth,
                    recessDepth: tileSize * (isBlockedArch
                        ? 0.15 + runRandom() * 0.05
                        : 0.18 + runRandom() * 0.06),
                    wallStart: segment.wallStart,
                    wallDepth: segment.wallDepth
                };
                break;
            }

            if (placement) placements.push(placement);
        }

        return {
            seed,
            targetRatio: requestedRatio,
            eligibleCount: eligible.length,
            targetCount,
            placements
        };
    }

    function createBlockedArchPlan(options = {}) {
        return createPlan({ ...options, variant: 'blocked-arch' });
    }

    // Each selected wall gets one compact cluster of 2-5 narrow arches.
    // The whole group is placed together so fixture conflicts never scatter it.
    function createSlenderArchPlan(options = {}) {
        const segments = Array.isArray(options.upperWallSegments)
            ? options.upperWallSegments : [];
        const tileSize = Number(options.tileSize) > 0
            ? Number(options.tileSize) : root.BlackKnightWorldScale?.TILE_SIZE || 64;
        const seed = (Number(options.seed) || 0) >>> 0;
        const requestedRatio = Number.isFinite(options.targetRatio)
            ? Math.max(0, Math.min(1, options.targetRatio)) : 0.18;
        const upperPlinthInset = Math.max(0, Number(options.upperPlinthInset) || 0);
        const lowerPlinthInset = Math.max(0, Number(options.lowerPlinthInset) || 0);
        const torchPoints = (Array.isArray(options.torchAnchors) ? options.torchAnchors : [])
            .map(anchor => getWorldPoint(anchor, tileSize)).filter(Boolean);
        const hazardPoints = (Array.isArray(options.hazards) ? options.hazards : [])
            .map(hazard => getWorldPoint(hazard, tileSize)).filter(Boolean);
        const reservedPlacements = Array.isArray(options.reservedPlacements)
            ? options.reservedPlacements : [];
        const reservedWallKeys = new Set(
            reservedPlacements.map(getWallRunKey).filter(key => key !== null)
        );
        const eligible = segments.filter(segment =>
            !reservedWallKeys.has(getWallRunKey(segment)) &&
            segment?.side === 'top' &&
            segment?.style !== 'gothic-arch' &&
            Number.isFinite(segment.startTile) &&
            Number.isFinite(segment.endTile) &&
            segment.endTile > segment.startTile &&
            (segment.endTile - segment.startTile) * tileSize >= tileSize * 2.2 &&
            Number.isFinite(segment.wallStart) &&
            Number.isFinite(segment.wallDepth) &&
            segment.wallDepth > upperPlinthInset + lowerPlinthInset &&
            segment.wallDepth >= tileSize * 0.72
        );
        const targetCount = Math.round(eligible.length * requestedRatio);
        if (!eligible.length || !targetCount) {
            return {
                seed, targetRatio: requestedRatio,
                eligibleCount: eligible.length, targetCount,
                placedWallCount: 0, placedWalls: [], placements: []
            };
        }

        const ranked = eligible.map(segment => ({
            segment,
            rank: hash32(
                Number(segment.line) | 0,
                (Number(segment.startTile) | 0) ^ (Number(segment.endTile) << 8),
                seed ^ 0x534c454e
            )
        })).sort((a, b) => a.rank - b.rank);

        const placements = [];
        const placedWalls = [];
        const archPitch = tileSize * 0.39;
        const maxHalfWidth = tileSize * 0.188;
        const frameRim = 0.8;
        const outerMargin = tileSize * 0.12;

        for (const { segment } of ranked) {
            if (placedWalls.length >= targetCount) break;
            const spanTiles = segment.endTile - segment.startTile;
            const archCount = Math.min(5, Math.max(2, Math.floor(spanTiles / 1.2)));
            const wallFaceEnd = Number.isFinite(segment.wallFaceEnd)
                ? segment.wallFaceEnd
                : segment.wallStart + segment.wallDepth;
            const upperPlinthZ = segment.wallStart + upperPlinthInset;
            const lowerPlinthZ = wallFaceEnd - lowerPlinthInset;
            const usableWallHeight = lowerPlinthZ - upperPlinthZ;
            if (usableWallHeight <= 0) continue;
            const wallCenterZ = segment.wallStart + segment.wallDepth * 0.5;
            const wallStartX = segment.startTile * tileSize;
            const wallEndX = segment.endTile * tileSize;
            const groupHalfSpan = (archCount - 1) * archPitch * 0.5 +
                maxHalfWidth + frameRim + outerMargin;
            const minGroupCenterX = wallStartX + groupHalfSpan;
            const maxGroupCenterX = wallEndX - groupHalfSpan;
            if (maxGroupCenterX < minGroupCenterX) continue;

            const archSpecs = [];
            for (let index = 0; index < archCount; index++) {
                const random = createRandom(hash32(
                    Number(segment.line) | 0,
                    (Number(segment.startTile) | 0) * 17 + index,
                    seed ^ 0x41524348
                ));
                const halfWidth = tileSize * (0.18 + random() * 0.008);
                // Stop at the inner edges of the textured joint-stone plinth
                // courses so neither course is cut or covered.
                const halfHeight = usableWallHeight * 0.5;
                const frameWidth = tileSize * (0.032 + random() * 0.006);
                const innerHalfWidth = halfWidth - frameWidth;
                if (innerHalfWidth <= tileSize * 0.10) continue;
                archSpecs.push({
                    index, halfWidth, halfHeight, frameWidth, innerHalfWidth,
                    springRatio: 0.11 + random() * 0.035,
                    recessDepth: tileSize * (0.14 + random() * 0.04)
                });
            }
            if (archSpecs.length !== archCount) continue;

            const placementRandom = createRandom(hash32(
                Number(segment.line) | 0,
                Number(segment.startTile) | 0,
                seed ^ 0x47525043
            ));
            const openingsAlreadyPlaced = [...placements, ...reservedPlacements];
            const attempts = maxGroupCenterX - minGroupCenterX < 0.001 ? 1 : 32;
            let cluster = null;

            for (let attempt = 0; attempt < attempts; attempt++) {
                const groupCenterX = minGroupCenterX +
                    (maxGroupCenterX - minGroupCenterX) * placementRandom();
                const candidateGroup = archSpecs.map(spec => {
                    const centerX = groupCenterX +
                        (spec.index - (archCount - 1) * 0.5) * archPitch;
                    const centerZ = (upperPlinthZ + lowerPlinthZ) * 0.5;
                    const centerLocalY = wallCenterZ - centerZ;
                    const topY = centerLocalY + spec.halfHeight;
                    const bottomY = centerLocalY - spec.halfHeight;
                    const springY = centerLocalY + spec.halfHeight * spec.springRatio;
                    return {
                        id: 'slender-arch-' + segment.line + '-' +
                            segment.startTile + '-' + segment.endTile + '-' + spec.index,
                        kind: 'slender-arch',
                        clusterId: 'slender-arch-cluster-' + segment.line + '-' +
                            segment.startTile + '-' + segment.endTile,
                        clusterIndex: spec.index,
                        clusterCount: archCount,
                        clusterCenterX: groupCenterX,
                        clusterPitch: archPitch,
                        line: segment.line,
                        startTile: segment.startTile,
                        endTile: segment.endTile,
                        archIndex: spec.index,
                        archCount,
                        centerX,
                        centerZ,
                        centerOffsetX: centerX - (wallStartX + wallEndX) * 0.5,
                        centerLocalY,
                        halfWidth: spec.halfWidth,
                        halfHeight: spec.halfHeight,
                        outerHalfWidth: spec.halfWidth,
                        innerHalfWidth: spec.innerHalfWidth,
                        topY,
                        springY,
                        bottomY,
                        innerTopY: topY - spec.frameWidth * 0.72,
                        innerSpringY: springY - spec.frameWidth * 0.24,
                        innerBottomY: bottomY,
                        apexOffsetX: 0,
                        innerApexOffsetX: 0,
                        frameWidth: spec.frameWidth,
                        baseWorldZ: lowerPlinthZ,
                        topWorldZ: upperPlinthZ,
                        bottomWorldZ: lowerPlinthZ,
                        upperPlinthZ,
                        lowerPlinthZ,
                        recessDepth: spec.recessDepth,
                        wallStart: segment.wallStart,
                        wallDepth: segment.wallDepth
                    };
                });

                const conflictsWithFixture = candidateGroup.some(arch =>
                    torchPoints.some(point =>
                        overlapsReservedPoint(
                            arch.centerX, arch.centerZ,
                            arch.halfWidth, arch.halfHeight, point,
                            tileSize * 0.18, tileSize * 0.18
                        )
                    ) ||
                    hazardPoints.some(point =>
                        overlapsReservedPoint(
                            arch.centerX, arch.centerZ,
                            arch.halfWidth, arch.halfHeight, point,
                            tileSize * 0.20, tileSize * 0.22
                        )
                    )
                );
                if (conflictsWithFixture) continue;

                const conflictsWithExistingOpening = candidateGroup.some(arch =>
                    openingsAlreadyPlaced.some(previous => {
                        const previousHalfWidth = Number(
                            previous.halfWidth ?? previous.outerHalfWidth
                        ) || 0;
                        const previousHalfHeight = Number(previous.halfHeight) || 0;
                        return overlapsReservedPoint(
                            arch.centerX, arch.centerZ,
                            arch.halfWidth, arch.halfHeight,
                            { x: previous.centerX, z: previous.centerZ },
                            previousHalfWidth + tileSize * 0.12,
                            previousHalfHeight + tileSize * 0.12
                        );
                    })
                );
                if (conflictsWithExistingOpening) continue;

                cluster = candidateGroup;
                break;
            }

            if (!cluster) continue;
            placements.push(...cluster);
            placedWalls.push({
                line: segment.line,
                startTile: segment.startTile,
                endTile: segment.endTile,
                requestedArches: archCount,
                placedArches: cluster.length,
                clusterCenterX: cluster[0].clusterCenterX,
                clusterPitch: archPitch
            });
        }

        return {
            seed,
            targetRatio: requestedRatio,
            eligibleCount: eligible.length,
            targetCount,
            placedWallCount: placedWalls.length,
            placedWalls,
            placements
        };
    }

    function cubicPoint(curve, t) {
        const inverse = 1 - t;
        const a = inverse * inverse * inverse;
        const b = 3 * inverse * inverse * t;
        const c = 3 * inverse * t * t;
        const d = t * t * t;
        return {
            x: curve[0].x * a + curve[1].x * b + curve[2].x * c + curve[3].x * d,
            y: curve[0].y * a + curve[1].y * b + curve[2].y * c + curve[3].y * d
        };
    }

    function createArchCurve(centerX, halfWidth, topY, springY, side) {
        const left = centerX - halfWidth;
        const right = centerX + halfWidth;
        const peak = centerX;
        const rise = Math.max(1, topY - springY);
        const crownControlY = topY - rise * 0.03;
        const shoulderControlY = springY + rise * 0.48;
        return side === 'left'
            ? [
                { x: peak, y: topY },
                { x: peak - halfWidth * 0.42, y: crownControlY },
                { x: left + halfWidth * 0.05, y: shoulderControlY },
                { x: left, y: springY }
            ]
            : [
                { x: peak, y: topY },
                { x: peak + halfWidth * 0.42, y: crownControlY },
                { x: right - halfWidth * 0.05, y: shoulderControlY },
                { x: right, y: springY }
            ];
    }

    function measureCubicCurve(curve) {
        let length = 0;
        let previous = cubicPoint(curve, 0);
        for (let index = 1; index <= 32; index++) {
            const point = cubicPoint(curve, index / 32);
            length += Math.hypot(point.x - previous.x, point.y - previous.y);
            previous = point;
        }
        return length;
    }

    // Returns individual fitted stones: radial voussoirs over the crown,
    // bonded jamb blocks and a short horizontal sill. Joints are narrow voids,
    // not mortar strips; the renderer places a dark backing behind them.
    function createMasonryBlockLayout(niche, options = {}) {
        if (!niche || !Number.isFinite(niche.outerHalfWidth) ||
            !Number.isFinite(niche.innerHalfWidth) ||
            niche.outerHalfWidth <= niche.innerHalfWidth) return [];

        const gap = Math.max(0.3, Math.min(0.8,
            Number(options.jointGap) || 0.56));
        const rimOverlap = Number.isFinite(options.rimOverlap)
            ? Math.max(0, options.rimOverlap) : 1.6;
        const archSegments = Math.max(3, Math.min(8,
            Math.floor(Number(options.archSegments) || 4)));
        const jambCourses = Math.max(1, Math.min(4,
            Math.floor(Number(options.jambCourses) || 2)));
        const requestedSillBlocks = Number(options.sillBlocks);
        const sillBlocks = Number.isFinite(requestedSillBlocks)
            ? Math.max(0, Math.min(5, Math.floor(requestedSillBlocks)))
            : 3;
        const baseFlush = options.baseFlush === true;

        const outerHalfWidth = niche.outerHalfWidth + rimOverlap;
        const outerTopY = niche.topY + rimOverlap;
        const outerSpringY = niche.springY + rimOverlap * 0.45;
        const outerBottomY = baseFlush
            ? niche.bottomY
            : niche.bottomY - rimOverlap;
        const centerX = Number(niche.centerOffsetX) || 0;
        const blocks = [];
        const seed = hash32(Number(niche.line) | 0,
            (Number(niche.startTile) | 0) ^ (Number(niche.endTile) << 8),
            0x6d61736f);

        const pushBlock = (kind, index, points) => {
            if (!Array.isArray(points) || points.length < 3 ||
                points.some(point => !Number.isFinite(point.x) || !Number.isFinite(point.y))) {
                return;
            }
            const area = points.reduce((sum, point, pointIndex) => {
                const next = points[(pointIndex + 1) % points.length];
                return sum + point.x * next.y - next.x * point.y;
            }, 0) * 0.5;
            if (Math.abs(area) < 0.12) return;
            const kindCode = kind === 'arch' ? 1 : kind === 'jamb' ? 2 : 3;
            const shadeSeed = hash32(index + kindCode * 97, seed, 0x73746f6e);
            blocks.push(Object.freeze({
                id: kind + '-' + index,
                kind,
                shade: 0.94 + (shadeSeed / 4294967295) * 0.13,
                points: Object.freeze(points.map(point => Object.freeze({
                    x: point.x, y: point.y
                })))
            }));
        };

        for (const side of ['left', 'right']) {
            const outerCurve = createArchCurve(
                centerX, outerHalfWidth, outerTopY, outerSpringY,
                side
            );
            const innerCurve = createArchCurve(
                centerX, niche.innerHalfWidth, niche.innerTopY,
                niche.innerSpringY, side
            );
            const averageLength = (measureCubicCurve(outerCurve) +
                measureCubicCurve(innerCurve)) * 0.5;
            const gapT = Math.min(0.08, gap * 0.5 / Math.max(1, averageLength));

            for (let segment = 0; segment < archSegments; segment++) {
                const t0 = segment / archSegments + gapT;
                const t1 = (segment + 1) / archSegments - gapT;
                if (t1 <= t0) continue;
                const points = [];
                const samples = 5;
                for (let sample = 0; sample <= samples; sample++) {
                    points.push(cubicPoint(
                        outerCurve, t0 + (t1 - t0) * sample / samples
                    ));
                }
                for (let sample = samples; sample >= 0; sample--) {
                    points.push(cubicPoint(
                        innerCurve, t0 + (t1 - t0) * sample / samples
                    ));
                }
                pushBlock('arch', (side === 'left' ? 0 : archSegments) + segment, points);
            }
        }

        for (const side of ['left', 'right']) {
            const outerX = centerX + (side === 'left' ? -outerHalfWidth : outerHalfWidth);
            const innerX = centerX + (side === 'left'
                ? -niche.innerHalfWidth : niche.innerHalfWidth);
            const outerHeight = outerSpringY - outerBottomY;
            const innerHeight = niche.innerSpringY - niche.innerBottomY;
            for (let course = 0; course < jambCourses; course++) {
                const gapOuter = gap * 0.5 / Math.max(1, outerHeight);
                const gapInner = gap * 0.5 / Math.max(1, innerHeight);
                const t0 = baseFlush && course === 0
                    ? 0
                    : course / jambCourses + gapOuter;
                const t1 = baseFlush && course === jambCourses - 1
                    ? 1
                    : (course + 1) / jambCourses - gapOuter;
                const innerT0 = baseFlush && course === 0
                    ? 0
                    : t0 + gapInner - gapOuter;
                const innerT1 = baseFlush && course === jambCourses - 1
                    ? 1
                    : t1 - gapInner + gapOuter;
                if (t1 <= t0) continue;
                const outerAt = t => outerBottomY + outerHeight * t;
                const innerAt = t => niche.innerBottomY + innerHeight * t;
                const points = side === 'left'
                    ? [
                        { x: outerX, y: outerAt(t0) },
                        { x: innerX, y: innerAt(innerT0) },
                        { x: innerX, y: innerAt(innerT1) },
                        { x: outerX, y: outerAt(t1) }
                    ]
                    : [
                        { x: innerX, y: innerAt(innerT0) },
                        { x: outerX, y: outerAt(t0) },
                        { x: outerX, y: outerAt(t1) },
                        { x: innerX, y: innerAt(innerT1) }
                    ];
                pushBlock('jamb', (side === 'left' ? 0 : jambCourses) + course, points);
            }
        }

        if (sillBlocks > 0) {
            const outerLeft = centerX - outerHalfWidth;
            const outerRight = centerX + outerHalfWidth;
            const sillWidth = outerRight - outerLeft;
            const innerLeft = centerX - niche.innerHalfWidth;
            const innerWidth = niche.innerHalfWidth * 2;
            const sillGapT = gap * 0.5 / Math.max(1, Math.min(sillWidth, innerWidth));
            for (let index = 0; index < sillBlocks; index++) {
                const t0 = index / sillBlocks + sillGapT;
                const t1 = (index + 1) / sillBlocks - sillGapT;
                const outerX0 = outerLeft + sillWidth * t0;
                const outerX1 = outerLeft + sillWidth * t1;
                const innerX0 = innerLeft + innerWidth * t0;
                const innerX1 = innerLeft + innerWidth * t1;
                pushBlock('sill', index, [
                    { x: outerX0, y: outerBottomY },
                    { x: outerX1, y: outerBottomY },
                    { x: innerX1, y: niche.innerBottomY },
                    { x: innerX0, y: niche.innerBottomY }
                ]);
            }
        }

        return Object.freeze({
            gap,
            blocks: Object.freeze(blocks)
        });
    }

    const api = Object.freeze({
        createPlan,
        createBlockedArchPlan,
        createSlenderArchPlan,
        createReliefLayout,
        createOpeningNormalMapData,
        createNicheStoneMaterialMapData,
        createMasonryBlockLayout
    });
    root.DungeonNiches = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

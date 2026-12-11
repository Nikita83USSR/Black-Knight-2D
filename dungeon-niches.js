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

    // ExtrudeGeometry is rotated -90° around X, so its local +Z depth
    // becomes world +Y. Keep the stone rim above the wall plane and the
    // recessed backing above the floor instead of burying both below y=0.
    function createReliefLayout(niche, wallLift = 0) {
        const recessDepth = Number(niche?.recessDepth);
        const surfaceY = Number(wallLift);
        if (!Number.isFinite(recessDepth) || recessDepth <= 0) return null;
        const frameBaseY = (Number.isFinite(surfaceY) ? surfaceY : 0) + 0.015;
        const backingInset = Math.min(0.12, recessDepth * 0.35);
        return Object.freeze({
            frameBaseY,
            backingY: frameBaseY + backingInset,
            frameTopY: frameBaseY + recessDepth
        });
    }

    function createPlan(options = {}) {
        const segments = Array.isArray(options.upperWallSegments)
            ? options.upperWallSegments : [];
        const tileSize = Number(options.tileSize) > 0
            ? Number(options.tileSize) : root.BlackKnightWorldScale?.TILE_SIZE || 64;
        const seed = (Number(options.seed) || 0) >>> 0;
        const requestedRatio = Number.isFinite(options.targetRatio)
            ? Math.max(0, Math.min(1, options.targetRatio))
            : 0.2;
        const torchAnchors = Array.isArray(options.torchAnchors)
            ? options.torchAnchors : [];
        const hazards = Array.isArray(options.hazards) ? options.hazards : [];
        const eligible = segments.filter(segment =>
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
                seed ^ 0x4e494348
            );
            return { segment, rank };
        }).sort((a, b) => a.rank - b.rank);

        const placements = [];
        for (const { segment } of ranked) {
            if (placements.length >= targetCount) break;
            const runRandom = createRandom(hash32(
                Number(segment.line) | 0,
                Number(segment.startTile) | 0,
                seed ^ 0x91e10da5
            ));
            const halfWidth = tileSize * (0.315 + runRandom() * 0.035);
            const halfHeight = Math.min(
                segment.wallDepth * 0.30,
                tileSize * (0.405 + runRandom() * 0.035)
            );
            const frameWidth = tileSize * (0.09 + runRandom() * 0.025);
            const xMargin = halfWidth + tileSize * 0.22;
            const minCenterX = segment.startTile * tileSize + xMargin;
            const maxCenterX = segment.endTile * tileSize - xMargin;
            if (maxCenterX <= minCenterX) continue;

            const centerZ = segment.wallStart + segment.wallDepth *
                (0.485 + runRandom() * 0.045);
            const wallCenterZ = segment.wallStart + segment.wallDepth * 0.5;
            const centerLocalY = wallCenterZ - centerZ;
            const topY = centerLocalY + halfHeight;
            const bottomY = centerLocalY - halfHeight;
            const springY = centerLocalY + halfHeight * (0.12 + runRandom() * 0.06);
            const apexOffsetX = (runRandom() - 0.5) * frameWidth * 0.8;
            const innerHalfWidth = halfWidth - frameWidth;
            const innerTopY = topY - frameWidth * 0.72;
            const innerBottomY = bottomY + frameWidth * 0.72;
            const innerSpringY = springY - frameWidth * 0.24;
            const innerApexOffsetX = apexOffsetX * 0.82;
            const attempts = 14;
            let placement = null;

            for (let attempt = 0; attempt < attempts; attempt++) {
                const centerX = minCenterX + (maxCenterX - minCenterX) * runRandom();
                const blockedByTorch = torchPoints.some(point =>
                    overlapsReservedPoint(
                        centerX, centerZ, halfWidth, halfHeight, point,
                        tileSize * 0.22, tileSize * 0.20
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

                const overlapsAnotherNiche = placements.some(previous =>
                    overlapsReservedPoint(
                        centerX, centerZ, halfWidth, halfHeight,
                        { x: previous.centerX, z: previous.centerZ },
                        previous.halfWidth + tileSize * 0.24,
                        previous.halfHeight + tileSize * 0.16
                    )
                );
                if (overlapsAnotherNiche) continue;

                placement = {
                    id: 'niche-' + segment.line + '-' +
                        segment.startTile + '-' + segment.endTile,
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
                    recessDepth: tileSize * (0.18 + runRandom() * 0.06),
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

    const api = Object.freeze({ createPlan, createReliefLayout });
    root.DungeonNiches = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

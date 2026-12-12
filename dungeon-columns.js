(function attachDungeonColumns(root) {
    'use strict';

    const DEFAULT_TARGET_RATIO = 0.27;
    const DEFAULT_CHIPPED_RATIO = 0.38;

    function hash32(a, b, seed) {
        let value = (seed ^ Math.imul((a | 0) + 0x9e3779b9, 0x85ebca6b)) >>> 0;
        value = Math.imul(value ^ (b | 0), 0xc2b2ae35) >>> 0;
        value ^= value >>> 16;
        value = Math.imul(value, 0x7feb352d) >>> 0;
        value ^= value >>> 15;
        value = Math.imul(value, 0x846ca68b) >>> 0;
        value ^= value >>> 16;
        return value >>> 0;
    }

    function createRandom(seed) {
        let value = seed >>> 0;
        return function random() {
            value = (value + 0x6d2b79f5) >>> 0;
            let result = value;
            result = Math.imul(result ^ (result >>> 15), result | 1);
            result ^= result + Math.imul(result ^ (result >>> 7), result | 61);
            return ((result ^ (result >>> 14)) >>> 0) / 4294967296;
        };
    }

    function getWorldPoint(item, tileSize) {
        if (!item || typeof item !== 'object') return null;
        if (Number.isFinite(item.centerX) && Number.isFinite(item.centerZ)) {
            return { x: item.centerX, z: item.centerZ };
        }
        const source = item.origin && Number.isFinite(item.origin.x) &&
            Number.isFinite(item.origin.z) ? item.origin
            : item.center && Number.isFinite(item.center.x) &&
                Number.isFinite(item.center.z) ? item.center
                : null;
        if (source) return { x: source.x, z: source.z };
        if (Number.isFinite(item.x) && Number.isFinite(item.z)) {
            return { x: item.x, z: item.z };
        }
        if (Number.isInteger(item.tileX) && Number.isInteger(item.tileY)) {
            return {
                x: (item.tileX + 0.5) * tileSize,
                z: (item.tileY + 0.5) * tileSize
            };
        }
        return null;
    }

    function getObstacle(item, tileSize, defaultHalfWidth, defaultHalfDepth) {
        const point = getWorldPoint(item, tileSize);
        if (!point) return null;
        const halfWidth = Number.isFinite(item.outerHalfWidth)
            ? item.outerHalfWidth
            : Number.isFinite(item.halfWidth)
                ? item.halfWidth
                : Number.isFinite(item.width)
                    ? Math.max(0, item.width * 0.5)
                    : defaultHalfWidth;
        const halfDepth = Number.isFinite(item.halfDepth)
            ? item.halfDepth
            : Number.isFinite(item.halfHeight)
                ? item.halfHeight
                : Number.isFinite(item.height)
                    ? Math.max(0, item.height * 0.5)
                    : defaultHalfDepth;
        return {
            x: point.x,
            z: point.z,
            halfWidth: Math.max(0, halfWidth),
            halfDepth: Math.max(0, halfDepth)
        };
    }

    function getWallRunKey(segment) {
        if (!segment || !Number.isFinite(segment.line) ||
            !Number.isFinite(segment.startTile) ||
            !Number.isFinite(segment.endTile)) return null;
        return segment.line + ':' + segment.startTile + ':' + segment.endTile;
    }

    function createPlan(options = {}) {
        const segments = Array.isArray(options.upperWallSegments)
            ? options.upperWallSegments : [];
        const tileSize = Number(options.tileSize) > 0
            ? Number(options.tileSize)
            : root.BlackKnightWorldScale?.TILE_SIZE || 64;
        const seed = (Number(options.seed) || 0) >>> 0;
        const requestedRatio = Number.isFinite(options.targetRatio)
            ? Math.max(0, Math.min(1, options.targetRatio))
            : DEFAULT_TARGET_RATIO;
        const chippedRatio = Number.isFinite(options.chippedRatio)
            ? Math.max(0, Math.min(1, options.chippedRatio))
            : DEFAULT_CHIPPED_RATIO;
        const upperPlinthInset = Math.max(
            0,
            Number.isFinite(options.upperPlinthInset)
                ? options.upperPlinthInset
                : tileSize / 12 + tileSize / 8
        );
        const lowerPlinthInset = Math.max(
            0,
            Number.isFinite(options.lowerPlinthInset)
                ? options.lowerPlinthInset
                : tileSize / 8
        );
        if (tileSize <= 0) {
            return {
                seed, eligibleCount: 0, targetWallCount: 0,
                placedWallCount: 0, targetCount: 0, placements: []
            };
        }

        const reservedPlacements = Array.isArray(options.reservedPlacements)
            ? options.reservedPlacements : [];
        const eligible = segments.filter(segment => {
            if (segment?.side !== 'top' || segment?.style === 'gothic-arch' ||
                !Number.isFinite(segment.startTile) ||
                !Number.isFinite(segment.endTile) ||
                segment.endTile <= segment.startTile ||
                (segment.endTile - segment.startTile) * tileSize < tileSize * 2.6 ||
                !Number.isFinite(segment.wallStart) ||
                !Number.isFinite(segment.wallDepth) ||
                segment.wallDepth <= upperPlinthInset + lowerPlinthInset + tileSize * 0.24) {
                return false;
            }
            const wallFaceEnd = Number.isFinite(segment.wallFaceEnd)
                ? segment.wallFaceEnd
                : segment.wallStart + segment.wallDepth;
            return wallFaceEnd - segment.wallStart >
                upperPlinthInset + lowerPlinthInset + tileSize * 0.24;
        });

        const targetWallCount = Math.min(
            eligible.length,
            Math.round(eligible.length * requestedRatio)
        );
        const torchObstacles = (Array.isArray(options.torchAnchors) ? options.torchAnchors : [])
            .map(item => getObstacle(item, tileSize, tileSize * 0.18, tileSize * 0.18))
            .filter(Boolean);
        const hazardObstacles = (Array.isArray(options.hazards) ? options.hazards : [])
            .map(item => getObstacle(item, tileSize, tileSize * 0.24, tileSize * 0.24))
            .filter(Boolean);
        const reservedObstacles = reservedPlacements
            .map(item => getObstacle(item, tileSize, tileSize * 0.18, tileSize * 0.18))
            .filter(Boolean);
        const obstacles = [
            ...torchObstacles,
            ...hazardObstacles,
            ...reservedObstacles
        ];
        const ranked = eligible.map(segment => ({
            segment,
            rank: hash32(
                Number(segment.line) | 0,
                (Number(segment.startTile) | 0) ^ (Number(segment.endTile) << 8),
                seed ^ 0x434f4c55
            )
        })).sort((a, b) => a.rank - b.rank);

        const placements = [];
        const placedWallKeys = new Set();
        let targetCount = 0;
        for (const { segment } of ranked) {
            if (placedWallKeys.size >= targetWallCount) break;
            const wallKey = getWallRunKey(segment);
            const runRandom = createRandom(hash32(
                Number(segment.line) | 0,
                Number(segment.startTile) | 0,
                seed ^ 0x50494c41
            ));
            const spanTiles = segment.endTile - segment.startTile;
            // A longer clear wall bay can carry more columns, but every group
            // remains irregular and bounded to one through five columns.
            const maxColumnCount = Math.min(5, Math.max(1, Math.floor(spanTiles / 2.25)));
            const minColumnCount = Math.max(1, Math.ceil(maxColumnCount * 0.55));
            const columnCount = minColumnCount + Math.floor(
                runRandom() * (maxColumnCount - minColumnCount + 1)
            );
            const fractions = Array.from(
                { length: columnCount },
                (_, index) => (index + 1) / (columnCount + 1)
            );
            const wallFaceEnd = Number.isFinite(segment.wallFaceEnd)
                ? segment.wallFaceEnd
                : segment.wallStart + segment.wallDepth;
            const upperPlinthZ = segment.wallStart + upperPlinthInset;
            const lowerPlinthZ = wallFaceEnd - lowerPlinthInset;
            const usableDepth = lowerPlinthZ - upperPlinthZ;
            if (usableDepth <= tileSize * 0.24) continue;
            const centerZ = (upperPlinthZ + lowerPlinthZ) * 0.5;
            // The column spans the complete wall panel between the two plinths.
            // No fixed maximum depth: the shaft must reach both architectural ends.
            const halfDepth = usableDepth * 0.5;
            const startX = segment.startTile * tileSize;
            const endX = segment.endTile * tileSize;
            const minX = startX + tileSize * 0.32;
            const maxX = endX - tileSize * 0.32;
            let placedOnWall = 0;

            fractions.forEach((fraction, index) => {
                const placementSeed = hash32(
                    Number(segment.line) | 0,
                    (Number(segment.startTile) | 0) * 31 + index,
                    seed ^ 0x43415049
                );
                const random = createRandom(placementSeed);
                const jitter = (random() - 0.5) * tileSize * 0.045;
                const centerX = Math.max(minX, Math.min(
                    maxX,
                    startX + (endX - startX) * fraction + jitter
                ));
                const outerHalfWidth = tileSize * (0.145 + random() * 0.02);
                const shaftHalfWidth = outerHalfWidth * (0.70 + random() * 0.06);
                const columnHalfDepth = halfDepth;
                const clearanceX = tileSize * 0.08;
                const clearanceZ = tileSize * 0.07;
                const blocked = obstacles.some(obstacle =>
                    Math.abs(centerX - obstacle.x) <=
                        outerHalfWidth + obstacle.halfWidth + clearanceX &&
                    Math.abs(centerZ - obstacle.z) <=
                        columnHalfDepth + obstacle.halfDepth + clearanceZ
                );
                if (blocked) return;

                const condition = random() < chippedRatio ? 'chipped' : 'intact';
                const placement = Object.freeze({
                    id: 'wall-column-' + segment.line + '-' +
                        segment.startTile + '-' + segment.endTile + '-' + index,
                    kind: 'wall-engaged-column',
                    condition,
                    line: segment.line,
                    startTile: segment.startTile,
                    endTile: segment.endTile,
                    wallKey,
                    centerX,
                    centerZ,
                    outerHalfWidth,
                    shaftHalfWidth,
                    halfDepth: columnHalfDepth,
                    length: usableDepth,
                    wallStart: segment.wallStart,
                    wallFaceEnd,
                    wallLeftX: startX,
                    wallRightX: endX,
                    upperPlinthZ,
                    lowerPlinthZ,
                    // The relief must survive the camera's 2x world scale:
                    // sub-unit extrusion disappears to less than one screen pixel.
                    reliefHeight: tileSize * (0.115 + random() * 0.025),
                    seed: placementSeed
                });
                placements.push(placement);
                obstacles.push({
                    x: centerX,
                    z: centerZ,
                    halfWidth: outerHalfWidth,
                    halfDepth: columnHalfDepth
                });
                placedOnWall++;
            });

            if (placedOnWall > 0) {
                placedWallKeys.add(wallKey);
                targetCount += placedOnWall;
            }
        }

        return {
            seed,
            targetRatio: requestedRatio,
            eligibleCount: eligible.length,
            targetWallCount,
            placedWallCount: placedWallKeys.size,
            targetCount,
            placements
        };
    }

    const api = Object.freeze({ createPlan });
    root.DungeonColumns = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

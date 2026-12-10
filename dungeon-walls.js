(function attachDungeonWalls(root) {
    // Find exposed floor edges and merge adjacent cells into straight runs.
    // Rendering decides how those boundaries look; this module has no wall
    // height, thickness, overlap or collision rules.
    function getRuns(grid, tileSize = root.BlackKnightWorldScale?.TILE_SIZE ?? 64) {
        if (!Array.isArray(grid) || !grid.length || tileSize <= 0) return [];
        const width = Array.isArray(grid[0]) ? grid[0].length : 0;
        if (!width) return [];

        const isFloor = (x, y) => !!(grid[y] && grid[y][x] === 1);
        const groups = new Map();

        function add(side, line, tile) {
            const key = side + ':' + line;
            if (!groups.has(key)) groups.set(key, { side, line, tiles: [] });
            groups.get(key).tiles.push(tile);
        }

        for (let y = 0; y < grid.length; y++) {
            for (let x = 0; x < width; x++) {
                if (!isFloor(x, y)) continue;
                if (!isFloor(x, y - 1)) add('top', y, x);
                if (!isFloor(x + 1, y)) add('right', x + 1, y);
                if (!isFloor(x, y + 1)) add('bottom', y + 1, x);
                if (!isFloor(x - 1, y)) add('left', x, y);
            }
        }

        const runs = [];
        for (const group of groups.values()) {
            const tiles = group.tiles.sort((a, b) => a - b);
            let index = 0;
            while (index < tiles.length) {
                const startTile = tiles[index];
                let endTile = startTile + 1;
                index++;
                while (index < tiles.length && tiles[index] === endTile) {
                    endTile++;
                    index++;
                }

                const horizontal = group.side === 'top' || group.side === 'bottom';
                runs.push({
                    side: group.side,
                    orientation: horizontal ? 'horizontal' : 'vertical',
                    startTile,
                    endTile,
                    line: group.line,
                    boundary: group.line * tileSize,
                    length: (endTile - startTile) * tileSize
                });
            }
        }

        const sideOrder = { top: 0, right: 1, bottom: 2, left: 3 };
        runs.sort((a, b) => sideOrder[a.side] - sideOrder[b.side] ||
            a.line - b.line || a.startTile - b.startTile);
        return runs;
    }

    // Use the exact rendered upper-wall footprint for both collision and hazard placement.
    function getUpperWallSegments(
        grid,
        tileSize = root.BlackKnightWorldScale?.TILE_SIZE ?? 64,
        options = {}
    ) {
        const maxDepth = Number(options.maxDepth);
        const dividerDepth = Math.max(0, Number(options.dividerDepth) || 0);
        const halfBrickDepth = Math.max(0, Number(options.halfBrickDepth) || 0);
        if (!Array.isArray(grid) || !grid.length || tileSize <= 0 ||
            !Number.isFinite(maxDepth) || maxDepth <= 0) return [];

        const rooms = Array.isArray(options.rooms) ? options.rooms : [];
        const topmostRoomY = rooms.reduce((minimum, room) => {
            const roomY = Number(room?.y);
            return Number.isFinite(roomY) ? Math.min(minimum, roomY) : minimum;
        }, Infinity);
        const gothicHeightMultiplier = Math.max(
            1,
            Number(options.gothicHeightMultiplier) || 1
        );

        return getRuns(grid, tileSize)
            .filter(run => run.side === 'top')
            .map(run => {
                let continuousRows = grid.length - run.line;
                for (let tileX = run.startTile; tileX < run.endTile; tileX++) {
                    let rows = 0;
                    for (let tileY = run.line; tileY < grid.length &&
                        grid[tileY]?.[tileX] === 1; tileY++) {
                        rows++;
                    }
                    continuousRows = Math.min(continuousRows, rows);
                }

                // Only the north-facing edge of the map's topmost rooms gets
                // the monumental Gothic treatment. Tied rooms all qualify.
                const isGothicArch = Number.isFinite(topmostRoomY) &&
                    rooms.some(room => Number(room?.y) === topmostRoomY &&
                        run.line === Number(room?.y) &&
                        run.startTile < Number(room?.x) + Number(room?.w) &&
                        run.endTile > Number(room?.x));
                const wallDepthMultiplier = isGothicArch ? gothicHeightMultiplier : 1;
                const wallDepth = Math.min(
                    maxDepth * wallDepthMultiplier,
                    continuousRows * tileSize
                );
                if (wallDepth <= 0) return null;
                const joinedWallLength = run.length + dividerDepth;
                const centerX = (run.startTile + run.endTile) * tileSize / 2;
                const wallStart = isGothicArch
                    ? run.boundary - wallDepth
                    : run.boundary;
                const wallFaceEnd = isGothicArch
                    ? run.boundary
                    : run.boundary + wallDepth;
                const footContactLine = wallFaceEnd + halfBrickDepth;
                return {
                    side: 'top',
                    line: run.line,
                    startTile: run.startTile,
                    endTile: run.endTile,
                    startX: centerX - joinedWallLength / 2,
                    endX: centerX + joinedWallLength / 2,
                    wallStart,
                    wallDepth,
                    wallDepthMultiplier,
                    style: isGothicArch ? 'gothic-arch' : 'standard',
                    wallFaceEnd,
                    halfBrickDepth,
                    footContactLine,
                    pitClearanceStartZ: wallStart - dividerDepth / 2,
                    pitClearanceEndZ: footContactLine
                };
            })
            .filter(Boolean);
    }

    function getGothicCameraFraming(
        segments, player, halfViewDepth, tileSize, options = {}
    ) {
        const safeHalfViewDepth = Number.isFinite(halfViewDepth)
            ? Math.max(0, halfViewDepth)
            : 0;
        const safeTileSize = Number.isFinite(tileSize)
            ? Math.max(1, tileSize)
            : 64;
        const padding = Number.isFinite(options.padding)
            ? Math.max(0, options.padding)
            : safeTileSize * 0.25;
        const approachRange = Number.isFinite(options.approachRange)
            ? Math.max(1, options.approachRange)
            : safeTileSize * 2;
        const fallback = {
            minTargetZ: safeHalfViewDepth,
            lookAhead: 0,
            northmostWallStart: null
        };
        if (!Array.isArray(segments) || !player ||
            ![player.x, player.y, player.width, player.height].every(Number.isFinite)) {
            return fallback;
        }

        const centerX = player.x + player.width / 2;
        const feetY = player.y + player.height;
        let northmostWallStart = Infinity;
        let lookAhead = 0;

        for (const segment of segments) {
            if (segment?.style !== 'gothic-arch' ||
                ![segment.wallStart, segment.wallFaceEnd, segment.startX,
                    segment.endX, segment.footContactLine].every(Number.isFinite)) continue;

            northmostWallStart = Math.min(northmostWallStart, segment.wallStart);
            if (centerX < segment.startX || centerX >= segment.endX) continue;

            const wallDepth = segment.wallFaceEnd - segment.wallStart;
            if (wallDepth <= 0) continue;
            const halfBrickDepth = Number.isFinite(segment.halfBrickDepth)
                ? Math.max(0, segment.halfBrickDepth)
                : 0;
            const requiredLookAhead = Math.max(
                0,
                wallDepth - safeHalfViewDepth + halfBrickDepth -
                    player.height / 2 + padding
            );
            const distanceToWall = Math.max(0, feetY - segment.footContactLine);
            if (distanceToWall > approachRange) continue;

            const proximity = Math.max(0, Math.min(1,
                1 - distanceToWall / approachRange
            ));
            const easedProximity = proximity * proximity * (3 - 2 * proximity);
            lookAhead = Math.max(
                lookAhead,
                requiredLookAhead * easedProximity
            );
        }

        if (!Number.isFinite(northmostWallStart)) return fallback;
        return {
            minTargetZ: Math.min(
                safeHalfViewDepth,
                safeHalfViewDepth + northmostWallStart - padding
            ),
            lookAhead,
            northmostWallStart
        };
    }

    const api = { getRuns, getUpperWallSegments, getGothicCameraFraming };
    root.DungeonWalls = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

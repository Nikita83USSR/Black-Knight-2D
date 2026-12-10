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

                // Find a sufficiently wide, genuinely exposed part of a room's
                // north wall. A neighbouring corridor splits runs naturally.
                const gothicRoomCandidate = rooms.find(room => {
                    const roomY = Number(room?.y);
                    const roomX = Number(room?.x);
                    const roomWidth = Number(room?.w);
                    if (!Number.isFinite(roomY) || !Number.isFinite(roomX) ||
                        !Number.isFinite(roomWidth) || roomWidth <= 0 ||
                        roomY !== run.line) {
                        return false;
                    }
                    const exposedStart = Math.max(run.startTile, roomX);
                    const exposedEnd = Math.min(run.endTile, roomX + roomWidth);
                    const exposedTiles = Math.max(0, exposedEnd - exposedStart);
                    const minimumExposedTiles = Math.max(3, Math.ceil(roomWidth * 0.35));
                    return exposedTiles >= minimumExposedTiles;
                });
                const candidateRoomY = Number(gothicRoomCandidate?.y);
                const candidateRoomStart = gothicRoomCandidate
                    ? Math.max(run.startTile, Number(gothicRoomCandidate.x))
                    : 0;
                const candidateRoomEnd = gothicRoomCandidate
                    ? Math.min(run.endTile, Number(gothicRoomCandidate.x) +
                        Number(gothicRoomCandidate.w))
                    : 0;
                const hasRoomAbove = Boolean(gothicRoomCandidate) && rooms.some(room => {
                    if (room === gothicRoomCandidate) return false;
                    const roomY = Number(room?.y);
                    const roomX = Number(room?.x);
                    const roomWidth = Number(room?.w);
                    const roomHeight = Number(room?.h);
                    if (!Number.isFinite(roomY) || !Number.isFinite(roomX) ||
                        !Number.isFinite(roomWidth) || !Number.isFinite(roomHeight) ||
                        roomWidth <= 0 || roomHeight <= 0) {
                        return false;
                    }
                    return roomY < candidateRoomY &&
                        roomY + roomHeight <= candidateRoomY &&
                        roomX < candidateRoomEnd &&
                        roomX + roomWidth > candidateRoomStart;
                });
                // Do not place a window looking into another room's footprint.
                const isGothicArch = Boolean(gothicRoomCandidate) && !hasRoomAbove;
                // Gothic masonry uses the same footprint as an ordinary upper
                // wall. Window dressing must never consume extra walkable floor.
                const wallDepth = Math.min(maxDepth, continuousRows * tileSize);
                if (wallDepth <= 0) return null;
                const joinedWallLength = run.length + dividerDepth;
                const centerX = (run.startTile + run.endTile) * tileSize / 2;
                const wallFaceEnd = run.boundary + wallDepth;
                const footContactLine = wallFaceEnd + halfBrickDepth;
                return {
                    side: 'top',
                    line: run.line,
                    startTile: run.startTile,
                    endTile: run.endTile,
                    startX: centerX - joinedWallLength / 2,
                    endX: centerX + joinedWallLength / 2,
                    wallStart: run.boundary,
                    wallDepth,
                    style: isGothicArch ? 'gothic-arch' : 'standard',
                    wallFaceEnd,
                    halfBrickDepth,
                    footContactLine,
                    pitClearanceStartZ: run.boundary - dividerDepth / 2,
                    pitClearanceEndZ: footContactLine
                };
            })
            .filter(Boolean);
    }

    const api = { getRuns, getUpperWallSegments };
    root.DungeonWalls = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

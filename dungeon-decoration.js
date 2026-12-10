(function attachDungeonDecoration(root) {
    function getNorthWallTorchAnchors(grid, rooms, tileSize = 64, faceDepth = tileSize * 0.68) {
        if (!Array.isArray(grid) || !grid.length || !Array.isArray(rooms) || tileSize <= 0) return [];
        const anchors = [];

        for (const room of rooms) {
            if (!room || !Number.isInteger(room.x) || !Number.isInteger(room.y) ||
                !Number.isInteger(room.w) || room.w <= 0) continue;

            const row = grid[room.y];
            if (!row) continue;

            const runs = [];
            let run = [];
            for (let tileX = room.x; tileX < room.x + room.w; tileX++) {
                const hasNorthWall = row[tileX] === 1 &&
                    (room.y === 0 || grid[room.y - 1]?.[tileX] !== 1);
                if (hasNorthWall) {
                    run.push(tileX);
                } else if (run.length) {
                    runs.push(run);
                    run = [];
                }
            }
            if (run.length) runs.push(run);
            if (!runs.length) continue;

            // If corridors split the upper edge, use the two longest real wall
            // segments. A single long wall gets a balanced pair; a short wall
            // gets one centered fixture. This is stable for every dungeon seed.
            let selectedRuns = runs;
            if (runs.length > 1) {
                selectedRuns = [...runs]
                    .sort((a, b) => b.length - a.length || a[0] - b[0])
                    .slice(0, 2)
                    .sort((a, b) => a[0] - b[0]);
            }

            const roomAnchors = [];
            if (selectedRuns.length === 1 && selectedRuns[0].length >= 8) {
                const wallRun = selectedRuns[0];
                const leftIndex = Math.floor((wallRun.length - 1) / 3);
                const rightIndex = Math.floor((wallRun.length - 1) * 2 / 3);
                roomAnchors.push(wallRun[leftIndex]);
                if (rightIndex !== leftIndex) roomAnchors.push(wallRun[rightIndex]);
            } else {
                for (const wallRun of selectedRuns) {
                    roomAnchors.push(wallRun[Math.floor((wallRun.length - 1) / 2)]);
                }
            }

            roomAnchors.forEach((tileX, index) => {
                anchors.push({
                    key: 'room:' + String(room.id) + ':' + String(tileX),
                    kind: 'room',
                    roomId: room.id,
                    tileX,
                    x: (tileX + 0.5) * tileSize,
                    z: room.y * tileSize + faceDepth,
                    direction: 'south_front',
                    wallSide: 'north',
                    primary: index === 0
                });
            });
        }

        return anchors;
    }


    function getSouthWallTorchAnchors(grid, rooms, tileSize = 64) {
        if (!Array.isArray(grid) || !grid.length || !Array.isArray(rooms) || tileSize <= 0) return [];
        const anchors = [];

        for (const room of rooms) {
            if (!room || !Number.isInteger(room.x) || !Number.isInteger(room.y) ||
                !Number.isInteger(room.w) || room.w <= 0 ||
                !Number.isInteger(room.h) || room.h <= 0) continue;

            const wallY = room.y + room.h - 1;
            const outsideRow = room.y + room.h;
            const row = grid[wallY];
            if (!row) continue;

            const runs = [];
            let run = [];
            for (let tileX = room.x; tileX < room.x + room.w; tileX++) {
                const hasSouthWall = row[tileX] === 1 &&
                    grid[outsideRow]?.[tileX] !== 1;
                if (hasSouthWall) {
                    run.push(tileX);
                } else if (run.length) {
                    runs.push(run);
                    run = [];
                }
            }
            if (run.length) runs.push(run);
            if (!runs.length) continue;

            // Mirror the north-wall rule: prefer the two longest real wall
            // segments; long continuous walls receive a balanced pair.
            let selectedRuns = runs;
            if (runs.length > 1) {
                selectedRuns = [...runs]
                    .sort((a, b) => b.length - a.length || a[0] - b[0])
                    .slice(0, 2)
                    .sort((a, b) => a[0] - b[0]);
            }

            const roomAnchors = [];
            if (selectedRuns.length === 1 && selectedRuns[0].length >= 8) {
                const wallRun = selectedRuns[0];
                const leftIndex = Math.floor((wallRun.length - 1) / 3);
                const rightIndex = Math.floor((wallRun.length - 1) * 2 / 3);
                roomAnchors.push(wallRun[leftIndex]);
                if (rightIndex !== leftIndex) roomAnchors.push(wallRun[rightIndex]);
            } else {
                for (const wallRun of selectedRuns) {
                    roomAnchors.push(wallRun[Math.floor((wallRun.length - 1) / 2)]);
                }
            }

            roomAnchors.forEach((tileX, index) => {
                anchors.push({
                    key: 'room:south:' + String(room.id) + ':' + String(tileX),
                    kind: 'room',
                    roomId: room.id,
                    tileX,
                    x: (tileX + 0.5) * tileSize,
                    z: (room.y + room.h) * tileSize,
                    direction: 'south_front',
                    wallSide: 'south',
                    glowOnly: true,
                    primary: index === 0
                });
            });
        }

        return anchors;
    }

    function isBeamBlockingTorch(side, alongTile, tileSize, placement, projectionScale) {
        const position = (alongTile + 0.5) * tileSize;
        const margin = tileSize * 0.12;

        if (placement?.axis === 'horizontal' && side === 'top') {
            const width = Math.max(0, Number(placement.width) || 0);
            const height = Math.max(0, Number(placement.height) || 0);
            const yaw = Number(placement.yaw) || 0;
            const halfExtent = (
                Math.abs(Math.cos(yaw)) * width +
                Math.abs(Math.sin(yaw)) * height
            ) * 0.5 + margin;
            return Math.abs(position - Number(placement.x)) <= halfExtent;
        }

        if (placement?.axis === 'vertical' && (side === 'left' || side === 'right')) {
            const scale = Number.isFinite(projectionScale) && projectionScale > 0
                ? projectionScale : 0.8660254037844386;
            const span = Math.max(0, Number(placement.height) || 0) / scale;
            const edge = Number(placement.z);
            if (!Number.isFinite(edge)) return false;

            let min = edge - span * 0.5;
            let max = edge + span * 0.5;
            if (placement.edgeAlignment === 'start') {
                min = edge;
                max = edge + span;
            } else if (placement.edgeAlignment === 'end') {
                min = edge - span;
                max = edge;
            }
            return position >= min - margin && position <= max + margin;
        }

        return false;
    }

    function getCorridorWallTorchAnchors(
        grid,
        rooms,
        tileSize = 64,
        options = {}
    ) {
        if (!Array.isArray(grid) || !grid.length || !Array.isArray(rooms) || tileSize <= 0) return [];

        const width = Array.isArray(grid[0]) ? grid[0].length : 0;
        if (!width) return [];

        const northFaceDepth = Number.isFinite(options.northFaceDepth)
            ? Math.max(0, options.northFaceDepth)
            : tileSize * 0.68;
        const sideFaceInset = Number.isFinite(options.sideFaceInset)
            ? Math.max(0, options.sideFaceInset)
            : tileSize / 12;
        const spacingTiles = Number.isFinite(options.spacingTiles)
            ? Math.max(1, options.spacingTiles)
            : 5;
        const minRunTiles = Number.isFinite(options.minRunTiles)
            ? Math.max(3, Math.floor(options.minRunTiles))
            : 5;
        const avoidBeamPlacements = Array.isArray(options.avoidBeamPlacements)
            ? options.avoidBeamPlacements
            : [];
        const requestedProjectionScale = Number(options.beamProjectionScale);
        const beamProjectionScale = Number.isFinite(requestedProjectionScale) &&
            requestedProjectionScale > 0
            ? requestedProjectionScale
            : 0.8660254037844386;

        const isFloor = (x, y) => !!(grid[y] && grid[y][x] === 1);
        const isRoomTile = (x, y) => rooms.some(room =>
            room && Number.isInteger(room.x) && Number.isInteger(room.y) &&
            Number.isInteger(room.w) && Number.isInteger(room.h) &&
            x >= room.x && x < room.x + room.w &&
            y >= room.y && y < room.y + room.h
        );
        const groups = new Map();

        function add(side, line, tile) {
            const key = side + ':' + line;
            if (!groups.has(key)) groups.set(key, { side, line, tiles: [] });
            groups.get(key).tiles.push(tile);
        }

        // Only use camera-visible corridor faces: north-facing horizontal
        // edges and the inward-facing left/right sides of vertical corridors.
        // South-facing backs are intentionally omitted because the source
        // atlases do not include a north/back view.
        for (let tileY = 0; tileY < grid.length; tileY++) {
            for (let tileX = 0; tileX < width; tileX++) {
                if (!isFloor(tileX, tileY) || isRoomTile(tileX, tileY)) continue;

                if (!isFloor(tileX, tileY - 1)) add('top', tileY, tileX);
                if (!isFloor(tileX - 1, tileY)) add('left', tileX, tileY);
                if (!isFloor(tileX + 1, tileY)) add('right', tileX + 1, tileY);
            }
        }

        const sideOrder = { top: 0, left: 1, right: 2 };
        const anchors = [];
        const occupied = new Set();

        for (const group of [...groups.values()].sort((a, b) =>
            sideOrder[a.side] - sideOrder[b.side] || a.line - b.line
        )) {
            const tiles = [...new Set(group.tiles)].sort((a, b) => a - b);
            let index = 0;

            while (index < tiles.length) {
                const startTile = tiles[index];
                let endTile = startTile + 1;
                index++;
                while (index < tiles.length && tiles[index] === endTile) {
                    endTile++;
                    index++;
                }

                const runLength = endTile - startTile;
                if (runLength < minRunTiles) continue;

                // Keep at least one empty tile at each end, then distribute
                // fixtures at a fixed interval without clustering at corners.
                const usableLength = runLength - 2;
                const count = Math.max(1, Math.floor(usableLength / spacingTiles));
                for (let fixtureIndex = 0; fixtureIndex < count; fixtureIndex++) {
                    const along = Math.min(
                        endTile - 2,
                        Math.max(
                            startTile + 1,
                            startTile + 1 + Math.round(
                                (fixtureIndex + 0.5) * usableLength / count
                            )
                        )
                    );
                    let selectedAlong = along;
                    let relocatedFromTile = null;
                    const isBlocked = candidateTile => avoidBeamPlacements.some(placement =>
                        isBeamBlockingTorch(
                            group.side,
                            candidateTile,
                            tileSize,
                            placement,
                            beamProjectionScale
                        )
                    );

                    if (isBlocked(selectedAlong)) {
                        const minFixtureSpacing = Math.max(2, spacingTiles * 0.5);
                        const findAlternative = enforceSpacing => {
                            for (let distance = 1; distance <= usableLength; distance++) {
                                for (const candidateTile of [along - distance, along + distance]) {
                                    if (candidateTile < startTile + 1 ||
                                        candidateTile > endTile - 2 ||
                                        occupied.has('corridor:' + group.side + ':' +
                                            group.line + ':' + candidateTile) ||
                                        isBlocked(candidateTile)) continue;

                                    if (enforceSpacing && anchors.some(anchor =>
                                        anchor.wallSide === group.side &&
                                        anchor.wallLine === group.line &&
                                        Math.abs(anchor.tile - candidateTile) < minFixtureSpacing
                                    )) continue;
                                    return candidateTile;
                                }
                            }
                            return null;
                        };

                        selectedAlong = findAlternative(true);
                        if (selectedAlong === null) selectedAlong = findAlternative(false);
                        if (selectedAlong === null) continue;
                        relocatedFromTile = along;
                    }

                    const key = 'corridor:' + group.side + ':' + group.line + ':' + selectedAlong;
                    if (occupied.has(key)) continue;
                    occupied.add(key);

                    let x;
                    let z;
                    let direction;
                    if (group.side === 'top') {
                        x = (selectedAlong + 0.5) * tileSize;
                        z = group.line * tileSize + northFaceDepth;
                        direction = 'south_front';
                    } else if (group.side === 'left') {
                        x = group.line * tileSize + sideFaceInset;
                        z = (selectedAlong + 0.5) * tileSize;
                        direction = 'east_right_side';
                    } else {
                        x = group.line * tileSize - sideFaceInset;
                        z = (selectedAlong + 0.5) * tileSize;
                        direction = 'west_left_side';
                    }

                    anchors.push({
                        key,
                        kind: 'corridor',
                        x,
                        z,
                        direction,
                        wallSide: group.side,
                        wallLine: group.line,
                        tile: selectedAlong,
                        ...(relocatedFromTile === null ? {} : { relocatedFromTile })
                    });
                }
            }
        }

        return anchors;
    }

    const api = {
        getNorthWallTorchAnchors,
        getSouthWallTorchAnchors,
        getCorridorWallTorchAnchors
    };
    root.DungeonDecoration = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

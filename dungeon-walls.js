(function attachDungeonWalls(root) {
    function boundaryRect(tileX, tileY, side, tileSize = 40, wallDepth = 10) {
        const px = tileX * tileSize;
        const py = tileY * tileSize;
        if (side === 'top') return { x: px, y: py - wallDepth, width: tileSize, height: wallDepth };
        if (side === 'bottom') return { x: px, y: py + tileSize, width: tileSize, height: wallDepth };
        if (side === 'left') return { x: px - wallDepth, y: py, width: wallDepth, height: tileSize };
        if (side === 'right') return { x: px + tileSize, y: py, width: wallDepth, height: tileSize };
        return null;
    }

    // These are the original pre-3D wall rectangles mapped without changing
    // their X/Y layout: upper face goes inward; lower face goes outward.
    // There is deliberately no shadow/fade rectangle in this module.
    function faceRect(tileX, tileY, side, tileSize = 40, faceDepth = 64) {
        const px = tileX * tileSize;
        const py = tileY * tileSize;
        if (side === 'top') {
            return {
                x: px, y: py, width: tileSize, height: faceDepth,
                direction: 'inner', renderLayer: 'back'
            };
        }
        if (side === 'bottom') {
            return {
                x: px, y: py + tileSize, width: tileSize, height: faceDepth,
                direction: 'outer', renderLayer: 'front'
            };
        }
        return null;
    }

    function getSegments(grid, tileSize = 40, wallDepth = 10, faceDepth = 64) {
        if (!Array.isArray(grid) || !grid.length) return [];
        const width = Array.isArray(grid[0]) ? grid[0].length : 0;
        if (!width) return [];

        const isFloor = (x, y) => !!(grid[y] && grid[y][x] === 1);
        const segments = [];
        for (let tileY = 0; tileY < grid.length; tileY++) {
            for (let tileX = 0; tileX < width; tileX++) {
                if (!isFloor(tileX, tileY)) continue;
                const exposed = [
                    ['top', !isFloor(tileX, tileY - 1)],
                    ['right', !isFloor(tileX + 1, tileY)],
                    ['bottom', !isFloor(tileX, tileY + 1)],
                    ['left', !isFloor(tileX - 1, tileY)]
                ];
                for (const [side, isExposed] of exposed) {
                    if (!isExposed) continue;
                    segments.push({
                        tileX,
                        tileY,
                        side,
                        boundary: boundaryRect(tileX, tileY, side, tileSize, wallDepth),
                        face: faceRect(tileX, tileY, side, tileSize, faceDepth)
                    });
                }
            }
        }
        return segments;
    }

    function getCorners(grid, tileSize = 40, wallDepth = 10) {
        if (!Array.isArray(grid) || !grid.length) return [];
        const width = Array.isArray(grid[0]) ? grid[0].length : 0;
        if (!width) return [];
        const isFloor = (x, y) => !!(grid[y] && grid[y][x] === 1);
        const corners = [];
        for (let tileY = 0; tileY < grid.length; tileY++) {
            for (let tileX = 0; tileX < width; tileX++) {
                if (!isFloor(tileX, tileY)) continue;
                const sides = [
                    ['top', !isFloor(tileX, tileY - 1)],
                    ['right', !isFloor(tileX + 1, tileY)],
                    ['bottom', !isFloor(tileX, tileY + 1)],
                    ['left', !isFloor(tileX - 1, tileY)]
                ];
                const exposed = new Set(sides.filter(item => item[1]).map(item => item[0]));
                for (const [horizontalSide, verticalSide] of [
                    ['top', 'left'], ['top', 'right'],
                    ['bottom', 'left'], ['bottom', 'right']
                ]) {
                    if (!exposed.has(horizontalSide) || !exposed.has(verticalSide)) continue;
                    const px = tileX * tileSize;
                    const py = tileY * tileSize;
                    corners.push({
                        tileX,
                        tileY,
                        horizontalSide,
                        verticalSide,
                        x: verticalSide === 'left' ? px - wallDepth : px + tileSize,
                        y: horizontalSide === 'top' ? py - wallDepth : py + tileSize,
                        width: wallDepth,
                        height: wallDepth
                    });
                }
            }
        }
        return corners;
    }

    const api = { boundaryRect, faceRect, getSegments, getCorners };
    root.DungeonWalls = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

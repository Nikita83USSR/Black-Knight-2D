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

    const api = { getRuns };
    root.DungeonWalls = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

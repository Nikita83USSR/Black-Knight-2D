(function attachDungeonCollision(root) {
    function hasUpperWallSupport(x, width, footTileY, grid, tileSize, epsilon) {
        const gridWidth = Array.isArray(grid[0]) ? grid[0].length : 0;
        if (footTileY < 0 || footTileY >= grid.length) return false;
        const left = Math.floor((x + epsilon) / tileSize);
        const right = Math.floor((x + width - epsilon) / tileSize);

        for (let tileX = left; tileX <= right; tileX++) {
            if (tileX < 0 || tileX >= gridWidth) return false;
            if (!grid[footTileY] || grid[footTileY][tileX] !== 1) return false;
            if (grid[footTileY - 1]?.[tileX] === 1) return false;
        }
        return true;
    }

    function canUseUpperWallFootContact(x, y, width, height, grid, tileSize, epsilon) {
        if (height > tileSize + epsilon) return false;
        const topTileY = Math.floor((y + epsilon) / tileSize);
        const footTileY = Math.floor((y + height + epsilon) / tileSize);
        return footTileY === topTileY + 1 &&
            hasUpperWallSupport(x, width, footTileY, grid, tileSize, epsilon);
    }

    function findUpperWallFootLine(x, width, currentFootY, nextFootY, grid, tileSize, epsilon) {
        if (nextFootY >= currentFootY) return null;
        const firstRow = Math.ceil((nextFootY - epsilon) / tileSize);
        const lastRow = Math.floor((currentFootY + epsilon) / tileSize);

        for (let row = lastRow; row >= Math.max(0, firstRow); row--) {
            const line = row * tileSize;
            if (currentFootY + epsilon < line || nextFootY > line + epsilon) continue;
            if (hasUpperWallSupport(x, width, row, grid, tileSize, epsilon)) return line;
        }
        return null;
    }

    const api = {
        // The grid remains the collision authority. Only at the upper contour,
        // the sprite body may overlap the empty row above while feet stay on its line.
        isBlockedPosition(x, y, width, height, grid, settings = {}) {
            const tileSize = settings.tileSize ?? root.BlackKnightWorldScale?.TILE_SIZE ?? 64;
            const epsilon = settings.epsilon ?? 0.001;

            if (!Array.isArray(grid) || !grid.length ||
                !Number.isFinite(x) || !Number.isFinite(y) ||
                !Number.isFinite(width) || !Number.isFinite(height) ||
                width <= 0 || height <= 0 || tileSize <= 0) return true;

            const gridWidth = Array.isArray(grid[0]) ? grid[0].length : 0;
            if (!gridWidth) return true;

            const upperWallFootContact = settings.allowUpperWallFootContact === true &&
                canUseUpperWallFootContact(
                    x, y, width, height, grid, tileSize, epsilon
                );

            const left = Math.floor((x + epsilon) / tileSize);
            const right = Math.floor((x + width - epsilon) / tileSize);
            const top = Math.floor((y + epsilon) / tileSize);
            const bottom = Math.floor((y + height - epsilon) / tileSize);

            for (let tileY = top; tileY <= bottom; tileY++) {
                for (let tileX = left; tileX <= right; tileX++) {
                    if (tileY < 0 || tileY >= grid.length ||
                        tileX < 0 || tileX >= gridWidth) {
                        if (upperWallFootContact) continue;
                        return true;
                    }
                    if (!grid[tileY] || grid[tileY][tileX] !== 1) {
                        if (upperWallFootContact) continue;
                        return true;
                    }
                }
            }
            return false;
        },

        // X-then-Y resolution allows clean movement along straight boundaries.
        moveWithWallSlide(position, delta, grid, settings = {}) {
            let x = position.x;
            let y = position.y;
            const width = position.width;
            const height = position.height;
            const dx = Number.isFinite(delta.dx) ? delta.dx : 0;
            const dy = Number.isFinite(delta.dy) ? delta.dy : 0;

            if (dx !== 0 && !api.isBlockedPosition(
                x + dx, y, width, height, grid, settings
            )) x += dx;

            if (dy !== 0) {
                const nextY = y + dy;
                if (!api.isBlockedPosition(x, nextY, width, height, grid, settings)) {
                    y = nextY;
                } else if (dy < 0 && settings.allowUpperWallFootContact === true) {
                    const line = findUpperWallFootLine(
                        x,
                        width,
                        y + height,
                        nextY + height,
                        grid,
                        settings.tileSize ?? root.BlackKnightWorldScale?.TILE_SIZE ?? 64,
                        settings.epsilon ?? 0.001
                    );
                    if (line !== null) y = line - height;
                }
            }

            return {
                x,
                y,
                movedX: x !== position.x,
                movedY: y !== position.y
            };
        }
    };

    root.DungeonCollision = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

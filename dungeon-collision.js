(function attachDungeonCollision(root) {
    const api = {
        // The walkable grid is the only collision authority. Wall meshes never
        // add hidden hitboxes, shadow strips or separate directional rules.
        isBlockedPosition(x, y, width, height, grid, settings = {}) {
            const tileSize = settings.tileSize ?? root.BlackKnightWorldScale?.TILE_SIZE ?? 64;
            const epsilon = settings.epsilon ?? 0.001;

            if (!Array.isArray(grid) || !grid.length ||
                !Number.isFinite(x) || !Number.isFinite(y) ||
                !Number.isFinite(width) || !Number.isFinite(height) ||
                width <= 0 || height <= 0 || tileSize <= 0) return true;

            const gridWidth = Array.isArray(grid[0]) ? grid[0].length : 0;
            if (!gridWidth) return true;

            const left = Math.floor((x + epsilon) / tileSize);
            const right = Math.floor((x + width - epsilon) / tileSize);
            const top = Math.floor((y + epsilon) / tileSize);
            const bottom = Math.floor((y + height - epsilon) / tileSize);

            for (let tileY = top; tileY <= bottom; tileY++) {
                for (let tileX = left; tileX <= right; tileX++) {
                    if (tileY < 0 || tileY >= grid.length ||
                        tileX < 0 || tileX >= gridWidth) return true;
                    if (!grid[tileY] || grid[tileY][tileX] !== 1) return true;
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

            if (dy !== 0 && !api.isBlockedPosition(
                x, y + dy, width, height, grid, settings
            )) y += dy;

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

(function attachDungeonCollision(root) {
    const api = {
        isBlockedPosition(x, y, width, height, grid, settings = {}) {
            const tileSize = settings.tileSize ?? 40;
            const upperWallFaceDepth = settings.upperWallFaceDepth ?? 64;
            const upperWallFootContact = settings.upperWallFootContact ?? 6;
            const lowerWallFootContact = settings.lowerWallFootContact ?? 6;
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

            // Full player footprint must remain on walkable floor.
            for (let tileY = top; tileY <= bottom; tileY++) {
                for (let tileX = left; tileX <= right; tileX++) {
                    if (tileY < 0 || tileY >= grid.length ||
                        tileX < 0 || tileX >= gridWidth) return true;
                    if (!grid[tileY] || grid[tileY][tileX] !== 1) return true;
                }
            }

            const footDepth = Math.min(height, upperWallFootContact);
            const feetTop = y + height - footDepth;
            const feetBottom = y + height;

            // Upper/north face: the body may overlap the wall, but the feet
            // cannot enter the 64px inner face.
            const firstWallRow = Math.max(0,
                Math.floor((feetTop - upperWallFaceDepth) / tileSize));
            const lastWallRow = Math.min(grid.length - 1,
                Math.floor((feetBottom - epsilon) / tileSize));

            for (let wallY = firstWallRow; wallY <= lastWallRow; wallY++) {
                const row = grid[wallY];
                const above = wallY > 0 ? grid[wallY - 1] : null;
                if (!row) continue;

                const faceTop = wallY * tileSize;
                const faceBottom = faceTop + upperWallFaceDepth;
                if (feetTop >= faceBottom || feetBottom <= faceTop) continue;

                for (let tileX = left; tileX <= right; tileX++) {
                    if (row[tileX] !== 1 || (above && above[tileX] === 1)) continue;
                    const cellLeft = tileX * tileSize;
                    const cellRight = cellLeft + tileSize;
                    if (x < cellRight && x + width > cellLeft) return true;
                }
            }

            // Lower/south face: stop the feet 6px before the outward wall
            // volume begins. The player can no longer step into or behind it.
            const footRow = Math.floor((feetBottom - epsilon) / tileSize);
            const row = grid[footRow];
            const below = grid[footRow + 1];
            if (row) {
                const boundaryY = (footRow + 1) * tileSize;
                if (feetBottom > boundaryY - lowerWallFootContact &&
                    feetTop < boundaryY) {
                    for (let tileX = left; tileX <= right; tileX++) {
                        if (row[tileX] !== 1 || (below && below[tileX] === 1)) continue;
                        const cellLeft = tileX * tileSize;
                        const cellRight = cellLeft + tileSize;
                        if (x < cellRight && x + width > cellLeft) return true;
                    }
                }
            }

            return false;
        },

        // X-then-Y resolution lets the player move along a wall when the
        // perpendicular movement axis is blocked.
        moveWithWallSlide(position, delta, grid, settings = {}) {
            let x = position.x;
            let y = position.y;
            const width = position.width;
            const height = position.height;
            const dx = Number.isFinite(delta.dx) ? delta.dx : 0;
            const dy = Number.isFinite(delta.dy) ? delta.dy : 0;

            if (dx !== 0 && !api.isBlockedPosition(
                x + dx, y, width, height, grid, settings
            )) {
                x += dx;
            }

            if (dy !== 0 && !api.isBlockedPosition(
                x, y + dy, width, height, grid, settings
            )) {
                y += dy;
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

(function attachDungeonCollision(root) {
    function findUpperWallFootLine(x, width, currentFootY, nextFootY, segments, epsilon) {
        if (nextFootY >= currentFootY || !Array.isArray(segments)) return null;
        const centerX = x + width / 2;
        let nearestLine = null;

        for (const segment of segments) {
            if (!segment || !Number.isFinite(segment.footContactLine) ||
                !Number.isFinite(segment.startX) || !Number.isFinite(segment.endX)) continue;
            // Use the character centre against the visible run. The body may
            // overhang the end of a wall, but there is no invisible end cap.
            if (centerX < segment.startX - epsilon ||
                centerX >= segment.endX - epsilon) continue;

            const line = segment.footContactLine;
            if (currentFootY + epsilon < line || nextFootY > line + epsilon) continue;
            if (nearestLine === null || line > nearestLine) nearestLine = line;
        }
        return nearestLine;
    }

    const api = {
        // The grid is the collision authority for walkable floor. The only
        // extra stop is the exact lower edge of a rendered upper-wall face.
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

        // Resolve X first for clean side movement, then stop against the
        // rendered wall's lower edge before applying the generic floor AABB.
        moveWithWallSlide(position, delta, grid, settings = {}) {
            let x = position.x;
            let y = position.y;
            const width = position.width;
            const height = position.height;
            const dx = Number.isFinite(delta.dx) ? delta.dx : 0;
            const dy = Number.isFinite(delta.dy) ? delta.dy : 0;
            const epsilon = settings.epsilon ?? 0.001;

            if (dx !== 0 && !api.isBlockedPosition(
                x + dx, y, width, height, grid, settings
            )) x += dx;

            if (dy !== 0) {
                const nextY = y + dy;
                const wallLine = dy < 0
                    ? findUpperWallFootLine(
                        x,
                        width,
                        y + height,
                        nextY + height,
                        settings.upperWallSegments,
                        epsilon
                    )
                    : null;

                if (wallLine !== null) {
                    y = wallLine - height;
                } else if (!api.isBlockedPosition(
                    x, nextY, width, height, grid, settings
                )) {
                    y = nextY;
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

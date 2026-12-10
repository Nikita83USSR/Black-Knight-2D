(function attachDungeonCollision(root) {
    function findUpperWallFootLine(x, width, currentFootY, nextFootY, segments, epsilon) {
        if (nextFootY >= currentFootY || !Array.isArray(segments)) return null;
        const centerX = x + width / 2;
        let nearestLine = null;

        for (const segment of segments) {
            if (!segment || !Number.isFinite(segment.wallStart) ||
                !Number.isFinite(segment.footContactLine) ||
                !Number.isFinite(segment.startX) || !Number.isFinite(segment.endX)) continue;
            if (centerX < segment.startX - epsilon ||
                centerX >= segment.endX - epsilon) continue;

            const line = segment.footContactLine;
            // If a side entry or an old position has already put the feet
            // inside the wall strip, restore the player to its room-side edge.
            const alreadyInsideWall = currentFootY >= segment.wallStart - epsilon &&
                currentFootY <= line + epsilon;
            const crossesRoomSide = currentFootY > line + epsilon &&
                nextFootY <= line + epsilon;
            if (!alreadyInsideWall && !crossesRoomSide) continue;
            if (nearestLine === null || line > nearestLine) nearestLine = line;
        }
        return nearestLine;
    }

    function isCoveredByUpperWallFace(
        x, y, width, height, tileX, tileY, tileSize, segments, epsilon
    ) {
        if (!Array.isArray(segments)) return false;
        const centerX = x + width / 2;
        const cellLeft = tileX * tileSize;
        const cellRight = cellLeft + tileSize;
        const cellTop = tileY * tileSize;
        const cellBottom = cellTop + tileSize;
        const playerBottom = y + height;

        return segments.some(segment => {
            if (!segment || !Number.isFinite(segment.wallStart) ||
                !Number.isFinite(segment.wallFaceEnd) ||
                !Number.isFinite(segment.startX) || !Number.isFinite(segment.endX)) return false;
            if (centerX < segment.startX - epsilon ||
                centerX >= segment.endX - epsilon) return false;

            const tileOverlapsWall = cellRight > segment.startX + epsilon &&
                cellLeft < segment.endX - epsilon &&
                cellBottom > segment.wallStart + epsilon &&
                cellTop < segment.wallFaceEnd - epsilon;
            const bodyOverlapsWall = y < segment.wallFaceEnd - epsilon &&
                playerBottom > segment.wallStart + epsilon;
            return tileOverlapsWall && bodyOverlapsWall;
        });
    }

    function findUpperWallSideEntryLimit(x, y, width, height, dx, segments, epsilon) {
        if (dx === 0 || !Array.isArray(segments)) return null;
        const centerX = x + width / 2;
        const nextCenterX = centerX + dx;
        let limit = null;

        for (const segment of segments) {
            if (!segment || !Number.isFinite(segment.wallStart) ||
                !Number.isFinite(segment.footContactLine) ||
                !Number.isFinite(segment.startX) || !Number.isFinite(segment.endX)) continue;
            const wallFaceEnd = Number.isFinite(segment.wallFaceEnd)
                ? segment.wallFaceEnd
                : segment.footContactLine;
            const bodyOverlapsWall = y < wallFaceEnd - epsilon &&
                y + height > segment.wallStart + epsilon;
            if (!bodyOverlapsWall) continue;

            // A player may move along the room-side edge or retreat around an
            // end, but cannot enter the wall strip laterally from either side.
            if (dx > 0 && centerX <= segment.startX + epsilon &&
                nextCenterX > segment.startX + epsilon) {
                const candidate = segment.startX - width / 2;
                if (limit === null || candidate < limit) limit = candidate;
            } else if (dx < 0 && centerX >= segment.endX - epsilon &&
                nextCenterX < segment.endX - epsilon) {
                const candidate = segment.endX - width / 2;
                if (limit === null || candidate > limit) limit = candidate;
            }
        }
        return limit;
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
                    const blocked = tileY < 0 || tileY >= grid.length ||
                        tileX < 0 || tileX >= gridWidth ||
                        !grid[tileY] || grid[tileY][tileX] !== 1;
                    if (!blocked) continue;
                    // Preserve the old visual overlap: the upper body may
                    // enter grid cells covered by the rendered wall face.
                    if (isCoveredByUpperWallFace(
                        x, y, width, height, tileX, tileY, tileSize,
                        settings.upperWallSegments, epsilon
                    )) continue;
                    return true;
                }
            }
            return false;
        },

        // Resolve X first, but prevent lateral entry into the rendered wall
        // strip. The Y pass then clamps front approaches to its lower edge.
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
            )) {
                const sideLimit = findUpperWallSideEntryLimit(
                    x, y, width, height, dx, settings.upperWallSegments, epsilon
                );
                x = sideLimit === null ? x + dx : sideLimit;
            }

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

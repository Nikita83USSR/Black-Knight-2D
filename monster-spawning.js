(function attachBlackKnightMonsterSpawning(root) {
    'use strict';

    const DEFAULTS = Object.freeze({
        centerClearanceTiles: 2,
        minSpacingTiles: 2.4,
        maxPerRoom: 3,
        twoMonsterArea: 64,
        threeMonsterArea: 112
    });

    function createRandom(seed) {
        let state = (Number(seed) || 0) >>> 0;
        return function random() {
            state = (state + 0x6D2B79F5) >>> 0;
            let value = state;
            value = Math.imul(value ^ (value >>> 15), value | 1);
            value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
            return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
        };
    }

    function getRoomTargetCount(room, maxPerRoom = DEFAULTS.maxPerRoom) {
        const width = Math.max(0, Math.floor(Number(room?.w) || 0));
        const height = Math.max(0, Math.floor(Number(room?.h) || 0));
        if (!width || !height) return 0;
        const area = width * height;
        const maximum = Math.max(1, Math.min(3, Math.floor(Number(maxPerRoom) || DEFAULTS.maxPerRoom)));
        const target = area >= DEFAULTS.threeMonsterArea ? 3
            : area >= DEFAULTS.twoMonsterArea ? 2 : 1;
        return Math.min(maximum, target);
    }

    function isSafeInteriorTile(grid, room, tileX, tileY) {
        if (tileX <= room.x || tileX >= room.x + room.w - 1 ||
            tileY <= room.y || tileY >= room.y + room.h - 1) return false;
        // A clear 3x3 floor patch prevents spawning clipped into masonry or a corner.
        for (let offsetY = -1; offsetY <= 1; offsetY++) {
            for (let offsetX = -1; offsetX <= 1; offsetX++) {
                if (grid[tileY + offsetY]?.[tileX + offsetX] !== 1) return false;
            }
        }
        return true;
    }

    function createBossSpawn(options = {}) {
        const grid = options.grid;
        const room = options.room;
        const portal = options.portal;
        const tileSize = Number(options.tileSize) || 64;
        const footprintWidth = Math.max(1, Math.floor(Number(options.footprintWidthTiles) || 2));
        const footprintHeight = Math.max(1, Math.floor(Number(options.footprintHeightTiles) || 2));
        if (!Array.isArray(grid) || !grid.length || !room || !portal ||
            tileSize <= 0 || room.w < footprintWidth + 1 || room.h < footprintHeight + 1) {
            throw new TypeError('Portal boss spawning requires a valid room, portal and walkable grid.');
        }
        const random = createRandom(options.seed);
        const candidates = [];
        for (let y = room.y + 1; y <= room.y + room.h - footprintHeight - 1; y++) {
            for (let x = room.x + 1; x <= room.x + room.w - footprintWidth - 1; x++) {
                let safe = true;
                for (let oy = 0; oy <= footprintHeight; oy++) {
                    for (let ox = 0; ox <= footprintWidth; ox++) {
                        if (grid[y + oy]?.[x + ox] !== 1) { safe = false; break; }
                    }
                    if (!safe) break;
                }
                if (!safe) continue;
                const cx = (x + footprintWidth / 2) * tileSize;
                const cy = (y + footprintHeight / 2) * tileSize;
                candidates.push({tileX:x,tileY:y,distance:Math.hypot(cx-portal.x,cy-portal.y),tie:random()});
            }
        }
        if (!candidates.length) throw new Error('Portal room has no safe 2x2 floor footprint for the Crystal Penitent.');
        candidates.sort((a,b)=>b.distance-a.distance||a.tie-b.tie);
        const chosen=candidates[0];
        return {
            roomId:room.id,roomSpawnIndex:0,tileX:chosen.tileX,tileY:chosen.tileY,
            x:chosen.tileX*tileSize,y:chosen.tileY*tileSize,
            footprintWidthTiles:footprintWidth,footprintHeightTiles:footprintHeight,
            isBoss:true,monsterType:'crystal-penitent'
        };
    }

    function createSpawnPlan(options = {}) {
        const rooms = options.rooms;
        const grid = options.grid;
        const tileSize = Number(options.tileSize) || 64;
        if (!Array.isArray(rooms) || !Array.isArray(grid) || !grid.length || tileSize <= 0) {
            throw new TypeError('Monster spawning requires generated rooms, a walkable grid and a positive tile size.');
        }

        const random = createRandom(options.seed);
        const startRoomId = options.startRoom?.id;
        const excludedRoomIds = new Set(Array.isArray(options.excludedRoomIds) ? options.excludedRoomIds : []);
        const centerClearance = Math.max(0, Number.isFinite(options.centerClearanceTiles)
            ? options.centerClearanceTiles : DEFAULTS.centerClearanceTiles);
        const minimumSpacing = Math.max(0, Number.isFinite(options.minSpacingTiles)
            ? options.minSpacingTiles : DEFAULTS.minSpacingTiles);
        const maxPerRoom = options.maxPerRoom ?? DEFAULTS.maxPerRoom;
        const spawns = [];

        for (const room of rooms) {
            // The starting room is always safe and is never populated.
            if ((startRoomId !== undefined && room.id === startRoomId) || excludedRoomIds.has(room.id)) continue;
            const candidates = [];
            for (let tileY = room.y + 1; tileY < room.y + room.h - 1; tileY++) {
                for (let tileX = room.x + 1; tileX < room.x + room.w - 1; tileX++) {
                    if (!isSafeInteriorTile(grid, room, tileX, tileY)) continue;
                    if (Math.hypot(tileX - room.cx, tileY - room.cy) < centerClearance) continue;
                    candidates.push({ tileX, tileY });
                }
            }
            if (!candidates.length) continue;

            const targetCount = Math.min(getRoomTargetCount(room, maxPerRoom), candidates.length);
            const selected = [];
            const firstIndex = Math.floor(random() * candidates.length);
            selected.push(candidates.splice(firstIndex, 1)[0]);

            // Farthest-point sampling distributes multiple skeletons around the room.
            while (selected.length < targetCount && candidates.length) {
                let bestIndex = -1;
                let bestDistance = -Infinity;
                let bestScore = -Infinity;
                for (let index = 0; index < candidates.length; index++) {
                    const candidate = candidates[index];
                    let nearest = Infinity;
                    for (const chosen of selected) {
                        nearest = Math.min(nearest, Math.hypot(
                            candidate.tileX - chosen.tileX, candidate.tileY - chosen.tileY
                        ));
                    }
                    const score = nearest + random() * 0.001;
                    if (score > bestScore) {
                        bestIndex = index;
                        bestDistance = nearest;
                        bestScore = score;
                    }
                }
                if (bestIndex < 0 || bestDistance < minimumSpacing) break;
                selected.push(candidates.splice(bestIndex, 1)[0]);
            }

            for (let index = 0; index < selected.length; index++) {
                const tile = selected[index];
                spawns.push({
                    roomId: room.id, roomSpawnIndex: index,
                    tileX: tile.tileX, tileY: tile.tileY,
                    x: tile.tileX * tileSize, y: tile.tileY * tileSize
                });
            }
        }
        return spawns;
    }

    const api = Object.freeze({ DEFAULTS, getRoomTargetCount, createBossSpawn, createSpawnPlan });
    root.BlackKnightMonsterSpawning = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

/**
 * Deterministic procedural dungeon generator.
 * Grid values: 0 = wall, 1 = walkable floor.
 */
(function attachDungeonGenerator(root) {
    // Optional long-vertical topology feature; the main.js switch controls it.
    const MIN_LONG_VERTICAL_CORRIDOR_TILES = 8;
    const MAX_LONG_VERTICAL_LINKS_PER_LEVEL = 2;

    class DungeonGenerator {
        constructor(gridWidth, gridHeight, options = {}) {
            this.gridWidth = Math.max(32, Math.floor(gridWidth));
            this.gridHeight = Math.max(24, Math.floor(gridHeight));
            this.tileSize = options.tileSize || root.BlackKnightWorldScale?.TILE_SIZE || 64;
            this.seed = (options.seed === undefined
                ? Math.floor(Math.random() * 0x100000000)
                : Number(options.seed)) >>> 0;
            this.randomState = this.seed;
            this.grid = [];
            this.rooms = [];
            this.connections = [];
            this.enableLongVerticalLinks = options.enableLongVerticalLinks === true;
        }

        random() {
            // Mulberry32: small, fast and reproducible across browsers and Node.
            this.randomState = (this.randomState + 0x6D2B79F5) >>> 0;
            let t = this.randomState;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        }

        randomInt(min, max) {
            if (max <= min) return min;
            return min + Math.floor(this.random() * (max - min + 1));
        }

        generate() {
            this.grid = Array.from(
                { length: this.gridHeight },
                () => Array(this.gridWidth).fill(0)
            );
            this.rooms = [];
            this.connections = [];

            const leaves = [];
            this.splitArea({ x: 1, y: 1, w: this.gridWidth - 2, h: this.gridHeight - 2 }, leaves);

            for (const leaf of leaves) {
                const room = this.createRoom(leaf, this.rooms.length);
                if (room) {
                    this.rooms.push(room);
                    this.carveRoom(room);
                }
            }

            // The minimum world dimensions make this a safety fallback only.
            if (this.rooms.length < 2) {
                this.createFallbackRooms();
            }

            this.connectRoomNetwork();

            const startRoom = this.rooms[0];
            const portalRoom = this.findFarthestRoom(startRoom.id);
            const portal = {
                x: (portalRoom.cx + 0.5) * this.tileSize,
                y: (portalRoom.cy + 0.5) * this.tileSize,
                tileX: portalRoom.cx,
                tileY: portalRoom.cy
            };

            return {
                grid: this.grid,
                rooms: this.rooms,
                connections: this.connections,
                startRoom,
                portalRoom,
                portal,
                seed: this.seed,
                width: this.gridWidth,
                height: this.gridHeight
            };
        }

        splitArea(rect, leaves) {
            const MIN_LEAF_W = 10;
            const MIN_LEAF_H = 9;
            const MAX_LEAF_W = 20;
            const MAX_LEAF_H = 16;

            let splitVertical = rect.w > MAX_LEAF_W && rect.w >= MIN_LEAF_W * 2 + 1;
            let splitHorizontal = rect.h > MAX_LEAF_H && rect.h >= MIN_LEAF_H * 2 + 1;

            if (!splitVertical && !splitHorizontal) {
                leaves.push(rect);
                return;
            }

            let vertical;
            if (splitVertical && splitHorizontal) {
                const widthPressure = rect.w / MAX_LEAF_W;
                const heightPressure = rect.h / MAX_LEAF_H;
                if (Math.abs(widthPressure - heightPressure) < 0.2) {
                    vertical = this.random() < 0.5;
                } else {
                    vertical = widthPressure > heightPressure;
                }
            } else {
                vertical = splitVertical;
            }

            if (vertical && !splitVertical) vertical = false;
            if (!vertical && !splitHorizontal) vertical = true;

            if (vertical) {
                const split = this.randomInt(MIN_LEAF_W, rect.w - MIN_LEAF_W);
                this.splitArea({ x: rect.x, y: rect.y, w: split, h: rect.h }, leaves);
                this.splitArea({ x: rect.x + split, y: rect.y, w: rect.w - split, h: rect.h }, leaves);
            } else {
                const split = this.randomInt(MIN_LEAF_H, rect.h - MIN_LEAF_H);
                this.splitArea({ x: rect.x, y: rect.y, w: rect.w, h: split }, leaves);
                this.splitArea({ x: rect.x, y: rect.y + split, w: rect.w, h: rect.h - split }, leaves);
            }
        }

        createRoom(leaf, id) {
            const MIN_ROOM = 6;
            const maxW = Math.min(16, leaf.w - 2);
            const maxH = Math.min(13, leaf.h - 2);
            if (maxW < MIN_ROOM || maxH < MIN_ROOM) return null;

            const w = this.randomInt(MIN_ROOM, maxW);
            const h = this.randomInt(MIN_ROOM, maxH);
            const x = this.randomInt(leaf.x + 1, leaf.x + leaf.w - w - 1);
            const y = this.randomInt(leaf.y + 1, leaf.y + leaf.h - h - 1);
            const types = ["crypt", "chapel", "ossuary", "armory", "library", "hall", "sanctum", "reliquary"];

            return {
                id,
                x, y, w, h,
                cx: x + Math.floor(w / 2),
                cy: y + Math.floor(h / 2),
                shape: "rectangle",
                type: types[this.randomInt(0, types.length - 1)]
            };
        }

        roomContains(room, localX, localY) {
            return localX >= 0 && localX < room.w && localY >= 0 && localY < room.h;
        }

        carveRoom(room) {
            for (let localY = 0; localY < room.h; localY++) {
                for (let localX = 0; localX < room.w; localX++) {
                    if (!this.roomContains(room, localX, localY)) continue;
                    const x = room.x + localX;
                    const y = room.y + localY;
                    this.grid[y][x] = 1;
                }
            }
            // The anchor is the guaranteed meeting point for every corridor.
            this.grid[room.cy][room.cx] = 1;
        }

        createFallbackRooms() {
            const y = Math.floor(this.gridHeight / 2) - 4;
            this.rooms = [
                { id: 0, x: 3, y, w: 8, h: 8, cx: 7, cy: y + 4, shape: "rectangle", type: "crypt" },
                { id: 1, x: this.gridWidth - 11, y, w: 8, h: 8, cx: this.gridWidth - 7, cy: y + 4, shape: "rectangle", type: "sanctum" }
            ];
            this.grid = Array.from({ length: this.gridHeight }, () => Array(this.gridWidth).fill(0));
            this.rooms.forEach(room => this.carveRoom(room));
        }

        connectRoomNetwork() {
            const count = this.rooms.length;
            if (count < 2) return;

            // Prim-style spanning tree: every room gets a guaranteed connection.
            const connected = new Set([0]);
            const edgeKeys = new Set();
            while (connected.size < count) {
                let best = null;
                for (const from of connected) {
                    const a = this.rooms[from];
                    for (let to = 0; to < count; to++) {
                        if (connected.has(to)) continue;
                        const b = this.rooms[to];
                        const distance = Math.abs(a.cx - b.cx) + Math.abs(a.cy - b.cy);
                        const score = distance + this.random() * 3;
                        if (!best || score < best.score) best = { from, to, score };
                    }
                }
                if (!best) break;
                connected.add(best.to);
                this.addConnection(best.from, best.to, edgeKeys, "tree");
            }

            // Add a few alternate routes so the dungeon is not just a chain/tree.
            const candidates = [];
            for (let a = 0; a < count; a++) {
                for (let b = a + 1; b < count; b++) {
                    const key = a + ":" + b;
                    if (edgeKeys.has(key)) continue;
                    const roomA = this.rooms[a];
                    const roomB = this.rooms[b];
                    const distance = Math.abs(roomA.cx - roomB.cx) + Math.abs(roomA.cy - roomB.cy);
                    candidates.push({ a, b, distance, tie: this.random() });
                }
            }
            candidates.sort((a, b) => a.distance - b.distance || a.tie - b.tie);
            const extraCount = Math.max(1, Math.round(count * 0.14));
            let added = 0;
            let regularLoopAdded = 0;

            if (this.enableLongVerticalLinks) {
                const longVerticalTarget = Math.min(
                    MAX_LONG_VERTICAL_LINKS_PER_LEVEL,
                    Math.max(1, Math.ceil(extraCount / 2))
                );
                const longVerticalCandidates = [];
                for (const candidate of candidates) {
                    const routePlan = this.findClearLongVerticalRoute(
                        this.rooms[candidate.a],
                        this.rooms[candidate.b]
                    );
                    if (!routePlan) continue;
                    longVerticalCandidates.push({
                        ...routePlan,
                        aIndex: routePlan.from === this.rooms[candidate.a]
                            ? candidate.a : candidate.b,
                        bIndex: routePlan.to === this.rooms[candidate.b]
                            ? candidate.b : candidate.a,
                        tie: candidate.tie
                    });
                }
                longVerticalCandidates.sort((a, b) =>
                    b.verticalLength - a.verticalLength ||
                    a.horizontalLength - b.horizontalLength ||
                    a.tie - b.tie
                );

                for (const candidate of longVerticalCandidates) {
                    if (added >= extraCount || added >= longVerticalTarget) break;
                    this.addConnection(
                        candidate.aIndex,
                        candidate.bIndex,
                        edgeKeys,
                        "loop",
                        { forceVerticalFirst: true, routeStyle: "long-vertical" }
                    );
                    added++;
                }
            }

            for (const candidate of candidates) {
                if (added >= extraCount) break;
                const key = candidate.a + ":" + candidate.b;
                if (edgeKeys.has(key)) continue;
                // The new long vertical links do not consume the legacy nearby-loop allowance.
                if (candidate.distance > Math.max(this.gridWidth, this.gridHeight) * 0.48 &&
                    regularLoopAdded > 0) continue;
                this.addConnection(candidate.a, candidate.b, edgeKeys, "loop");
                added++;
                regularLoopAdded++;
            }
        }

        findClearLongVerticalRoute(roomA, roomB) {
            const orientations = [
                { from: roomA, to: roomB },
                { from: roomB, to: roomA }
            ];
            const plans = [];

            const isInside = (room, x, y) =>
                x >= room.x && x < room.x + room.w &&
                y >= room.y && y < room.y + room.h;

            for (const orientation of orientations) {
                const { from, to } = orientation;
                const minY = Math.min(from.cy, to.cy);
                const maxY = Math.max(from.cy, to.cy);
                let verticalLength = 0;
                for (let y = minY; y <= maxY; y++) {
                    if (!isInside(from, from.cx, y) && !isInside(to, from.cx, y)) {
                        verticalLength++;
                    }
                }
                if (verticalLength < MIN_LONG_VERTICAL_CORRIDOR_TILES) continue;

                const isRouteCellClear = (x, y) => {
                    if (isInside(from, x, y) || isInside(to, x, y)) return true;
                    if (this.rooms.some(room =>
                        room !== from && room !== to && isInside(room, x, y)
                    )) return false;
                    return this.grid[y]?.[x] !== 1;
                };

                let clear = true;
                // Proposed vertical leg, including its three-cell width.
                for (let y = minY; y <= maxY && clear; y++) {
                    for (let offset = -1; offset <= 1; offset++) {
                        if (!isRouteCellClear(from.cx + offset, y)) {
                            clear = false;
                            break;
                        }
                    }
                }
                // Proposed horizontal elbow. Reject routes that clip another room
                // or reuse an existing corridor, avoiding accidental intersections.
                const minX = Math.min(from.cx, to.cx);
                const maxX = Math.max(from.cx, to.cx);
                for (let x = minX; x <= maxX && clear; x++) {
                    for (let offset = -1; offset <= 1; offset++) {
                        if (!isRouteCellClear(x, to.cy + offset)) {
                            clear = false;
                            break;
                        }
                    }
                }
                if (!clear) continue;

                plans.push({
                    from,
                    to,
                    verticalLength,
                    horizontalLength: Math.abs(to.cx - from.cx)
                });
            }

            plans.sort((a, b) =>
                b.verticalLength - a.verticalLength ||
                a.horizontalLength - b.horizontalLength
            );
            return plans[0] || null;
        }

        addConnection(aIndex, bIndex, edgeKeys, kind, options = {}) {
            const a = this.rooms[aIndex];
            const b = this.rooms[bIndex];
            const low = Math.min(aIndex, bIndex);
            const high = Math.max(aIndex, bIndex);
            const key = low + ":" + high;
            if (edgeKeys.has(key)) return;
            edgeKeys.add(key);

            // Consume the same random draw; only selected experiment links override
            // the random elbow order to guarantee a long vertical first segment.
            const randomHorizontalFirst = this.random() < 0.5;
            const horizontalFirst = options.forceVerticalFirst
                ? false
                : randomHorizontalFirst;
            const route = this.carveWideCorridor(a, b, horizontalFirst);
            this.connections.push({
                from: aIndex,
                to: bIndex,
                kind,
                route,
                ...(options.routeStyle ? { routeStyle: options.routeStyle } : {})
            });
        }

        carveWideCorridor(roomA, roomB, horizontalFirst) {
            const x1 = roomA.cx, y1 = roomA.cy;
            const x2 = roomB.cx, y2 = roomB.cy;

            // Straight horizontal/vertical runs only, with at most one 90-degree turn.
            if (horizontalFirst) {
                this.carveHorizontal(x1, x2, y1);
                this.carveVertical(y1, y2, x2);
                return [{ x: x1, y: y1 }, { x: x2, y: y1 }, { x: x2, y: y2 }];
            }

            this.carveVertical(y1, y2, x1);
            this.carveHorizontal(x1, x2, y2);
            return [{ x: x1, y: y1 }, { x: x1, y: y2 }, { x: x2, y: y2 }];
        }

        carveHorizontal(x1, x2, centerY) {
            const step = x1 <= x2 ? 1 : -1;
            for (let x = x1; ; x += step) {
                for (let offset = -1; offset <= 1; offset++) this.setFloor(x, centerY + offset);
                if (x === x2) break;
            }
        }

        carveVertical(y1, y2, centerX) {
            const step = y1 <= y2 ? 1 : -1;
            for (let y = y1; ; y += step) {
                for (let offset = -1; offset <= 1; offset++) this.setFloor(centerX + offset, y);
                if (y === y2) break;
            }
        }

        setFloor(x, y) {
            if (x > 0 && x < this.gridWidth - 1 && y > 0 && y < this.gridHeight - 1) {
                this.grid[y][x] = 1;
            }
        }

        findFarthestRoom(startId) {
            const adjacency = Array.from({ length: this.rooms.length }, () => []);
            for (const edge of this.connections) {
                adjacency[edge.from].push(edge.to);
                adjacency[edge.to].push(edge.from);
            }

            const distances = Array(this.rooms.length).fill(-1);
            const queue = [startId];
            distances[startId] = 0;
            for (let index = 0; index < queue.length; index++) {
                const current = queue[index];
                for (const next of adjacency[current]) {
                    if (distances[next] !== -1) continue;
                    distances[next] = distances[current] + 1;
                    queue.push(next);
                }
            }

            const start = this.rooms[startId];
            let farthest = this.rooms.find(room => room.id !== startId) || start;
            let bestScore = -Infinity;
            for (const room of this.rooms) {
                if (room.id === startId) continue;
                const euclidean = Math.hypot(room.cx - start.cx, room.cy - start.cy);
                const score = distances[room.id] * 1000 + euclidean;
                if (score > bestScore) {
                    bestScore = score;
                    farthest = room;
                }
            }
            return farthest;
        }
    }

    root.DungeonGenerator = DungeonGenerator;
    if (typeof module !== "undefined" && module.exports) {
        module.exports = { DungeonGenerator };
    }
})(typeof globalThis !== "undefined" ? globalThis : this);
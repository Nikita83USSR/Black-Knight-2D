/**
 * Deterministic procedural dungeon generator.
 * Grid values: 0 = wall, 1 = walkable floor.
 */
(function attachDungeonGenerator(root) {
    class DungeonGenerator {
        constructor(gridWidth, gridHeight, options = {}) {
            this.gridWidth = Math.max(32, Math.floor(gridWidth));
            this.gridHeight = Math.max(24, Math.floor(gridHeight));
            this.tileSize = options.tileSize || 40;
            this.seed = (options.seed === undefined
                ? Math.floor(Math.random() * 0x100000000)
                : Number(options.seed)) >>> 0;
            this.randomState = this.seed;
            this.grid = [];
            this.rooms = [];
            this.connections = [];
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
            const shapes = ["rectangle", "rounded", "octagon", "ellipse", "cross", "notched"];
            const shape = shapes[this.randomInt(0, shapes.length - 1)];
            const types = ["crypt", "chapel", "ossuary", "armory", "library", "hall", "sanctum", "reliquary"];

            return {
                id,
                x, y, w, h,
                cx: x + Math.floor(w / 2),
                cy: y + Math.floor(h / 2),
                shape,
                type: types[this.randomInt(0, types.length - 1)]
            };
        }

        roomContains(room, localX, localY) {
            const { w, h, shape } = room;
            const centerX = (w - 1) / 2;
            const centerY = (h - 1) / 2;
            const dx = Math.abs(localX - centerX);
            const dy = Math.abs(localY - centerY);

            switch (shape) {
                case "rounded":
                    return !(dx > centerX - 1 && dy > centerY - 1);
                case "octagon":
                    return !((localX < 2 || localX >= w - 2) && (localY < 2 || localY >= h - 2));
                case "ellipse": {
                    const nx = (localX - centerX) / Math.max(1, centerX);
                    const ny = (localY - centerY) / Math.max(1, centerY);
                    return nx * nx + ny * ny <= 1.08;
                }
                case "cross": {
                    const bandX = Math.max(2, Math.floor(w * 0.28));
                    const bandY = Math.max(2, Math.floor(h * 0.28));
                    return Math.abs(localX - centerX) <= bandX || Math.abs(localY - centerY) <= bandY;
                }
                case "notched":
                    return !(localX < Math.floor(w * 0.42) && localY >= Math.floor(h * 0.55));
                default:
                    return true;
            }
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
            for (const candidate of candidates) {
                if (added >= extraCount) break;
                // Prefer nearby rooms, but keep a little variation in the topology.
                if (candidate.distance > Math.max(this.gridWidth, this.gridHeight) * 0.48 && added > 0) continue;
                this.addConnection(candidate.a, candidate.b, edgeKeys, "loop");
                added++;
            }
        }

        addConnection(aIndex, bIndex, edgeKeys, kind) {
            const a = this.rooms[aIndex];
            const b = this.rooms[bIndex];
            const low = Math.min(aIndex, bIndex);
            const high = Math.max(aIndex, bIndex);
            const key = low + ":" + high;
            if (edgeKeys.has(key)) return;
            edgeKeys.add(key);
            this.connections.push({ from: aIndex, to: bIndex, kind });
            this.carveWideCorridor(a, b, this.random() < 0.5);
        }

        carveWideCorridor(roomA, roomB, horizontalFirst) {
            const x1 = roomA.cx;
            const y1 = roomA.cy;
            const x2 = roomB.cx;
            const y2 = roomB.cy;
            const dogleg = this.random() < 0.38;

            if (!dogleg) {
                if (horizontalFirst) {
                    this.carveHorizontal(x1, x2, y1);
                    this.carveVertical(y1, y2, x2);
                } else {
                    this.carveVertical(y1, y2, x1);
                    this.carveHorizontal(x1, x2, y2);
                }
                return;
            }

            if (horizontalFirst) {
                const midX = Math.max(2, Math.min(this.gridWidth - 3, Math.round((x1 + x2) / 2) + this.randomInt(-2, 2)));
                this.carveHorizontal(x1, midX, y1);
                this.carveVertical(y1, y2, midX);
                this.carveHorizontal(midX, x2, y2);
            } else {
                const midY = Math.max(2, Math.min(this.gridHeight - 3, Math.round((y1 + y2) / 2) + this.randomInt(-2, 2)));
                this.carveVertical(y1, midY, x1);
                this.carveHorizontal(x1, x2, midY);
                this.carveVertical(midY, y2, x2);
            }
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
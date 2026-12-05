(function (root) {
    "use strict";

    const WALL = 0;
    const FLOOR = 1;
    const FLOOR_VARIANTS = 3;

    class SeededRandom {
        constructor(seed) { this.state = (Number(seed) >>> 0) || 0x6D2B79F5; }
        next() {
            let t = this.state += 0x6D2B79F5;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        }
        int(min, max) { return min + Math.floor(this.next() * (max - min + 1)); }
        pick(items) { return items[this.int(0, items.length - 1)]; }
    }

    class DisjointSet {
        constructor(size) {
            this.parent = Array.from({ length: size }, (_, i) => i);
            this.rank = new Uint8Array(size);
        }
        find(x) {
            while (this.parent[x] !== x) {
                this.parent[x] = this.parent[this.parent[x]];
                x = this.parent[x];
            }
            return x;
        }
        union(a, b) {
            a = this.find(a); b = this.find(b);
            if (a === b) return false;
            if (this.rank[a] < this.rank[b]) [a, b] = [b, a];
            this.parent[b] = a;
            if (this.rank[a] === this.rank[b]) this.rank[a]++;
            return true;
        }
    }

    class DungeonGenerator {
        constructor(gridWidth, gridHeight, minRoomSize, maxRoomSize, options) {
            this.gridWidth = Math.max(32, Math.floor(gridWidth));
            this.gridHeight = Math.max(24, Math.floor(gridHeight));
            this.minRoomSize = Math.max(7, Math.floor(minRoomSize || 8));
            this.maxRoomSize = Math.max(this.minRoomSize + 1, Math.floor(maxRoomSize || 14));
            this.options = options || {};
            this.seed = (this.options.seed == null
                ? (Date.now() ^ Math.floor(Math.random() * 0xFFFFFFFF))
                : Number(this.options.seed)) >>> 0;
            this.rng = new SeededRandom(this.seed);
            this.grid = [];
            this.rooms = [];
            this.connections = [];
            this.startRoom = null;
            this.portalRoom = null;
        }

        generate() {
            this.grid = Array.from({ length: this.gridHeight }, () => Array(this.gridWidth).fill(WALL));
            this.rooms = [];
            this.connections = [];

            const leaves = [];
            this.splitArea(1, 1, this.gridWidth - 2, this.gridHeight - 2, leaves, 0);
            for (const leaf of leaves) {
                const room = this.createRoom(leaf);
                if (room) this.rooms.push(room);
            }
            if (this.rooms.length < 6) this.addFallbackRooms(6 - this.rooms.length);

            this.rooms.sort((a, b) => (a.x + a.y) - (b.x + b.y) || a.y - b.y || a.x - b.x);
            this.rooms.forEach((room, index) => { room.id = index; });
            this.connectRooms();
            this.carveAllConnections();

            this.startRoom = this.rooms[0];
            const startCell = this.roomCenter(this.startRoom);
            const distances = this.floodFill(startCell.x, startCell.y);

            let farthestRoom = null;
            let farthestDistance = -1;
            for (const room of this.rooms) {
                if (room === this.startRoom) continue;
                const center = this.roomCenter(room);
                const distance = distances[center.y * this.gridWidth + center.x];
                if (distance > farthestDistance) {
                    farthestDistance = distance;
                    farthestRoom = room;
                }
            }
            this.portalRoom = farthestRoom || this.rooms[this.rooms.length - 1];
            this.startRoom.role = "start";
            this.portalRoom.role = "portal";

            const portalCell = this.roomCenter(this.portalRoom);
            const tileSize = Number(this.options.tileSize) || 40;
            const portal = {
                x: (portalCell.x + 0.5) * tileSize,
                y: (portalCell.y + 0.5) * tileSize,
                tileX: portalCell.x,
                tileY: portalCell.y
            };
            const start = this.roomCenter(this.startRoom);
            const playerWidth = Number(this.options.playerWidth) || 48;
            const playerHeight = Number(this.options.playerHeight) || 48;
            const spawn = {
                x: (start.x + 0.5) * tileSize - playerWidth / 2,
                y: (start.y + 0.5) * tileSize - playerHeight / 2
            };

            return {
                grid: this.grid,
                rooms: this.rooms,
                connections: this.connections,
                portal,
                startRoom: this.startRoom,
                portalRoom: this.portalRoom,
                seed: this.seed,
                stats: this.collectStats(distances, farthestDistance),
                startTile: start,
                spawn
            };
        }

        splitArea(x, y, w, h, leaves, depth) {
            const minLeaf = 12;
            const maxLeafW = 24;
            const maxLeafH = 20;
            const canVertical = w >= minLeaf * 2 + 2 && w > maxLeafW;
            const canHorizontal = h >= minLeaf * 2 + 2 && h > maxLeafH;

            if ((!canVertical && !canHorizontal) || depth >= 8) {
                leaves.push({ x, y, w, h });
                return;
            }

            let vertical;
            if (canVertical && canHorizontal) {
                const vScore = w / maxLeafW;
                const hScore = h / maxLeafH;
                vertical = Math.abs(vScore - hScore) < 0.25
                    ? this.rng.next() < 0.5
                    : vScore > hScore;
            } else {
                vertical = canVertical;
            }

            if (vertical) {
                const cut = this.random(minLeaf, w - minLeaf);
                this.splitArea(x, y, cut, h, leaves, depth + 1);
                this.splitArea(x + cut, y, w - cut, h, leaves, depth + 1);
            } else {
                const cut = this.random(minLeaf, h - minLeaf);
                this.splitArea(x, y, w, cut, leaves, depth + 1);
                this.splitArea(x, y + cut, w, h - cut, leaves, depth + 1);
            }
        }

        createRoom(leaf) {
            const margin = 1;
            const availableW = leaf.w - margin * 2;
            const availableH = leaf.h - margin * 2;
            if (availableW < this.minRoomSize || availableH < this.minRoomSize) return null;

            let minW = this.minRoomSize;
            let maxW = Math.min(this.maxRoomSize, availableW);
            let minH = this.minRoomSize;
            let maxH = Math.min(this.maxRoomSize, availableH);
            const shape = this.rng.pick(["rectangle", "chamfered", "octagonal", "hall", "sanctum"]);

            if (shape === "hall") {
                if (availableW >= availableH) {
                    minW = Math.min(availableW, this.minRoomSize + 3);
                    maxW = Math.min(availableW, this.maxRoomSize + 2);
                    maxH = Math.min(maxH, Math.max(this.minRoomSize, 10));
                } else {
                    minH = Math.min(availableH, this.minRoomSize + 3);
                    maxH = Math.min(availableH, this.maxRoomSize + 2);
                    maxW = Math.min(maxW, Math.max(this.minRoomSize, 10));
                }
            }

            const w = this.random(minW, Math.max(minW, maxW));
            const h = this.random(minH, Math.max(minH, maxH));
            const x = leaf.x + margin + this.random(0, Math.max(0, availableW - w));
            const y = leaf.y + margin + this.random(0, Math.max(0, availableH - h));
            const room = {
                id: -1, x, y, w, h, shape,
                theme: this.rng.pick(["chamber", "hall", "crypt", "shrine", "armory", "library"]),
                centerX: x + Math.floor(w / 2),
                centerY: y + Math.floor(h / 2)
            };
            this.carveRoom(room);
            return room;
        }

        addFallbackRooms(count) {
            const candidates = [];
            for (let y = 2; y < this.gridHeight - this.minRoomSize - 1; y += this.minRoomSize + 2) {
                for (let x = 2; x < this.gridWidth - this.minRoomSize - 1; x += this.minRoomSize + 2) {
                    const w = Math.min(this.minRoomSize + 2, this.gridWidth - x - 2);
                    const h = Math.min(this.minRoomSize + 2, this.gridHeight - y - 2);
                    if (w >= this.minRoomSize && h >= this.minRoomSize) candidates.push({ x, y, w, h });
                }
            }
            for (const rect of candidates) {
                if (count <= 0) break;
                const overlaps = this.rooms.some(r =>
                    rect.x < r.x + r.w + 2 && rect.x + rect.w + 2 > r.x &&
                    rect.y < r.y + r.h + 2 && rect.y + rect.h + 2 > r.y
                );
                if (overlaps) continue;
                const room = this.createRoom(rect);
                if (room) { this.rooms.push(room); count--; }
            }
        }

        carveRoom(room) {
            const cut = room.shape === "octagonal" ? 3 : 2;
            for (let y = room.y; y < room.y + room.h; y++) {
                for (let x = room.x; x < room.x + room.w; x++) {
                    const lx = x - room.x, ly = y - room.y;
                    const rx = room.w - 1 - lx, by = room.h - 1 - ly;
                    let inside = true;
                    if (room.shape === "chamfered" || room.shape === "octagonal") {
                        if (lx < cut && ly < cut && lx + ly < cut - 1) inside = false;
                        if (rx < cut && ly < cut && rx + ly < cut - 1) inside = false;
                        if (lx < cut && by < cut && lx + by < cut - 1) inside = false;
                        if (rx < cut && by < cut && rx + by < cut - 1) inside = false;
                    }
                    if (inside) {
                        this.grid[y][x] = room.shape === "sanctum" && (lx + ly) % 5 === 0
                            ? 2
                            : this.random(0, FLOOR_VARIANTS - 1) + FLOOR;
                    }
                }
            }
        }

        connectRooms() {
            const edges = [];
            for (let i = 0; i < this.rooms.length; i++) {
                for (let j = i + 1; j < this.rooms.length; j++) {
                    const a = this.roomCenter(this.rooms[i]);
                    const b = this.roomCenter(this.rooms[j]);
                    const distance = Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
                    edges.push({ a: i, b: j, distance, tie: this.rng.next() * 0.01 });
                }
            }
            edges.sort((a, b) => (a.distance + a.tie) - (b.distance + b.tie));

            const dsu = new DisjointSet(this.rooms.length);
            const chosen = new Set();
            for (const edge of edges) {
                if (dsu.union(edge.a, edge.b)) {
                    this.connections.push({ a: edge.a, b: edge.b, distance: edge.distance, kind: "tree" });
                    chosen.add(edge.a + ":" + edge.b);
                }
            }

            const extras = edges.filter(e => !chosen.has(e.a + ":" + e.b));
            const extraBudget = Math.max(1, Math.floor(this.rooms.length * 0.22));
            let added = 0;
            for (const edge of extras) {
                if (added >= extraBudget) break;
                const nearEnough = edge.distance <= Math.max(this.gridWidth, this.gridHeight) * 0.72;
                if (nearEnough && this.rng.next() < 0.34) {
                    this.connections.push({ a: edge.a, b: edge.b, distance: edge.distance, kind: "loop" });
                    added++;
                }
            }
            if (added === 0 && extras.length) {
                const candidate = extras.find(e => e.distance <= Math.max(this.gridWidth, this.gridHeight));
                if (candidate) this.connections.push({ a: candidate.a, b: candidate.b, distance: candidate.distance, kind: "loop" });
            }
        }

        carveAllConnections() {
            for (const edge of this.connections) {
                this.carveCorridor(this.roomCenter(this.rooms[edge.a]), this.roomCenter(this.rooms[edge.b]), 3, this.rng.next() < 0.5);
            }
        }

        carveCorridor(a, b, width, horizontalFirst) {
            const half = Math.floor(width / 2);
            const horizontal = (x1, x2, y) => {
                for (let x = Math.min(x1, x2); x <= Math.max(x1, x2); x++) {
                    for (let oy = -half; oy <= half; oy++) this.setFloor(x, y + oy);
                }
            };
            const vertical = (y1, y2, x) => {
                for (let y = Math.min(y1, y2); y <= Math.max(y1, y2); y++) {
                    for (let ox = -half; ox <= half; ox++) this.setFloor(x + ox, y);
                }
            };
            if (horizontalFirst) {
                horizontal(a.x, b.x, a.y);
                vertical(a.y, b.y, b.x);
            } else {
                vertical(a.y, b.y, a.x);
                horizontal(a.x, b.x, b.y);
            }
        }

        setFloor(x, y) {
            if (x <= 0 || y <= 0 || x >= this.gridWidth - 1 || y >= this.gridHeight - 1) return;
            this.grid[y][x] = FLOOR;
        }

        roomCenter(room) {
            return { x: room.x + Math.floor(room.w / 2), y: room.y + Math.floor(room.h / 2) };
        }

        random(min, max) { return this.rng.int(min, max); }

        floodFill(startX, startY) {
            const total = this.gridWidth * this.gridHeight;
            const distances = new Int32Array(total);
            distances.fill(-1);
            const queue = new Int32Array(total);
            let head = 0, tail = 0;
            const startIndex = startY * this.gridWidth + startX;
            if (!this.isFloor(startX, startY)) return distances;
            distances[startIndex] = 0;
            queue[tail++] = startIndex;

            while (head < tail) {
                const index = queue[head++];
                const x = index % this.gridWidth;
                const y = Math.floor(index / this.gridWidth);
                for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
                    const nx = x + dx, ny = y + dy;
                    if (nx <= 0 || ny <= 0 || nx >= this.gridWidth - 1 || ny >= this.gridHeight - 1) continue;
                    const ni = ny * this.gridWidth + nx;
                    if (distances[ni] !== -1 || !this.isFloor(nx, ny)) continue;
                    distances[ni] = distances[index] + 1;
                    queue[tail++] = ni;
                }
            }
            return distances;
        }

        isFloor(x, y) {
            return y >= 0 && y < this.gridHeight && x >= 0 && x < this.gridWidth && this.grid[y][x] !== WALL;
        }

        collectStats(distances, portalDistance) {
            let floorTiles = 0, reachableTiles = 0;
            for (let y = 0; y < this.gridHeight; y++) {
                for (let x = 0; x < this.gridWidth; x++) {
                    if (this.grid[y][x] !== WALL) {
                        floorTiles++;
                        if (distances[y * this.gridWidth + x] >= 0) reachableTiles++;
                    }
                }
            }
            return {
                roomCount: this.rooms.length,
                connectionCount: this.connections.length,
                loopCount: this.connections.filter(c => c.kind === "loop").length,
                floorTiles, reachableTiles,
                portalDistanceTiles: portalDistance
            };
        }

        static isAabbWalkable(grid, x, y, width, height, tileSize) {
            const epsilon = 0.01;
            const minX = Math.floor((x + epsilon) / tileSize);
            const minY = Math.floor((y + epsilon) / tileSize);
            const maxX = Math.floor((x + width - epsilon) / tileSize);
            const maxY = Math.floor((y + height - epsilon) / tileSize);
            for (let ty = minY; ty <= maxY; ty++) {
                for (let tx = minX; tx <= maxX; tx++) {
                    if (!grid[ty] || grid[ty][tx] == null || grid[ty][tx] === WALL) return false;
                }
            }
            return true;
        }

        static validatePlayerRoute(result, playerWidth, playerHeight, tileSize) {
            const grid = result.grid;
            const gridWidth = grid[0].length;
            const gridHeight = grid.length;
            const worldWidth = gridWidth * tileSize;
            const worldHeight = gridHeight * tileSize;
            const startX = result.spawn.x;
            const startY = result.spawn.y;
            const step = 8;

            if (!DungeonGenerator.isAabbWalkable(grid, startX, startY, playerWidth, playerHeight, tileSize)) {
                return { reachable: false, visited: 0, spawnWalkable: false };
            }

            const minCol = Math.ceil(-startX / step);
            const maxCol = Math.floor((worldWidth - playerWidth - startX) / step);
            const minRow = Math.ceil(-startY / step);
            const maxRow = Math.floor((worldHeight - playerHeight - startY) / step);
            const cols = maxCol - minCol + 1;
            const rows = maxRow - minRow + 1;
            const startCol = -minCol;
            const startRow = -minRow;
            const total = cols * rows;
            const seen = new Uint8Array(total);
            const queue = new Int32Array(total);
            const startIndex = startRow * cols + startCol;
            let head = 0, tail = 0;
            seen[startIndex] = 1;
            queue[tail++] = startIndex;

            while (head < tail) {
                const index = queue[head++];
                const col = index % cols;
                const row = Math.floor(index / cols);
                const x = startX + (col - startCol) * step;
                const y = startY + (row - startRow) * step;
                const centerX = x + playerWidth / 2;
                const centerY = y + playerHeight / 2;

                if (Math.hypot(centerX - result.portal.x, centerY - result.portal.y) <= tileSize * 0.75) {
                    return { reachable: true, visited: tail, spawnWalkable: true };
                }

                const neighbors = [index - 1, index + 1, index - cols, index + cols];
                for (let n = 0; n < neighbors.length; n++) {
                    const next = neighbors[n];
                    if (next < 0 || next >= total || seen[next]) continue;
                    const nextCol = next % cols;
                    const nextRow = Math.floor(next / cols);
                    if (Math.abs(nextCol - col) + Math.abs(nextRow - row) !== 1) continue;

                    const nextX = startX + (nextCol - startCol) * step;
                    const nextY = startY + (nextRow - startRow) * step;
                    if (!DungeonGenerator.isAabbWalkable(grid, nextX, nextY, playerWidth, playerHeight, tileSize)) continue;
                    seen[next] = 1;
                    queue[tail++] = next;
                }
            }
            return { reachable: false, visited: tail, spawnWalkable: true };
        }
    }

    if (typeof module !== "undefined" && module.exports) module.exports = { DungeonGenerator };
    root.DungeonGenerator = DungeonGenerator;
})(typeof globalThis !== "undefined" ? globalThis : this);

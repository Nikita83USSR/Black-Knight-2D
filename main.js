/**
 * Knight RPG - Main Entry Point
 * Version: 2.0 (Tile-based & Camera System)
 */

const canvas = document.getElementById('gameCanvas');
const TILE_SIZE = 40;
const GRID_WIDTH = Math.ceil(window.innerWidth / TILE_SIZE);
const GRID_HEIGHT = Math.ceil(window.innerHeight / TILE_SIZE);
const ctx = canvas.getContext('2d');

// UI Elements
const hpFill = document.getElementById('hp-fill');
const goldDisplay = document.getElementById('gold-count');
const menuScreen = document.getElementById('menu-screen');
const startBtn = document.getElementById('start-btn');

ctx.imageSmoothingEnabled = false;

/**
 * DungeonGenerator - BSP based generation
 */
class DungeonGenerator {
    constructor(gridWidth, gridHeight, minRoomSize, maxRoomSize) {
        this.gridWidth = gridWidth;
        this.gridHeight = gridHeight;
        this.minRoomSize = minRoomSize;
        this.maxRoomSize = maxRoomSize;
        this.grid = [];
        this.rooms = [];
    }

    generate() {
        // 1. Init Grid (0: wall, 1: floor)
        this.grid = Array(this.gridHeight).fill().map(() => Array(this.gridWidth).fill(0));
        this.rooms = [];

        const rects = this.splitArea(0, 0, this.gridWidth, this.gridHeight, 4);

        for (const rect of rects) {
            if (rect.w < this.minRoomSize * 2 || rect.h < this.minRoomSize * 2) continue;

            const w = Math.floor(Math.random() * (rect.w - this.minRoomSize)) + this.minRoomSize;
            const h = Math.floor(Math.random() * (rect.h - this.minRoomSize)) + this.minRoomSize;
            if (w < this.minRoomSize || h < this.minRoomSize) continue;

            const x = rect.x + Math.floor((rect.w - w) / 2);
            const y = rect.y + Math.floor((rect.h - h) / 2);

            this.rooms.push({ x, y, w, h });

            for (let ry = y; ry < y + h; ry++) {
                for (let rx = x; rx < x + w; rx++) {
                    if (rx >= 0 && rx < this.gridWidth && ry >= 0 && ry < this.gridHeight) {
                        this.grid[ry][rx] = 1; // Floor
                    }
                }
            }
        }

        // Ensure at least one room exists for safety
        if (this.rooms.length === 0) {
             const w = Math.min(this.gridWidth - 2, this.maxRoomSize);
             const h = Math.min(this.gridHeight - 2, this.minRoomSize + 5);
             this.rooms.push({ x: 1, y: 1, w, h });
             for (let ry = 1; ry < 1+h; ry++) {
                 for (let rx = 1; rx < 1+w; rx++) {
                     if(ry < this.gridHeight && rx < this.gridWidth) this.grid[ry][rx] = 1;
                 }
             }
        }

        // 4. Connect rooms with corridors (Guaranteed path via sequential L-shape)
        for (let i = 0; i < this.rooms.length - 1; i++) {
            this.carveCorridor(this.rooms[i], this.rooms[i+1]);
        }

        const startRoom = this.rooms[0];
        const portalRoom = this.rooms[this.rooms.length - 1];
        const portalPos = {
            x: (portalRoom.x + Math.floor(portalRoom.w / 2)) * TILE_SIZE,
            y: (portalRoom.y + Math.floor(portalRoom.h / 2)) * TILE_SIZE
        };

        return {
            grid: this.grid,
            portal: portalPos,
            startRoom: startRoom
        };
    }

    splitArea(x, y, w, h, depth) {
        const rects = [];
        if (depth <= 0 || w < this.minRoomSize * 3 || h < this.minRoomSize * 3) {
            rects.push({ x, y, w, h });
            return rects;
        }

        const splitHorizontal = Math.random() > 0.5;
        if (splitHorizontal) {
            const splitH = Math.floor(Math.random() * (h - this.minRoomSize * 3)) + this.minRoomSize;
            rects.push(...this.splitArea(x, y, w, splitH, depth - 1));
            rects.push(...this.splitArea(x, y + splitH, w, h - splitH, depth - 1));
        } else {
            const splitW = Math.floor(Math.random() * (w - this.minRoomSize * 3)) + this.minRoomSize;
            rects.push(...this.splitArea(x, y, splitW, h, depth - 1));
            rects.push(...this.splitArea(x + splitW, y, w - splitW, h, depth - 1));
        }
        return rects;
    }

    carveCorridor(roomA, roomB) {
        let x = Math.floor(roomA.x + roomA.w / 2);
        let y = Math.floor(roomA.y + roomA.h / 2);
        const targetX = Math.floor(roomB.x + roomB.w / 2);
        const targetY = Math.floor(roomB.y + roomB.h / 2);

        while (x !== targetX) {
            this.grid[y][x] = 1;
            if (targetX > x) x++; else if (targetX < x) x--;
        }
        while (y !== targetY) {
            this.grid[y][x] = 1;
            if (targetY > y) y++; else if (targetY < y) y--;
        }
    }
}

// Game State
const gameState = {
    running: false,
    gold: 0,
    lastTime: 0,
    player: {
        x: 200,
        y: 200,
        width: 48,
        height: 48,
        vx: 0,
        vy: 0,
        moveSpeed: 300,
        hp: 100,
        maxHp: 100,
        color: '#ffffff',
        currentAnimation: 'idle',
        currentFrame: 0,
        animTime: 0,
        isAttacking: false,
        isShielding: false,
        facing: 1,
        animations: {
            idle: { frames: [], length: 4, speed: 200 },
            walk: { frames: [], length: 4, speed: 60 },
            attack: { frames: [], length: 4, speed: 80 },
            shield: { frames: [], length: 4, speed: 200 }
        }
    },
    keys: {},
    grid: [], // Using grid for collision instead of walls
    portal: null,
    startRoom: null,
    camera: { x: 0, y: 0 }
};

// Initialize Dungeon (in tiles)
const dungeon = new DungeonGenerator(Math.floor(window.innerWidth / TILE_SIZE), Math.floor(window.innerHeight / TILE_SIZE), 6, 12);
const dungeonData = dungeon.generate();
gameState.grid = dungeonData.grid;
gameState.portal = dungeonData.portal;
gameState.startRoom = dungeonData.startRoom;

// Spawn player in the center of the first room (guaranteed)
if (gameState.startRoom) {
    const sr = gameState.startRoom;
    gameState.player.x = sr.x * TILE_SIZE + sr.w * TILE_SIZE / 2 - gameState.player.width / 2;
    gameState.player.y = sr.y * TILE_SIZE + sr.h * TILE_SIZE / 2 - gameState.player.height / 2;
}

// Sprite Manager
const SpriteManager = {
    sheet: new Image(),
    sheet_url: 'assets/knight.png',
    init() {
        this.sheet.src = this.sheet_url;
        this.sheet.onload = () => this.loadAnimations();
    },
    loadAnimations() {
        const fW = 64, fH = 64;
        gameState.player.animations.idle.frames = [{x:0,y:0,w:fW,h:fH},{x:64,y:0,w:fW,h:fH},{x:128,y:0,w:fW,h:fH},{x:192,y:0,w:fW,h:fH}];
        gameState.player.animations.idle.length = 4;

        gameState.player.animations.walk.frames = [{x:0,y:64,w:fW,h:fH},{x:64,y:64,w:fW,h:fH},{x:128,y:64,w:fW,h:fH},{x:192,y:64,w:fW,h:fH}];
        gameState.player.animations.walk.length = 4;

        gameState.player.animations.attack.frames = [{x:0,y:128,w:fW,h:fH},{x:64,y:128,w:fW,h:fH},{x:128,y:128,w:fW,h:fH},{x:192,y:128,w:fW,h:fH},{x:256,y:128,w:fW,h:fH}];
        gameState.player.animations.attack.length = 4;

        gameState.player.animations.shield.frames = [{x:0,y:192,w:fW,h:fH},{x:64,y:192,w:fW,h:fH},{x:128,y:192,w:fW,h:fH},{x:192,y:192,w:fW,h:fH}];
        gameState.player.animations.shield.length = 4;
    },
    draw(player, x, y) {
        if (!this.sheet.complete) {
            ctx.fillStyle = player.color;
            ctx.fillRect(x, y, player.width, player.height);
            return;
        }
        const anim = player.animations[player.currentAnimation];
        if (anim && anim.frames.length > 0) {
            const frame = anim.frames[player.currentFrame];
            ctx.save();
            const drawX = Math.floor(x);
            const drawY = Math.floor(y) + 2;

            if (player.facing === -1) {
                ctx.translate(drawX + player.width, drawY);
                ctx.scale(-1, 1);
                ctx.drawImage(this.sheet, frame.x, frame.y + 2, frame.w, frame.h - 4, 0, 0, player.width, player.height - 2);
            } else {
                ctx.drawImage(this.sheet, frame.x, frame.y + 2, frame.w, frame.h - 4, drawX, drawY, player.width, player.height - 2);
            }
            ctx.restore();
        } else {
            ctx.fillStyle = '#444';
            ctx.fillRect(drawX, drawY, player.width, player.height);
        }
    },
};
SpriteManager.init();

// Resize Handler
function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

// Input Handlers
window.addEventListener('keydown', (e) => {
    gameState.keys[e.code] = true;
    if (e.code === 'Space' && !gameState.player.isAttacking) {
        gameState.player.isAttacking = true;
        gameState.player.currentAnimation = 'attack';
        gameState.player.currentFrame = 0;
        gameState.player.animTime = 0;
    }
});
window.addEventListener('keyup', (e) => {
    gameState.keys[e.code] = false;
    if (e.code === 'KeyE') {
        gameState.player.isShielding = false;
        gameState.player.currentAnimation = 'idle';
    }
});

startBtn.addEventListener('click', () => {
    menuScreen.classList.add('hidden');
    gameState.running = true;
});

// Update logic
function update(timestamp) {
    if (!gameState.running) return;

    let dt = timestamp - gameState.lastTime;
    gameState.lastTime = timestamp;
    dt = Math.min(dt, 100);

    const p = gameState.player;

    // Movement & Collision (Grid-based)
    if (!p.isAttacking && !p.isShielding) {
        p.vx = 0;
        p.vy = 0;
        if (gameState.keys['KeyW']) p.vy -= 1;
        if (gameState.keys['KeyS']) p.vy += 1;
        if (gameState.keys['KeyA']) p.vx -= 1;
        if (gameState.keys['KeyD']) p.vx += 1;

        const getTileAt = (x, y) => {
            const tx = Math.floor(x / TILE_SIZE);
            const ty = Math.floor(y / TILE_SIZE);
            if (tx < 0 || tx >= GRID_WIDTH || ty < 0 || ty >= GRID_HEIGHT) return 0; // Boundary is wall
            return gameState.grid[ty][tx];
        };

        const checkCollision = (nx, ny) => {
            const points = [
                {x: nx + 4, y: ny + 4},
                {x: nx + p.width - 8, y: ny + 4},
                {x: nx + 4, y: ny + p.height - 8},
                {x: nx + p.width - 8, y: ny + p.height - 8}
            ];
            return points.some(pt => getTileAt(pt.x, pt.y) === 0);
        };

        if (p.vx !== 0 || p.vy !== 0) {
            const mag = Math.hypot(p.vx, p.vy);
            p.vx /= mag; p.vy /= mag;

            let nextX = p.x + (p.vx * p.moveSpeed * dt / 1000);
            if (!checkCollision(nextX, p.y)) {
                p.x = nextX;
                if (p.vx !== 0) p.facing = p.vx > 0 ? 1 : -1;
            }

            let nextY = p.y + (p.vy * p.moveSpeed * dt / 1000);
            if (!checkCollision(p.x, nextY)) {
                p.y = nextY;
            }
        }
        p.currentAnimation = (p.vx !== 0 || p.vy !== 0) ? 'walk' : 'idle';
    }

    // Animation Update
    const anim = p.animations[p.currentAnimation];
    if (anim && anim.frames.length > 0) {
        p.animTime += dt;
        if (p.animTime > anim.speed) {
            p.currentFrame++;
            if (p.currentFrame >= anim.length) {
                p.currentFrame = 0;
                if (p.isAttacking) { p.isAttacking = false; p.currentAnimation = 'idle'; }
            }
            p.animTime = 0;
        }
    }

    // Camera Follow Player
    gameState.camera.x = -p.x + canvas.width / 2 - p.width / 2;
    gameState.camera.y = -p.y + canvas.height / 2 - p.height / 2;

    // Portal Detection (100% path guaranteed by BSP corridors)
    if (gameState.portal) {
        const dist = Math.hypot(p.x - gameState.portal.x, p.y - gameState.portal.y);
        if (dist < 40) {
            alert("Уровень пройден! Вы победили!");
            location.reload();
        }
    }

    hpFill.style.width = `${(p.hp / p.maxHp) * 100}%`;
    goldDisplay.innerText = gameState.gold;
}

// Draw logic
function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(gameState.camera.x, gameState.camera.y);

    // 1. Draw Ground and Walls from Grid
    for (let ry = 0; ry < GRID_HEIGHT; ry++) {
        for (let rx = 0; rx < GRID_WIDTH; rx++) {
            if (gameState.grid[ry][rx] === 1) {
                ctx.fillStyle = '#222'; // Floor
            } else {
                ctx.fillStyle = '#555'; // Wall
            }
            // Use +0.5 to prevent tiny gaps between tiles due to float rounding
            ctx.fillRect(rx * TILE_SIZE, ry * TILE_SIZE, TILE_SIZE + 0.5, TILE_SIZE + 0.5);
        }
    }

    // 2. Draw Portal (on top of floor)
    if (gameState.portal) {
        ctx.fillStyle = 'purple';
        ctx.shadowBlur = 15; ctx.shadowColor = 'purple';
        ctx.fillRect(gameState.portal.x - 20, gameState.portal.y - 20, 40, 40);
        ctx.shadowBlur = 0;
    }

    // 3. Draw Player (on top)
    SpriteManager.draw(gameState.player, Math.floor(gameState.player.x), Math.floor(gameState.player.y));

    ctx.restore();

    // Debug Overlay (Fixed position on screen)
    ctx.fillStyle = 'white';
    ctx.font = '14px monospace';
    ctx.fillText(`Cam Offset: ${Math.round(gameState.camera.x)}, ${Math.round(gameState.camera.y)}`, 20, canvas.height - 30);
}

// Main Loop
function gameLoop(timestamp) {
    update(timestamp);
    draw();
    requestAnimationFrame(gameLoop);
}

// Start the loop
requestAnimationFrame(gameLoop);

/**
 * Black Knight 2D - Main Entry Point
 * Procedural dungeon generation is isolated in dungeon-generator.js.
 */

const canvas = document.getElementById('gameCanvas');
const TILE_SIZE = 40;
// The world is deliberately larger than the viewport so exploration matters.
const GRID_WIDTH = Math.max(64, Math.ceil(window.innerWidth / TILE_SIZE) * 2);
const GRID_HEIGHT = Math.max(42, Math.ceil(window.innerHeight / TILE_SIZE) * 2);
const ctx = canvas.getContext('2d');

// UI Elements
const hpFill = document.getElementById('hp-fill');
const goldDisplay = document.getElementById('gold-count');
const menuScreen = document.getElementById('menu-screen');
const startBtn = document.getElementById('start-btn');

ctx.imageSmoothingEnabled = false;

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
    grid: [],
    rooms: [],
    connections: [],
    portal: null,
    startRoom: null,
    dungeonSeed: 0,
    camera: { x: 0, y: 0 }
};

// Generate one reproducible dungeon. Keep the seed in the HUD/debug readout
// so a problematic layout can be recreated exactly.
const dungeonSeed = (Date.now() ^ Math.floor(Math.random() * 0x100000000)) >>> 0;
const dungeon = new DungeonGenerator(GRID_WIDTH, GRID_HEIGHT, {
    seed: dungeonSeed,
    tileSize: TILE_SIZE
});
const dungeonData = dungeon.generate();
gameState.grid = dungeonData.grid;
gameState.rooms = dungeonData.rooms;
gameState.connections = dungeonData.connections;
gameState.portal = dungeonData.portal;
gameState.startRoom = dungeonData.startRoom;
gameState.dungeonSeed = dungeonData.seed;

// Spawn exactly at the center of the safe starting room.
if (gameState.startRoom) {
    const sr = gameState.startRoom;
    gameState.player.x = (sr.cx + 0.5) * TILE_SIZE - gameState.player.width / 2;
    gameState.player.y = (sr.cy + 0.5) * TILE_SIZE - gameState.player.height / 2;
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
            ctx.fillRect(Math.floor(x), Math.floor(y), player.width, player.height);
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

    // Test the complete inset collision rectangle, not just four corner points.
    // Corridors are generated three tiles wide, leaving comfortable clearance.
    const checkCollision = (x, y) => {
        const inset = 4;
        const left = Math.floor((x + inset) / TILE_SIZE);
        const right = Math.floor((x + p.width - inset - 0.001) / TILE_SIZE);
        const top = Math.floor((y + inset) / TILE_SIZE);
        const bottom = Math.floor((y + p.height - inset - 0.001) / TILE_SIZE);

        for (let ty = top; ty <= bottom; ty++) {
            for (let tx = left; tx <= right; tx++) {
                if (ty < 0 || ty >= GRID_HEIGHT || tx < 0 || tx >= GRID_WIDTH) return true;
                if (gameState.grid[ty][tx] !== 1) return true;
            }
        }
        return false;
    };

    // Movement & Collision (separate X/Y resolution preserves wall sliding).
    if (!p.isAttacking && !p.isShielding) {
        p.vx = 0;
        p.vy = 0;
        if (gameState.keys['KeyW']) p.vy -= 1;
        if (gameState.keys['KeyS']) p.vy += 1;
        if (gameState.keys['KeyA']) p.vx -= 1;
        if (gameState.keys['KeyD']) p.vx += 1;

        if (p.vx !== 0 || p.vy !== 0) {
            const mag = Math.hypot(p.vx, p.vy);
            p.vx /= mag;
            p.vy /= mag;

            const nextX = p.x + (p.vx * p.moveSpeed * dt / 1000);
            if (!checkCollision(nextX, p.y)) {
                p.x = nextX;
                if (p.vx !== 0) p.facing = p.vx > 0 ? 1 : -1;
            }

            const nextY = p.y + (p.vy * p.moveSpeed * dt / 1000);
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
                if (p.isAttacking) {
                    p.isAttacking = false;
                    p.currentAnimation = 'idle';
                }
            }
            p.animTime = 0;
        }
    }

    // Camera follows the player but never reveals space outside the dungeon.
    const worldWidth = GRID_WIDTH * TILE_SIZE;
    const worldHeight = GRID_HEIGHT * TILE_SIZE;
    const desiredCameraX = -p.x + canvas.width / 2 - p.width / 2;
    const desiredCameraY = -p.y + canvas.height / 2 - p.height / 2;
    gameState.camera.x = Math.min(0, Math.max(canvas.width - worldWidth, desiredCameraX));
    gameState.camera.y = Math.min(0, Math.max(canvas.height - worldHeight, desiredCameraY));

    // Portal detection uses the player's center, not the top-left corner.
    if (gameState.portal) {
        const playerCenterX = p.x + p.width / 2;
        const playerCenterY = p.y + p.height / 2;
        const dist = Math.hypot(playerCenterX - gameState.portal.x, playerCenterY - gameState.portal.y);
        if (dist < 40) {
            alert("Уровень пройден! Вы победили!");
            location.reload();
        }
    }

    hpFill.style.width = ((p.hp / p.maxHp) * 100) + "%";
    goldDisplay.innerText = gameState.gold;
}

// Draw logic: render only tiles visible through the camera.
function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(gameState.camera.x, gameState.camera.y);

    const startCol = Math.max(0, Math.floor(-gameState.camera.x / TILE_SIZE) - 1);
    const endCol = Math.min(GRID_WIDTH, Math.ceil((canvas.width - gameState.camera.x) / TILE_SIZE) + 1);
    const startRow = Math.max(0, Math.floor(-gameState.camera.y / TILE_SIZE) - 1);
    const endRow = Math.min(GRID_HEIGHT, Math.ceil((canvas.height - gameState.camera.y) / TILE_SIZE) + 1);

    for (let ry = startRow; ry < endRow; ry++) {
        for (let rx = startCol; rx < endCol; rx++) {
            const hash = (Math.imul(rx + 1, 374761393) ^ Math.imul(ry + 1, 668265263) ^ gameState.dungeonSeed) >>> 0;
            const px = rx * TILE_SIZE;
            const py = ry * TILE_SIZE;

            if (gameState.grid[ry][rx] === 1) {
                const shade = 29 + (hash % 8);
                ctx.fillStyle = "rgb(" + shade + ", " + (shade - 2) + ", " + (shade + 1) + ")";
                ctx.fillRect(px, py, TILE_SIZE + 0.5, TILE_SIZE + 0.5);
                if (hash % 19 === 0) {
                    ctx.fillStyle = 'rgba(150, 135, 140, 0.09)';
                    ctx.fillRect(px + 8 + (hash % 17), py + 9 + ((hash >>> 5) % 15), 7, 2);
                }
            } else {
                const shade = 54 + (hash % 11);
                ctx.fillStyle = "rgb(" + shade + ", " + (shade - 7) + ", " + (shade - 5) + ")";
                ctx.fillRect(px, py, TILE_SIZE + 0.5, TILE_SIZE + 0.5);
                ctx.fillStyle = 'rgba(185, 165, 165, 0.08)';
                ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, 2);
                ctx.fillStyle = 'rgba(0, 0, 0, 0.18)';
                ctx.fillRect(px + 2, py + TILE_SIZE - 4, TILE_SIZE - 4, 2);
            }
        }
    }

    // Portal is anchored in a separate, distant room.
    if (gameState.portal) {
        ctx.fillStyle = 'purple';
        ctx.shadowBlur = 18;
        ctx.shadowColor = '#9b45ff';
        ctx.beginPath();
        ctx.arc(gameState.portal.x, gameState.portal.y, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = 'rgba(205, 150, 255, 0.85)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(gameState.portal.x, gameState.portal.y, 22, 0, Math.PI * 2);
        ctx.stroke();
    }

    SpriteManager.draw(gameState.player, Math.floor(gameState.player.x), Math.floor(gameState.player.y));
    ctx.restore();

    // Seed and room count make unusual layouts reproducible during testing.
    ctx.fillStyle = 'rgba(235, 225, 225, 0.72)';
    ctx.font = '12px monospace';
    ctx.fillText("SEED " + gameState.dungeonSeed + "  |  ROOMS " + gameState.rooms.length, 18, canvas.height - 18);
}

// Main Loop
function gameLoop(timestamp) {
    update(timestamp);
    draw();
    requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);
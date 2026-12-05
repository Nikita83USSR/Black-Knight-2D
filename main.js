/**
 * Black Knight 2D - Main Entry Point
 * Procedural dungeon generation is isolated in dungeon-generator.js.
 */

const canvas = document.getElementById('gameCanvas');
const TILE_SIZE = 40;
const CAMERA_ZOOM = 2;
// The world is deliberately larger than the viewport so exploration matters.
const GRID_WIDTH = Math.max(64, Math.ceil(window.innerWidth / TILE_SIZE) * 2);
const GRID_HEIGHT = Math.max(42, Math.ceil(window.innerHeight / TILE_SIZE) * 2);
const ctx = canvas.getContext('2d');

// UI Elements
const hpFill = document.getElementById('hp-fill');
const goldDisplay = document.getElementById('gold-count');
const menuScreen = document.getElementById('menu-screen');
const mainMenuOptions = document.getElementById('main-menu-options');
const settingsScreen = document.getElementById('settings-screen');
const startBtn = document.getElementById('start-btn');
const settingsBtn = document.getElementById('settings-btn');
const backBtn = document.getElementById('back-btn');
const hud = document.getElementById('hud');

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
    camera: { x: 0, y: 0, zoom: CAMERA_ZOOM }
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

function updateCamera() {
    const p = gameState.player;
    const worldWidth = GRID_WIDTH * TILE_SIZE;
    const worldHeight = GRID_HEIGHT * TILE_SIZE;
    const desiredX = canvas.width / 2 - (p.x + p.width / 2) * CAMERA_ZOOM;
    const desiredY = canvas.height / 2 - (p.y + p.height / 2) * CAMERA_ZOOM;
    const minX = Math.min(0, canvas.width - worldWidth * CAMERA_ZOOM);
    const minY = Math.min(0, canvas.height - worldHeight * CAMERA_ZOOM);
    gameState.camera.x = Math.min(0, Math.max(minX, desiredX));
    gameState.camera.y = Math.min(0, Math.max(minY, desiredY));
    gameState.camera.zoom = CAMERA_ZOOM;
}

updateCamera();

const COLLISION_EPSILON = 0.001;
// Only the bottom 6px of the hero hitbox act as feet when contacting the upper wall.
const WALL_FOOT_COLLISION_HEIGHT = 6;

// Flat dungeon grid remains the single source of truth for gameplay collision.
function isBlockedPosition(x, y, width, height, grid = gameState.grid) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || width <= 0 || height <= 0) return true;
    const left = Math.floor((x + COLLISION_EPSILON) / TILE_SIZE);
    const right = Math.floor((x + width - COLLISION_EPSILON) / TILE_SIZE);
    const top = Math.floor((y + COLLISION_EPSILON) / TILE_SIZE);
    const bottom = Math.floor((y + height - COLLISION_EPSILON) / TILE_SIZE);

    // The whole character must remain on walkable floor. This also preserves
    // the hard outer floor boundary below the lower wall.
    for (let ty = top; ty <= bottom; ty++) {
        for (let tx = left; tx <= right; tx++) {
            if (ty < 0 || ty >= grid.length || tx < 0 || tx >= (grid[0] ? grid[0].length : 0)) return true;
            if (!grid[ty] || grid[ty][tx] !== 1) return true;
        }
    }

    // The upper wall is drawn into the room, so let the hero's body overlap
    // that art. Only the lower 6px foot strip stops at the wall face.
    // The lower wall intentionally has no extra collision: its current
    // foreground/occlusion behavior remains unchanged.
    const feetTop = y + height - Math.min(height, WALL_FOOT_COLLISION_HEIGHT);
    const feetBottom = y + height;
    const faceDepth = WALL_FACE_VISIBLE_HEIGHT;
    const firstWallRow = Math.max(0, Math.floor((feetTop - faceDepth) / TILE_SIZE));
    const lastWallRow = Math.min(grid.length - 1, Math.floor((feetBottom - COLLISION_EPSILON) / TILE_SIZE));
    for (let wallY = firstWallRow; wallY <= lastWallRow; wallY++) {
        const row = grid[wallY];
        const above = wallY > 0 ? grid[wallY - 1] : null;
        if (!row) continue;
        const faceTop = wallY * TILE_SIZE;
        const faceBottom = faceTop + faceDepth;
        if (feetTop >= faceBottom || feetBottom <= faceTop) continue;

        for (let tx = left; tx <= right; tx++) {
            if (row[tx] !== 1 || (above && above[tx] === 1)) continue;
            const cellLeft = tx * TILE_SIZE;
            const cellRight = cellLeft + TILE_SIZE;
            if (x < cellRight && x + width > cellLeft) return true;
        }
    }
    return false;
}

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

settingsBtn.addEventListener('click', () => {
    mainMenuOptions.classList.add('hidden');
    settingsScreen.classList.remove('hidden');
});

backBtn.addEventListener('click', () => {
    settingsScreen.classList.add('hidden');
    mainMenuOptions.classList.remove('hidden');
});

startBtn.addEventListener('click', () => {
    menuScreen.classList.add('hidden');
    hud.classList.remove('hidden');
    gameState.running = true;
});

// Update logic
function update(timestamp) {
    if (!gameState.running) return;

    let dt = timestamp - gameState.lastTime;
    gameState.lastTime = timestamp;
    dt = Math.min(dt, 100);

    const p = gameState.player;

    // Use the complete player footprint; no inset allows the sprite to clip
    // into a wall cap or visually climb onto the wall boundary.
    const checkCollision = (x, y) => isBlockedPosition(x, y, p.width, p.height);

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

    // Center the player at 2x zoom without exposing space outside the map.
    updateCamera();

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

// Brick wall outline is the fixed perimeter (the wall's top/cap).
// The perspective faces are then added beside it: inside for the upper wall,
// outside for the lower wall. Side walls keep only the perimeter masonry.
const WALL_DEPTH = 10;

function wallEdgesForCell(grid, tileX, tileY) {
    if (!grid[tileY] || grid[tileY][tileX] !== 1) return [];
    const isFloor = (x, y) => !!(grid[y] && grid[y][x] === 1);
    const edges = [];
    if (!isFloor(tileX, tileY - 1)) edges.push('top');
    if (!isFloor(tileX + 1, tileY)) edges.push('right');
    if (!isFloor(tileX, tileY + 1)) edges.push('bottom');
    if (!isFloor(tileX - 1, tileY)) edges.push('left');
    return edges;
}

function wallBoundaryRectForSide(tileX, tileY, side) {
    const px = tileX * TILE_SIZE;
    const py = tileY * TILE_SIZE;
    if (side === 'top') return { x: px, y: py - WALL_DEPTH, width: TILE_SIZE, height: WALL_DEPTH };
    if (side === 'bottom') return { x: px, y: py + TILE_SIZE, width: TILE_SIZE, height: WALL_DEPTH };
    if (side === 'left') return { x: px - WALL_DEPTH, y: py, width: WALL_DEPTH, height: TILE_SIZE };
    if (side === 'right') return { x: px + TILE_SIZE, y: py, width: WALL_DEPTH, height: TILE_SIZE };
    return null;
}

// The visible masonry face is taller than the 48px hero sprite; a short
// directional fade blends the far edge of each face into the surrounding dark.
const WALL_FACE_VISIBLE_HEIGHT = 64;
const WALL_FACE_FADE_HEIGHT = 36;
const WALL_BRICK_COURSE_HEIGHT = 12;

// Wall faces extend away from the flat walkable floor perimeter.
// The upper face remains inside the room and blocks the hero; its dark fade
// sits above the north boundary. The lower face is outside/below the south
// boundary and remains in the foreground pass for correct depth ordering.
function wallFaceRectForSide(tileX, tileY, side) {
    const px = tileX * TILE_SIZE;
    const py = tileY * TILE_SIZE;

    if (side === 'top') {
        const boundaryY = py;
        return {
            x: px, y: boundaryY, width: TILE_SIZE, height: WALL_FACE_VISIBLE_HEIGHT,
            fadeY: boundaryY - WALL_FACE_FADE_HEIGHT,
            visibleHeight: WALL_FACE_VISIBLE_HEIGHT, fadeHeight: WALL_FACE_FADE_HEIGHT,
            // The gradient runs down toward the upper wall line: transparent
            // at its far/northern edge and darkest where it meets the wall.
            fadeDirection: 'down', view: 'inner'
        };
    }
    if (side === 'bottom') {
        const boundaryY = py + TILE_SIZE;
        return {
            x: px, y: boundaryY, width: TILE_SIZE, height: WALL_FACE_VISIBLE_HEIGHT,
            fadeY: boundaryY + WALL_FACE_VISIBLE_HEIGHT,
            visibleHeight: WALL_FACE_VISIBLE_HEIGHT, fadeHeight: WALL_FACE_FADE_HEIGHT,
            // The gradient starts dark just beyond the lower face and fades
            // farther down, away from the playable floor.
            fadeDirection: 'up', view: 'outer'
        };
    }
    return null;
}

function drawWallBrickStrip(rect, orientation, tone, seedOffset) {
    const { x, y, width, height } = rect;
    const horizontal = orientation === 'horizontal';
    const brickLength = 20;
    const count = Math.ceil((horizontal ? width : height) / brickLength);
    ctx.fillStyle = '#111417';
    ctx.fillRect(x, y, width, height);

    for (let i = 0; i < count; i++) {
        const offset = i * brickLength;
        const bx = horizontal ? x + offset : x;
        const by = horizontal ? y : y + offset;
        const bw = horizontal ? Math.min(brickLength, width - offset) : width;
        const bh = horizontal ? height : Math.min(brickLength, height - offset);
        const hash = (
            Math.imul(Math.floor(x / TILE_SIZE) + i * 19 + 31, 374761393) ^
            Math.imul(Math.floor(y / TILE_SIZE) + seedOffset + 17, 668265263) ^
            gameState.dungeonSeed
        ) >>> 0;
        const shade = tone + (hash % 13);
        ctx.fillStyle = "rgb(" + shade + ", " + Math.max(0, shade - 2) + ", " + Math.max(0, shade - 5) + ")";
        ctx.fillRect(bx + 1, by + 1, Math.max(1, bw - 2), Math.max(1, bh - 2));

        ctx.fillStyle = 'rgba(225, 225, 225, 0.13)';
        if (horizontal) ctx.fillRect(bx + 1, by + 1, Math.max(1, bw - 2), 1);
        else ctx.fillRect(bx + 1, by + 1, 1, Math.max(1, bh - 2));

        ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
        if (horizontal) ctx.fillRect(bx + 1, by + bh - 2, Math.max(1, bw - 2), 1);
        else ctx.fillRect(bx + bw - 2, by + 1, 1, Math.max(1, bh - 2));
    }
}

function drawWallBoundary(tileX, tileY, side) {
    const rect = wallBoundaryRectForSide(tileX, tileY, side);
    if (!rect) return;
    const horizontal = side === 'top' || side === 'bottom';
    const sideOffset = side === 'top' ? 1 : side === 'bottom' ? 3 : side === 'left' ? 5 : 7;
    drawWallBrickStrip(rect, horizontal ? 'horizontal' : 'vertical', 76, sideOffset);
}

function drawPerspectiveWallFace(tileX, tileY, side) {
    const rect = wallFaceRectForSide(tileX, tileY, side);
    if (!rect) return;
    const { x, y, width, visibleHeight, fadeHeight, fadeY, fadeDirection, view } = rect;
    const inner = view === 'inner';

    // The upper face sits inside the floor footprint; the lower face sits outside it.
    ctx.fillStyle = inner ? '#25292f' : '#363c43';
    ctx.fillRect(x, y, width, visibleHeight);
    ctx.save();
    ctx.beginPath();
    ctx.rect(x, y, width, visibleHeight);
    ctx.clip();

    const brickWidth = 20;
    for (let row = 0; row < Math.ceil(visibleHeight / WALL_BRICK_COURSE_HEIGHT); row++) {
        const rowY = y + row * WALL_BRICK_COURSE_HEIGHT;
        const stagger = row % 2 ? brickWidth / 2 : 0;
        for (let col = -1; col < Math.ceil(width / brickWidth) + 1; col++) {
            const bx = x + col * brickWidth + stagger;
            const hash = (
                Math.imul(tileX + col * 17 + 31, 374761393) ^
                Math.imul(tileY + row * 23 + (inner ? 11 : 19), 668265263) ^
                gameState.dungeonSeed
            ) >>> 0;
            const shade = (inner ? 51 : 70) + (hash % 17);
            ctx.fillStyle = "rgb(" + shade + ", " + Math.max(0, shade - 2) + ", " + Math.max(0, shade - 5) + ")";
            ctx.fillRect(bx + 1, rowY + 1, brickWidth - 2, WALL_BRICK_COURSE_HEIGHT - 2);
            ctx.fillStyle = inner ? 'rgba(0, 0, 0, 0.20)' : 'rgba(230, 230, 230, 0.15)';
            ctx.fillRect(bx + 1, rowY + 1, brickWidth - 2, 1);
            ctx.fillStyle = 'rgba(0, 0, 0, 0.34)';
            ctx.fillRect(bx + 1, rowY + WALL_BRICK_COURSE_HEIGHT - 2, brickWidth - 2, 1);
        }
    }
    ctx.restore();

    // Fade sits at the far end of each wall: above the upper wall or below the lower.
    const fadeSteps = 9;
    const stepHeight = fadeHeight / fadeSteps;
    for (let step = 0; step < fadeSteps; step++) {
        const amount = (step + 1) / fadeSteps;
        const alpha = fadeDirection === 'up'
            ? 0.90 - amount * 0.82
            : 0.06 + amount * 0.90;
        ctx.fillStyle = 'rgba(5, 6, 8, ' + alpha.toFixed(3) + ')';
        ctx.fillRect(x, fadeY + step * stepHeight, width, stepHeight + 0.5);
    }
}

function drawWallCorner(tileX, tileY, horizontalSide, verticalSide) {
    const px = tileX * TILE_SIZE;
    const py = tileY * TILE_SIZE;
    const x = verticalSide === 'left' ? px - WALL_DEPTH : px + TILE_SIZE;
    const y = horizontalSide === 'top' ? py - WALL_DEPTH : py + TILE_SIZE;
    const hash = (
        Math.imul(tileX + 71, 374761393) ^
        Math.imul(tileY + 29, 668265263) ^
        gameState.dungeonSeed ^ 0x5bd1e995
    ) >>> 0;
    const tone = 76 + (hash % 13);
    drawWallBrickStrip({ x, y, width: WALL_DEPTH, height: WALL_DEPTH }, 'horizontal', tone, 23);
}

function drawWallEdge(tileX, tileY, side) {
    // Side face is laid next to the border; the original perimeter cap is drawn
    // last, so the room/corridor outline stays crisp and continuous.
    if (side === 'top' || side === 'bottom') {
        drawPerspectiveWallFace(tileX, tileY, side);
    }
    drawWallBoundary(tileX, tileY, side);
}

function drawDungeonWalls(startCol, endCol, startRow, endRow, layer) {
    const left = Math.max(0, startCol - 1);
    const right = Math.min(GRID_WIDTH, endCol + 1);
    const top = Math.max(0, startRow - 1);
    const bottom = Math.min(GRID_HEIGHT, endRow + 1);
    const frontLayer = layer === 'front';

    for (let tileY = top; tileY < bottom; tileY++) {
        for (let tileX = left; tileX < right; tileX++) {
            const edges = wallEdgesForCell(gameState.grid, tileX, tileY);
            for (const side of edges) {
                if ((side === 'bottom') === frontLayer) drawWallEdge(tileX, tileY, side);
            }
            const corners = [['top', 'left'], ['top', 'right'], ['bottom', 'left'], ['bottom', 'right']];
            for (const [horizontalSide, verticalSide] of corners) {
                const bottomCorner = horizontalSide === 'bottom';
                if (bottomCorner === frontLayer &&
                    edges.includes(horizontalSide) && edges.includes(verticalSide)) {
                    drawWallCorner(tileX, tileY, horizontalSide, verticalSide);
                }
            }
        }
    }
}

// Render only visible tiles; the player and all world objects use the same 2x transform.
function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(gameState.camera.x, gameState.camera.y);
    ctx.scale(CAMERA_ZOOM, CAMERA_ZOOM);

    const visibleLeft = -gameState.camera.x / CAMERA_ZOOM;
    const visibleTop = -gameState.camera.y / CAMERA_ZOOM;
    const visibleRight = (canvas.width - gameState.camera.x) / CAMERA_ZOOM;
    const visibleBottom = (canvas.height - gameState.camera.y) / CAMERA_ZOOM;
    ctx.fillStyle = '#07080a';
    ctx.fillRect(visibleLeft, visibleTop, visibleRight - visibleLeft, visibleBottom - visibleTop);
    const startCol = Math.max(0, Math.floor(visibleLeft / TILE_SIZE) - 1);
    const endCol = Math.min(GRID_WIDTH, Math.ceil(visibleRight / TILE_SIZE) + 1);
    const startRow = Math.max(0, Math.floor(visibleTop / TILE_SIZE) - 1);
    const endRow = Math.min(GRID_HEIGHT, Math.ceil(visibleBottom / TILE_SIZE) + 1);

    for (let ry = startRow; ry < endRow; ry++) {
        for (let rx = startCol; rx < endCol; rx++) {
            const hash = (Math.imul(rx + 1, 374761393) ^ Math.imul(ry + 1, 668265263) ^ gameState.dungeonSeed) >>> 0;
            const px = rx * TILE_SIZE;
            const py = ry * TILE_SIZE;

            if (gameState.grid[ry][rx] === 1) {
                const shade = 31 + (hash % 7);
                ctx.fillStyle = "rgb(" + shade + ", " + (shade - 1) + ", " + (shade + 1) + ")";
                ctx.fillRect(px, py, TILE_SIZE + 0.5, TILE_SIZE + 0.5);
                ctx.fillStyle = 'rgba(190, 190, 190, 0.055)';
                ctx.fillRect(px + 2, py + 2, TILE_SIZE - 4, 1);
                ctx.fillStyle = 'rgba(0, 0, 0, 0.16)';
                ctx.fillRect(px + 2, py + TILE_SIZE - 3, TILE_SIZE - 4, 1);
                if (hash % 23 === 0) {
                    ctx.fillStyle = 'rgba(170, 170, 170, 0.09)';
                    ctx.fillRect(px + 8 + (hash % 17), py + 11 + ((hash >>> 5) % 15), 6, 1);
                }
            }
        }
    }

    drawDungeonWalls(startCol, endCol, startRow, endRow, 'back');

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
    drawDungeonWalls(startCol, endCol, startRow, endRow, 'front');
    ctx.restore();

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
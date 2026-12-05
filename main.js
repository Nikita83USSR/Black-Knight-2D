/**
 * Black Knight 2D
 * Canvas runtime with deterministic, verified procedural dungeons.
 */

const canvas = document.getElementById("gameCanvas");
const ctx = canvas.getContext("2d");
const TILE_SIZE = 40;

// The dungeon is deliberately larger than the initial viewport.
const GRID_WIDTH = Math.max(96, Math.ceil(window.innerWidth / TILE_SIZE) * 2);
const GRID_HEIGHT = Math.max(54, Math.ceil(window.innerHeight / TILE_SIZE) * 2);

if (typeof DungeonGenerator === "undefined") {
    throw new Error("DungeonGenerator is missing. Load dungeon-generator.js before main.js.");
}

ctx.imageSmoothingEnabled = false;

const hpFill = document.getElementById("hp-fill");
const goldDisplay = document.getElementById("gold-count");
const menuScreen = document.getElementById("menu-screen");
const startBtn = document.getElementById("start-btn");

const gameState = {
    running: false,
    gold: 0,
    lastTime: 0,
    player: {
        x: 0,
        y: 0,
        width: 48,
        height: 48,
        vx: 0,
        vy: 0,
        moveSpeed: 300,
        hp: 100,
        maxHp: 100,
        color: "#ffffff",
        currentAnimation: "idle",
        currentFrame: 0,
        animTime: 0,
        isAttacking: false,
        isShielding: false,
        facing: 1,
        animations: {
            idle: { frames: [], length: 4, speed: 200 },
            walk: { frames: [], length: 4, speed: 90 },
            attack: { frames: [], length: 4, speed: 80 },
            shield: { frames: [], length: 4, speed: 160 }
        }
    },
    keys: Object.create(null),
    grid: [],
    rooms: [],
    dungeonSeed: 0,
    portal: null,
    startRoom: null,
    camera: { x: 0, y: 0 }
};

const dungeonData = new DungeonGenerator(
    GRID_WIDTH,
    GRID_HEIGHT,
    8,
    14,
    {
        tileSize: TILE_SIZE,
        playerWidth: gameState.player.width,
        playerHeight: gameState.player.height
    }
).generate();

gameState.grid = dungeonData.grid;
gameState.rooms = dungeonData.rooms;
gameState.portal = dungeonData.portal;
gameState.startRoom = dungeonData.startRoom;
gameState.dungeonSeed = dungeonData.seed;
gameState.player.x = dungeonData.spawn.x;
gameState.player.y = dungeonData.spawn.y;

// Decorative torches are placed only on existing walkable cells.
// They are visual-only and do not alter the generator's collision map.
const roomTorches = [];
for (const room of gameState.rooms) {
    const candidates = [
        [room.x + 2, room.y + 2],
        [room.x + room.w - 3, room.y + 2],
        [room.x + 2, room.y + room.h - 3],
        [room.x + room.w - 3, room.y + room.h - 3]
    ];
    for (let i = 0; i < candidates.length; i++) {
        const [tx, ty] = candidates[i];
        if (gameState.grid[ty] && gameState.grid[ty][tx] !== 0 && (room.id + i) % 2 === 0) {
            roomTorches.push({
                x: (tx + 0.5) * TILE_SIZE,
                y: (ty + 0.5) * TILE_SIZE,
                phase: (room.id * 17 + i * 11) % 23
            });
        }
    }
}

const startupValidation = DungeonGenerator.validatePlayerRoute(
    dungeonData,
    gameState.player.width,
    gameState.player.height,
    TILE_SIZE
);
if (!startupValidation.reachable) {
    console.error("Generated dungeon failed player-clearance validation.", {
        seed: dungeonData.seed,
        stats: dungeonData.stats
    });
} else {
    console.info("Dungeon generated and validated.", {
        seed: dungeonData.seed,
        ...dungeonData.stats
    });
}

function updateCamera() {
    const p = gameState.player;
    const worldWidth = GRID_WIDTH * TILE_SIZE;
    const worldHeight = GRID_HEIGHT * TILE_SIZE;
    const targetX = canvas.width / 2 - (p.x + p.width / 2);
    const targetY = canvas.height / 2 - (p.y + p.height / 2);
    const minX = Math.min(0, canvas.width - worldWidth);
    const minY = Math.min(0, canvas.height - worldHeight);

    gameState.camera.x = Math.max(minX, Math.min(0, targetX));
    gameState.camera.y = Math.max(minY, Math.min(0, targetY));
}

function resize() {
    canvas.width = Math.max(1, window.innerWidth);
    canvas.height = Math.max(1, window.innerHeight);
    ctx.imageSmoothingEnabled = false;
    updateCamera();
}
window.addEventListener("resize", resize);
resize();

const SpriteManager = {
    sheet: new Image(),
    sheet_url: "assets/knight.png",
    failed: false,

    init() {
        this.sheet.onload = () => {
            this.failed = false;
            this.loadAnimations();
        };
        this.sheet.onerror = () => {
            this.failed = true;
            console.error("Unable to load player sprite sheet:", this.sheet_url);
        };
        this.sheet.src = this.sheet_url;
    },

    loadAnimations() {
        const fW = 64;
        const fH = 64;
        const animations = gameState.player.animations;

        animations.idle.frames = [
            { x: 0, y: 0, w: fW, h: fH },
            { x: 64, y: 0, w: fW, h: fH },
            { x: 128, y: 0, w: fW, h: fH },
            { x: 192, y: 0, w: fW, h: fH }
        ];
        animations.walk.frames = [
            { x: 0, y: 64, w: fW, h: fH },
            { x: 64, y: 64, w: fW, h: fH },
            { x: 128, y: 64, w: fW, h: fH },
            { x: 192, y: 64, w: fW, h: fH }
        ];
        animations.attack.frames = [
            { x: 0, y: 128, w: fW, h: fH },
            { x: 64, y: 128, w: fW, h: fH },
            { x: 128, y: 128, w: fW, h: fH },
            { x: 192, y: 128, w: fW, h: fH }
        ];
        animations.shield.frames = [
            { x: 0, y: 192, w: fW, h: fH },
            { x: 64, y: 192, w: fW, h: fH },
            { x: 128, y: 192, w: fW, h: fH },
            { x: 192, y: 192, w: fW, h: fH }
        ];
    },

    draw(player, x, y) {
        const drawX = Math.floor(x);
        const drawY = Math.floor(y);

        if (!this.sheet.complete || this.sheet.naturalWidth === 0 || this.failed) {
            ctx.fillStyle = player.color;
            ctx.fillRect(drawX, drawY, player.width, player.height);
            return;
        }

        const anim = player.animations[player.currentAnimation];
        if (!anim || !anim.frames || anim.frames.length === 0) {
            ctx.fillStyle = "#aeb5c0";
            ctx.fillRect(drawX, drawY, player.width, player.height);
            return;
        }

        const frameIndex = Math.max(0, Math.min(player.currentFrame, anim.frames.length - 1));
        const frame = anim.frames[frameIndex];
        ctx.save();
        if (player.facing === -1) {
            ctx.translate(drawX + player.width, drawY);
            ctx.scale(-1, 1);
            ctx.drawImage(
                this.sheet,
                frame.x, frame.y + 2, frame.w, frame.h - 4,
                0, 0, player.width, player.height - 2
            );
        } else {
            ctx.drawImage(
                this.sheet,
                frame.x, frame.y + 2, frame.w, frame.h - 4,
                drawX, drawY + 2, player.width, player.height - 2
            );
        }
        ctx.restore();
    }
};
SpriteManager.init();

window.addEventListener("keydown", (event) => {
    const key = event.code;
    if (["Space", "ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(key)) {
        event.preventDefault();
    }
    gameState.keys[key] = true;

    if (key === "Space" && gameState.running && !gameState.player.isAttacking && !gameState.player.isShielding) {
        gameState.player.isAttacking = true;
        gameState.player.currentAnimation = "attack";
        gameState.player.currentFrame = 0;
        gameState.player.animTime = 0;
    }

    if (key === "KeyE" && gameState.running && !gameState.player.isAttacking) {
        gameState.player.isShielding = true;
        gameState.player.currentAnimation = "shield";
        gameState.player.currentFrame = 0;
        gameState.player.animTime = 0;
    }
});

window.addEventListener("keyup", (event) => {
    gameState.keys[event.code] = false;
    if (event.code === "KeyE") {
        gameState.player.isShielding = false;
        if (!gameState.player.isAttacking) {
            gameState.player.currentAnimation = "idle";
            gameState.player.currentFrame = 0;
        }
    }
});

startBtn.addEventListener("click", () => {
    menuScreen.classList.add("hidden");
    gameState.running = true;
    gameState.lastTime = performance.now();
    updateCamera();
});

function isPlayerPositionWalkable(x, y) {
    return DungeonGenerator.isAabbWalkable(
        gameState.grid,
        x,
        y,
        gameState.player.width,
        gameState.player.height,
        TILE_SIZE
    );
}

function movePlayerAxis(axis, distance) {
    if (!distance) return;
    const p = gameState.player;
    const direction = Math.sign(distance);
    let remaining = Math.abs(distance);

    // Sub-stepping prevents a fast frame from tunnelling through a wall.
    while (remaining > 0.001) {
        const step = Math.min(8, remaining) * direction;
        const nextX = axis === "x" ? p.x + step : p.x;
        const nextY = axis === "y" ? p.y + step : p.y;
        if (!isPlayerPositionWalkable(nextX, nextY)) break;
        if (axis === "x") p.x = nextX;
        else p.y = nextY;
        remaining -= Math.abs(step);
    }
}

function update(timestamp) {
    if (!gameState.running) return;

    let dt = timestamp - gameState.lastTime;
    gameState.lastTime = timestamp;
    dt = Math.min(Math.max(dt, 0), 50);

    const p = gameState.player;

    if (!p.isAttacking && !p.isShielding) {
        p.vx = 0;
        p.vy = 0;
        if (gameState.keys.KeyW || gameState.keys.ArrowUp) p.vy -= 1;
        if (gameState.keys.KeyS || gameState.keys.ArrowDown) p.vy += 1;
        if (gameState.keys.KeyA || gameState.keys.ArrowLeft) p.vx -= 1;
        if (gameState.keys.KeyD || gameState.keys.ArrowRight) p.vx += 1;

        if (p.vx !== 0 || p.vy !== 0) {
            const magnitude = Math.hypot(p.vx, p.vy);
            p.vx /= magnitude;
            p.vy /= magnitude;
            const movementX = p.vx * p.moveSpeed * dt / 1000;
            const movementY = p.vy * p.moveSpeed * dt / 1000;
            movePlayerAxis("x", movementX);
            movePlayerAxis("y", movementY);
            if (p.vx !== 0) p.facing = p.vx > 0 ? 1 : -1;
        }
        p.currentAnimation = (p.vx !== 0 || p.vy !== 0) ? "walk" : "idle";
    }

    const animation = p.animations[p.currentAnimation];
    if (animation && animation.frames.length > 0) {
        p.animTime += dt;
        if (p.animTime >= animation.speed) {
            p.animTime = 0;
            p.currentFrame++;
            if (p.currentFrame >= animation.frames.length) {
                if (p.isAttacking) {
                    p.isAttacking = false;
                    p.currentAnimation = "idle";
                }
                p.currentFrame = 0;
            }
        }
    }

    updateCamera();

    if (gameState.portal) {
        const playerCenterX = p.x + p.width / 2;
        const playerCenterY = p.y + p.height / 2;
        const distance = Math.hypot(playerCenterX - gameState.portal.x, playerCenterY - gameState.portal.y);
        if (distance < TILE_SIZE * 0.65) {
            gameState.running = false;
            alert("Уровень пройден! Вы победили!");
            location.reload();
            return;
        }
    }

    hpFill.style.width = ((p.hp / p.maxHp) * 100) + "%";
    goldDisplay.innerText = gameState.gold;
}

function drawRoomDetails(room) {
    const cx = (room.x + room.w / 2) * TILE_SIZE;
    const cy = (room.y + room.h / 2) * TILE_SIZE;
    const radius = Math.max(18, Math.min(room.w, room.h) * TILE_SIZE * 0.16);

    ctx.save();
    ctx.globalAlpha = 0.25;

    if (room.theme === "shrine") {
        ctx.strokeStyle = "#9c7ac3";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, cy, radius * 0.62, 0, Math.PI * 2);
        ctx.stroke();
        for (let i = 0; i < 8; i++) {
            const angle = i * Math.PI / 4;
            ctx.beginPath();
            ctx.moveTo(cx + Math.cos(angle) * radius * 0.68, cy + Math.sin(angle) * radius * 0.68);
            ctx.lineTo(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
            ctx.stroke();
        }
    } else if (room.theme === "sanctum" || room.role === "start" || room.role === "portal") {
        ctx.strokeStyle = "#8d6bb4";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx, cy, radius * 0.7, 0, Math.PI * 2);
        ctx.stroke();
    } else if (room.theme === "crypt") {
        ctx.strokeStyle = "#9b9aa0";
        ctx.lineWidth = 2;
        ctx.strokeRect(cx - radius * 0.45, cy - radius * 0.9, radius * 0.9, radius * 1.8);
        ctx.strokeRect(cx - radius * 0.31, cy - radius * 0.72, radius * 0.62, radius * 1.44);
        ctx.beginPath();
        ctx.moveTo(cx - radius * 0.35, cy);
        ctx.lineTo(cx + radius * 0.35, cy);
        ctx.stroke();
    } else if (room.theme === "armory") {
        ctx.strokeStyle = "#a88d6d";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(cx - radius * 0.58, cy - radius * 0.58);
        ctx.lineTo(cx + radius * 0.58, cy + radius * 0.58);
        ctx.moveTo(cx + radius * 0.58, cy - radius * 0.58);
        ctx.lineTo(cx - radius * 0.58, cy + radius * 0.58);
        ctx.stroke();
    } else if (room.theme === "library") {
        ctx.strokeStyle = "#877b6b";
        ctx.lineWidth = 2;
        for (let i = -1; i <= 1; i++) {
            ctx.strokeRect(cx - radius * 0.68, cy + i * 10 - 4, radius * 1.36, 8);
        }
    } else if (room.theme === "hall") {
        ctx.strokeStyle = "#8e887f";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(cx - radius, cy);
        ctx.lineTo(cx + radius, cy);
        ctx.moveTo(cx, cy - radius);
        ctx.lineTo(cx, cy + radius);
        ctx.stroke();
    }
    ctx.restore();
}

function drawTorch(torch, time) {
    const flicker = 0.82 + Math.sin(time * 0.006 + torch.phase) * 0.12;
    ctx.save();
    ctx.globalAlpha = 0.14 * flicker;
    ctx.fillStyle = "#e47a35";
    ctx.beginPath();
    ctx.arc(torch.x, torch.y, 34, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;
    ctx.fillStyle = "#3c2922";
    ctx.fillRect(torch.x - 4, torch.y - 4, 8, 10);
    ctx.fillStyle = "#d45b24";
    ctx.fillRect(torch.x - 3, torch.y - 10, 6, 8);
    ctx.fillStyle = "#ffd08a";
    ctx.fillRect(torch.x - 1, torch.y - 9, 2, 5);
    ctx.restore();
}

function drawFloorTile(x, y, variant) {
    const colors = ["#35343a", "#39383f", "#302f35"];
    ctx.fillStyle = colors[(variant - 1) % colors.length];
    ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
    ctx.fillStyle = "rgba(0, 0, 0, 0.10)";
    ctx.fillRect(x, y + TILE_SIZE - 2, TILE_SIZE, 2);
    ctx.fillRect(x + TILE_SIZE - 2, y, 2, TILE_SIZE);
}

function drawWallTile(x, y, gridX, gridY) {
    const colors = ["#24262c", "#292b31", "#202228"];
    const index = (gridX * 7 + gridY * 13) % colors.length;
    ctx.fillStyle = colors[index];
    ctx.fillRect(x, y, TILE_SIZE, TILE_SIZE);
    ctx.fillStyle = "rgba(160, 166, 178, 0.07)";
    ctx.fillRect(x + 1, y + 1, TILE_SIZE - 2, 2);
    ctx.fillStyle = "rgba(0, 0, 0, 0.22)";
    ctx.fillRect(x, y + TILE_SIZE - 3, TILE_SIZE, 3);
    ctx.strokeStyle = "rgba(0, 0, 0, 0.18)";
    ctx.strokeRect(x + 0.5, y + 0.5, TILE_SIZE - 1, TILE_SIZE - 1);
}

function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = "#101115";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const camera = gameState.camera;
    const left = Math.max(0, Math.floor(-camera.x / TILE_SIZE) - 1);
    const top = Math.max(0, Math.floor(-camera.y / TILE_SIZE) - 1);
    const right = Math.min(GRID_WIDTH, Math.ceil((canvas.width - camera.x) / TILE_SIZE) + 1);
    const bottom = Math.min(GRID_HEIGHT, Math.ceil((canvas.height - camera.y) / TILE_SIZE) + 1);

    ctx.save();
    ctx.translate(camera.x, camera.y);

    for (let y = top; y < bottom; y++) {
        for (let x = left; x < right; x++) {
            const tile = gameState.grid[y][x];
            const screenX = x * TILE_SIZE;
            const screenY = y * TILE_SIZE;
            if (tile === 0) drawWallTile(screenX, screenY, x, y);
            else drawFloorTile(screenX, screenY, tile);
        }
    }

    // Room-specific engravings and torch lights keep areas visually distinct.
    for (const room of gameState.rooms) {
        const roomScreenX = room.x * TILE_SIZE + camera.x;
        const roomScreenY = room.y * TILE_SIZE + camera.y;
        if (roomScreenX > canvas.width || roomScreenY > canvas.height ||
            roomScreenX + room.w * TILE_SIZE < 0 || roomScreenY + room.h * TILE_SIZE < 0) continue;
        drawRoomDetails(room);
    }
    for (const torch of roomTorches) {
        const sx = torch.x + camera.x;
        const sy = torch.y + camera.y;
        if (sx > -40 && sx < canvas.width + 40 && sy > -40 && sy < canvas.height + 40) {
            drawTorch(torch, gameState.lastTime);
        }
    }

    if (gameState.portal) {
        ctx.save();
        ctx.translate(gameState.portal.x, gameState.portal.y);
        ctx.shadowBlur = 22;
        ctx.shadowColor = "#9d55e8";
        ctx.fillStyle = "rgba(111, 45, 170, 0.24)";
        ctx.beginPath();
        ctx.arc(0, 0, 25, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;
        ctx.strokeStyle = "#b783eb";
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.ellipse(0, 0, 14, 21, 0, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
    }

    SpriteManager.draw(gameState.player, gameState.player.x, gameState.player.y);
    ctx.restore();
}

function gameLoop(timestamp) {
    update(timestamp);
    draw();
    requestAnimationFrame(gameLoop);
}

requestAnimationFrame(gameLoop);

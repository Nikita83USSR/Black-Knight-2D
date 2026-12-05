/** Black Knight — Three.js 3D game runtime. */
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

const canvas = document.getElementById('gameCanvas');
const TILE_SIZE = 40;
const WALL_DEPTH = 10;
const UPPER_WALL_OVERLAP = 18;
const WALL_HEIGHT = 48;
const COLLISION_EPSILON = 0.001;
const CAMERA_ZOOM = 2;
const dungeonWalls = globalThis.DungeonWalls;
if (!dungeonWalls) throw new Error('Dungeon wall geometry module was not loaded.');
const dungeonCollision = globalThis.DungeonCollision;
if (!dungeonCollision) throw new Error('Dungeon collision module was not loaded.');

const menuMusicPlayer = globalThis.BlackKnightMusic.createMusicPlayer({
    audioFactory: () => new Audio(),
    basePath: 'music/',
    tracks: [0],
    loopSingle: true,
    volume: 0.42
});
// Fetch the title theme as soon as the game module initializes. Playback still
// begins only inside the first real user gesture.
menuMusicPlayer.preload();
const gameMusicPlayer = globalThis.BlackKnightMusic.createMusicPlayer({
    audioFactory: () => new Audio(),
    basePath: 'music/',
    tracks: Array.from({ length: 20 }, (_, index) => index + 1),
    shuffle: true,
    volume: 0.42
});

// The intro screen is the only input target until the user makes a real
// gesture. That same trusted gesture reveals the menu and unlocks audio playback.
const introScreen = document.getElementById('intro-screen');
let introDismissed = false;
let menuMusicStarted = false;
let gameMusicStarted = false;

function startMenuMusicFromGesture() {
    if (menuMusicStarted || gameMusicStarted) return false;
    menuMusicStarted = true;
    const started = menuMusicPlayer.start();
    // Buffer one already-shuffled gameplay track while the player is in the
    // menu. prepare() never calls play(), so it does not bypass autoplay rules.
    gameMusicPlayer.prepare();
    return started;
}

function enterMainMenuFromGesture(event) {
    if (introDismissed) return;
    introDismissed = true;

    document.removeEventListener('pointerdown', enterMainMenuFromGesture, true);
    document.removeEventListener('keydown', enterMainMenuFromGesture, true);

    if (event.type === 'keydown') {
        event.preventDefault();
        event.stopImmediatePropagation();
    }
    if (event.type === 'pointerdown') {
        event.preventDefault();
        event.stopImmediatePropagation();
    }

    introScreen.classList.add('hidden');
    menuScreen.classList.remove('hidden');
    menuScreen.inert = false;
    menuScreen.setAttribute('aria-hidden', 'false');
    startMenuMusicFromGesture();
}

function startGameMusic() {
    if (gameMusicStarted) return false;
    gameMusicStarted = true;
    menuMusicPlayer.stop();
    return gameMusicPlayer.start();
}

document.addEventListener('pointerdown', enterMainMenuFromGesture, {
    capture: true,
    passive: false
});
document.addEventListener('keydown', enterMainMenuFromGesture, true);

// The world is deliberately larger than the viewport so exploration matters.
const GRID_WIDTH = Math.max(64, Math.ceil(window.innerWidth / TILE_SIZE) * 2);
const GRID_HEIGHT = Math.max(42, Math.ceil(window.innerHeight / TILE_SIZE) * 2);
// Gameplay is rendered by WebGL; no Canvas 2D context is created.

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
const dungeon = new globalThis.DungeonGenerator(GRID_WIDTH, GRID_HEIGHT, {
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

// 3D game scene — one Three.js renderer, no 2D gameplay drawing.
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
renderer.setSize(window.innerWidth, window.innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x08090c);
// Walls and floor use unlit materials: their texture must stay readable
// and must not acquire fake wall-shaped shadows from moving light sources.
const camera = new THREE.OrthographicCamera(-window.innerWidth/4, window.innerWidth/4,
    window.innerHeight/4, -window.innerHeight/4, 0.1, 5000);
const CAMERA_HEIGHT = 900;
const CAMERA_DEPTH = 520;
const CAMERA_COS_PITCH = CAMERA_HEIGHT / Math.hypot(CAMERA_HEIGHT, CAMERA_DEPTH);

gameState.player.animations.idle.frames = [0,1,2,3].map(x => ({x:x*64,y:0,w:64,h:64}));
gameState.player.animations.walk.frames = [0,1,2,3].map(x => ({x:x*64,y:64,w:64,h:64}));
gameState.player.animations.attack.frames = [0,1,2,3,4].map(x => ({x:x*64,y:128,w:64,h:64}));
gameState.player.animations.attack.length = 5;
gameState.player.animations.shield.frames = [0,1,2,3].map(x => ({x:x*64,y:192,w:64,h:64}));

const wallRuns = dungeonWalls.getRuns(
    gameState.grid, TILE_SIZE, WALL_DEPTH, UPPER_WALL_OVERLAP
);
const dungeonTextures = globalThis.DungeonTextures.createDungeonTextures(
    THREE, gameState.dungeonSeed
);

function createInstances(geometry, material, entries, name) {
    if (!entries.length) return null;
    const mesh = new THREE.InstancedMesh(geometry, material, entries.length);
    mesh.name = name;
    const dummy = new THREE.Object3D();
    entries.forEach((entry, index) => {
        dummy.position.set(entry.x, entry.y, entry.z);
        dummy.updateMatrix();
        mesh.setMatrixAt(index, dummy.matrix);
        if (entry.color) mesh.setColorAt(index, entry.color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
}

function buildDungeonScene() {
    const floorEntries = [];
    for (let tileY = 0; tileY < GRID_HEIGHT; tileY++) {
        for (let tileX = 0; tileX < GRID_WIDTH; tileX++) {
            if (gameState.grid[tileY][tileX] !== 1) continue;
            const px = tileX * TILE_SIZE;
            const pz = tileY * TILE_SIZE;
            const hash = (Math.imul(tileX + 11, 374761393) ^
                Math.imul(tileY + 7, 668265263) ^ gameState.dungeonSeed) >>> 0;
            const tone = 0.88 + (hash % 9) / 100;
            floorEntries.push({
                x: px + TILE_SIZE / 2,
                y: 0,
                z: pz + TILE_SIZE / 2,
                color: new THREE.Color(tone, tone, tone)
            });
        }
    }

    const floorGeometry = new THREE.PlaneGeometry(TILE_SIZE, TILE_SIZE);
    floorGeometry.rotateX(-Math.PI / 2);
    createInstances(
        floorGeometry,
        new THREE.MeshBasicMaterial({
            map: dungeonTextures.floor,
            color: 0xffffff,
            vertexColors: true
        }),
        floorEntries,
        'Walkable floor tiles'
    );

    // Each run is one straight solid box. The upper edge has a shallow
    // 18px overlap into the room; the lower edge stays wholly outside it.
    for (const run of wallRuns) {
        const texture = dungeonTextures.wall.clone();
        texture.wrapS = THREE.RepeatWrapping;
        texture.repeat.set(run.length / TILE_SIZE, 1);
        texture.needsUpdate = true;

        const geometry = run.orientation === 'horizontal'
            ? new THREE.BoxGeometry(run.length, WALL_HEIGHT, run.depth)
            : new THREE.BoxGeometry(run.depth, WALL_HEIGHT, run.length);
        const wall = new THREE.Mesh(
            geometry,
            new THREE.MeshBasicMaterial({ map: texture, color: 0xffffff })
        );
        wall.name = 'Straight ' + run.side + ' wall ' + run.startTile + '-' + run.endTile;
        wall.position.set(run.centerX, WALL_HEIGHT / 2, run.centerZ);
        wall.userData.wallRun = {
            side: run.side,
            startTile: run.startTile,
            endTile: run.endTile
        };
        scene.add(wall);
    }
}
buildDungeonScene();

const playerTexture=new THREE.TextureLoader().load('assets/knight.png',texture=>{
    texture.colorSpace=THREE.SRGBColorSpace;
    texture.magFilter=THREE.NearestFilter;
    texture.minFilter=THREE.NearestFilter;
    texture.generateMipmaps=false;
    texture.needsUpdate=true;
},undefined,error=>console.error('Could not load knight sprite sheet.',error));
playerTexture.colorSpace=THREE.SRGBColorSpace;
playerTexture.magFilter=THREE.NearestFilter;
playerTexture.minFilter=THREE.NearestFilter;
const playerSprite=new THREE.Mesh(new THREE.PlaneGeometry(48,52),new THREE.MeshBasicMaterial({
    map:playerTexture,transparent:true,alphaTest:0.06,side:THREE.DoubleSide,
    depthWrite:false,depthTest:false
}));
playerSprite.name='3D knight billboard';
// The knight is an intentional foreground overlay; walls still depth-test against each other.
playerSprite.renderOrder = 10;
scene.add(playerSprite);

function updatePlayerSprite() {
    const player=gameState.player;
    playerSprite.position.set(player.x+player.width/2,26,player.y+player.height+1);
    playerSprite.scale.x=player.facing;
    const animation=player.animations[player.currentAnimation];
    const frame=animation&&animation.frames?animation.frames[player.currentFrame]:null;
    const image=playerTexture.image;
    if(frame&&image&&image.width&&image.height) {
        playerTexture.repeat.set(frame.w/image.width,frame.h/image.height);
        playerTexture.offset.set(frame.x/image.width,1-(frame.y+frame.h)/image.height);
        playerTexture.needsUpdate=true;
    }
}

const portalGroup=new THREE.Group();
if(gameState.portal) {
    const base=new THREE.Mesh(
        new THREE.CylinderGeometry(24, 28, 3, 32),
        new THREE.MeshBasicMaterial({ color: 0x241334 })
    );
    base.position.y = 2;
    portalGroup.add(base);
    const ring=new THREE.Mesh(
        new THREE.TorusGeometry(19, 3.2, 10, 48),
        new THREE.MeshBasicMaterial({ color: 0xb66bff })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 5;
    portalGroup.add(ring);
    portalGroup.position.set(gameState.portal.x,0,gameState.portal.y);
    scene.add(portalGroup);
}

function updateCamera() {
    const p=gameState.player;
    const worldWidth=GRID_WIDTH*TILE_SIZE, worldDepth=GRID_HEIGHT*TILE_SIZE;
    const viewWidth=window.innerWidth/CAMERA_ZOOM;
    const viewDepth=window.innerHeight/(CAMERA_ZOOM*CAMERA_COS_PITCH);
    const tx=Math.max(viewWidth/2,Math.min(worldWidth-viewWidth/2,p.x+p.width/2));
    const tz=Math.max(viewDepth/2,Math.min(worldDepth-viewDepth/2,p.y+p.height/2));
    gameState.camera.x=tx; gameState.camera.y=tz;
    camera.position.set(tx,CAMERA_HEIGHT,tz+CAMERA_DEPTH);
    camera.lookAt(tx,0,tz);
}
function resizeGame() {
    const width=window.innerWidth,height=window.innerHeight;
    renderer.setSize(width,height,false);
    camera.left=-width/(2*CAMERA_ZOOM); camera.right=width/(2*CAMERA_ZOOM);
    camera.top=height/(2*CAMERA_ZOOM); camera.bottom=-height/(2*CAMERA_ZOOM);
    camera.updateProjectionMatrix(); updateCamera();
}
window.addEventListener('resize',resizeGame,{passive:true});
resizeGame();
updatePlayerSprite();

// Input Handlers
window.addEventListener('keydown', (e) => {
    gameState.keys[e.code] = true;
    if (e.code === 'Space' && !gameState.player.isAttacking && !gameState.player.isShielding) {
        gameState.player.isAttacking = true;
        gameState.player.currentAnimation = 'attack';
        gameState.player.currentFrame = 0;
        gameState.player.animTime = 0;
    }
    if (e.code === 'KeyE' && !gameState.player.isAttacking) {
        gameState.player.isShielding = true;
        gameState.player.currentAnimation = 'shield';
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
    startGameMusic();
});

// Update logic
function update(timestamp) {
    if (!gameState.running) return;

    let dt = timestamp - gameState.lastTime;
    gameState.lastTime = timestamp;
    dt = Math.min(dt, 100);

    const p = gameState.player;

    // Preserve the agreed wall interaction: upper face meets only the feet;
    // lower face remains a visual foreground occluder, not a new collider.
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

            const movement = dungeonCollision.moveWithWallSlide(
                p,
                {
                    dx: p.vx * p.moveSpeed * dt / 1000,
                    dy: p.vy * p.moveSpeed * dt / 1000
                },
                gameState.grid,
                {
                    tileSize: TILE_SIZE,
                    epsilon: COLLISION_EPSILON
                }
            );
            p.x = movement.x;
            p.y = movement.y;
            if (movement.movedX && p.vx !== 0) p.facing = p.vx > 0 ? 1 : -1;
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
    updatePlayerSprite();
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

// Entire gameplay frame is rendered by Three.js WebGL.
function draw() { renderer.render(scene,camera); }
function gameLoop(timestamp) {
    if (gameState.running) {
        update(timestamp);
        draw();
    }
    requestAnimationFrame(gameLoop);
}
requestAnimationFrame(gameLoop);

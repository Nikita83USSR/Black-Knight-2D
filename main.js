/** Black Knight — Three.js 3D game runtime. */
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

const canvas = document.getElementById('gameCanvas');
const TILE_SIZE = 40;
const WALL_DEPTH = 10;
const WALL_FACE_VISIBLE_HEIGHT = 64;
const WALL_HEIGHT = 56;
const WALL_FOOT_COLLISION_HEIGHT = 6;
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
const gameMusicPlayer = globalThis.BlackKnightMusic.createMusicPlayer({
    audioFactory: () => new Audio(),
    basePath: 'music/',
    tracks: Array.from({ length: 20 }, (_, index) => index + 1),
    shuffle: true,
    volume: 0.42
});

// Browsers only allow audible playback after a real user gesture. The menu
// keeps track 0 looping; pressing Start switches to the shuffled game playlist.
let menuMusicStarted = false;
let gameMusicStarted = false;
function removeMenuMusicGestureListeners() {
    document.removeEventListener('pointerdown', startMenuMusicFromGesture, true);
    document.removeEventListener('keydown', startMenuMusicFromGesture, true);
}
function startMenuMusicFromGesture() {
    if (menuMusicStarted || gameMusicStarted) return false;
    menuMusicStarted = true;
    removeMenuMusicGestureListeners();
    return menuMusicPlayer.start();
}
function startGameMusic() {
    if (gameMusicStarted) return false;
    gameMusicStarted = true;
    removeMenuMusicGestureListeners();
    menuMusicPlayer.stop();
    return gameMusicPlayer.start();
}
document.addEventListener('pointerdown', startMenuMusicFromGesture, {
    capture: true,
    passive: true
});
document.addEventListener('keydown', startMenuMusicFromGesture, true);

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
scene.fog = new THREE.Fog(0x08090c, 2400, 5200);
const camera = new THREE.OrthographicCamera(-window.innerWidth/4, window.innerWidth/4,
    window.innerHeight/4, -window.innerHeight/4, 0.1, 5000);
const CAMERA_HEIGHT = 900;
const CAMERA_DEPTH = 520;
const CAMERA_COS_PITCH = CAMERA_HEIGHT / Math.hypot(CAMERA_HEIGHT, CAMERA_DEPTH);

// Readable stone lighting: broad neutral fill plus a camera-side light for
// the vertical north/south masonry faces (the old key light mostly hit the floor).
scene.add(new THREE.HemisphereLight(0xd7dce5, 0x51473f, 1.9));
const keyLight = new THREE.DirectionalLight(0xe8e0d5, 2.4);
keyLight.position.set(-320, 720, 260);
scene.add(keyLight);
const wallFaceLight = new THREE.DirectionalLight(0xd8deea, 2.6);
wallFaceLight.position.set(0, 260, 900);
scene.add(wallFaceLight);
const fillLight = new THREE.DirectionalLight(0x958da5, 0.9);
fillLight.position.set(420, 420, -500);
scene.add(fillLight);
scene.add(new THREE.AmbientLight(0xc7c0b6, 0.68));

gameState.player.animations.idle.frames = [0,1,2,3].map(x => ({x:x*64,y:0,w:64,h:64}));
gameState.player.animations.walk.frames = [0,1,2,3].map(x => ({x:x*64,y:64,w:64,h:64}));
gameState.player.animations.attack.frames = [0,1,2,3,4].map(x => ({x:x*64,y:128,w:64,h:64}));
gameState.player.animations.attack.length = 5;
gameState.player.animations.shield.frames = [0,1,2,3].map(x => ({x:x*64,y:192,w:64,h:64}));

const wallSegments = dungeonWalls.getSegments(
    gameState.grid, TILE_SIZE, WALL_DEPTH, WALL_FACE_VISIBLE_HEIGHT
);
const dungeonTextures = globalThis.DungeonTextures.createDungeonTextures(
    THREE, gameState.dungeonSeed
);

function createInstances(geometry, material, entries, name, renderOrder = 0) {
    if (!entries.length) return null;
    const mesh = new THREE.InstancedMesh(geometry,material,entries.length);
    mesh.name = name;
    mesh.renderOrder = renderOrder;
    const dummy = new THREE.Object3D();
    entries.forEach((entry,index) => {
        dummy.position.set(entry.x,entry.y,entry.z);
        dummy.updateMatrix();
        mesh.setMatrixAt(index,dummy.matrix);
        if (entry.color) mesh.setColorAt(index,entry.color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.frustumCulled = false;
    scene.add(mesh);
    return mesh;
}

function buildDungeonScene() {
    const floorEntries = [];
    const upperFaceEntries = [];
    const lowerFaceEntries = [];
    const horizontalCapEntries = [];
    const verticalCapEntries = [];
    const cornerEntries = dungeonWalls.getCorners(gameState.grid, TILE_SIZE, WALL_DEPTH).map(corner => ({
        x: corner.x + corner.width / 2,
        y: WALL_HEIGHT / 2,
        z: corner.y + corner.height / 2,
        color: new THREE.Color(0.92, 0.92, 0.92)
    }));

    for (let ty = 0; ty < GRID_HEIGHT; ty++) {
        for (let tx = 0; tx < GRID_WIDTH; tx++) {
            if (gameState.grid[ty][tx] !== 1) continue;
            const px = tx * TILE_SIZE;
            const pz = ty * TILE_SIZE;
            const hash = (Math.imul(tx + 11, 374761393) ^
                Math.imul(ty + 7, 668265263) ^ gameState.dungeonSeed) >>> 0;
            const tone = 0.84 + (hash % 13) / 100;
            floorEntries.push({
                x: px + TILE_SIZE / 2,
                y: 0,
                z: pz + TILE_SIZE / 2,
                color: new THREE.Color(tone, tone, tone)
            });
        }
    }

    for (const segment of wallSegments) {
        const shade = 0.9 + ((segment.tileX * 17 + segment.tileY * 31 + segment.side.length) % 11) / 100;
        const color = new THREE.Color(shade, shade, shade);
        const cap = segment.boundary;
        const capEntry = {
            x: cap.x + cap.width / 2,
            y: WALL_HEIGHT / 2,
            z: cap.y + cap.height / 2,
            color
        };

        if (segment.side === 'top' || segment.side === 'bottom') {
            horizontalCapEntries.push(capEntry);
        } else {
            verticalCapEntries.push(capEntry);
        }

        if (!segment.face) continue;
        const face = segment.face;
        const faceEntry = {
            x: face.x + face.width / 2,
            y: WALL_HEIGHT / 2,
            z: face.y + face.height / 2,
            color
        };
        if (face.direction === 'inner') upperFaceEntries.push(faceEntry);
        if (face.direction === 'outer') lowerFaceEntries.push(faceEntry);
    }

    const floorGeometry = new THREE.PlaneGeometry(TILE_SIZE, TILE_SIZE);
    floorGeometry.rotateX(-Math.PI / 2);
    createInstances(floorGeometry, new THREE.MeshStandardMaterial({
        map: dungeonTextures.floor,
        color: 0xffffff,
        roughness: 1,
        metalness: 0,
        vertexColors: true,
        emissive: 0x08090a,
        emissiveIntensity: 0.18
    }), floorEntries, 'Textured 3D stone floor');

    // Procedural textures restore the original hand-drawn masonry pattern:
    // staggered stone blocks, readable mortar gaps and lit/dark block edges.
    // The old fade/shadow band is intentionally still disabled.
    const makeWallMaterial = (map) => new THREE.MeshStandardMaterial({
        map,
        color: 0xffffff,
        roughness: 1,
        metalness: 0,
        vertexColors: true,
        emissive: 0x08090a,
        emissiveIntensity: 0.16,
        // Keep the wall depth buffer active: farther instances must never
        // repaint the near masonry just because their batch renders later.
        depthWrite: true,
        depthTest: true
    });
    const wallSideMaterial = makeWallMaterial(dungeonTextures.side);
    const wallCapMaterial = makeWallMaterial(dungeonTextures.cap);
    const upperFaceMaterial = makeWallMaterial(dungeonTextures.upperFace);
    const lowerFaceMaterial = makeWallMaterial(dungeonTextures.lowerFace);
    const upperWallMaterials = [
        wallSideMaterial, wallSideMaterial, wallCapMaterial,
        wallCapMaterial, upperFaceMaterial, upperFaceMaterial
    ];
    const lowerWallMaterials = [
        wallSideMaterial, wallSideMaterial, wallCapMaterial,
        wallCapMaterial, lowerFaceMaterial, lowerFaceMaterial
    ];
    const perimeterMaterials = [
        wallSideMaterial, wallSideMaterial, wallCapMaterial,
        wallCapMaterial, wallSideMaterial, wallSideMaterial
    ];

    createInstances(
        new THREE.BoxGeometry(TILE_SIZE, WALL_HEIGHT, WALL_FACE_VISIBLE_HEIGHT),
        upperWallMaterials,
        upperFaceEntries,
        'Upper inner wall faces — back layer',
        2
    );
    createInstances(
        new THREE.BoxGeometry(TILE_SIZE, WALL_HEIGHT, WALL_FACE_VISIBLE_HEIGHT),
        lowerWallMaterials,
        lowerFaceEntries,
        'Lower outer wall faces — character stays visible',
        3
    );
    createInstances(
        new THREE.BoxGeometry(TILE_SIZE, WALL_HEIGHT, WALL_DEPTH),
        perimeterMaterials,
        horizontalCapEntries,
        'Horizontal 10px wall perimeter',
        4
    );
    createInstances(
        new THREE.BoxGeometry(WALL_DEPTH, WALL_HEIGHT, TILE_SIZE),
        perimeterMaterials,
        verticalCapEntries,
        'Side 10px wall perimeter',
        4
    );
    createInstances(
        new THREE.BoxGeometry(WALL_DEPTH, WALL_HEIGHT, WALL_DEPTH),
        perimeterMaterials,
        cornerEntries,
        '10px wall corner blocks',
        4
    );

}
buildDungeonScene();

// Every sconce is anchored to an exposed north edge of a real room wall.
// The geometry helper returns centered, deterministic positions—never room centers
// or corridor coordinates. Point lights are evenly sampled and capped at ten.
const TORCH_LIGHT_INTENSITY = 62;
const TORCH_LIGHT_RANGE = 520;
const torchFixtures = [];
const torchLightMaterial = new THREE.MeshStandardMaterial({
    color: 0x8d4420,
    emissive: 0x261006,
    emissiveIntensity: 0.8,
    roughness: 0.82,
    metalness: 0.12,
    depthWrite: false
});
const torchFlameMaterial = new THREE.MeshStandardMaterial({
    color: 0xffa044,
    emissive: 0xff5a18,
    emissiveIntensity: 3.2,
    roughness: 0.35,
    metalness: 0,
    depthWrite: false
});

const torchAnchors = globalThis.DungeonDecoration.getNorthWallTorchAnchors(
    gameState.grid, gameState.rooms, TILE_SIZE, WALL_FACE_VISIBLE_HEIGHT
);
const primaryTorchAnchors = torchAnchors.filter(anchor => anchor.primary);
const torchLightCount = Math.min(10, primaryTorchAnchors.length);
const litTorchKeys = new Set();
for (let index = 0; index < torchLightCount; index++) {
    const sourceIndex = torchLightCount === 1
        ? Math.floor((primaryTorchAnchors.length - 1) / 2)
        : Math.round(index * (primaryTorchAnchors.length - 1) / (torchLightCount - 1));
    litTorchKeys.add(primaryTorchAnchors[sourceIndex].key);
}

for (const anchor of torchAnchors) {
    const { x, wallZ, key, roomId, tileX } = anchor;
    const mount = new THREE.Mesh(new THREE.BoxGeometry(5, 5, 12), torchLightMaterial);
    mount.position.set(x, 39, wallZ + 2);
    mount.renderOrder = 2;
    scene.add(mount);

    const flame = new THREE.Mesh(new THREE.SphereGeometry(4.5, 8, 8), torchFlameMaterial);
    flame.position.set(x, 50, wallZ + 8);
    flame.renderOrder = 3;
    scene.add(flame);

    let glow = null;
    if (litTorchKeys.has(key)) {
        glow = new THREE.PointLight(0xffa35c, TORCH_LIGHT_INTENSITY, TORCH_LIGHT_RANGE, 2);
        glow.position.set(x, 54, wallZ + 22);
        scene.add(glow);
    }
    const phase = ((roomId * 131 + tileX * 47) % 628) / 100;
    torchFixtures.push({ flame, glow, phase });
}

// A stronger travelling pool of light keeps the nearby stone readable around the knight.
const playerLantern = new THREE.PointLight(0xffc58a, 18, 310, 2);
scene.add(playerLantern);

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
    playerLantern.position.set(player.x+player.width/2,52,player.y+player.height+36);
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
    const base=new THREE.Mesh(new THREE.CylinderGeometry(24,28,3,32),
        new THREE.MeshStandardMaterial({color:0x241334,roughness:0.55,metalness:0.18}));
    base.position.y=2; portalGroup.add(base);
    const ring=new THREE.Mesh(new THREE.TorusGeometry(19,3.2,10,48),
        new THREE.MeshStandardMaterial({color:0xb66bff,emissive:0x6d21b5,emissiveIntensity:2.1,roughness:0.24,metalness:0.38}));
    ring.rotation.x=Math.PI/2; ring.position.y=5; portalGroup.add(ring);
    const glow=new THREE.PointLight(0x9c42ff,3.5,210,2);
    glow.position.set(0,40,0); portalGroup.add(glow);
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
                    upperWallFaceDepth: WALL_FACE_VISIBLE_HEIGHT,
                    upperWallFootContact: WALL_FOOT_COLLISION_HEIGHT,
                    lowerWallFootContact: WALL_FOOT_COLLISION_HEIGHT,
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
    for (const torch of torchFixtures) {
        const flicker = 0.88 + 0.12 * Math.sin(timestamp * 0.012 + torch.phase)
            + 0.05 * Math.sin(timestamp * 0.027 + torch.phase * 1.7);
        if (torch.glow) torch.glow.intensity = TORCH_LIGHT_INTENSITY * flicker;
        torch.flame.scale.y = 0.9 + flicker * 0.16;
    }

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

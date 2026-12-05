/** Black Knight — Three.js 3D game runtime. */
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

const canvas = document.getElementById('gameCanvas');
const TILE_SIZE = 40;
const WALL_DEPTH = 10;
const WALL_FACE_VISIBLE_HEIGHT = 64;
const WALL_FACE_FADE_HEIGHT = 36;
const WALL_HEIGHT = 56;
const WALL_FOOT_COLLISION_HEIGHT = 6;
const COLLISION_EPSILON = 0.001;
const CAMERA_ZOOM = 2;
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

function wallEdgesForCell(grid, tileX, tileY) {
    if (!grid[tileY] || grid[tileY][tileX] !== 1) return [];
    const isFloor = (x,y) => !!(grid[y] && grid[y][x] === 1);
    const edges = [];
    if (!isFloor(tileX,tileY-1)) edges.push('top');
    if (!isFloor(tileX+1,tileY)) edges.push('right');
    if (!isFloor(tileX,tileY+1)) edges.push('bottom');
    if (!isFloor(tileX-1,tileY)) edges.push('left');
    return edges;
}

function createInstances(geometry, material, entries, name) {
    if (!entries.length) return null;
    const mesh = new THREE.InstancedMesh(geometry,material,entries.length);
    mesh.name = name;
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
    const floorEntries=[], northEntries=[], southEntries=[], sideEntries=[], courses=[], joints=[];
    for (let ty=0; ty<GRID_HEIGHT; ty++) {
        for (let tx=0; tx<GRID_WIDTH; tx++) {
            if (gameState.grid[ty][tx]!==1) continue;
            const px=tx*TILE_SIZE, pz=ty*TILE_SIZE;
            const hash=(Math.imul(tx+11,374761393)^Math.imul(ty+7,668265263)^gameState.dungeonSeed)>>>0;
            const tone=0.84+(hash%13)/100;
            floorEntries.push({x:px+20,y:0,z:pz+20,color:new THREE.Color(tone*0.21,tone*0.22,tone*0.24)});
            for (const side of wallEdgesForCell(gameState.grid,tx,ty)) {
                const shade=0.9+((hash+side.length*17)%15)/100;
                const entry={x:px+20,y:WALL_HEIGHT/2,z:pz+20,color:new THREE.Color(shade*0.44,shade*0.45,shade*0.47)};
                if (side==='top'||side==='bottom') {
                    const north=side==='top';
                    entry.z=north?pz+WALL_FACE_VISIBLE_HEIGHT/2:pz+TILE_SIZE+WALL_FACE_VISIBLE_HEIGHT/2;
                    (north?northEntries:southEntries).push(entry);
                    const faceZ=entry.z+WALL_FACE_VISIBLE_HEIGHT/2+0.9;
                    for(let row=1;row<WALL_HEIGHT/12;row++)
                        courses.push({x:px+20,y:row*12,z:faceZ,color:new THREE.Color(0.12,0.125,0.14)});
                    for(const offset of [0,20]) for(const line of [[0.5,6],[10.5,18],[0.5,30],[10.5,42]])
                        joints.push({x:px+offset+line[0],y:line[1],z:faceZ+0.5,color:new THREE.Color(0.13,0.135,0.15)});
                } else if(side==='left') {
                    entry.x=px+WALL_DEPTH/2; sideEntries.push(entry);
                } else if(side==='right') {
                    entry.x=px+TILE_SIZE-WALL_DEPTH/2; sideEntries.push(entry);
                }
            }
        }
    }
    const floorGeometry=new THREE.PlaneGeometry(TILE_SIZE,TILE_SIZE);
    floorGeometry.rotateX(-Math.PI/2);
    createInstances(floorGeometry,new THREE.MeshStandardMaterial({
        color:0xffffff,roughness:1,metalness:0,vertexColors:true,
        emissive:0x171a1f,emissiveIntensity:0.8
    }),floorEntries,'3D stone floor');

    // Upper/north faces are intentionally non-occluding: the legacy 2D renderer
    // drew these walls behind the knight. South and side masonry still occlude.
    const northWallMaterial=new THREE.MeshStandardMaterial({
        color:0xffffff,roughness:0.94,metalness:0.02,vertexColors:true,
        emissive:0x3b3f46,emissiveIntensity:1.35,depthWrite:false
    });
    const frontWallMaterial=new THREE.MeshStandardMaterial({
        color:0xffffff,roughness:0.94,metalness:0.02,vertexColors:true,
        emissive:0x3b3f46,emissiveIntensity:1.35
    });
    createInstances(new THREE.BoxGeometry(TILE_SIZE,WALL_HEIGHT,WALL_FACE_VISIBLE_HEIGHT),northWallMaterial,northEntries,'North raised masonry — behind knight');
    createInstances(new THREE.BoxGeometry(TILE_SIZE,WALL_HEIGHT,WALL_FACE_VISIBLE_HEIGHT),frontWallMaterial,southEntries,'South raised masonry');
    createInstances(new THREE.BoxGeometry(WALL_DEPTH,WALL_HEIGHT,TILE_SIZE),frontWallMaterial,sideEntries,'Side masonry');
    const detailMaterial=new THREE.MeshStandardMaterial({
        color:0xffffff,roughness:1,vertexColors:true,
        emissive:0x25282e,emissiveIntensity:0.95,depthWrite:false
    });
    createInstances(new THREE.BoxGeometry(TILE_SIZE,1.2,1.2),detailMaterial,courses,'Brick courses');
    createInstances(new THREE.BoxGeometry(1.2,12,1.2),detailMaterial,joints,'Brick joints');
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
    map:playerTexture,transparent:true,alphaTest:0.06,side:THREE.DoubleSide,depthWrite:false
}));
playerSprite.name='3D knight billboard';
// Render after the back/north wall layer; front walls still depth-test and occlude it.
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

// The grid and AABB remain authoritative: meshes never define collision.
function isBlockedPosition(x, y, width, height, grid = gameState.grid) {
    if (!Number.isFinite(x) || !Number.isFinite(y) || width <= 0 || height <= 0) return true;
    const left = Math.floor((x + COLLISION_EPSILON) / TILE_SIZE);
    const right = Math.floor((x + width - COLLISION_EPSILON) / TILE_SIZE);
    const top = Math.floor((y + COLLISION_EPSILON) / TILE_SIZE);
    const bottom = Math.floor((y + height - COLLISION_EPSILON) / TILE_SIZE);

    // The full player footprint must stay on walkable floor.
    for (let ty = top; ty <= bottom; ty++) {
        for (let tx = left; tx <= right; tx++) {
            if (ty < 0 || ty >= grid.length || tx < 0 || tx >= (grid[0] ? grid[0].length : 0)) return true;
            if (!grid[ty] || grid[ty][tx] !== 1) return true;
        }
    }

    // Preserve the upper wall's special foot strip: the sprite may overlap
    // the wall art, but upward movement stops when the lower 6px reaches it.
    const feetTop = y + height - Math.min(height, WALL_FOOT_COLLISION_HEIGHT);
    const feetBottom = y + height;
    const firstWallRow = Math.max(0, Math.floor((feetTop - WALL_FACE_VISIBLE_HEIGHT) / TILE_SIZE));
    const lastWallRow = Math.min(grid.length - 1, Math.floor((feetBottom - COLLISION_EPSILON) / TILE_SIZE));
    for (let wallY = firstWallRow; wallY <= lastWallRow; wallY++) {
        const row = grid[wallY];
        const above = wallY > 0 ? grid[wallY - 1] : null;
        if (!row) continue;
        const faceTop = wallY * TILE_SIZE;
        const faceBottom = faceTop + WALL_FACE_VISIBLE_HEIGHT;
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
});

// Update logic
function update(timestamp) {
    if (!gameState.running) return;

    let dt = timestamp - gameState.lastTime;
    gameState.lastTime = timestamp;
    dt = Math.min(dt, 100);

    const p = gameState.player;

    // Keep the original 48x48 floor boundary and upper-wall 6px foot contact.
    // The visual north-wall layer is handled separately by the render depth rules.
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

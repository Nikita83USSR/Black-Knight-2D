/** Black Knight — Three.js 3D game runtime. */
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

const canvas = document.getElementById('gameCanvas');
const WORLD_SCALE = globalThis.BlackKnightWorldScale;
if (!WORLD_SCALE) throw new Error('Character-based world scale module was not loaded.');
const TILE_SIZE = WORLD_SCALE.TILE_SIZE;
const CAMERA_HEIGHT = WORLD_SCALE.CAMERA_HEIGHT;
const CAMERA_DEPTH = WORLD_SCALE.CAMERA_DEPTH;
const CAMERA_DISTANCE = Math.hypot(CAMERA_HEIGHT, CAMERA_DEPTH);
const CAMERA_COS_PITCH = CAMERA_HEIGHT / CAMERA_DISTANCE;
const COLLISION_EPSILON = 0.001;
const CAMERA_ZOOM = WORLD_SCALE.CAMERA_ZOOM;
const PIXEL_ART_SCALE = WORLD_SCALE.PIXEL_ART_SCALE;
const PLAYER_ARTWORK_SIZE = WORLD_SCALE.CHARACTER_ARTWORK_SIZE;
const PLAYER_WORLD_SIZE = WORLD_SCALE.CHARACTER_WORLD_SIZE;
// World scale is fixed in CSS pixels. The camera shows more or less of the
// same-size world on different screens; it never stretches the geometry.
const GRID_WIDTH = 96;
const GRID_HEIGHT = 54;
const dungeonWalls = globalThis.DungeonWalls;
if (!dungeonWalls) throw new Error('Dungeon wall geometry module was not loaded.');
const dungeonDecoration = globalThis.DungeonDecoration;
const torchAnimation = globalThis.BlackKnightTorchAnimation;
if (!torchAnimation?.createMotionProfile) {
    throw new Error('Torch animation profile module was not loaded.');
}
if (!dungeonDecoration) throw new Error('Dungeon decoration module was not loaded.');
const dungeonCollision = globalThis.DungeonCollision;
if (!dungeonCollision) throw new Error('Dungeon collision module was not loaded.');
const playerAnimation = globalThis.BlackKnightAnimation;
if (!playerAnimation) throw new Error('Player animation timing module was not loaded.');
const combatSystem = globalThis.BlackKnightCombat;
if (!combatSystem) throw new Error('Combat system module was not loaded.');
const impactEffects = globalThis.BlackKnightImpactEffects;
if (!impactEffects?.createBurst || !impactEffects?.updateParticle) {
    throw new Error('Impact effect physics module was not loaded.');
}
const bloodStainShapes = globalThis.BlackKnightBloodStains;
if (!bloodStainShapes?.createBlob || !bloodStainShapes?.collectMerge) {
    throw new Error('Blood stain merging module was not loaded.');
}
const bloodReflection = globalThis.BlackKnightBloodReflection;
if (!bloodReflection?.create) {
    throw new Error('Blood reflection module was not loaded.');
}
const monsterAI = globalThis.BlackKnightMonsterAI;
if (!monsterAI) throw new Error('Monster AI module was not loaded.');
const monsterAnimation = globalThis.BlackKnightMonsterAnimation;
if (!monsterAnimation?.createAnimationSet || !monsterAnimation?.advance) {
    throw new Error('Monster animation module was not loaded.');
}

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
// The dungeon layout is independent of screen resolution.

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
        width: PLAYER_WORLD_SIZE,
        height: PLAYER_WORLD_SIZE,
        vx: 0,
        vy: 0,
        moveSpeed: WORLD_SCALE.PLAYER_MOVE_SPEED,
        hp: 100,
        maxHp: 100,
        attackDamage: 20,
        canReceiveDamage: true,
        isDead: false,
        hitFlashMs: 0,
        hitboxes: {
            body: { width: PLAYER_WORLD_SIZE * 0.56, height: PLAYER_WORLD_SIZE * 0.7, offsetY: PLAYER_WORLD_SIZE * 0.03 },
            attack: { range: TILE_SIZE * 0.475, crossWidth: TILE_SIZE * 0.72, originAtCenter: true }
        },
        attackSerial: 0,
        attackHitTargets: new Set(),
        color: '#ffffff',
        currentAnimation: 'idle',
        currentFrame: 0,
        animTime: 0,
        isAttacking: false,
        queuedAttack: false,
        isShielding: false,
        facing: 1,
        direction: 'south',
        animations: {
            idle: { frames: [], byDirection: {}, length: 4, speed: 200 },
            run: { frames: [], byDirection: {}, length: 4, speed: 60 },
            attack: { frames: [], byDirection: {}, length: 5, speed: 58 },
            shield: { frames: [], byDirection: {}, length: 4, speed: 200 }
        }
    },
    monsters: [],
    keys: {},
    grid: [],
    rooms: [],
    connections: [],
    portal: null,
    startRoom: null,
    dungeonSeed: 0,
    camera: { x: 0, y: 0, zoom: CAMERA_ZOOM }
};

// code identifies physical keys, while key reflects the active keyboard layout.
// Keep both so WASD works on English and Russian layouts, plus arrow keys.
const MOVEMENT_KEY_BINDINGS = Object.freeze({
    up: ['KeyW', 'ArrowUp', 'w', 'ц'],
    down: ['KeyS', 'ArrowDown', 's', 'ы'],
    left: ['KeyA', 'ArrowLeft', 'a', 'ф'],
    right: ['KeyD', 'ArrowRight', 'd', 'в']
});
function isMovementKeyPressed(direction) {
    return MOVEMENT_KEY_BINDINGS[direction].some(key => gameState.keys[key]);
}

function beginPlayerAttack(player) {
    player.isAttacking = true;
    player.queuedAttack = false;
    player.currentAnimation = 'attack';
    player.currentFrame = 0;
    player.animTime = 0;
    player.attackSerial++;
    player.attackHitTargets.clear();
}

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
const bloodReflectionSystem = bloodReflection.create(THREE, renderer, scene, camera, {
    mirrorY: 0.02,
    resolutionScale: 0.5,
    maxWidth: 1024,
    maxHeight: 768
});
// Walls and floor use unlit materials: their texture must stay readable
// and must not acquire fake wall-shaped shadows from moving light sources.
const camera = new THREE.OrthographicCamera(
    -window.innerWidth / (2 * CAMERA_ZOOM),
    window.innerWidth / (2 * CAMERA_ZOOM),
    window.innerHeight / (2 * CAMERA_ZOOM),
    -window.innerHeight / (2 * CAMERA_ZOOM),
    0.1,
    5000
);
// Legacy sprite sheet remains as a safe fallback if the PixelLab atlas cannot load.
gameState.player.animations.idle.frames = [0,1,2,3].map(x => ({x:x*64,y:0,w:64,h:64}));
gameState.player.animations.run.frames = [0,1,2,3].map(x => ({x:x*64,y:64,w:64,h:64}));
gameState.player.animations.attack.frames = [0,1,2,3,4].map(x => ({x:x*64,y:128,w:64,h:64}));
gameState.player.animations.shield.frames = [0,1,2,3].map(x => ({x:x*64,y:192,w:64,h:64}));

// Horizontal and vertical divider runs share one height; corner caps close their joins.
const wallRuns = dungeonWalls.getRuns(gameState.grid, TILE_SIZE);
const dungeonTextures = globalThis.DungeonTextures.createDungeonTextures(
    THREE, gameState.dungeonSeed
);
const WALL_DIVIDER_DEPTH = TILE_SIZE / 6;
const WALL_DIVIDER_LIFT = 0.1;
const WALL_CORNER_LIFT = WALL_DIVIDER_LIFT + 0.01;
const WALL_CONTOUR_RENDER_ORDER = 8;
// The upper wall is a textured ground-facing strip extending down from
// the top contour. Its projected depth is 4/3 of the visible character height.
const TOP_WALL_DEPTH_LIMIT =
    PLAYER_WORLD_SIZE * WORLD_SCALE.UPPER_WALL_DEPTH_OVER_CHARACTER / CAMERA_COS_PITCH;
const upperWallSegments = [];
if (!dungeonTextures.divider || !dungeonTextures.corner || !dungeonTextures.wall ||
    !globalThis.DungeonTextures.dividerPattern?.bricksPerTile ||
    !globalThis.DungeonTextures.cornerPattern?.textureWidth ||
    !globalThis.DungeonTextures.wallPattern?.courses) {
    throw new Error('Dungeon wall textures or character-based wall dimensions are unavailable.');
}
// The mount sits on the upper masonry face one half-course above its midpoint.
// Side-wall fixtures stay centered on the narrow divider itself.
const TORCH_NORTH_WALL_INSET = Math.max(
    WALL_DIVIDER_DEPTH / 2,
    TOP_WALL_DEPTH_LIMIT / 2 -
        TOP_WALL_DEPTH_LIMIT / (globalThis.DungeonTextures.wallPattern.courses * 2)
);
const ROOM_TORCH_NORTH_WALL_INSET = TORCH_NORTH_WALL_INSET + 4;
// Lower-wall sources sit directly on the bottom contour; they have no visible sprite.
// Declare the art scale before calculating the billboard's world-space inset.
const TORCH_ART_SCALE = 0.5;
// Side sprites are centered billboards. Place their visible rear edge at
// the divider face, with exactly one screen pixel overlapping the masonry.
const TORCH_SIDE_CONTENT_WIDTH_PX = 30;
const TORCH_SIDE_WALL_OVERLAP_PX = 1;
const TORCH_SIDE_SPRITE_HALF_WIDTH_WORLD =
    TORCH_SIDE_CONTENT_WIDTH_PX * PIXEL_ART_SCALE *
    TORCH_ART_SCALE / (2 * CAMERA_ZOOM);
const TORCH_SIDE_WALL_OVERLAP_WORLD = TORCH_SIDE_WALL_OVERLAP_PX / CAMERA_ZOOM;
const TORCH_SIDE_WALL_INSET =
    WALL_DIVIDER_DEPTH / 2 +
    TORCH_SIDE_SPRITE_HALF_WIDTH_WORLD -
    TORCH_SIDE_WALL_OVERLAP_WORLD;
const PLAYER_SPRITE_RENDER_ORDER = 10;
const TORCH_RENDER_ORDER = WALL_CONTOUR_RENDER_ORDER + 1.5;
const SIDE_WALL_TORCH_RENDER_ORDER = PLAYER_SPRITE_RENDER_ORDER + 1;
if (!globalThis.DungeonLighting?.create) {
    throw new Error('Dungeon lighting module is unavailable.');
}
const dungeonLighting = globalThis.DungeonLighting.create(THREE, scene, camera, {
    darknessRenderOrder: WALL_CONTOUR_RENDER_ORDER + 1,
    glowRenderOrder: WALL_CONTOUR_RENDER_ORDER + 1.1,
    floorGrid: gameState.grid,
    tileSize: TILE_SIZE,
    wallThickness: WALL_DIVIDER_DEPTH
});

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
            const tone = 0.96 + (hash % 13) / 100;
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
            // Per-tile tints come from InstancedMesh.instanceColor via setColorAt().
            // PlaneGeometry has no vertex-color attribute, so do not enable vertexColors.
            vertexColors: false
        }),
        floorEntries,
        'Walkable floor tiles'
    );

    // Upper contours receive a vertical masonry face. Its base is exactly
    // on the grid boundary; the player may bring the feet anchor to that line.
    // The billboard is intentionally rendered over the wall face.
    const cornerPoints = new Map();
    const registerCorner = (x, z) => cornerPoints.set(x + ':' + z, { x, z });

    for (const run of wallRuns) {
        const horizontal = run.orientation === 'horizontal';
        const centerX = horizontal
            ? (run.startTile + run.endTile) * TILE_SIZE / 2
            : run.boundary;
        const centerZ = horizontal
            ? run.boundary
            : (run.startTile + run.endTile) * TILE_SIZE / 2;

        if (run.side === 'top') {
            // The upper face and its visible contour use the same joined span.
            const joinedWallLength = run.length + WALL_DIVIDER_DEPTH;
            // Keep the face entirely over continuous floor. Narrow corridors
            // naturally receive a shorter face instead of a hidden overhang.
            let continuousRows = GRID_HEIGHT - run.line;
            for (let tileX = run.startTile; tileX < run.endTile; tileX++) {
                let rows = 0;
                for (let tileY = run.line; tileY < GRID_HEIGHT &&
                    gameState.grid[tileY]?.[tileX] === 1; tileY++) {
                    rows++;
                }
                continuousRows = Math.min(continuousRows, rows);
            }
            const wallDepth = Math.min(
                TOP_WALL_DEPTH_LIMIT,
                continuousRows * TILE_SIZE
            );
            if (wallDepth > 0) {
                const texture = dungeonTextures.wall.clone();
                texture.wrapS = THREE.RepeatWrapping;
                texture.wrapT = THREE.ClampToEdgeWrapping;
                const textureDepthRatio = wallDepth / TOP_WALL_DEPTH_LIMIT;
                // Extend each end by half the divider thickness. This
                // reaches the square corner joint without leaving a hairline gap.
                texture.repeat.set(joinedWallLength / TILE_SIZE, textureDepthRatio);
                // Keep the original tile phase aligned to the grid boundary
                // after extending the geometry equally at both ends.
                texture.offset.set(
                    1 - (WALL_DIVIDER_DEPTH / 2) / TILE_SIZE,
                    1 - textureDepthRatio
                );
                texture.needsUpdate = true;

                // Lay the masonry face onto the floor so it extends down
                // from the upper contour into the playable room.
                const geometry = new THREE.PlaneGeometry(joinedWallLength, wallDepth);
                geometry.rotateX(-Math.PI / 2);
                const wall = new THREE.Mesh(
                    geometry,
                    new THREE.MeshBasicMaterial({
                        map: texture,
                        color: 0xffffff,
                        side: THREE.DoubleSide
                    })
                );
                wall.name = 'Upper contour wall face ' + run.startTile + '-' + run.endTile;
                wall.renderOrder = 0;
                wall.position.set(centerX, WALL_DIVIDER_LIFT, run.boundary + wallDepth / 2);
                // Stop with the heels half a masonry course below the
                // visible end of the floor face, not standing on its edge.
                const halfBrickDepth = TOP_WALL_DEPTH_LIMIT /
                    (globalThis.DungeonTextures.wallPattern.courses * 2);
                const wallFaceEnd = run.boundary + wallDepth;
                const footContactLine = wallFaceEnd + halfBrickDepth;
                wall.userData.wallRun = {
                    side: run.side,
                    startTile: run.startTile,
                    endTile: run.endTile,
                    wallStart: run.boundary,
                    wallDepth,
                    wallFaceEnd,
                    halfBrickDepth,
                    joinOverlap: WALL_DIVIDER_DEPTH / 2,
                    footContactLine
                };
                scene.add(wall);
                upperWallSegments.push({
                    // Match the actual face, including its half-divider end overlaps.
                    startX: centerX - joinedWallLength / 2,
                    endX: centerX + joinedWallLength / 2,
                    wallStart: run.boundary,
                    footContactLine
                });
            }

            // A dedicated one-course strip makes the upper horizontal contour
            // visible. It shares the upper face's extended endpoints, then the
            // square corner caps close both joints without a stepped edge.
            const contourTexture = dungeonTextures.divider.clone();
            contourTexture.wrapS = THREE.RepeatWrapping;
            contourTexture.repeat.set(joinedWallLength / TILE_SIZE, 1);
            contourTexture.offset.set(
                1 - (WALL_DIVIDER_DEPTH / 2) / TILE_SIZE,
                0
            );
            contourTexture.needsUpdate = true;

            const contourGeometry = new THREE.PlaneGeometry(
                joinedWallLength,
                WALL_DIVIDER_DEPTH
            );
            contourGeometry.rotateX(-Math.PI / 2);
            const contour = new THREE.Mesh(
                contourGeometry,
                new THREE.MeshBasicMaterial({
                    map: contourTexture,
                    color: 0xffffff,
                    polygonOffset: true,
                    polygonOffsetFactor: -1,
                    polygonOffsetUnits: -2
                })
            );
            contour.name = 'Top contour horizontal brick divider ' +
                run.startTile + '-' + run.endTile;
            contour.renderOrder = WALL_CONTOUR_RENDER_ORDER;
            contour.position.set(centerX, WALL_DIVIDER_LIFT, run.boundary);
            contour.userData.wallRun = {
                side: 'top-contour',
                startTile: run.startTile,
                endTile: run.endTile,
                joinedLength: joinedWallLength
            };
            scene.add(contour);

            // The side dividers join the upper face at its visible top corners.
            registerCorner(run.startTile * TILE_SIZE, run.boundary);
            registerCorner(run.endTile * TILE_SIZE, run.boundary);
            continue;
        }
        const texture = dungeonTextures.divider.clone();
        texture.wrapS = THREE.RepeatWrapping;
        texture.repeat.set(run.length / TILE_SIZE, 1);
        texture.needsUpdate = true;

        const geometry = new THREE.PlaneGeometry(run.length, WALL_DIVIDER_DEPTH);
        geometry.rotateX(-Math.PI / 2);
        if (!horizontal) geometry.rotateY(Math.PI / 2);

        const wall = new THREE.Mesh(
            geometry,
            new THREE.MeshBasicMaterial({
                map: texture,
                color: 0xffffff,
                // Keep the contour deterministically in front of the upper face at joins.
                polygonOffset: true,
                polygonOffsetFactor: -1,
                polygonOffsetUnits: -2
            })
        );
        wall.name = 'Flat ' + run.side + ' brick divider ' +
            run.startTile + '-' + run.endTile;
        wall.renderOrder = WALL_CONTOUR_RENDER_ORDER;
        wall.position.set(centerX, WALL_DIVIDER_LIFT, centerZ);

        if (horizontal) {
            registerCorner(run.startTile * TILE_SIZE, run.boundary);
            registerCorner(run.endTile * TILE_SIZE, run.boundary);
        } else {
            registerCorner(run.boundary, run.startTile * TILE_SIZE);
            registerCorner(run.boundary, run.endTile * TILE_SIZE);
        }
        wall.userData.wallRun = {
            side: run.side,
            startTile: run.startTile,
            endTile: run.endTile
        };
        scene.add(wall);
    }
    const cornerGeometry = new THREE.PlaneGeometry(
        WALL_DIVIDER_DEPTH,
        WALL_DIVIDER_DEPTH
    );
    cornerGeometry.rotateX(-Math.PI / 2);
    const cornerMaterial = new THREE.MeshBasicMaterial({
        map: dungeonTextures.corner,
        color: 0xffffff,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2
    });
    for (const point of cornerPoints.values()) {
        const corner = new THREE.Mesh(cornerGeometry, cornerMaterial);
        corner.name = 'Flat brick corner joint';
        corner.renderOrder = WALL_CONTOUR_RENDER_ORDER + 1;
        corner.position.set(point.x, WALL_CORNER_LIFT, point.z);
        corner.userData.wallCorner = true;
        scene.add(corner);
    }
}
buildDungeonScene();

function configureSpriteTexture(texture) {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.needsUpdate = true;
}

// Keep the previous character as a safe fallback until the PixelLab files load.
let playerTexture = new THREE.TextureLoader().load(
    'assets/knight.png',
    texture => {
        configureSpriteTexture(texture);
        updatePlayerSprite();
    },
    undefined,
    error => console.error('Could not load fallback knight sprite sheet.', error)
);
configureSpriteTexture(playerTexture);

const playerMaterial = new THREE.MeshBasicMaterial({
    map: playerTexture,
    transparent: true,
    alphaTest: 0.06,
    side: THREE.DoubleSide,
    depthWrite: false,
    depthTest: false
});
const playerSprite = new THREE.Mesh(
    new THREE.PlaneGeometry(
        PLAYER_ARTWORK_SIZE * PIXEL_ART_SCALE / CAMERA_ZOOM,
        PLAYER_ARTWORK_SIZE * PIXEL_ART_SCALE / CAMERA_ZOOM
    ),
    playerMaterial
);
playerSprite.name = '3D knight billboard';
playerSprite.userData.baseY = PLAYER_ARTWORK_SIZE * PIXEL_ART_SCALE / (2 * CAMERA_ZOOM);
playerSprite.userData.directionalAtlas = false;
// The camera looks down at the dungeon, so a world-upright plane would be
// vertically foreshortened. Keep the hero upright in screen space instead.
const spriteWorldUp = new THREE.Vector3(0, 1, 0);
const spriteScreenUp = new THREE.Vector3();
const spriteFloorAnchor = new THREE.Vector3();
playerSprite.userData.shadowAnchor = spriteFloorAnchor;
// The knight is an intentional foreground overlay; walls still depth-test against each other.
playerSprite.renderOrder = PLAYER_SPRITE_RENDER_ORDER;
scene.add(playerSprite);
// Every character billboard can join the shared per-light silhouette shadow pass.
dungeonLighting.registerCharacter(playerSprite);

function findAshenWardenSpawn() {
    const player = gameState.player;
    const playerCellX = Math.floor((player.x + player.width / 2) / TILE_SIZE);
    const playerCellY = Math.floor((player.y + player.height / 2) / TILE_SIZE);
    const candidates = [];
    for (let y = 1; y < GRID_HEIGHT - 1; y++) {
        for (let x = 1; x < GRID_WIDTH - 1; x++) {
            if (gameState.grid[y][x] !== 1) continue;
            const distance = Math.hypot(x - playerCellX, y - playerCellY);
            if (distance < 2.2 || distance > 4.5) continue;
            if (!monsterAI.findPath(gameState.grid, playerCellX, playerCellY, x, y).length) continue;
            const visible = monsterAI.hasLineOfSight(gameState.grid, playerCellX, playerCellY, x, y);
            candidates.push({ x, y, score: Math.abs(distance - 3.1) - (visible ? 0.7 : 0) });
        }
    }
    candidates.sort((a, b) => a.score - b.score);
    const chosen = candidates[0] || { x: playerCellX + 2, y: playerCellY };
    return { x: chosen.x * TILE_SIZE, y: chosen.y * TILE_SIZE };
}

const ashenWardenSpawn = findAshenWardenSpawn();
const ashenWarden = monsterAI.createMonster(
    'ashenWarden', ashenWardenSpawn.x, ashenWardenSpawn.y,
    { tileSize: TILE_SIZE, playerMoveSpeed: gameState.player.moveSpeed }
);
const initialMonsterDx =
    gameState.player.x + gameState.player.width / 2 -
    (ashenWarden.x + ashenWarden.width / 2);
const initialMonsterDy =
    gameState.player.y + gameState.player.height / 2 -
    (ashenWarden.y + ashenWarden.height / 2);
ashenWarden.direction = Math.abs(initialMonsterDx) > Math.abs(initialMonsterDy)
    ? (initialMonsterDx >= 0 ? 'east' : 'west')
    : (initialMonsterDy >= 0 ? 'south' : 'north');
ashenWarden.homeDirection = ashenWarden.direction;
ashenWarden.idleScanIndex = ['south', 'west', 'north', 'east'].indexOf(ashenWarden.homeDirection);
gameState.monsters.push(ashenWarden);

function createMonsterPlaceholderTexture() {
    const rows = [
        '................',
        '......bbbb......',
        '.....bbbbbb.....',
        '.....bdddbb.....',
        '.....bdddbb.....',
        '......bbbb......',
        '.......rr.......',
        '..bbbbbbbbbb....',
        '.bb..bbbb..bb...',
        '.bb..bbbb..bbrr.',
        '.....bbbb...rr..',
        '.....bbbb.......',
        '.....b..b.......',
        '....bb..bb......',
        '....bb..bb......',
        '...rr....rr.....'
    ];
    const colors = {
        b: [190, 177, 145, 255],
        d: [43, 34, 32, 255],
        r: [137, 57, 38, 255]
    };
    const data = new Uint8Array(16 * 16 * 4);
    rows.forEach((row, y) => {
        for (let x = 0; x < 16; x++) {
            const color = colors[row[x]];
            if (color) data.set(color, (y * 16 + x) * 4);
        }
    });
    const texture = new THREE.DataTexture(data, 16, 16, THREE.RGBAFormat);
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    return texture;
}

const monsterPlaceholderTexture = createMonsterPlaceholderTexture();
const monsterMaterial = new THREE.MeshBasicMaterial({
    map: monsterPlaceholderTexture,
    transparent: true,
    alphaTest: 0.04,
    depthWrite: false,
    depthTest: false,
    side: THREE.DoubleSide
});
const monsterSprite = new THREE.Mesh(
    new THREE.PlaneGeometry(TILE_SIZE, TILE_SIZE),
    monsterMaterial
);
monsterSprite.name = 'Ashen Warden PixelLab billboard';
monsterSprite.renderOrder = PLAYER_SPRITE_RENDER_ORDER + 0.2;
monsterSprite.userData.baseY = TILE_SIZE / 2;
const monsterFloorAnchor = new THREE.Vector3();
monsterSprite.userData.shadowAnchor = monsterFloorAnchor;
scene.add(monsterSprite);

let ashenWardenAnimationSet = null;

function updateMonsterSprite(monster, dt = 0) {
    monsterSprite.quaternion.copy(camera.quaternion);
    monsterFloorAnchor.set(
        monster.x + monster.width / 2,
        0,
        monster.y + monster.height
    );
    monsterSprite.position.copy(monsterFloorAnchor)
        .addScaledVector(spriteScreenUp, monsterSprite.userData.baseY);

    const frame = ashenWardenAnimationSet
        ? monsterAnimation.advance(monster, ashenWardenAnimationSet, dt)
        : null;
    const image = monsterMaterial.map?.image;
    if (frame && image?.width && image?.height) {
        monsterMaterial.map.repeat.set(frame.w / image.width, frame.h / image.height);
        monsterMaterial.map.offset.set(
            frame.x / image.width,
            1 - (frame.y + frame.h) / image.height
        );
        monsterMaterial.map.updateMatrix();
        monsterSprite.userData.shadowFrame = frame;
        monsterSprite.scale.x = 1;
    } else {
        monsterSprite.userData.shadowFrame = null;
        monsterSprite.scale.x = monster.direction === 'west' ? -1 : 1;
    }

    monsterMaterial.color.setHex(monster.hitFlashMs > 0 ? 0xffedb5 : 0xffffff);
    monsterSprite.visible = true;
}

async function loadAshenWardenAtlas() {
    try {
        const manifestUrl = new URL(
            './assets/monsters/ashen-warden.json?v=ashen-warden-atlas-01',
            window.location.href
        );
        const response = await fetch(manifestUrl.href);
        if (!response.ok) {
            throw new Error('Ashen Warden atlas manifest request failed: ' + response.status);
        }

        const manifest = await response.json();
        const animationSet = monsterAnimation.createAnimationSet(manifest);
        const sheet = manifest.spritesheet;
        const imageUrl = new URL(sheet.path, manifestUrl);
        imageUrl.searchParams.set('v', 'ashen-warden-atlas-01');
        const atlasTexture = await new Promise((resolve, reject) => {
            new THREE.TextureLoader().load(imageUrl.href, resolve, undefined, reject);
        });

        if (atlasTexture.image.width !== sheet.sheet_size.width ||
            atlasTexture.image.height !== sheet.sheet_size.height) {
            atlasTexture.dispose();
            throw new Error('Ashen Warden PNG dimensions do not match its manifest.');
        }

        configureSpriteTexture(atlasTexture);
        const previousTexture = monsterMaterial.map;
        monsterMaterial.map = atlasTexture;
        monsterMaterial.needsUpdate = true;
        ashenWardenAnimationSet = animationSet;

        const spriteWidth = animationSet.cellWidth * PIXEL_ART_SCALE / CAMERA_ZOOM;
        const spriteHeight = animationSet.cellHeight * PIXEL_ART_SCALE / CAMERA_ZOOM;
        monsterSprite.geometry.dispose();
        monsterSprite.geometry = new THREE.PlaneGeometry(spriteWidth, spriteHeight);
        monsterSprite.userData.baseY =
            animationSet.artworkHeight * PIXEL_ART_SCALE / (2 * CAMERA_ZOOM);

        dungeonLighting.registerCharacter(monsterSprite);
        if (previousTexture && previousTexture !== atlasTexture) previousTexture.dispose();

        monster.visualAnimationKey = '';
        updateMonsterSprite(ashenWarden, 0);
        console.info('Loaded Ashen Warden PixelLab atlas:', {
            idleRotations: 4,
            runFrames: animationSet.animations.run.length,
            attackFrames: animationSet.animations.attack.length,
            deathFrames: animationSet.animations.death.length,
            cellWidth: animationSet.cellWidth,
            cellHeight: animationSet.cellHeight
        });
    } catch (error) {
        console.error('Could not load Ashen Warden PixelLab atlas; keeping the placeholder.', error);
    }
}

loadAshenWardenAtlas();
updateMonsterSprite(ashenWarden, 0);

const BLOOD_DROP_RENDER_ORDER = PLAYER_SPRITE_RENDER_ORDER + 1.25;
const BLOOD_PUDDLE_RENDER_ORDER = 1.08;
const BLOOD_PUDDLE_TEXTURE_PIXELS_PER_UNIT = 4;
const BLOOD_PUDDLE_TEXTURE_MAX_SIZE = 768;
const bloodDropGeometry = new THREE.SphereGeometry(1, 10, 8);
{
    const vertices = bloodDropGeometry.getAttribute('position');
    for (let index = 0; index < vertices.count; index++) {
        const y = vertices.getY(index);
        const taper = 1 - Math.max(0, y) * 0.48;
        vertices.setX(index, vertices.getX(index) * taper);
        vertices.setZ(index, vertices.getZ(index) * taper);
    }
    vertices.needsUpdate = true;
    bloodDropGeometry.computeVertexNormals();
}
const bloodDropMaterials = [
    new THREE.MeshBasicMaterial({
        color: 0x8b101b, toneMapped: false, depthTest: false, depthWrite: false
    }),
    new THREE.MeshBasicMaterial({
        color: 0x64101a, toneMapped: false, depthTest: false, depthWrite: false
    }),
    new THREE.MeshBasicMaterial({
        color: 0xa21c2a, toneMapped: false, depthTest: false, depthWrite: false
    })
];
const bloodDropAxis = new THREE.Vector3(0, 1, 0);
const bloodDropDirection = new THREE.Vector3();
const bloodDrops = [];
const bloodStains = [];
const MAX_BLOOD_DROPS = 56;
const MAX_BLOOD_STAINS = 140;
const BLOOD_STAIN_LIFETIME_MS = 90000;
const BLOOD_DEATH_STAIN_LIFETIME_MS = 135000;

function removeBloodDropAt(index) {
    const [entry] = bloodDrops.splice(index, 1);
    if (entry) scene.remove(entry.group);
}

function disposeBloodStain(stain) {
    if (!stain) return;
    scene.remove(stain.group);
    stain.geometry.dispose();
    stain.material.map?.dispose();
    stain.material.dispose();
}

function removeBloodStainAt(index) {
    const [entry] = bloodStains.splice(index, 1);
    disposeBloodStain(entry);
}

function getBloodStainBounds(blobs) {
    let minX = Infinity;
    let minZ = Infinity;
    let maxX = -Infinity;
    let maxZ = -Infinity;

    for (const blob of blobs) {
        for (const point of blob.points) {
            const x = blob.x + point.x;
            const z = blob.z + point.z;
            minX = Math.min(minX, x);
            minZ = Math.min(minZ, z);
            maxX = Math.max(maxX, x);
            maxZ = Math.max(maxZ, z);
        }
    }

    const padding = 2.5;
    minX -= padding;
    minZ -= padding;
    maxX += padding;
    maxZ += padding;
    return {
        minX, minZ, maxX, maxZ,
        width: Math.max(1, maxX - minX),
        depth: Math.max(1, maxZ - minZ)
    };
}

function drawBloodBlobMask(context, blob, bounds, scaleX, scaleZ) {
    const points = blob.points.map(point => ({
        x: (blob.x + point.x - bounds.minX) * scaleX,
        y: (bounds.maxZ - (blob.z + point.z)) * scaleZ
    }));
    const midpoint = (first, second) => ({
        x: (first.x + second.x) * 0.5,
        y: (first.y + second.y) * 0.5
    });

    context.beginPath();
    context.moveTo(
        midpoint(points[points.length - 1], points[0]).x,
        midpoint(points[points.length - 1], points[0]).y
    );
    for (let index = 0; index < points.length; index++) {
        const current = points[index];
        const next = points[(index + 1) % points.length];
        const end = midpoint(current, next);
        context.quadraticCurveTo(current.x, current.y, end.x, end.y);
    }
    context.closePath();
    context.fill();
}

function createBloodStainTexture(blobs, bounds) {
    const pixelScale = Math.min(
        BLOOD_PUDDLE_TEXTURE_PIXELS_PER_UNIT,
        BLOOD_PUDDLE_TEXTURE_MAX_SIZE / Math.max(bounds.width, bounds.depth)
    );
    const width = Math.max(32, Math.ceil(bounds.width * pixelScale));
    const height = Math.max(32, Math.ceil(bounds.depth * pixelScale));
    const scaleX = width / bounds.width;
    const scaleZ = height / bounds.depth;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Could not create the blood stain texture canvas.');

    // First create one opaque union mask. Overlapping drops fill the same mask,
    // so there are no internal edges or doubled outlines where they touch.
    context.fillStyle = '#ffffff';
    for (const blob of blobs) drawBloodBlobMask(context, blob, bounds, scaleX, scaleZ);

    let weight = 0;
    let centerX = 0;
    let centerZ = 0;
    for (const blob of blobs) {
        const blobWeight = blob.radius * blob.radius;
        weight += blobWeight;
        centerX += blob.x * blobWeight;
        centerZ += blob.z * blobWeight;
    }
    centerX = (centerX / Math.max(weight, 1) - bounds.minX) * scaleX;
    centerZ = (bounds.maxZ - centerZ / Math.max(weight, 1)) * scaleZ;
    const gradientRadius = Math.max(width, height) * 0.72;
    const bloodGradient = context.createRadialGradient(
        centerX - width * 0.08, centerZ - height * 0.12, 1,
        centerX, centerZ, gradientRadius
    );
    bloodGradient.addColorStop(0, '#b72b3b');
    bloodGradient.addColorStop(0.28, '#941925');
    bloodGradient.addColorStop(0.72, '#650f1b');
    bloodGradient.addColorStop(1, '#3d0710');

    // Color only the union mask; the texture remains transparent outside it.
    context.globalCompositeOperation = 'source-in';
    context.fillStyle = bloodGradient;
    context.fillRect(0, 0, width, height);

    // Layer unmistakable reflected light onto the shared puddle surface:
    // a broad wet bloom, a warm torch reflection and two curved specular arcs.
    // The arcs are clipped to the single union mask, so merged drops keep no seams.
    context.globalCompositeOperation = 'source-atop';
    for (const blob of blobs) {
        const radius = Math.max(3, blob.radius * Math.min(scaleX, scaleZ));
        const shineX = (blob.x - bounds.minX) * scaleX - radius * 0.18;
        const shineY = (bounds.maxZ - blob.z) * scaleZ - radius * 0.2;
        const angle = Number.isFinite(blob.reflectionAngle) ? blob.reflectionAngle : -0.35;

        context.save();
        context.translate(shineX, shineY);
        context.rotate(angle);

        const wetBloom = context.createRadialGradient(
            -radius * 0.16, -radius * 0.22, 1,
            0, 0, radius * 0.88
        );
        wetBloom.addColorStop(0, 'rgba(255, 220, 222, 0.68)');
        wetBloom.addColorStop(0.2, 'rgba(255, 150, 164, 0.52)');
        wetBloom.addColorStop(0.58, 'rgba(242, 83, 112, 0.2)');
        wetBloom.addColorStop(1, 'rgba(210, 45, 67, 0)');
        context.fillStyle = wetBloom;
        context.beginPath();
        context.ellipse(
            -radius * 0.12, -radius * 0.2,
            radius * 0.68, radius * 0.48,
            -0.18, 0, Math.PI * 2
        );
        context.fill();

        // Warm amber patch reads as a small torch/flame reflected in the wet blood.
        const torchReflection = context.createRadialGradient(
            radius * 0.16, -radius * 0.02, 0,
            radius * 0.16, -radius * 0.02,
            Math.max(2, radius * 0.38)
        );
        torchReflection.addColorStop(0, 'rgba(255, 220, 165, 0.62)');
        torchReflection.addColorStop(0.32, 'rgba(255, 143, 105, 0.3)');
        torchReflection.addColorStop(1, 'rgba(255, 89, 80, 0)');
        context.fillStyle = torchReflection;
        context.beginPath();
        context.ellipse(
            radius * 0.16, -radius * 0.02,
            radius * 0.24, radius * 0.38,
            0.24, 0, Math.PI * 2
        );
        context.fill();

        // First a blurred red-pink reflection, then its narrow glossy core.
        context.lineCap = 'round';
        context.lineJoin = 'round';
        context.beginPath();
        context.moveTo(-radius * 0.54, radius * 0.08);
        context.bezierCurveTo(
            -radius * 0.32, -radius * 0.16,
            radius * 0.04, -radius * 0.12,
            radius * 0.4, -radius * 0.29
        );
        context.strokeStyle = 'rgba(255, 117, 143, 0.76)';
        context.lineWidth = Math.max(2.4, radius * 0.17);
        context.shadowColor = 'rgba(255, 104, 135, 0.82)';
        context.shadowBlur = Math.max(4, radius * 0.2);
        context.stroke();

        context.beginPath();
        context.moveTo(-radius * 0.46, radius * 0.055);
        context.bezierCurveTo(
            -radius * 0.25, -radius * 0.13,
            radius * 0.06, -radius * 0.1,
            radius * 0.34, -radius * 0.25
        );
        context.strokeStyle = 'rgba(255, 229, 220, 0.9)';
        context.lineWidth = Math.max(1.1, radius * 0.052);
        context.shadowColor = 'rgba(255, 203, 194, 0.95)';
        context.shadowBlur = Math.max(2, radius * 0.09);
        context.stroke();

        // A shorter secondary glint breaks the highlight into a natural reflection.
        context.beginPath();
        context.moveTo(-radius * 0.12, radius * 0.31);
        context.bezierCurveTo(
            radius * 0.02, radius * 0.23,
            radius * 0.2, radius * 0.21,
            radius * 0.31, radius * 0.13
        );
        context.strokeStyle = 'rgba(255, 176, 174, 0.62)';
        context.lineWidth = Math.max(1, radius * 0.065);
        context.shadowBlur = Math.max(1, radius * 0.07);
        context.stroke();

        context.restore();
    }
    context.globalCompositeOperation = 'source-over';

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    return texture;
}

function createBloodStainSurface(blobs) {
    const bounds = getBloodStainBounds(blobs);
    const texture = createBloodStainTexture(blobs, bounds);
    const geometry = new THREE.PlaneGeometry(bounds.width, bounds.depth);
    geometry.rotateX(-Math.PI / 2);

    const material = new THREE.MeshBasicMaterial({
        map: texture,
        color: 0xffffff,
        transparent: true,
        opacity: 0.88,
        depthTest: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false
    });
    bloodReflectionSystem.applyTo(material);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(0, 0.012, 0);
    mesh.renderOrder = BLOOD_PUDDLE_RENDER_ORDER;
    mesh.frustumCulled = false;
    return { bounds, geometry, material, mesh };
}

function createBloodPuddle(x, z, radius, options = {}) {
    const blob = bloodStainShapes.createBlob(x, z, Math.max(2.5, radius));
    const merge = bloodStainShapes.collectMerge(bloodStains, blob);
    const previous = merge.entries;

    let lifeMs = options.lifeMs ?? BLOOD_STAIN_LIFETIME_MS;
    let fadeStartMs = options.fadeStartMs ?? 58000;
    let baseOpacity = options.opacity ?? 0.95;
    for (const stain of previous) {
        lifeMs = Math.max(lifeMs, stain.lifeMs);
        fadeStartMs = Math.max(fadeStartMs, stain.fadeStartMs);
        baseOpacity = Math.max(baseOpacity, stain.baseOpacity);
        const index = bloodStains.indexOf(stain);
        if (index >= 0) bloodStains.splice(index, 1);
        disposeBloodStain(stain);
    }

    if (bloodStains.length >= MAX_BLOOD_STAINS) removeBloodStainAt(0);

    const surface = createBloodStainSurface(merge.blobs);
    surface.material.opacity = baseOpacity;

    const group = new THREE.Group();
    group.userData.excludeFromBloodReflection = true;
    group.position.set(
        (surface.bounds.minX + surface.bounds.maxX) / 2,
        0.16,
        (surface.bounds.minZ + surface.bounds.maxZ) / 2
    );
    group.scale.set(0.035, 1, 0.035);
    group.add(surface.mesh);
    scene.add(group);

    bloodStains.push({
        group,
        blobs: merge.blobs,
        geometry: surface.geometry,
        material: surface.material,
        ageMs: 0,
        growMs: options.growMs ?? 135,
        lifeMs,
        fadeStartMs,
        baseOpacity
    });
}

function createDeathBloodMark(monster) {
    const centerX = monster.x + monster.width / 2;
    const centerZ = monster.y + monster.height * 0.68;
    const mainRadius = 17 + Math.random() * 7;
    const options = {
        lifeMs: BLOOD_DEATH_STAIN_LIFETIME_MS,
        fadeStartMs: 93000,
        growMs: 210,
        opacity: 0.96
    };
    createBloodPuddle(centerX, centerZ, mainRadius, options);

    for (let index = 0; index < 4; index++) {
        const angle = index / 4 * Math.PI * 2 + Math.random() * 0.5;
        const distance = mainRadius * (0.55 + Math.random() * 0.48);
        createBloodPuddle(
            centerX + Math.cos(angle) * distance,
            centerZ + Math.sin(angle) * distance,
            4.5 + Math.random() * 5.5,
            { ...options, growMs: 170, opacity: 0.9 }
        );
    }
}

function spawnBloodBurst(target, source, options = {}) {
    const particles = impactEffects.createBurst(target, source, options);
    for (const particle of particles) {
        while (bloodDrops.length >= MAX_BLOOD_DROPS) removeBloodDropAt(0);

        const group = new THREE.Group();
        const materialIndex = Math.floor(Math.random() * bloodDropMaterials.length);
        const body = new THREE.Mesh(bloodDropGeometry, bloodDropMaterials[materialIndex]);
        body.renderOrder = BLOOD_DROP_RENDER_ORDER;
        body.frustumCulled = false;
        group.add(body);

        group.position.set(particle.position.x, particle.position.y, particle.position.z);
        scene.add(group);
        bloodDrops.push({ group, body, particle });
    }
}

function updateBloodEffects(dt) {
    for (let index = bloodDrops.length - 1; index >= 0; index--) {
        const entry = bloodDrops[index];
        const particle = entry.particle;
        const state = impactEffects.updateParticle(particle, dt);

        entry.group.position.set(particle.position.x, particle.position.y, particle.position.z);
        bloodDropDirection.set(particle.velocity.x, particle.velocity.y, particle.velocity.z);
        const speed = bloodDropDirection.length();
        if (speed > 0.001) {
            bloodDropDirection.multiplyScalar(1 / speed);
            entry.group.quaternion.setFromUnitVectors(bloodDropAxis, bloodDropDirection);
        }

        const stretch = 1.25 + Math.min(speed / 74, 1.25);
        const pulse = 0.9 + Math.sin(particle.ageMs * 0.026) * 0.08;
        entry.body.scale.set(
            particle.radius * 0.78 * pulse,
            particle.radius * stretch,
            particle.radius * 0.74 * (1.05 - pulse * 0.08)
        );

        if (state === 'impact') {
            createBloodPuddle(
                particle.position.x,
                particle.position.z,
                particle.radius * (1.65 + Math.random() * 0.7),
                { growMs: 125, opacity: 0.94 }
            );
            removeBloodDropAt(index);
        } else if (state === 'expired') {
            removeBloodDropAt(index);
        }
    }

    for (let index = bloodStains.length - 1; index >= 0; index--) {
        const stain = bloodStains[index];
        stain.ageMs += dt;
        const growth = Math.min(1, stain.ageMs / stain.growMs);
        const ease = 1 - Math.pow(1 - growth, 3);
        const scale = 0.035 + 0.965 * ease;
        stain.group.scale.set(scale, 1, scale);

        const fadeProgress = stain.ageMs <= stain.fadeStartMs
            ? 0
            : Math.min(1, (stain.ageMs - stain.fadeStartMs) /
                Math.max(1, stain.lifeMs - stain.fadeStartMs));
        stain.material.opacity = stain.baseOpacity * (1 - fadeProgress);
        if (stain.ageMs >= stain.lifeMs) removeBloodStainAt(index);
    }
}

function updateHitFlashTimer(entity, dt) {
    if (entity && entity.hitFlashMs > 0) {
        entity.hitFlashMs = Math.max(0, entity.hitFlashMs - dt);
    }
}

function updatePlayerSprite() {
    const player = gameState.player;
    playerMaterial.color.setHex(player.hitFlashMs > 0 ? 0xff3438 : 0xffffff);
    // Face the camera and lift the full padded atlas cell along screen-up.
    // This keeps the feet anchored to the same floor point without squashing height.
    playerSprite.quaternion.copy(camera.quaternion);
    spriteScreenUp.copy(spriteWorldUp).applyQuaternion(camera.quaternion).normalize();
    spriteFloorAnchor.set(
        player.x + player.width / 2,
        0,
        player.y + player.height
    );
    playerSprite.position.copy(spriteFloorAnchor)
        .addScaledVector(spriteScreenUp, playerSprite.userData.baseY);
    playerSprite.scale.x = playerSprite.userData.directionalAtlas ? 1 : player.facing;

    const animation = player.animations[player.currentAnimation];
    const directionalFrames = animation?.byDirection?.[player.direction];
    const frames = directionalFrames?.length ? directionalFrames : animation?.frames;
    const frame = frames?.length ? frames[player.currentFrame % frames.length] : null;
    playerSprite.userData.shadowFrame = frame || null;
    const image = playerTexture.image;

    if (frame && image && image.width && image.height) {
        playerTexture.repeat.set(frame.w / image.width, frame.h / image.height);
        playerTexture.offset.set(frame.x / image.width, 1 - (frame.y + frame.h) / image.height);
        playerTexture.updateMatrix();
    }
}

const debugPanel = document.getElementById('debug-panel');
const debugPlayerStatus = document.getElementById('debug-player-status');
const debugMonsterStatus = document.getElementById('debug-monster-status');
const debugPlayerVulnerability = document.getElementById('debug-player-vulnerability');
const debugMonsterVulnerability = document.getElementById('debug-monster-vulnerability');
let debugVisible = false;

function createDebugRectangle(color, opacity) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(12), 3));
    const line = new THREE.LineLoop(geometry, new THREE.LineBasicMaterial({
        color, transparent: true, opacity, depthTest: false, depthWrite: false
    }));
    line.renderOrder = PLAYER_SPRITE_RENDER_ORDER + 5;
    line.frustumCulled = false;
    line.visible = false;
    scene.add(line);
    return line;
}

const debugRectangles = {
    playerMovement: createDebugRectangle(0xf2c14e, 0.55),
    playerBody: createDebugRectangle(0x56d6a0, 0.95),
    playerAttack: createDebugRectangle(0x59c8ff, 0.42),
    monsterBody: createDebugRectangle(0xff6677, 0.95),
    monsterAttack: createDebugRectangle(0xffa64d, 0.42)
};

function updateDebugRectangle(line, rect, opacity) {
    if (!debugVisible || !rect || rect.width <= 0 || rect.height <= 0) {
        line.visible = false;
        return;
    }
    const positions = line.geometry.attributes.position.array;
    const x0 = rect.x, x1 = rect.x + rect.width;
    const z0 = rect.y, z1 = rect.y + rect.height;
    positions.set([x0, 0.35, z0, x1, 0.35, z0, x1, 0.35, z1, x0, 0.35, z1]);
    line.geometry.attributes.position.needsUpdate = true;
    line.material.opacity = opacity;
    line.visible = true;
}

function refreshDebugPanel() {
    if (!debugVisible) return;
    const player = gameState.player;
    const monster = ashenWarden;
    debugPlayerStatus.textContent =
        'Игрок · HP ' + player.hp + '/' + player.maxHp +
        ' · потеря HP: ' + (player.debugNoHpLoss ? 'ОТКЛ.' : 'ВКЛ.') +
        ' · ' + (player.canReceiveDamage ? 'уязвим' : 'неуязвим') +
        ' · ' + player.currentAnimation + ' #' + player.currentFrame;
    debugMonsterStatus.textContent =
        'Пепельный страж · HP ' + monster.hp + '/' + monster.maxHp +
        ' · потеря HP: ' + (monster.debugNoHpLoss ? 'ОТКЛ.' : 'ВКЛ.') +
        ' · ' + (monster.canReceiveDamage ? 'уязвим' : 'неуязвим') +
        ' · AI: ' + monster.state +
        (monster.attackPhase ? ' / ' + monster.attackPhase : '');
    debugPlayerVulnerability.textContent =
        'Игрок теряет HP: ' + (player.debugNoHpLoss ? 'НЕТ' : 'ДА');
    debugMonsterVulnerability.textContent =
        'Монстр теряет HP: ' + (monster.debugNoHpLoss ? 'НЕТ' : 'ДА');
}

function updateCombatDebug() {
    if (!debugVisible) {
        Object.values(debugRectangles).forEach(line => { line.visible = false; });
        return;
    }
    const player = gameState.player;
    const monster = ashenWarden;
    const playerFrames =
        player.animations.attack.byDirection?.[player.direction]?.length ||
        player.animations.attack.length ||
        player.animations.attack.frames?.length || 0;
    const playerAttackIsActive = player.isAttacking &&
        combatSystem.isAttackFrameActive(player.currentFrame, playerFrames);
    updateDebugRectangle(debugRectangles.playerMovement,
        combatSystem.getMovementHitbox(player), 0.52);
    updateDebugRectangle(debugRectangles.playerBody,
        combatSystem.getBodyHitbox(player), player.canReceiveDamage ? 0.95 : 0.3);
    updateDebugRectangle(debugRectangles.playerAttack,
        combatSystem.createDirectionalAttackHitbox(player, player.direction, player.hitboxes.attack),
        playerAttackIsActive ? 0.95 : 0.25);
    updateDebugRectangle(debugRectangles.monsterBody,
        combatSystem.getBodyHitbox(monster), monster.canReceiveDamage ? 0.95 : 0.3);
    updateDebugRectangle(debugRectangles.monsterAttack,
        combatSystem.createDirectionalAttackHitbox(monster, monster.direction, monster.hitboxes.attack),
        monster.attackPhase === 'active' ? 0.95 : 0.25);
    refreshDebugPanel();
}

debugPlayerVulnerability.addEventListener('click', () => {
    gameState.player.debugNoHpLoss = !gameState.player.debugNoHpLoss;
    refreshDebugPanel();
});
debugMonsterVulnerability.addEventListener('click', () => {
    ashenWarden.debugNoHpLoss = !ashenWarden.debugNoHpLoss;
    refreshDebugPanel();
});

const torchFixtures = [];
let torchAnimationClock = 0;

// Every torch receives its independent animation profile before gameplay starts.

function createTorchFixtures(anchors, atlasTexture, asset, rows, frameCount, frameDurationMs) {
    const geometry = new THREE.PlaneGeometry(
        asset.cellWidth * PIXEL_ART_SCALE / CAMERA_ZOOM * TORCH_ART_SCALE,
        asset.cellHeight * PIXEL_ART_SCALE / CAMERA_ZOOM * TORCH_ART_SCALE
    );

    for (const anchor of anchors) {
        const glowOnly = anchor.glowOnly === true;
        const directionRow = rows.indexOf(anchor.direction);
        if (!glowOnly && directionRow < 0) continue;

        const motionProfile = torchAnimation.createMotionProfile(
            anchor.key,
            frameCount,
            frameDurationMs
        );
        let map = null;
        let mesh = null;

        // Lower room edges are invisible light emitters. They deliberately
        // create no atlas, material or billboard, only a glow source.
        if (!glowOnly) {
            map = atlasTexture.clone();
            configureSpriteTexture(map);
            map.repeat.set(1 / frameCount, 1 / rows.length);
            map.offset.set(
                motionProfile.initialFrame / frameCount,
                1 - (directionRow + 1) / rows.length
            );
            map.updateMatrix();
            map.needsUpdate = true;

            const material = new THREE.MeshBasicMaterial({
                map,
                transparent: true,
                alphaTest: 0.05,
                side: THREE.DoubleSide,
                depthWrite: false,
                depthTest: false,
                toneMapped: false
            });
            mesh = new THREE.Mesh(geometry, material);
            mesh.name = (anchor.kind === 'room' ? 'Room sconce ' : 'Corridor wall torch ') + anchor.key;
            const isSideWallTorch = anchor.kind === 'corridor' &&
                (anchor.wallSide === 'left' || anchor.wallSide === 'right');
            mesh.renderOrder = isSideWallTorch
                ? SIDE_WALL_TORCH_RENDER_ORDER
                : TORCH_RENDER_ORDER;
            mesh.frustumCulled = false;
            mesh.position.set(anchor.x, WALL_DIVIDER_LIFT + 0.03, anchor.z);
            mesh.userData.wallTorch = {
                key: anchor.key,
                kind: anchor.kind,
                direction: anchor.direction,
                wallSide: anchor.wallSide
            };
            scene.add(mesh);
        }

        torchFixtures.push({
            mesh,
            map,
            glowOnly,
            wallSide: anchor.wallSide,
            anchor: new THREE.Vector3(anchor.x, WALL_DIVIDER_LIFT + 0.03, anchor.z),
            glowPosition: new THREE.Vector3(),
            glowSizeWorld: anchor.kind === 'room'
                ? globalThis.DungeonLighting.CONFIG.ROOM_GLOW_SIZE_WORLD
                : globalThis.DungeonLighting.CONFIG.CORRIDOR_GLOW_SIZE_WORLD,
            height: glowOnly
                ? 0
                : asset.cellHeight * PIXEL_ART_SCALE / CAMERA_ZOOM * TORCH_ART_SCALE,
            frameCount,
            frameDurationMs: motionProfile.frameDurationMs,
            phaseMs: motionProfile.phaseMs,
            flickerPhaseA: motionProfile.flickerPhaseA,
            flickerPhaseB: motionProfile.flickerPhaseB,
            flickerSpeedA: motionProfile.flickerSpeedA,
            flickerSpeedB: motionProfile.flickerSpeedB,
            currentFrame: motionProfile.initialFrame
        });
    }

    geometry.computeBoundingSphere();
}

async function loadDungeonTorchFixtures() {
    try {
        const manifestUrl = new URL('./assets/torches/manifest.json?v=wall-torches-03', window.location.href);
        const response = await fetch(manifestUrl.href);
        if (!response.ok) throw new Error('Torch atlas manifest request failed: ' + response.status);

        const manifest = await response.json();
        const frameCount = manifest.frameCount;
        const frameDurationMs = manifest.frameDurationMs;
        const rows = manifest.rows;
        if (manifest.version !== 1 || manifest.loop !== true ||
            !Number.isInteger(frameCount) || frameCount < 1 ||
            !Number.isFinite(frameDurationMs) || frameDurationMs <= 0 ||
            !Array.isArray(rows) ||
            rows.join('|') !== 'south_front|east_right_side|west_left_side') {
            throw new Error('Torch atlas manifest has an unsupported animation or direction layout.');
        }

        const roomAsset = manifest.assets?.room_sconce;
        const corridorAsset = manifest.assets?.corridor_wall_torch;
        for (const asset of [roomAsset, corridorAsset]) {
            if (!asset?.path || !Number.isInteger(asset.width) ||
                !Number.isInteger(asset.height) || !Number.isInteger(asset.cellWidth) ||
                !Number.isInteger(asset.cellHeight) ||
                asset.width !== asset.cellWidth * frameCount ||
                asset.height !== asset.cellHeight * rows.length ||
                !Array.isArray(asset.directions) ||
                asset.directions.join('|') !== rows.join('|')) {
                throw new Error('Torch atlas dimensions do not match the manifest cell layout.');
            }
        }

        const loadAtlas = async asset => {
            const imageUrl = new URL(asset.path, manifestUrl);
            imageUrl.searchParams.set('v', 'wall-torches-03');
            const texture = await new Promise((resolve, reject) => {
                new THREE.TextureLoader().load(imageUrl.href, resolve, undefined, reject);
            });
            if (texture.image.width !== asset.width || texture.image.height !== asset.height) {
                texture.dispose();
                throw new Error('Torch atlas PNG dimensions do not match the manifest: ' + asset.path);
            }
            configureSpriteTexture(texture);
            return texture;
        };

        const [roomTexture, corridorTexture] = await Promise.all([
            loadAtlas(roomAsset),
            loadAtlas(corridorAsset)
        ]);

        const northRoomAnchors = dungeonDecoration.getNorthWallTorchAnchors(
            gameState.grid,
            gameState.rooms,
            TILE_SIZE,
            ROOM_TORCH_NORTH_WALL_INSET
        );
        const southRoomAnchors = dungeonDecoration.getSouthWallTorchAnchors(
            gameState.grid,
            gameState.rooms,
            TILE_SIZE
        );
        const roomAnchors = [...northRoomAnchors, ...southRoomAnchors];
        const corridorAnchors = dungeonDecoration.getCorridorWallTorchAnchors(
            gameState.grid,
            gameState.rooms,
            TILE_SIZE,
            {
                northFaceDepth: TORCH_NORTH_WALL_INSET,
                sideFaceInset: TORCH_SIDE_WALL_INSET,
                spacingTiles: 5,
                minRunTiles: 5
            }
        );

        createTorchFixtures(
            roomAnchors, roomTexture, roomAsset, rows, frameCount, frameDurationMs
        );
        createTorchFixtures(
            corridorAnchors, corridorTexture, corridorAsset, rows, frameCount, frameDurationMs
        );
        dungeonLighting.setSources(torchFixtures);

        console.info('Loaded procedural wall torches:', {
            roomSconces: roomAnchors.length,
            northRoomSconces: northRoomAnchors.length,
            southRoomSconces: southRoomAnchors.length,
            corridorTorches: corridorAnchors.length,
            frameCount,
            frameDurationMs,
            roomNorthWallInset: ROOM_TORCH_NORTH_WALL_INSET,
            corridorNorthWallInset: TORCH_NORTH_WALL_INSET,
            sideWallOverlapPx: TORCH_SIDE_WALL_OVERLAP_PX
        });
    } catch (error) {
        // Missing decoration must never stop the dungeon or player from loading.
        console.error('Could not load wall torch atlases; continuing without torches.', error);
    }
}

function updateTorchFixtures(dt) {
    if (!torchFixtures.length) return;
    torchAnimationClock += dt;

    for (const fixture of torchFixtures) {
        if (fixture.glowOnly) {
            // Exact lower contour coordinates: no sprite-height offset.
            fixture.glowPosition.copy(fixture.anchor);
            continue;
        }

        fixture.mesh.quaternion.copy(camera.quaternion);
        fixture.mesh.position.copy(fixture.anchor)
            .addScaledVector(spriteScreenUp, fixture.height / 2);
        // The glow centre sits slightly above the fixture pivot, at the flame.
        fixture.glowPosition.copy(fixture.mesh.position)
            .addScaledVector(spriteScreenUp, fixture.height * 0.2);

        const frame = Math.floor(
            (torchAnimationClock + fixture.phaseMs) / fixture.frameDurationMs
        ) % fixture.frameCount;
        if (frame !== fixture.currentFrame) {
            fixture.currentFrame = frame;
            fixture.map.offset.x = frame / fixture.frameCount;
            fixture.map.updateMatrix();
        }
    }
}

loadDungeonTorchFixtures();

async function loadPixelLabPlayerAtlas() {
    try {
        const response = await fetch('./Black_knight_in_black_st-Idle.json?v=pixel-lab-atlas-01');
        if (!response.ok) throw new Error('Atlas manifest request failed: ' + response.status);

        const manifest = await response.json();
        const character = manifest.character;
        const sheet = manifest.spritesheet;
        if (!character?.size?.width || !character?.size?.height ||
            !sheet?.path || !sheet?.cell_size?.width || !sheet?.cell_size?.height ||
            !sheet?.sheet_size?.width || !sheet?.sheet_size?.height ||
            !Number.isInteger(sheet.columns) || !Array.isArray(sheet.rows)) {
            throw new Error('PixelLab atlas manifest is missing required dimensions or rows.');
        }

        const cellWidth = sheet.cell_size.width;
        const cellHeight = sheet.cell_size.height;
        if (sheet.columns * cellWidth !== sheet.sheet_size.width ||
            sheet.rows.length * cellHeight !== sheet.sheet_size.height) {
            throw new Error('PixelLab atlas dimensions do not match its cell grid.');
        }

        const cardinalDirections = ['south', 'east', 'north', 'west'];
        const animations = {
            idle: { frames: [], byDirection: {}, length: 0, speed: 180 },
            run: { frames: [], byDirection: {}, length: 0, speed: 70 },
            attack: { frames: [], byDirection: {}, length: 0, speed: 58 }
        };

        sheet.rows.forEach((row, rowIndex) => {
            if (row.type !== 'animation') return;

            const label = String(row.animation || '').trim().toLowerCase();
            const kind = label === 'idle' ? 'idle' : label === 'running' ? 'run' : 'attack';
            if (!cardinalDirections.includes(row.direction)) return;
            if (!Number.isInteger(row.frame_count) || row.frame_count < 1 ||
                row.frame_count > sheet.columns) {
                throw new Error('Invalid frame count in PixelLab ' + kind + ' row.');
            }

            if (animations[kind].length && animations[kind].length !== row.frame_count) {
                throw new Error('PixelLab ' + kind + ' rows have inconsistent frame counts.');
            }
            if (animations[kind].byDirection[row.direction]) {
                throw new Error('Duplicate PixelLab ' + kind + ' row for ' + row.direction + '.');
            }

            animations[kind].length = row.frame_count;
            animations[kind].byDirection[row.direction] = Array.from(
                { length: row.frame_count },
                (_, column) => ({
                    x: column * cellWidth,
                    y: rowIndex * cellHeight,
                    w: cellWidth,
                    h: cellHeight
                })
            );
        });

        for (const kind of ['idle', 'run', 'attack']) {
            for (const direction of cardinalDirections) {
                if (!animations[kind].byDirection[direction]) {
                    throw new Error('PixelLab atlas is missing ' + kind + ' frames for ' + direction + '.');
                }
            }
        }

        // No separate shield animation is included yet; keep the visual stable while E is held.
        animations.shield = {
            frames: [],
            byDirection: animations.idle.byDirection,
            length: animations.idle.length,
            speed: animations.idle.speed
        };

        const imageUrl = new URL(sheet.path, window.location.href);
        imageUrl.searchParams.set('v', 'pixel-lab-atlas-01');
        const atlasTexture = await new Promise((resolve, reject) => {
            new THREE.TextureLoader().load(imageUrl.href, resolve, undefined, reject);
        });

        if (atlasTexture.image.width !== sheet.sheet_size.width ||
            atlasTexture.image.height !== sheet.sheet_size.height) {
            atlasTexture.dispose();
            throw new Error('PixelLab PNG dimensions do not match the JSON manifest.');
        }

        configureSpriteTexture(atlasTexture);
        playerTexture = atlasTexture;
        playerMaterial.map = atlasTexture;
        playerMaterial.needsUpdate = true;
        gameState.player.animations = animations;

        // Pixel art is enlarged by an integer 2x nearest-neighbour scale.
        // Camera zoom 2 makes every source pixel exactly two CSS pixels.
        if (character.size.width !== PLAYER_ARTWORK_SIZE ||
            character.size.height !== PLAYER_ARTWORK_SIZE) {
            throw new Error('PixelLab character artwork must be 64x64 for the configured 2x pixel scale.');
        }
        const spriteWidth = cellWidth * PIXEL_ART_SCALE / CAMERA_ZOOM;
        const spriteHeight = cellHeight * PIXEL_ART_SCALE / CAMERA_ZOOM;
        playerSprite.geometry.dispose();
        playerSprite.geometry = new THREE.PlaneGeometry(spriteWidth, spriteHeight);
        // The exported cell uses a cell-centre pivot; align the character's
        // visible bottom with the floor while keeping transparent padding clear.
        playerSprite.userData.baseY =
            character.size.height * PIXEL_ART_SCALE / (2 * CAMERA_ZOOM);
        playerSprite.userData.directionalAtlas = true;

        const activeAnimation = animations[gameState.player.currentAnimation] || animations.idle;
        if (gameState.player.currentFrame >= activeAnimation.length) gameState.player.currentFrame = 0;
        gameState.player.animTime = 0;
        updatePlayerSprite();

        console.info('Loaded PixelLab Black Knight atlas:', {
            directions: cardinalDirections,
            idleFrames: animations.idle.length,
            runFrames: animations.run.length,
            attackFrames: animations.attack.length,
            cellWidth,
            cellHeight
        });
    } catch (error) {
        console.error('Could not load PixelLab Black Knight atlas; keeping the fallback sprite.', error);
    }
}

loadPixelLabPlayerAtlas();

const portalGroup=new THREE.Group();
if(gameState.portal) {
    const base=new THREE.Mesh(
        new THREE.CylinderGeometry(
            WORLD_SCALE.PORTAL_BASE_TOP_RADIUS,
            WORLD_SCALE.PORTAL_BASE_BOTTOM_RADIUS,
            WORLD_SCALE.PORTAL_BASE_HEIGHT,
            32
        ),
        new THREE.MeshBasicMaterial({ color: 0x241334 })
    );
    base.position.y = WORLD_SCALE.PORTAL_BASE_Y;
    portalGroup.add(base);
    const ring=new THREE.Mesh(
        new THREE.TorusGeometry(
            WORLD_SCALE.PORTAL_RING_RADIUS,
            WORLD_SCALE.PORTAL_RING_TUBE,
            10,
            48
        ),
        new THREE.MeshBasicMaterial({ color: 0xb66bff })
    );
    ring.rotation.x = Math.PI / 2;
    ring.position.y = WORLD_SCALE.PORTAL_RING_Y;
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
    const width = window.innerWidth;
    const height = window.innerHeight;
    renderer.setSize(width, height, false);
    camera.left = -width / (2 * CAMERA_ZOOM);
    camera.right = width / (2 * CAMERA_ZOOM);
    camera.top = height / (2 * CAMERA_ZOOM);
    camera.bottom = -height / (2 * CAMERA_ZOOM);
    camera.updateProjectionMatrix();
    updateCamera();
}
window.addEventListener('resize',resizeGame,{passive:true});
resizeGame();
updatePlayerSprite();

// Input Handlers
window.addEventListener('keydown', (e) => {
    if (e.code === 'F3') {
        e.preventDefault();
        debugVisible = !debugVisible;
        debugPanel.classList.toggle('hidden', !debugVisible);
        updateCombatDebug();
        return;
    }
    gameState.keys[e.code] = true;
    const key = typeof e.key === 'string' ? e.key.toLowerCase() : '';
    if (key) gameState.keys[key] = true;
    const player = gameState.player;
    if (e.code === 'Space' && !e.repeat && !player.isShielding) {
        const attackFrameCount =
            player.animations.attack.byDirection?.[player.direction]?.length ||
            player.animations.attack.length ||
            player.animations.attack.frames?.length ||
            0;
        if (!player.isAttacking ||
            playerAnimation.canChainAttack(player.currentFrame, attackFrameCount)) {
            // A new tap during the final recovery frames starts the next swing
            // immediately instead of waiting for the old clip to finish.
            beginPlayerAttack(player);
        } else {
            // Preserve one early tap so mashing feels responsive without
            // allowing held Space to auto-repeat attacks.
            player.queuedAttack = true;
        }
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
    const key = typeof e.key === 'string' ? e.key.toLowerCase() : '';
    if (key) gameState.keys[key] = false;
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
    updateHitFlashTimer(p, dt);
    for (const monster of gameState.monsters) updateHitFlashTimer(monster, dt);

    // The attack moves through its opening and recovery frames, with a
    // short planted pause across the central impact frames.
    const attackFrameCount =
        p.animations.attack.byDirection?.[p.direction]?.length ||
        p.animations.attack.length ||
        p.animations.attack.frames?.length ||
        0;
    const attackMovementAllowed = !p.isAttacking ||
        playerAnimation.canMoveDuringAttack(p.currentFrame, attackFrameCount);

    if (!p.isDead && !p.isShielding && attackMovementAllowed) {
        p.vx = 0;
        p.vy = 0;
        if (isMovementKeyPressed('up')) p.vy -= 1;
        if (isMovementKeyPressed('down')) p.vy += 1;
        if (isMovementKeyPressed('left')) p.vx -= 1;
        if (isMovementKeyPressed('right')) p.vx += 1;

        if (p.vx !== 0 || p.vy !== 0) {
            const mag = Math.hypot(p.vx, p.vy);
            p.vx /= mag;
            p.vy /= mag;

            const horizontalDominant = Math.abs(p.vx) > Math.abs(p.vy);
            p.direction = horizontalDominant
                ? (p.vx > 0 ? 'east' : 'west')
                : (p.vy > 0 ? 'south' : 'north');
            if (horizontalDominant) p.facing = p.vx > 0 ? 1 : -1;

            const movement = dungeonCollision.moveWithWallSlide(
                p,
                {
                    dx: p.vx * p.moveSpeed * dt / 1000,
                    dy: p.vy * p.moveSpeed * dt / 1000
                },
                gameState.grid,
                {
                    tileSize: TILE_SIZE,
                    epsilon: COLLISION_EPSILON,
                    upperWallSegments
                }
            );
            p.x = movement.x;
            p.y = movement.y;
        }
        p.currentAnimation = p.isAttacking
            ? 'attack'
            : (p.vx !== 0 || p.vy !== 0) ? 'run' : 'idle';
    } else {
        p.vx = 0;
        p.vy = 0;
        p.currentAnimation = p.isDead
            ? 'idle'
            : (p.isShielding ? 'shield' : (p.isAttacking ? 'attack' : 'idle'));
    }

    // Animation Update — new atlas clips are stored in byDirection, not frames.
    const anim = p.animations[p.currentAnimation];
    const directionalFrames = anim?.byDirection?.[p.direction];
    const frameList = directionalFrames?.length ? directionalFrames : anim?.frames;
    const frameCount = frameList?.length || 0;
    if (anim && frameCount > 0) {
        p.animTime += dt;
        if (p.animTime >= anim.speed) {
            p.currentFrame++;
            if (p.currentFrame >= frameCount) {
                p.currentFrame = 0;
                if (p.isAttacking) {
                    if (p.queuedAttack) {
                        beginPlayerAttack(p);
                    } else {
                        p.isAttacking = false;
                        p.currentAnimation = (p.vx !== 0 || p.vy !== 0) ? 'run' : 'idle';
                        p.currentFrame = 0;
                        p.animTime = 0;
                    }
                }
            } else {
                p.animTime -= anim.speed;
            }
        }
    } else if (p.isAttacking) {
        // Never leave movement locked if an animation clip is missing.
        p.isAttacking = false;
        p.queuedAttack = false;
        p.currentAnimation = 'idle';
        p.currentFrame = 0;
        p.animTime = 0;
    }

    // Resolve hitboxes after advancing the visible animation frame.
    const playerAttackFrameCount =
        p.animations.attack.byDirection?.[p.direction]?.length ||
        p.animations.attack.length ||
        p.animations.attack.frames?.length || 0;
    const playerAttackActive = p.isAttacking &&
        combatSystem.isAttackFrameActive(p.currentFrame, playerAttackFrameCount);
    const playerAttackHitbox = playerAttackActive
        ? combatSystem.createDirectionalAttackHitbox(p, p.direction, p.hitboxes.attack)
        : null;

    for (const monster of gameState.monsters) {
        const aiResult = monsterAI.updateMonster(monster, p, dt, {
            tileSize: TILE_SIZE,
            grid: gameState.grid,
            collision: dungeonCollision,
            upperWallSegments,
            epsilon: COLLISION_EPSILON,
            combat: combatSystem
        });

        if (playerAttackHitbox && !monster.isDead &&
            !p.attackHitTargets.has(monster.id) &&
            combatSystem.intersects(playerAttackHitbox, combatSystem.getBodyHitbox(monster))) {
            const damage = combatSystem.applyDamage(monster, p.attackDamage);
            if (damage.applied) {
                p.attackHitTargets.add(monster.id);
                monsterAI.provoke(monster, p);
                spawnBloodBurst(monster, p);
                if (damage.killed) {
                    spawnBloodBurst(monster, p, { count: 8, intensity: 1.28 });
                    createDeathBloodMark(monster);
                }
            }
        }

        if (aiResult.attackHitbox && !monster.attackHasHit &&
            combatSystem.intersects(aiResult.attackHitbox, combatSystem.getBodyHitbox(p))) {
            const damage = combatSystem.applyDamage(p, monster.attackDamage);
            if (damage.applied) spawnBloodBurst(p, monster);
            monster.attackHasHit = true;
        }
        updateMonsterSprite(monster, dt);
    }
    updateBloodEffects(dt);

    // Center the player at 2x zoom without exposing space outside the map.
    updateCamera();
    updatePlayerSprite();
    updateTorchFixtures(dt);
    dungeonLighting.update(
        torchAnimationClock,
        window.innerWidth / CAMERA_ZOOM,
        window.innerHeight / CAMERA_ZOOM
    );
    updateCombatDebug();
    // Portal detection uses the player's center, not the top-left corner.
    if (gameState.portal) {
        const playerCenterX = p.x + p.width / 2;
        const playerCenterY = p.y + p.height / 2;
        const dist = Math.hypot(playerCenterX - gameState.portal.x, playerCenterY - gameState.portal.y);
        if (dist < WORLD_SCALE.PORTAL_ACTIVATION_RADIUS) {
            alert("Уровень пройден! Вы победили!");
            location.reload();
        }
    }

    hpFill.style.width = ((p.hp / p.maxHp) * 100) + "%";
    goldDisplay.innerText = gameState.gold;
}

// Entire gameplay frame is rendered by Three.js WebGL.
function draw() {
    bloodReflectionSystem.render();
    renderer.render(scene,camera);
}
function gameLoop(timestamp) {
    if (gameState.running) {
        update(timestamp);
        draw();
    }
    requestAnimationFrame(gameLoop);
}
requestAnimationFrame(gameLoop);

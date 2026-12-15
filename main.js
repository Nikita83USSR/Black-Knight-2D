/** Black Knight — Three.js 3D game runtime. */
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.js';

const loadingScreen = window.BlackKnightLoadingScreen;
const yieldToLoadingScreen = () =>
    new Promise(resolve => window.requestAnimationFrame(resolve));
function updateLoadingScreen(progress, status, detail = '') {
    loadingScreen?.update(progress, status, detail);
}
updateLoadingScreen(3, 'Подключаем игровой движок');
await yieldToLoadingScreen();

const canvas = document.getElementById('gameCanvas');
const WORLD_SCALE = globalThis.BlackKnightWorldScale;
if (!WORLD_SCALE) throw new Error('Character-based world scale module was not loaded.');
const TILE_SIZE = WORLD_SCALE.TILE_SIZE;
// Half-size repeat makes floor masonry features twice as dense.
const FLOOR_MATERIAL_SCALE = 0.5;
const FLOOR_MATERIAL_EFFECT_SCALE = (1 / FLOOR_MATERIAL_SCALE).toFixed(1);
const CAMERA_HEIGHT = WORLD_SCALE.CAMERA_HEIGHT;
const CAMERA_DEPTH = WORLD_SCALE.CAMERA_DEPTH;
const CAMERA_DISTANCE = Math.hypot(CAMERA_HEIGHT, CAMERA_DEPTH);
const CAMERA_COS_PITCH = CAMERA_HEIGHT / CAMERA_DISTANCE;
const COLLISION_EPSILON = 0.001;
const CAMERA_ZOOM = WORLD_SCALE.CAMERA_ZOOM;
const GAME_SETTINGS_STORAGE_KEY = 'black-knight.game-settings.v1';

function clampSettingVolume(value, fallback) {
    const number = Number(value);
    return Number.isFinite(number) ? Math.max(0, Math.min(1, number)) : fallback;
}

function loadInitialGameSettings() {
    let stored = {};
    try {
        stored = JSON.parse(window.localStorage.getItem(GAME_SETTINGS_STORAGE_KEY) || '{}') || {};
    } catch (_) {
        stored = {};
    }
    if (typeof stored !== 'object' || Array.isArray(stored)) stored = {};
    return {
        musicVolume: clampSettingVolume(stored.musicVolume, 0.42),
        soundVolume: clampSettingVolume(stored.soundVolume, 0.58),
        resolutionMode: stored.resolutionMode === 'x1' ? 'x1' : 'x2'
    };
}

const initialGameSettings = loadInitialGameSettings();
let musicVolume = initialGameSettings.musicVolume;
let soundVolume = initialGameSettings.soundVolume;
let selectedGameResolutionMode = initialGameSettings.resolutionMode;
const PIXEL_ART_SCALE = WORLD_SCALE.PIXEL_ART_SCALE;
const PLAYER_ARTWORK_SIZE = WORLD_SCALE.CHARACTER_ARTWORK_SIZE;
const PLAYER_WORLD_SIZE = WORLD_SCALE.CHARACTER_WORLD_SIZE;
const WALL_DIVIDER_DEPTH = TILE_SIZE / 6;
// Match the exact depth used by the rendered upper-wall face.
const TOP_WALL_DEPTH_LIMIT =
    PLAYER_WORLD_SIZE * WORLD_SCALE.UPPER_WALL_DEPTH_OVER_CHARACTER / CAMERA_COS_PITCH;
// World scale is fixed in CSS pixels. The camera shows more or less of the
// same-size world on different screens; it never stretches the geometry.
const GRID_WIDTH = 96;
const GRID_HEIGHT = 54;
// Experimental long vertical links. Quick rollback: change this single value to false.
const ENABLE_LONG_VERTICAL_CORRIDOR_EXPERIMENT = true;
const dungeonWalls = globalThis.DungeonWalls;
if (!dungeonWalls) throw new Error('Dungeon wall geometry module was not loaded.');
const dungeonNiches = globalThis.DungeonNiches;
if (!dungeonNiches?.createPlan || !dungeonNiches?.createBlockedArchPlan ||
    !dungeonNiches?.createSlenderArchPlan || !dungeonNiches?.createOpeningNormalMapData ||
    !dungeonNiches?.createNicheStoneMaterialMapData || !dungeonNiches?.createMasonryBlockLayout) {
    throw new Error('Dungeon niche decoration module was not loaded.');
}
const dungeonColumns = globalThis.DungeonColumns;
if (!dungeonColumns?.createPlan) {
    throw new Error('Dungeon column decoration module was not loaded.');
}
const dungeonBeams = globalThis.DungeonBeams;
if (!dungeonBeams?.createPlan || !dungeonBeams?.createRuntime) {
    throw new Error('Dungeon beam decoration module was not loaded.');
}
const dungeonHazards = globalThis.DungeonHazards;
if (!dungeonHazards?.createPlan || !dungeonHazards?.createRuntime) {
    throw new Error('Dungeon hazard module was not loaded.');
}
const ceilingReflectionLayout = globalThis.BlackKnightCeilingReflectionLayout;
if (!ceilingReflectionLayout?.buildLayoutMap) throw new Error('Ceiling reflection layout module was not loaded.');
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
const bloodReflection = globalThis.BlackKnightBloodReflection;
if (!bloodReflection?.create) {
    throw new Error('Blood reflection module was not loaded.');
}
const monsterAI = globalThis.BlackKnightMonsterAI;
if (!monsterAI) throw new Error('Monster AI module was not loaded.');
const monsterSpawning = globalThis.BlackKnightMonsterSpawning;
if (!monsterSpawning?.createSpawnPlan) throw new Error('Monster spawning module was not loaded.');
const monsterAnimation = globalThis.BlackKnightMonsterAnimation;
if (!monsterAnimation?.createAnimationSet || !monsterAnimation?.advance) {
    throw new Error('Monster animation module was not loaded.');
}
const ghostAI = globalThis.BlackKnightGhostAI;
if (!ghostAI?.createGhost || !ghostAI?.updateGhost || !ghostAI?.createAnimationSet) {
    throw new Error('Flying ghost AI module was not loaded.');
}
const crystalPenitentAI = globalThis.BlackKnightCrystalPenitentAI;
if (!crystalPenitentAI?.createBoss || !crystalPenitentAI?.updateBoss) throw new Error('Crystal Penitent boss AI module was not loaded.');
const crystalPenitentAnimation = globalThis.BlackKnightCrystalPenitentAnimation;
if (!crystalPenitentAnimation?.createAnimationSet || !crystalPenitentAnimation?.advance) throw new Error('Crystal Penitent animation module was not loaded.');
const crystalPenitentEffects = globalThis.BlackKnightCrystalPenitentEffects;
if (!crystalPenitentEffects?.createRuntime) throw new Error('Crystal Penitent effects module was not loaded.');
const characterRenderOrder = globalThis.BlackKnightCharacterRenderOrder;
if (!characterRenderOrder?.fromProjectedY) {
    throw new Error('Character depth-sorting module was not loaded.');
}

const menuMusicPlayer = globalThis.BlackKnightMusic.createMusicPlayer({
    audioFactory: () => new Audio(),
    basePath: 'music/',
    tracks: [0],
    loopSingle: true,
    volume: initialGameSettings.musicVolume
});
// Fetch the title theme as soon as the game module initializes. Playback still
// begins only inside the first real user gesture.
menuMusicPlayer.preload();
const gameMusicPlayer = globalThis.BlackKnightMusic.createMusicPlayer({
    audioFactory: () => new Audio(),
    basePath: 'music/',
    tracks: Array.from({ length: 20 }, (_, index) => index + 1),
    shuffle: true,
    volume: initialGameSettings.musicVolume
});

const knightAudio = globalThis.BlackKnightAudio.createAudioManager({
    audioFactory: src => new Audio(src),
    basePath: 'assets/',
    files: {
        // This recording contains the knight's intro line and is also reused on player death.
        dungeonIntro: 'Голос по описанию.mp3',
        playerDamage: 'черт.mp3',
        playerDeath: 'смерть.mp3',
        enemyKills: ['на.mp3', 'Лови.mp3', 'Получай.mp3']
    },
    // Keep the original voice/effects balance while scaling both from one master slider.
    volume: Math.min(1, initialGameSettings.soundVolume * (0.96 / 0.58))
});
// Buffer the short voice lines without trying to play audio before a user gesture.
knightAudio.preload();

// Synthesized effects are rendered to short AudioBuffers once, then mixed independently of voice lines.
const gameSfx = globalThis.BlackKnightSfx.createSoundEffectsManager({
    volume: initialGameSettings.soundVolume,
    maxVoices: 14
});
gameSfx.preload();
// Item drops are not in the current gameplay loop yet; this event is the ready-to-use pickup hook.
window.addEventListener('blackknight:item-pickup', () => gameSfx.play('itemPickup'));

// The intro screen is the only input target until the user makes a real
// gesture. That same trusted gesture reveals the menu and unlocks audio playback.
const introScreen = document.getElementById('intro-screen');
const inputControlsModule = globalThis.BlackKnightInputControls;
if (!inputControlsModule?.createController) {
    throw new Error('Mobile and gamepad input module was not loaded.');
}
const inputControls = inputControlsModule.createController();
// Phones show exactly twice the world area: effective camera zoom 2 -> 1.
// Sprite geometry remains at the desktop pixel-art scale; only the camera frustum changes.
const MOBILE_CAMERA_ZOOM = CAMERA_ZOOM / 2;
let ACTIVE_CAMERA_ZOOM = inputControls.isMobileDevice
    ? MOBILE_CAMERA_ZOOM
    : (selectedGameResolutionMode === 'x1' ? MOBILE_CAMERA_ZOOM : CAMERA_ZOOM);
// Reserved for future diagonal attack atlas frames. Keep disabled until x8 textures exist.
const diagonalAttackExperimentEnabled = false;
const MOBILE_RENDER_PROFILE = Object.freeze({
    MAX_PIXEL_RATIO: 1.25,
    MIN_PIXEL_RATIO: 0.85,
    PIXEL_RATIO_STEP_DOWN: 0.15,
    PIXEL_RATIO_STEP_UP: 0.1,
    SAMPLE_WINDOW_MS: 2500,
    DOWNGRADE_AVERAGE_FRAME_MS: 22.5,
    UPGRADE_AVERAGE_FRAME_MS: 17.5,
    UPGRADE_STABLE_WINDOWS: 2,
    LIGHTING_MASK_UPDATE_MS: 1000 / 30,
    REFLECTION_UPDATE_MS: 1000 / 30
});
const MOBILE_PERF_DEBUG =
    new URLSearchParams(window.location.search).get('mobilePerf') === '1';
const GRAPHICS_DIAGNOSTICS_ENABLED = MOBILE_PERF_DEBUG ||
    new URLSearchParams(window.location.search).get('perf') === '1';
let introDismissed = false;
let menuMusicStarted = false;
let gameMusicStarted = false;
let gamePaused = false;
let mainMenuRequiresFreshRun = false;
let levelTransitionStarted = false;
const launchParams = new URLSearchParams(window.location.search);
const autoStartFromDeathRestart = launchParams.get('restart') === '1';
// Portal progression bypasses the intro/menu after the new dungeon has loaded.
const autoStartFromNextLevel = launchParams.get('nextLevel') === '1';
const autoStartOnLaunch = autoStartFromDeathRestart || autoStartFromNextLevel;

function resolveDungeonSeed(search, fallbackSeed) {
    const fallback = (Number(fallbackSeed) || 0) >>> 0;
    const params = new URLSearchParams(String(search || ''));
    const raw = params.get('seed');
    if (raw === null || raw.length === 0) return fallback;
    for (let index = 0; index < raw.length; index++) {
        const character = raw.charCodeAt(index);
        if (character < 48 || character > 57) return fallback;
    }
    const parsed = Number(raw);
    return Number.isSafeInteger(parsed) && parsed >= 0 && parsed <= 0xffffffff
        ? parsed >>> 0
        : fallback;
}

function resolveLevelNumber(search) {
    const parsed = Number(new URLSearchParams(String(search || '')).get('level'));
    return Number.isSafeInteger(parsed) && parsed >= 1 ? Math.min(parsed, 9999) : 1;
}

function createSameSeedRestartUrl(locationHref, seed, level = 1) {
    const url = new URL(String(locationHref));
    url.search = '';
    url.hash = '';
    url.searchParams.set('seed', String((Number(seed) || 0) >>> 0));
    if (Number.isSafeInteger(level) && level > 1) {
        url.searchParams.set('level', String(level));
    }
    url.searchParams.set('restart', '1');
    return url.toString();
}

function createNextLevelUrl(locationHref, nextLevel, currentDungeonSeed) {
    const url = new URL(String(locationHref));
    url.search = '';
    url.hash = '';

    // Guarantee that the next dungeon does not reuse the current seed.
    const currentSeed = (Number(currentDungeonSeed) || 0) >>> 0;
    let nextSeed = makeFreshDungeonSeed();
    if (nextSeed === currentSeed) nextSeed = (nextSeed + 1) >>> 0;

    const nextLevelNumber = Math.min(
        9999,
        Math.max(2, Math.floor(Number(nextLevel) || 2))
    );
    url.searchParams.set('seed', String(nextSeed));
    url.searchParams.set('level', String(nextLevelNumber));
    // A dedicated flag makes the portal transition explicitly auto-start.
    url.searchParams.set('nextLevel', '1');
    return url.toString();
}

function createDeathFlow(fallDurationMs = 1100, bloodDurationMs = 2850) {
    let state = 'idle';
    let stateStartedAt = 0;
    return Object.freeze({
        begin(now) {
            const timestamp = Number(now);
            if (state !== 'idle' || !Number.isFinite(timestamp)) return false;
            state = 'falling';
            stateStartedAt = timestamp;
            return true;
        },
        update(now) {
            const timestamp = Number(now);
            const previous = state;
            if (!Number.isFinite(timestamp)) return { previous, state, changed: false };
            if (state === 'falling' && timestamp - stateStartedAt >= fallDurationMs) {
                state = 'filling';
                stateStartedAt = timestamp;
            } else if (state === 'filling' &&
                timestamp - stateStartedAt >= bloodDurationMs) {
                state = 'ready';
            }
            return { previous, state, changed: previous !== state };
        },
        reset() {
            state = 'idle';
            stateStartedAt = 0;
        },
        getState: () => state
    });
}
const deathFlow = createDeathFlow();
const makeFreshDungeonSeed = () =>
    (Date.now() ^ Math.floor(Math.random() * 0x100000000)) >>> 0;

function startMenuMusicFromGesture() {
    if (menuMusicStarted || gameMusicStarted) return false;
    menuMusicStarted = true;
    const started = menuMusicPlayer.start();
    // Buffer one already-shuffled gameplay track while the player is in the
    // menu. prepare() never calls play(), so it does not bypass autoplay rules.
    gameMusicPlayer.prepare();
    return started;
}

let menuRendererLoadPromise = null;
function ensureMenuRenderer() {
    if (!menuRendererLoadPromise) {
        menuRendererLoadPromise = import('./menu-renderer.js?v=death-wipe-top-down-01')
            .catch(error => {
                console.warn('Menu renderer unavailable; using the lightweight CSS menu.', error);
                return null;
            });
    }
    return menuRendererLoadPromise;
}

function enterMainMenuFromGesture(event) {
    if (introDismissed) return;
    introDismissed = true;

    // Request fullscreen synchronously from the original trusted touch/click.
    // Some Android WebViews do not reliably dispatch Pointer Events for a
    // full-screen button, so touchstart and the semantic click are fallbacks.
    if (event.isTrusted !== false) inputControls.requestImmersiveMode();

    introScreen.removeEventListener('pointerdown', enterMainMenuFromGesture);
    introScreen.removeEventListener('touchstart', enterMainMenuFromGesture);
    introScreen.removeEventListener('click', enterMainMenuFromGesture);
    document.removeEventListener('keydown', enterMainMenuFromGesture, true);

    if (event.type !== 'keydown') {
        if (event.cancelable) event.preventDefault();
        event.stopPropagation();
        if (event.stopImmediatePropagation) event.stopImmediatePropagation();
    } else {
        event.preventDefault();
        event.stopImmediatePropagation();
    }

    introScreen.classList.add('hidden');
    menuScreen.classList.remove('hidden');
    menuScreen.inert = false;
    menuScreen.setAttribute('aria-hidden', 'false');
    ensureMenuRenderer();
    gameSfx.play('menuOpen');
    startMenuMusicFromGesture();
}

function startGameMusic() {
    if (gameMusicStarted) return false;
    gameMusicStarted = true;
    menuMusicPlayer.stop();
    return gameMusicPlayer.start();
}

// Bind directly to the visible intro button. Pointer Events are preferred;
// Touch Events and click cover Android browsers/WebViews with inconsistent
// pointer dispatch. A guard inside the handler makes these mutually exclusive.
introScreen.addEventListener('pointerdown', enterMainMenuFromGesture, { passive: false });
introScreen.addEventListener('touchstart', enterMainMenuFromGesture, { passive: false });
introScreen.addEventListener('click', enterMainMenuFromGesture, { passive: false });
document.addEventListener('keydown', enterMainMenuFromGesture, true);

// The world is deliberately larger than the viewport so exploration matters.
// The dungeon layout is independent of screen resolution.

// Gameplay is rendered by WebGL; no Canvas 2D context is created.

// UI Elements
const hpFill = document.getElementById('hp-fill');
const goldDisplay = document.getElementById('gold-count');
const bossHud = document.getElementById('boss-hud');
const bossHpFill = document.getElementById('boss-hp-fill');
const bossPhaseLabel = document.getElementById('boss-phase-label');
const menuScreen = document.getElementById('menu-screen');
const mainMenuOptions = document.getElementById('main-menu-options');
const settingsScreen = document.getElementById('settings-screen');
const startBtn = document.getElementById('start-btn');
const settingsBtn = document.getElementById('settings-btn');
const backBtn = document.getElementById('back-btn');
const hud = document.getElementById('hud');
const pauseButton = document.getElementById('pause-button');
const resumeBtn = document.getElementById('resume-btn');
const musicVolumeInput = document.getElementById('music-volume');
const musicVolumeOutput = document.getElementById('music-volume-value');
const soundVolumeInput = document.getElementById('sound-volume');
const soundVolumeOutput = document.getElementById('sound-volume-value');
const resolutionModeInput = document.getElementById('resolution-mode');
const resolutionModeOutput = document.getElementById('resolution-mode-value');
const resolutionSettingRow = document.getElementById('resolution-setting-row');

function updateBossHud() {
    const boss = gameState.portalBoss;
    const visible = Boolean(boss && !boss.isDead && (boss.provoked || boss.state !== 'idle'));
    bossHud?.classList.toggle('hidden', !visible);
    if (!visible) return;
    const ratio = Math.max(0, Math.min(1, boss.hp / Math.max(1, boss.maxHp)));
    if (bossHpFill) bossHpFill.style.width = (ratio * 100) + '%';
    if (bossPhaseLabel) bossPhaseLabel.textContent =
        (boss.enraged ? 'ЯРОСТЬ · ' : '') + Math.max(0, Math.ceil(boss.hp)) + ' / ' + boss.maxHp;
    bossHud?.classList.toggle('is-enraged', Boolean(boss.enraged));
}
const mobileStickSettings = document.getElementById('mobile-stick-settings');
const deathTitleWrap = document.getElementById('death-title-wrap');
const deathMenuOptions = document.getElementById('death-menu-options');
const deathRestartBtn = document.getElementById('death-restart-btn');
const deathMainMenuBtn = document.getElementById('death-main-menu-btn');

let lastMenuSoundTarget = null;
menuScreen.addEventListener('pointerover', event => {
    if (event.pointerType !== 'mouse') return;
    const button = event.target.closest?.('button');
    if (!button || !menuScreen.contains(button) ||
        (event.relatedTarget && button.contains(event.relatedTarget))) return;
    if (button === lastMenuSoundTarget) return;
    lastMenuSoundTarget = button;
    gameSfx.play('menuHover');
});
menuScreen.addEventListener('pointerout', event => {
    const button = event.target.closest?.('button');
    if (button && !button.contains(event.relatedTarget) && button === lastMenuSoundTarget) {
        lastMenuSoundTarget = null;
    }
});
menuScreen.addEventListener('focusin', event => {
    const button = event.target.closest?.('button');
    if (!button || !menuScreen.contains(button) || button === lastMenuSoundTarget) return;
    lastMenuSoundTarget = button;
    gameSfx.play('menuHover');
});
menuScreen.addEventListener('focusout', event => {
    const button = event.target.closest?.('button');
    if (button && button === lastMenuSoundTarget) lastMenuSoundTarget = null;
});
menuScreen.addEventListener('click', event => {
    const button = event.target.closest?.('button');
    if (button?.id === 'reset-stick-settings') gameSfx.play('menuConfirm');
});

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
        isFalling: false,
        pitFallHidden: false,
        pitFallElapsedMs: 0,
        pitFallProgress: 0,
        attackDirection: 'south',
        attackFrameDirection: 'south',
        attackSpriteRotation: 0,
        hitboxes: {
            body: { width: PLAYER_WORLD_SIZE * 0.56, height: PLAYER_WORLD_SIZE * 0.7, offsetY: PLAYER_WORLD_SIZE * 0.03 },
            attack: { range: TILE_SIZE * 0.6175, crossWidth: TILE_SIZE * 0.828, originAtCenter: true }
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
            death: { frames: [], byDirection: {}, length: 0, speed: 115 },
            shield: { frames: [], byDirection: {}, length: 4, speed: 200 }
        }
    },
    monsters: [],
    keys: {},
    grid: [],
    rooms: [],
    connections: [],
    hazardPlan: null,
    pitPlan: null,
    pitTileKeys: new Set(),
    monsterGrid: [],
    monsterSpawnPlan: [],
    portal: null,
    portalRoom: null,
    portalBossSpawn: null,
    portalBoss: null,
    portalSealed: true,
    startRoom: null,
    dungeonSeed: 0,
    camera: { x: 0, y: 0, zoom: ACTIVE_CAMERA_ZOOM }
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

function capturePlayerAttackPose(player, movementInput = null) {
    let dx = Number.isFinite(movementInput?.x) ? movementInput.x : player.vx;
    let dy = Number.isFinite(movementInput?.y) ? movementInput.y : player.vy;
    const keyboardX = (isMovementKeyPressed('right') ? 1 : 0) -
        (isMovementKeyPressed('left') ? 1 : 0);
    const keyboardY = (isMovementKeyPressed('down') ? 1 : 0) -
        (isMovementKeyPressed('up') ? 1 : 0);

    if (movementInput && Number.isFinite(movementInput.x) &&
        Number.isFinite(movementInput.y)) {
        dx += keyboardX;
        dy += keyboardY;
    } else if (keyboardX || keyboardY) {
        // A direct keyboard attack can arrive before the next movement update.
        dx = keyboardX;
        dy = keyboardY;
    }

    const pose = globalThis.BlackKnightPlayerAtlas?.getAttackPose?.(
        dx, dy, diagonalAttackExperimentEnabled, player.direction
    ) || {
        direction: player.direction,
        frameDirection: player.direction,
        rotationZ: 0
    };
    player.attackDirection = pose.direction;
    player.attackFrameDirection = pose.frameDirection;
    player.attackSpriteRotation = pose.rotationZ;
}

function beginPlayerAttack(player, movementInput = null) {
    if (gameState.running) gameSfx.play('swordSwing');
    capturePlayerAttackPose(player, movementInput);
    player.isAttacking = true;
    player.queuedAttack = false;
    player.currentAnimation = 'attack';
    player.currentFrame = 0;
    player.animTime = 0;
    player.attackSerial++;
    player.attackHitTargets.clear();
}

function requestPlayerAttack(player, movementInput = null) {
    if (!player || player.isDead || player.isShielding) return;
    const attackFrameDirection = diagonalAttackExperimentEnabled
        ? (player.attackFrameDirection || player.direction)
        : player.direction;
    const attackFrameCount =
        player.animations.attack.byDirection?.[attackFrameDirection]?.length ||
        player.animations.attack.length ||
        player.animations.attack.frames?.length ||
        0;
    if (!player.isAttacking ||
        playerAnimation.canChainAttack(player.currentFrame, attackFrameCount)) {
        beginPlayerAttack(player, movementInput);
    } else {
        player.queuedAttack = true;
    }
}

// The first boot phase loads the game shell; the level phase starts when the
// runtime begins constructing the actual dungeon.
loadingScreen?.setMode('level');
updateLoadingScreen(12, 'Генерируем подземелье');
await yieldToLoadingScreen();

// Generate one reproducible dungeon. Keep the seed in the HUD/debug readout
// so a problematic layout can be recreated exactly.
const dungeonSeed = resolveDungeonSeed(window.location.search, makeFreshDungeonSeed());
const dungeon = new globalThis.DungeonGenerator(GRID_WIDTH, GRID_HEIGHT, {
    seed: dungeonSeed,
    tileSize: TILE_SIZE,
    enableLongVerticalLinks: ENABLE_LONG_VERTICAL_CORRIDOR_EXPERIMENT
});
const dungeonData = dungeon.generate();
updateLoadingScreen(20, 'Инициализируем графику');
await yieldToLoadingScreen();
gameState.grid = dungeonData.grid;
gameState.rooms = dungeonData.rooms;
gameState.connections = dungeonData.connections;
gameState.portal = dungeonData.portal;
gameState.portalRoom = dungeonData.portalRoom;
gameState.startRoom = dungeonData.startRoom;
gameState.dungeonSeed = dungeonData.seed;
// Trap placement uses its own deterministic stream; adding hazards never changes room or monster seeds.
gameState.hazardPlan = dungeonHazards.createPlan({
    grid: gameState.grid,
    rooms: gameState.rooms,
    connections: gameState.connections,
    startRoom: gameState.startRoom,
    portal: dungeonData.portal,
    portalRoom: dungeonData.portalRoom,
    tileSize: TILE_SIZE,
    seed: (gameState.dungeonSeed ^ 0x57414c4c) >>> 0
});
// Reuse the exact deterministic monster spawn plan when reserving pit cells.
gameState.monsterSpawnPlan = monsterSpawning.createSpawnPlan({
    grid: gameState.grid,
    rooms: gameState.rooms,
    startRoom: gameState.startRoom,
    excludedRoomIds: [gameState.portalRoom.id],
    tileSize: TILE_SIZE,
    seed: (gameState.dungeonSeed ^ 0x9e3779b9) >>> 0
});
gameState.portalBossSpawn = monsterSpawning.createBossSpawn({
    grid: gameState.grid,
    room: gameState.portalRoom,
    portal: gameState.portal,
    tileSize: TILE_SIZE,
    seed: (gameState.dungeonSeed ^ 0x43525953) >>> 0
});
gameState.portalSealed = true;
// Cache upper-wall runs before hazard planning. Movement collision and pit
// placement now consume the same geometry-aware segment list.
const wallRuns = dungeonWalls.getRuns(gameState.grid, TILE_SIZE);
const upperWallSegments = dungeonWalls.getUpperWallSegments(
    gameState.grid,
    TILE_SIZE,
    {
        maxDepth: TOP_WALL_DEPTH_LIMIT,
        dividerDepth: WALL_DIVIDER_DEPTH,
        rooms: gameState.rooms,
        gothicHeightMultiplier: 2.5,
        halfBrickDepth: TOP_WALL_DEPTH_LIMIT /
            (globalThis.DungeonTextures.wallPattern.courses * 2)
    }
);
gameState.pitPlan = dungeonHazards.createPitPlan({
    grid: gameState.grid,
    rooms: gameState.rooms,
    connections: gameState.connections,
    startRoom: gameState.startRoom,
    portal: dungeonData.portal,
    portalRoom: dungeonData.portalRoom,
    tileSize: TILE_SIZE,
    seed: (gameState.dungeonSeed ^ 0x50495453) >>> 0,
    wallDartPlan: gameState.hazardPlan,
    monsterSpawns: [...gameState.monsterSpawnPlan, gameState.portalBossSpawn],
    upperWallSegments
});
gameState.pitTileKeys = new Set(gameState.pitPlan.blockedTileKeys);
// Enemies route around fatal pits even while their stone plates are closed.
// The player's grid and the permanent floor geometry remain unchanged.
gameState.monsterGrid = gameState.grid.map(row => row.slice());
for (const key of gameState.pitTileKeys) {
    const [tileX, tileY] = key.split(':').map(Number);
    if (Number.isInteger(tileX) && Number.isInteger(tileY) &&
        gameState.monsterGrid[tileY]?.[tileX] === 1) {
        gameState.monsterGrid[tileY][tileX] = 0;
    }
}
// Spawn exactly at the center of the safe starting room.
if (gameState.startRoom) {
    const sr = gameState.startRoom;
    gameState.player.x = (sr.cx + 0.5) * TILE_SIZE - gameState.player.width / 2;
    gameState.player.y = (sr.cy + 0.5) * TILE_SIZE - gameState.player.height / 2;
}

// Mobile devices use a lower initial pixel budget. Pixel-art textures are
// intentionally crisp, so MSAA costs more than it contributes on small screens.
const mobileRenderProfileEnabled = inputControls.isMobileDevice;
let mobileRenderPixelRatioMax = Math.min(
    window.devicePixelRatio || 1,
    mobileRenderProfileEnabled ? MOBILE_RENDER_PROFILE.MAX_PIXEL_RATIO : 1.75
);
let mobileRenderPixelRatioMin = Math.min(
    mobileRenderPixelRatioMax,
    MOBILE_RENDER_PROFILE.MIN_PIXEL_RATIO
);
let activeRenderPixelRatio = mobileRenderPixelRatioMax;

function readGameViewportSize() {
    const bounds = canvas.getBoundingClientRect?.();
    const width = bounds?.width > 0 ? bounds.width :
        (canvas.clientWidth || window.innerWidth || 1);
    const height = bounds?.height > 0 ? bounds.height :
        (canvas.clientHeight || window.innerHeight || 1);
    return { width: Math.max(1, width), height: Math.max(1, height) };
}

const initialGameViewport = readGameViewportSize();
let gameViewportWidth = initialGameViewport.width;
let gameViewportHeight = initialGameViewport.height;

updateLoadingScreen(25, 'Создаём графический контекст');
await yieldToLoadingScreen();
const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !mobileRenderProfileEnabled,
    alpha: false,
    powerPreference: 'high-performance'
});
renderer.setPixelRatio(activeRenderPixelRatio);
renderer.setSize(gameViewportWidth, gameViewportHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;

// Browser page zoom and moving the window between displays can change DPR
// without reloading the game. Keep the WebGL drawing buffer synchronized.
let trackedDevicePixelRatio = window.devicePixelRatio || 1;
function syncRenderPixelRatioToDevice() {
    const nextDevicePixelRatio = window.devicePixelRatio || 1;
    if (Math.abs(nextDevicePixelRatio - trackedDevicePixelRatio) < 0.01) {
        return false;
    }

    trackedDevicePixelRatio = nextDevicePixelRatio;
    mobileRenderPixelRatioMax = Math.min(
        nextDevicePixelRatio,
        mobileRenderProfileEnabled ? MOBILE_RENDER_PROFILE.MAX_PIXEL_RATIO : 1.75
    );
    mobileRenderPixelRatioMin = Math.min(
        mobileRenderPixelRatioMax,
        MOBILE_RENDER_PROFILE.MIN_PIXEL_RATIO
    );

    // On a real DPR change, start from the device's supported quality ceiling.
    // Mobile's existing frame-time governor may lower it again when necessary.
    activeRenderPixelRatio = mobileRenderPixelRatioMax;
    renderer.setPixelRatio(activeRenderPixelRatio);
    return true;
}

if (GRAPHICS_DIAGNOSTICS_ENABLED) {
    const gl = renderer.getContext();
    let debugRendererInfo = null;
    try {
        debugRendererInfo = gl.getExtension('WEBGL_debug_renderer_info');
    } catch (error) {
        // Browser privacy policies may block optional renderer details.
    }
    const safeGlParameter = parameter => {
        try { return gl.getParameter(parameter); } catch (error) { return null; }
    };
    console.info('[Black Knight Perf] WebGL device', {
        webglVersion: safeGlParameter(gl.VERSION),
        shadingLanguageVersion: safeGlParameter(gl.SHADING_LANGUAGE_VERSION),
        renderer: debugRendererInfo
            ? safeGlParameter(debugRendererInfo.UNMASKED_RENDERER_WEBGL)
            : safeGlParameter(gl.RENDERER),
        vendor: debugRendererInfo
            ? safeGlParameter(debugRendererInfo.UNMASKED_VENDOR_WEBGL)
            : safeGlParameter(gl.VENDOR),
        webgl2: Boolean(renderer.capabilities.isWebGL2),
        contextAttributes: gl.getContextAttributes?.() ?? null,
        devicePixelRatio: window.devicePixelRatio || 1,
        renderPixelRatio: activeRenderPixelRatio,
        drawingBuffer: [canvas.width, canvas.height],
        maxTextureSize: safeGlParameter(gl.MAX_TEXTURE_SIZE),
        gpuTimerSupported: Boolean(gl.getExtension('EXT_disjoint_timer_query_webgl2')),
        mobileProfile: mobileRenderProfileEnabled
    });
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(0x08090c);
const portalBossEffects = crystalPenitentEffects.createRuntime(THREE, scene, { tileSize: TILE_SIZE });
// One dedicated root keeps the Moon and future sky objects together for F3 preview mode.
const skyLayer = new THREE.Group();
skyLayer.name = 'Black Knight — sky layer';
scene.add(skyLayer);
const skyPreviewTargetX = (gameState.startRoom.cx + 0.5) * TILE_SIZE;
const skyPreviewTargetZ = (gameState.startRoom.cy + 0.5) * TILE_SIZE;
// Walls and floor use unlit materials: their texture must stay readable
// and must not acquire fake wall-shaped shadows from moving light sources.
const camera = new THREE.OrthographicCamera(
    -gameViewportWidth / (2 * ACTIVE_CAMERA_ZOOM),
    gameViewportWidth / (2 * ACTIVE_CAMERA_ZOOM),
    gameViewportHeight / (2 * ACTIVE_CAMERA_ZOOM),
    -gameViewportHeight / (2 * ACTIVE_CAMERA_ZOOM),
    0.1,
    5000
);
const skyMoonSystem = globalThis.BlackKnightMoon;
if (!skyMoonSystem?.create) {
    console.warn('[Black Knight] Moon background module is unavailable; continuing without the Moon.');
}
const skyMoon = skyMoonSystem?.create
    ? skyMoonSystem.create(THREE, skyLayer, camera, {
        grid: gameState.grid,
        startRoom: gameState.startRoom,
        tileSize: TILE_SIZE,
        cameraHeight: CAMERA_HEIGHT,
        cameraDepth: CAMERA_DEPTH,
        initialTarget: {
            x: skyPreviewTargetX,
            z: skyPreviewTargetZ
        }
    })
    : { update() {}, getWorldPosition() { return null; }, dispose() {} };
const skyCloudsSystem = globalThis.BlackKnightClouds;
if (!skyCloudsSystem?.create) console.warn('[Black Knight] Cloud layer module is unavailable; continuing without clouds.');
const skyClouds = skyCloudsSystem?.create
    ? skyCloudsSystem.create(THREE, skyLayer, camera, {
        grid: gameState.grid, tileSize: TILE_SIZE,
        cameraHeight: CAMERA_HEIGHT, cameraDepth: CAMERA_DEPTH,
        initialTarget: { x: skyPreviewTargetX, z: skyPreviewTargetZ }
    })
    : { ready: Promise.resolve(false), update() {}, setVisible() { return false; }, dispose() {} };
const skyCloudsMoonPosition = new THREE.Vector3();
const skyStarsSystem = globalThis.BlackKnightStars;
if (!skyStarsSystem?.create) {
    console.warn('[Black Knight] Starfield module is unavailable; continuing without the stars.');
}
const skyStars = skyStarsSystem?.create
    ? skyStarsSystem.create(THREE, skyLayer, camera, {
        grid: gameState.grid,
        tileSize: TILE_SIZE,
        seed: gameState.dungeonSeed,
        cameraHeight: CAMERA_HEIGHT,
        cameraDepth: CAMERA_DEPTH,
        initialTarget: {
            x: skyPreviewTargetX,
            z: skyPreviewTargetZ
        }
    })
    : { ready: Promise.resolve(false), update() {}, setAnimationTime() {}, dispose() {} };
const skyStructuresSystem = globalThis.BlackKnightSkyStructures;
if (!skyStructuresSystem?.create) {
    console.warn('[Black Knight] Sky structures module is unavailable; continuing without binary stars, clusters and constellations.');
}
const skyStructures = skyStructuresSystem?.create
    ? skyStructuresSystem.create(THREE, skyLayer, camera, {
        grid: gameState.grid,
        tileSize: TILE_SIZE,
        seed: gameState.dungeonSeed,
        cameraHeight: CAMERA_HEIGHT,
        cameraDepth: CAMERA_DEPTH,
        initialTarget: {
            x: skyPreviewTargetX,
            z: skyPreviewTargetZ
        }
    })
    : { update() {}, setAnimationTime() {}, dispose() {} };
const skyPhenomenaSystem = globalThis.BlackKnightSkyPhenomena;
if (!skyPhenomenaSystem?.create) {
    console.warn('[Black Knight] Transient sky event module is unavailable; continuing without comet and meteor events.');
}
const skyPhenomena = skyPhenomenaSystem?.create
    ? skyPhenomenaSystem.create(THREE, skyLayer, camera, {
        grid: gameState.grid,
        tileSize: TILE_SIZE,
        seed: gameState.dungeonSeed,
        cameraHeight: CAMERA_HEIGHT,
        cameraDepth: CAMERA_DEPTH,
        initialTarget: {
            x: skyPreviewTargetX,
            z: skyPreviewTargetZ
        }
    })
    : { update() {}, setAnimationTime() {}, dispose() {} };
const bloodReflectionSystem = bloodReflection.create(THREE, renderer, scene, camera, {
    resolutionScale: 0.5,
    maxWidth: 1024,
    maxHeight: 768,
    updateIntervalMs: mobileRenderProfileEnabled
        ? MOBILE_RENDER_PROFILE.REFLECTION_UPDATE_MS
        : 0
});
// The level remains behind the loader until the real PixelLab atlas is ready.

async function createDungeonTexturesAsync(THREE, seed) {
    const textures = globalThis.DungeonTextures;
    const createOnMainThread = () => textures.createDungeonTextures(
        THREE,
        seed,
        (progress, label) => updateLoadingScreen(34 + Math.round(progress * 0.14), label)
    );

    if (typeof Worker !== 'function') {
        updateLoadingScreen(34, 'Подготавливаем графику');
        await yieldToLoadingScreen();
        return createOnMainThread();
    }

    return new Promise((resolve, reject) => {
        let worker;
        try {
            worker = new Worker(new URL(
                './dungeon-texture-worker.js?v=texture-worker-01',
                import.meta.url
            ));
        } catch (error) {
            console.warn('Texture worker unavailable; using the main thread.', error);
            updateLoadingScreen(34, 'Подготавливаем графику');
            window.requestAnimationFrame(() => {
                try { resolve(createOnMainThread()); } catch (failure) { reject(failure); }
            });
            return;
        }

        let settled = false;
        const terminate = () => {
            worker.terminate();
        };
        worker.addEventListener('message', event => {
            const message = event.data;
            if (!message || settled) return;
            if (message.type === 'progress') {
                updateLoadingScreen(
                    34 + Math.round(Number(message.progress || 0) * 0.14),
                    message.label || 'Генерируем материалы подземелья'
                );
                return;
            }
            if (message.type === 'error') {
                settled = true;
                terminate();
                reject(new Error(message.message || 'Background texture generation failed.'));
                return;
            }
            if (message.type === 'complete') {
                settled = true;
                terminate();
                try {
                    resolve(textures.createDungeonTexturesFromPixels(THREE, message.pixels));
                } catch (error) {
                    reject(error);
                }
            }
        });
        worker.addEventListener('error', event => {
            if (settled) return;
            settled = true;
            terminate();
            console.warn('Texture worker failed; retrying generation on the main thread.', event);
            updateLoadingScreen(34, 'Завершаем подготовку графики');
            window.requestAnimationFrame(() => {
                try { resolve(createOnMainThread()); } catch (error) { reject(error); }
            });
        });
        worker.postMessage({ type: 'generate', seed });
    });
}

// Horizontal and vertical divider runs were cached before hazard planning.
updateLoadingScreen(34, 'Генерируем материалы подземелья',
    'Расчёт карт выполняется в отдельном потоке — экран остаётся отзывчивым');
await yieldToLoadingScreen();
const dungeonTextures = await createDungeonTexturesAsync(THREE, gameState.dungeonSeed);
updateLoadingScreen(50, 'Собираем геометрию уровня');
const FLOOR_NORMAL_DEFAULT_ENABLED =
    new URLSearchParams(window.location.search).get('floorNormal') !== '0';
let floorNormalMappingEnabled = FLOOR_NORMAL_DEFAULT_ENABLED;
const floorNormalMappingEnabledUniform = {
    value: floorNormalMappingEnabled ? 1 : 0
};
const SURFACE_MATERIAL_MAPS_DEFAULT_ENABLED =
    new URLSearchParams(window.location.search).get('surfaceMaps') !== '0';
let surfaceMaterialMapsEnabled = SURFACE_MATERIAL_MAPS_DEFAULT_ENABLED;
const surfaceMaterialMapsEnabledUniform = {
    value: surfaceMaterialMapsEnabled ? 1 : 0
};
const surfaceWetnessSeedUniform = {
    value: (gameState.dungeonSeed >>> 0) % 100000
};
let waterReflectionsEnabled = true;
const waterReflectionTimeUniform = { value: 0 };
const waterReflectionEnabledUniform = { value: 1 };
// Optional shader-only sources for the extra light streaks on wet floor.
const waterVirtualLightsEnabledUniform = { value: 1 };
const waterVirtualLightStrengthUniform = { value: 0.05 };
const waterVirtualLightRangeUniform = { value: 1000 };
const waterVirtualLightHeightScaleUniform = { value: 1 };
const waterObjectReflectionStrengthUniform = { value: 1.5 };
const waterObjectReflectionBlurUniform = { value: 1.5 };
const waterReflectionDistortionUniform = { value: 0.35 };
const waterCeilingStrengthUniform = { value: 0.25 };
const waterCeilingBrightnessUniform = { value: 1 };
const waterCeilingBlurUniform = { value: 0 };
const bloodReflectionSettings = Object.freeze({
    strength: { value: 0.9 },
    sceneTint: { value: 0.98 },
    sceneBlur: { value: 0 },
    ceilingMix: { value: 0.58 },
    ceilingBrightness: { value: 1 },
    ceilingRipple: { value: 1 },
    ceilingBlur: { value: 1 }
});
const unifiedWaterReflectionEnabledUniform = { value: 1 };
const unifiedWaterReflectionWorldRepeatUniform = {
    value: new THREE.Vector2(
        TILE_SIZE * 8 * FLOOR_MATERIAL_SCALE,
        TILE_SIZE * 8 * FLOOR_MATERIAL_SCALE
    )
};
const unifiedWaterReflectionCameraGridPositionUniform = { value: new THREE.Vector2() };
function loadCeilingReflectionTexture(url) {
    let resolveReady;
    let rejectReady;
    const ready = new Promise((resolve, reject) => {
        resolveReady = resolve;
        rejectReady = reject;
    });
    const texture = new THREE.TextureLoader().load(
        url,
        loadedTexture => resolveReady(loadedTexture),
        undefined,
        error => rejectReady(error instanceof Error ? error : new Error('Ceiling texture failed: ' + url))
    );
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    return { texture, ready };
}
const ROOM_CEILING_TEXTURE_ASPECT = 1456 / 720;
const roomCeilingAsset = loadCeilingReflectionTexture('assets/room.jpg?v=ceiling-textures-01');
const corridorCeilingAsset = loadCeilingReflectionTexture('assets/corridor.jpg?v=ceiling-textures-01');
const unifiedRoomCeilingTexture = roomCeilingAsset.texture;
const unifiedCorridorCeilingTexture = corridorCeilingAsset.texture;
const ceilingTexturesLoad = Promise.all([
    roomCeilingAsset.ready,
    corridorCeilingAsset.ready
]);
ceilingTexturesLoad.catch(() => {});
const unifiedWaterReflectionCeilingGridSizeUniform = { value: new THREE.Vector2(GRID_WIDTH, GRID_HEIGHT) };
const unifiedWaterReflectionCeilingTileSizeUniform = { value: TILE_SIZE };
const unifiedWaterReflectionRoomTextureAspectUniform = { value: ROOM_CEILING_TEXTURE_ASPECT };
const unifiedWaterReflectionParallaxUniform = {
    // The virtual ceiling stays fixed relative to its room texture.
    value: 0
};
const WATER_REFLECTION_SOURCE_LAYOUT = Object.freeze([
    Object.freeze({ x: -220, y: 440, z: -300, intensity: 0.92 }),
    Object.freeze({ x: 190, y: 500, z: -360, intensity: 0.88 }),
    Object.freeze({ x: -300, y: 390, z: -180, intensity: 0.82 }),
    Object.freeze({ x: 280, y: 460, z: -240, intensity: 0.90 })
]);
const waterReflectionSourceVectors = WATER_REFLECTION_SOURCE_LAYOUT.map(
    () => new THREE.Vector4()
);
const unifiedWaterReflectionLayoutData = ceilingReflectionLayout.buildLayoutMap(
    gameState.grid, gameState.rooms, gameState.connections, GRID_WIDTH, GRID_HEIGHT
);
const unifiedWaterReflectionLayoutMapTexture = new THREE.DataTexture(
    unifiedWaterReflectionLayoutData, GRID_WIDTH, GRID_HEIGHT, THREE.RGBAFormat, THREE.FloatType
);
unifiedWaterReflectionLayoutMapTexture.magFilter = THREE.NearestFilter;
unifiedWaterReflectionLayoutMapTexture.minFilter = THREE.NearestFilter;
unifiedWaterReflectionLayoutMapTexture.wrapS = THREE.ClampToEdgeWrapping;
unifiedWaterReflectionLayoutMapTexture.wrapT = THREE.ClampToEdgeWrapping;
unifiedWaterReflectionLayoutMapTexture.generateMipmaps = false;
unifiedWaterReflectionLayoutMapTexture.flipY = false;
unifiedWaterReflectionLayoutMapTexture.colorSpace = THREE.NoColorSpace;
unifiedWaterReflectionLayoutMapTexture.needsUpdate = true;
const unifiedWaterReflectionTransitionMaskData = ceilingReflectionLayout.buildTransitionMask(gameState.grid,unifiedWaterReflectionLayoutData,GRID_WIDTH,GRID_HEIGHT);
const unifiedWaterReflectionTransitionMaskTexture = new THREE.DataTexture(unifiedWaterReflectionTransitionMaskData,GRID_WIDTH,GRID_HEIGHT,THREE.RGBAFormat,THREE.UnsignedByteType);
unifiedWaterReflectionTransitionMaskTexture.magFilter=THREE.NearestFilter;
unifiedWaterReflectionTransitionMaskTexture.minFilter=THREE.NearestFilter;
unifiedWaterReflectionTransitionMaskTexture.wrapS=THREE.ClampToEdgeWrapping;
unifiedWaterReflectionTransitionMaskTexture.wrapT=THREE.ClampToEdgeWrapping;
unifiedWaterReflectionTransitionMaskTexture.generateMipmaps=false;
unifiedWaterReflectionTransitionMaskTexture.flipY=false;
unifiedWaterReflectionTransitionMaskTexture.colorSpace=THREE.NoColorSpace;
unifiedWaterReflectionTransitionMaskTexture.needsUpdate=true;
const waterReflectionFloorMaskData = new Uint8Array(GRID_WIDTH * GRID_HEIGHT * 4);
for (let tileY = 0; tileY < GRID_HEIGHT; tileY++) {
    for (let tileX = 0; tileX < GRID_WIDTH; tileX++) {
        const pixel = (tileY * GRID_WIDTH + tileX) * 4;
        const coverage = gameState.grid[tileY]?.[tileX] === 1 ? 255 : 0;
        waterReflectionFloorMaskData[pixel] = coverage;
        waterReflectionFloorMaskData[pixel + 1] = coverage;
        waterReflectionFloorMaskData[pixel + 2] = coverage;
        waterReflectionFloorMaskData[pixel + 3] = 255;
    }
}
const waterReflectionFloorMaskTexture = new THREE.DataTexture(
    waterReflectionFloorMaskData,
    GRID_WIDTH,
    GRID_HEIGHT,
    THREE.RGBAFormat,
    THREE.UnsignedByteType
);
waterReflectionFloorMaskTexture.magFilter = THREE.NearestFilter;
waterReflectionFloorMaskTexture.minFilter = THREE.NearestFilter;
waterReflectionFloorMaskTexture.wrapS = THREE.ClampToEdgeWrapping;
waterReflectionFloorMaskTexture.wrapT = THREE.ClampToEdgeWrapping;
waterReflectionFloorMaskTexture.generateMipmaps = false;
waterReflectionFloorMaskTexture.flipY = false;
waterReflectionFloorMaskTexture.colorSpace = THREE.NoColorSpace;
waterReflectionFloorMaskTexture.needsUpdate = true;
let floorMesh = null;
let floorMaterials = null;
const pitFloorInstanceIds = new Map();
const pitFloorTransform = new THREE.Object3D();
const reliefSurfaceMeshes = [];
let floorModeNoticeTimer = null;

function setPitFloorTileVisible(tileX, tileY, visible) {
    const instanceId = pitFloorInstanceIds.get(tileX + ':' + tileY);
    if (!floorMesh || !Number.isInteger(instanceId)) return false;
    if (visible) {
        pitFloorTransform.position.set((tileX + 0.5) * TILE_SIZE, 0, (tileY + 0.5) * TILE_SIZE);
        pitFloorTransform.scale.set(1, 1, 1);
    } else {
        pitFloorTransform.position.set(0, -TILE_SIZE, 0);
        pitFloorTransform.scale.set(0, 0, 0);
    }
    pitFloorTransform.rotation.set(0, 0, 0);
    pitFloorTransform.updateMatrix();
    floorMesh.setMatrixAt(instanceId, pitFloorTransform.matrix);
    floorMesh.instanceMatrix.needsUpdate = true;
    const pixel = (tileY * GRID_WIDTH + tileX) * 4;
    const coverage = visible ? 255 : 0;
    waterReflectionFloorMaskData[pixel] = coverage;
    waterReflectionFloorMaskData[pixel + 1] = coverage;
    waterReflectionFloorMaskData[pixel + 2] = coverage;
    waterReflectionFloorMaskTexture.needsUpdate = true;
    return true;
}
const FLOOR_NORMAL_MAX_LIGHTS = 16;
const floorNormalLightVectors = Array.from(
    { length: FLOOR_NORMAL_MAX_LIGHTS },
    () => new THREE.Vector4()
);
const floorNormalLightFlickers = new Float32Array(FLOOR_NORMAL_MAX_LIGHTS);
const floorNormalLightCount = { value: 0 };
const FLOOR_MOON_MAX_LIGHTS = 8;
const floorMoonLightVectors = Array.from(
    { length: FLOOR_MOON_MAX_LIGHTS },
    () => new THREE.Vector4()
);
const floorMoonLightColors = Array.from(
    { length: FLOOR_MOON_MAX_LIGHTS },
    () => new THREE.Vector3(0.52, 0.67, 0.94)
);
const floorMoonLightCount = { value: 0 };
const WALL_EDGE_BAND_WIDTH = TILE_SIZE / 8;
const WALL_DIVIDER_LIFT = 0.1;
const WALL_CORNER_LIFT = WALL_DIVIDER_LIFT + 0.01;
const WALL_CONTOUR_RENDER_ORDER = 8;
const gothicWindowCutouts = [];
// Corner caps occupy half a divider-width at each end. Start the contour
// at their inner faces and fit an integer number of tile patterns between them.
function createDividerRunUvMapping(run) {
    const tileCount = Math.max(1, run.endTile - run.startTile);
    const length = Math.max(0, run.length - WALL_DIVIDER_DEPTH);
    const tilesPerTexture = globalThis.DungeonTextures.dividerPattern.tilesPerTexture;
    return {
        length,
        offset: new THREE.Vector2(
            run.startTile * TILE_SIZE + WALL_DIVIDER_DEPTH / 2,
            run.boundary - WALL_DIVIDER_DEPTH / 2
        ),
        repeat: new THREE.Vector2(
            length * tilesPerTexture / tileCount,
            WALL_DIVIDER_DEPTH
        )
    };
}

function createGothicSideContourUvMapping(wallStartZ, wallFaceEnd, boundaryX) {
    const sideContourDepth = Math.max(0, wallFaceEnd - wallStartZ);
    const length = Math.max(0, sideContourDepth - WALL_DIVIDER_DEPTH);
    const tilesPerTexture = globalThis.DungeonTextures.dividerPattern.tilesPerTexture;
    return {
        length,
        // Vertical divider surfaces use swapped world Z/X UV axes.
        offset: new THREE.Vector2(
            wallStartZ + WALL_DIVIDER_DEPTH / 2,
            boundaryX - WALL_DIVIDER_DEPTH / 2
        ),
        repeat: new THREE.Vector2(
            length * tilesPerTexture / Math.max(1, sideContourDepth / TILE_SIZE),
            WALL_DIVIDER_DEPTH
        )
    };
}

function createUpperWallEdgeUvMapping(run, bandStartZ, tileOffset = 0) {
    const tileCount = Math.max(1, run.endTile - run.startTile);
    const tilesPerTexture = globalThis.DungeonTextures.wallEdgePattern.tilesPerTexture;
    const length = run.length;
    return {
        length,
        offset: new THREE.Vector2(
            run.startTile * TILE_SIZE + tileOffset,
            bandStartZ
        ),
        repeat: new THREE.Vector2(
            length * tilesPerTexture / tileCount,
            WALL_EDGE_BAND_WIDTH
        )
    };
}

// A shallow five-point crown makes the joint stones catch light as a real
// raised course; the generated normal map adds independent stone-level relief.
const UPPER_WALL_EDGE_CROWN_HEIGHT = 0.08;

function createRaisedUpperWallEdgeGeometry(length) {
    const geometry = new THREE.PlaneGeometry(length, WALL_EDGE_BAND_WIDTH, 1, 4);
    geometry.rotateX(-Math.PI / 2);
    const positions = geometry.getAttribute('position');
    for (let index = 0; index < positions.count; index++) {
        const across = Math.min(
            1,
            Math.abs(positions.getZ(index)) / (WALL_EDGE_BAND_WIDTH / 2)
        );
        positions.setY(index, UPPER_WALL_EDGE_CROWN_HEIGHT * (1 - across * across));
    }
    positions.needsUpdate = true;
    geometry.computeVertexNormals();
    return geometry;
}

// Upper-wall segments were precomputed before pit placement from this same depth limit.
if (!dungeonTextures.divider || !dungeonTextures.corner || !dungeonTextures.wall ||
    !dungeonTextures.wallEdge || !dungeonTextures.wallEdgeNormal ||
    !dungeonTextures.wallEdgeRoughness ||
    !globalThis.DungeonTextures.wallEdgePattern?.bricksPerTile ||
    !globalThis.DungeonTextures.wallEdgePattern?.tilesPerTexture ||
    !globalThis.DungeonTextures.dividerPattern?.bricksPerTile ||
    !globalThis.DungeonTextures.dividerPattern?.tilesPerTexture ||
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
const characterDepthEntries = [];
const characterDepthProjection = new THREE.Vector3();

function registerCharacterDepthEntry(sprite, floorAnchor) {
    if (!sprite || !floorAnchor) {
        throw new TypeError('Character depth sorting requires a sprite and its floor anchor.');
    }
    if (characterDepthEntries.some(entry => entry.sprite === sprite)) return;
    characterDepthEntries.push({
        sprite,
        floorAnchor,
        tieBreak: characterDepthEntries.length
    });
}

function unregisterCharacterDepthEntry(sprite) {
    const index = characterDepthEntries.findIndex(entry => entry.sprite === sprite);
    if (index >= 0) characterDepthEntries.splice(index, 1);
}

function updateCharacterDepthOrder() {
    camera.updateMatrixWorld(true);
    for (const entry of characterDepthEntries) {
        characterDepthProjection.copy(entry.floorAnchor).project(camera);
        entry.sprite.renderOrder = characterRenderOrder.fromProjectedY(
            characterDepthProjection.y,
            PLAYER_SPRITE_RENDER_ORDER,
            entry.tieBreak
        );
    }
}

const beamTorchAnchors = dungeonDecoration.getCorridorWallTorchAnchors(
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
const beamHazardReservations = [
    ...(gameState.hazardPlan?.traps || []),
    ...(gameState.pitPlan?.traps || [])
];
const dungeonBeamPlan = dungeonBeams.createPlan({
    grid: gameState.grid,
    rooms: gameState.rooms,
    connections: gameState.connections,
    tileSize: TILE_SIZE,
    seed: (gameState.dungeonSeed ^ 0x4245414d) >>> 0,
    torchAnchors: beamTorchAnchors,
    hazards: beamHazardReservations,
    upperWallSegments,
    wallRuns,
    crossAxisProjectionScale: CAMERA_COS_PITCH,
    lowerWallVisibleInset: WALL_DIVIDER_DEPTH / 2,
    sideWallVisibleInset: WALL_DIVIDER_DEPTH / 2,
    verticalExitInset: WALL_DIVIDER_DEPTH / 2,
    verticalGateExitDrop: TOP_WALL_DEPTH_LIMIT
});
// Keep the beam plan fixed. Move corridor sconces and wall-dart launchers
// away from its actual sprite footprint rather than drawing them above timber.
const finalCorridorTorchAnchors = dungeonDecoration.getCorridorWallTorchAnchors(
    gameState.grid,
    gameState.rooms,
    TILE_SIZE,
    {
        northFaceDepth: TORCH_NORTH_WALL_INSET,
        sideFaceInset: TORCH_SIDE_WALL_INSET,
        spacingTiles: 5,
        minRunTiles: 5,
        avoidBeamPlacements: dungeonBeamPlan.placements,
        beamProjectionScale: CAMERA_COS_PITCH
    }
);

gameState.hazardPlan = dungeonHazards.createPlan({
    grid: gameState.grid,
    rooms: gameState.rooms,
    connections: gameState.connections,
    startRoom: gameState.startRoom,
    portal: dungeonData.portal,
    portalRoom: dungeonData.portalRoom,
    tileSize: TILE_SIZE,
    seed: (gameState.dungeonSeed ^ 0x57414c4c) >>> 0,
    avoidBeamPlacements: dungeonBeamPlan.placements,
    beamProjectionScale: CAMERA_COS_PITCH
});
gameState.pitPlan = dungeonHazards.createPitPlan({
    grid: gameState.grid,
    rooms: gameState.rooms,
    connections: gameState.connections,
    startRoom: gameState.startRoom,
    portal: dungeonData.portal,
    portalRoom: dungeonData.portalRoom,
    tileSize: TILE_SIZE,
    seed: (gameState.dungeonSeed ^ 0x50495453) >>> 0,
    wallDartPlan: gameState.hazardPlan,
    monsterSpawns: [...gameState.monsterSpawnPlan, gameState.portalBossSpawn],
    upperWallSegments
});
gameState.pitTileKeys = new Set(gameState.pitPlan.blockedTileKeys);
gameState.monsterGrid = gameState.grid.map(row => row.slice());
for (const key of gameState.pitTileKeys) {
    const [tileX, tileY] = key.split(':').map(Number);
    if (Number.isInteger(tileX) && Number.isInteger(tileY) &&
        gameState.monsterGrid[tileY]?.[tileX] === 1) {
        gameState.monsterGrid[tileY][tileX] = 0;
    }
}
const nicheTopmostRoomY = Math.min(...gameState.rooms.map(room => room.y));
const nicheGothicRoomIds = new Set(gameState.rooms
    .filter(room => room.y === nicheTopmostRoomY)
    .map(room => room.id));
const nicheRoomTorchAnchors = dungeonDecoration.getNorthWallTorchAnchors(
    gameState.grid,
    gameState.rooms,
    TILE_SIZE,
    ROOM_TORCH_NORTH_WALL_INSET
).filter(anchor => !nicheGothicRoomIds.has(anchor.roomId));
const nicheTorchAnchors = [
    ...nicheRoomTorchAnchors,
    ...finalCorridorTorchAnchors
];
const nicheHazards = [
    ...(gameState.hazardPlan?.traps || []),
    ...(gameState.pitPlan?.traps || [])
];
const dungeonNichePlan = dungeonNiches.createPlan({
    upperWallSegments,
    tileSize: TILE_SIZE,
    seed: (gameState.dungeonSeed ^ 0x4e494348) >>> 0,
    targetRatio: 0.2,
    torchAnchors: nicheTorchAnchors,
    hazards: nicheHazards
});
const dungeonBlockedArchPlan = dungeonNiches.createBlockedArchPlan({
    upperWallSegments,
    tileSize: TILE_SIZE,
    seed: (gameState.dungeonSeed ^ 0x424c4f43) >>> 0,
    targetRatio: 0.1,
    torchAnchors: nicheTorchAnchors,
    hazards: nicheHazards,
    reservedPlacements: dungeonNichePlan.placements
});
const dungeonSlenderArchPlan = dungeonNiches.createSlenderArchPlan({
    upperWallSegments,
    tileSize: TILE_SIZE,
    seed: (gameState.dungeonSeed ^ 0x534c454e) >>> 0,
    targetRatio: 0.18,
    torchAnchors: nicheTorchAnchors,
    hazards: nicheHazards,
    upperPlinthInset: WALL_DIVIDER_DEPTH / 2 + WALL_EDGE_BAND_WIDTH,
    lowerPlinthInset: WALL_EDGE_BAND_WIDTH,
    reservedPlacements: [...dungeonNichePlan.placements, ...dungeonBlockedArchPlan.placements]
});
const dungeonColumnPlan = dungeonColumns.createPlan({
    upperWallSegments,
    tileSize: TILE_SIZE,
    seed: (gameState.dungeonSeed ^ 0x434f4c55) >>> 0,
    targetRatio: 0.27,
    upperPlinthInset: WALL_DIVIDER_DEPTH / 2 + WALL_EDGE_BAND_WIDTH,
    lowerPlinthInset: WALL_EDGE_BAND_WIDTH,
    torchAnchors: nicheTorchAnchors,
    hazards: nicheHazards,
    reservedPlacements: [
        ...dungeonNichePlan.placements,
        ...dungeonBlockedArchPlan.placements,
        ...dungeonSlenderArchPlan.placements,
        ...dungeonBeamPlan.placements
    ]
});
// Wall openings and pilasters share one reservation map so their silhouettes never overlap.
const nichesByWallRun = new Map();
const columnsByWallRun = new Map();
for (const column of dungeonColumnPlan.placements) {
    const key = column.line + ':' + column.startTile + ':' + column.endTile;
    if (!columnsByWallRun.has(key)) columnsByWallRun.set(key, []);
    columnsByWallRun.get(key).push(column);
}
for (const niche of [
    ...dungeonNichePlan.placements,
    ...dungeonBlockedArchPlan.placements,
    ...dungeonSlenderArchPlan.placements
]) {
    const key = niche.line + ':' + niche.startTile + ':' + niche.endTile;
    if (!nichesByWallRun.has(key)) nichesByWallRun.set(key, []);
    nichesByWallRun.get(key).push(niche);
}
// Beam placements are intentionally not reservations: their existing render
// layer remains above the wall recesses and may cover them naturally.
console.info('[Black Knight] Upper-wall niche plan:', {
    suitableWalls: dungeonNichePlan.eligibleCount,
    target: dungeonNichePlan.targetCount,
    placed: dungeonNichePlan.placements.length
});
console.info('[Black Knight] Blocked doorway arch plan:', {
    target: dungeonBlockedArchPlan.targetCount,
    placed: dungeonBlockedArchPlan.placements.length
});
console.info('[Black Knight] Narrow arched recess plan:', {
    targetWalls: dungeonSlenderArchPlan.targetCount,
    placedWalls: dungeonSlenderArchPlan.placedWallCount,
    placedArches: dungeonSlenderArchPlan.placements.length
});
console.info('[Black Knight] Upper-wall pilaster plan:', {
    eligibleWalls: dungeonColumnPlan.eligibleCount,
    targetWalls: dungeonColumnPlan.targetWallCount,
    placedWalls: dungeonColumnPlan.placedWallCount,
    targetColumns: dungeonColumnPlan.targetCount,
    placedColumns: dungeonColumnPlan.placements.length,
    chipped: dungeonColumnPlan.placements.filter(column => column.condition === 'chipped').length
});
console.info('[Black Knight] Falling-floor plan:', {
    eligibleRooms: gameState.pitPlan.eligibleRoomCount,
    pits: gameState.pitPlan.traps.length
});
console.info('[Black Knight] Wall-dart plan:', {
    eligibleZones: gameState.hazardPlan.eligibleZoneCount,
    trappedZones: gameState.hazardPlan.selectedZoneCount,
    density: Number(gameState.hazardPlan.actualDensity.toFixed(3)),
    launchers: gameState.hazardPlan.traps.length,
    beamAvoidedCandidates: gameState.hazardPlan.beamBlockedCandidateCount
});

const dungeonBeamRuntime = dungeonBeams.createRuntime(
    THREE,
    scene,
    dungeonBeamPlan,
    {
        url: new URL(
            './assets/decorations/wooden-beams-spritesheet.png?v=wooden-beams-atlas-01',
            window.location.href
        ).href
    }
);
console.info('[Black Knight] Wooden corridor beam plan:', {
    straightSegments: dungeonBeamPlan.segments.length,
    decoratedSegments: dungeonBeamPlan.decoratedSegments.length,
    placements: dungeonBeamPlan.placements.length
});
if (!globalThis.DungeonLighting?.create) {
    throw new Error('Dungeon lighting module is unavailable.');
}
const dungeonLighting = globalThis.DungeonLighting.create(THREE, scene, camera, {
    darknessRenderOrder: WALL_CONTOUR_RENDER_ORDER + 1,
    glowRenderOrder: WALL_CONTOUR_RENDER_ORDER + 1.1,
    floorGrid: gameState.grid,
    tileSize: TILE_SIZE,
    windowCutouts: gothicWindowCutouts,
    // The monumental wall extends outside the walkable grid; include its
    // exact footprint in the same darkness and glow coverage mask.
    coverageRegions: upperWallSegments,
    coveragePlaneY: WALL_DIVIDER_LIFT,
    wallThickness: WALL_DIVIDER_DEPTH,
    maskUpdateIntervalMs: mobileRenderProfileEnabled
        ? MOBILE_RENDER_PROFILE.LIGHTING_MASK_UPDATE_MS
        : 0
});
// Every timber part (cross-beams, supports and gate frames) uses the exact
// same 85% darkness and torch-light mask as the character materials.
dungeonBeamRuntime.setLighting(dungeonLighting);

const upperWallReliefShadowProxies = [];

function addUpperWallReliefShapeShadow(name, centerX, centerZ, shadowWallShapes, strengthScale = 0.58) {
    if (!Array.isArray(shadowWallShapes) || !shadowWallShapes.length) return null;
    const shadowProxy = {
        name: 'Upper-wall relief shadow ' + name,
        userData: {
            shadowProjectionMode: 'vertical-wall-shapes',
            shadowAnchor: new THREE.Vector3(
                centerX,
                WALL_DIVIDER_LIFT + 0.003,
                centerZ
            ),
            shadowWallShapes,
            shadowStrengthScale: strengthScale,
            shadowTorchOnly: true
        }
    };
    dungeonLighting.registerShadowCaster(shadowProxy);
    upperWallReliefShadowProxies.push(shadowProxy);
    return shadowProxy;
}

function createUpperWallShadowContours(shape, runCenterX, wallCenterZ) {
    const paths = [
        shape.getPoints(64),
        ...(Array.isArray(shape.holes)
            ? shape.holes.map(hole => hole.getPoints(64))
            : [])
    ];
    return paths.map(path => path.map(point => ({
        x: runCenterX + point.x,
        z: wallCenterZ - point.y
    })));
}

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


function createDungeonReliefMaterialPair(
    legacyMaterial, normalMap, roughnessMap, orientation = 'horizontal',
    lightingSurface = 'floor', uvLayout = 'floor', uvMapping = null, options = {}
) {
    const reliefMaterial = legacyMaterial.clone();
    const normalStrength = Number.isFinite(options.normalStrength)
        ? Math.max(0.1, Math.min(3.0, options.normalStrength))
        : 1;
    const normalUvMapping = options.normalUvMapping || null;
    const previousOnBeforeCompile = reliefMaterial.onBeforeCompile;
    const previousProgramCacheKey = reliefMaterial.customProgramCacheKey;
    reliefMaterial.onBeforeCompile = function (shader, renderer) {
        if (typeof previousOnBeforeCompile === 'function') {
            previousOnBeforeCompile.call(this, shader, renderer);
        }

        shader.uniforms.uReliefNormalMap = { value: normalMap };
        shader.uniforms.uReliefNormalMappingEnabled = floorNormalMappingEnabledUniform;
        shader.uniforms.uReliefNormalStrength = { value: normalStrength };
        shader.uniforms.uReliefRoughnessMap = { value: roughnessMap };
        shader.uniforms.uReliefWetnessSeed = surfaceWetnessSeedUniform;
        shader.uniforms.uSurfaceMaterialMapsEnabled = surfaceMaterialMapsEnabledUniform;
        shader.uniforms.uReliefLights = { value: floorNormalLightVectors };
        shader.uniforms.uReliefLightFlickers = { value: floorNormalLightFlickers };
        shader.uniforms.uReliefLightCount = floorNormalLightCount;
        shader.uniforms.uReliefMoonLights = { value: floorMoonLightVectors };
        shader.uniforms.uReliefMoonLightColors = { value: floorMoonLightColors };
        shader.uniforms.uReliefMoonLightCount = floorMoonLightCount;
        shader.uniforms.uReliefSurfaceOrientation = {
            value: orientation === 'vertical' ? 1 : 0
        };
        shader.uniforms.uReliefWallLighting = {
            value: lightingSurface === 'wall' ? 1 : 0
        };
        const uvLayouts = { floor: 0, wall: 1, divider: 2, corner: 3 };
        const uvRepeats = {
            floor: new THREE.Vector2(TILE_SIZE * 8 * FLOOR_MATERIAL_SCALE, TILE_SIZE * 8 * FLOOR_MATERIAL_SCALE),
            wall: new THREE.Vector2(TILE_SIZE * 16, TILE_SIZE * 4),
            divider: new THREE.Vector2(
                TILE_SIZE * globalThis.DungeonTextures.dividerPattern.tilesPerTexture,
                WALL_DIVIDER_DEPTH
            ),
            corner: new THREE.Vector2(1, 1)
        };
        shader.uniforms.uReliefWorldUvLayout = {
            value: uvLayouts[uvLayout] ?? uvLayouts.floor
        };
        shader.uniforms.uReliefWorldUvOffset = {
            value: uvMapping?.offset || new THREE.Vector2()
        };
        shader.uniforms.uReliefWorldUvRepeat = {
            value: uvMapping?.repeat || uvRepeats[uvLayout] || uvRepeats.floor
        };
        if (normalUvMapping) {
            shader.uniforms.uReliefNormalUvOffset = { value: normalUvMapping.offset };
            shader.uniforms.uReliefNormalUvRepeat = { value: normalUvMapping.repeat };
        }
        if (options.gothicWindowCutouts === true) {
            shader.uniforms.uGothicWindowMask = { value: dungeonLighting.dungeonMaskTexture };
        }

        shader.vertexShader = shader.vertexShader
            .replace(
                '#include <common>',
                [
                    '#include <common>',
                    'varying vec3 vReliefWorldPosition;',
                    ...(options.geometryNormalLighting ? [
                        'attribute vec3 reliefColumnNormal;',
                        'varying vec3 vReliefGeometryNormal;'
                    ] : []),
                    'uniform float uReliefWorldUvLayout;',
                    'uniform float uReliefSurfaceOrientation;',
                    'uniform vec2 uReliefWorldUvOffset;',
                    'uniform vec2 uReliefWorldUvRepeat;',
                    ...(normalUvMapping ? [
                        'varying vec2 vReliefNormalUv;',
                        'uniform vec2 uReliefNormalUvOffset;',
                        'uniform vec2 uReliefNormalUvRepeat;'
                    ] : [])
                ].join('\n')
            )
            .replace(
                '#include <project_vertex>',
                [
                    '#include <project_vertex>',
                    'vec4 reliefWorldPosition = vec4(transformed, 1.0);',
                    '#ifdef USE_INSTANCING',
                    '    reliefWorldPosition = instanceMatrix * reliefWorldPosition;',
                    '#endif',
                    'reliefWorldPosition = modelMatrix * reliefWorldPosition;',
                    'vReliefWorldPosition = reliefWorldPosition.xyz;',
                    ...(options.geometryNormalLighting ? [
                        'vReliefGeometryNormal = normalize(mat3(modelMatrix) * reliefColumnNormal);'
                    ] : []),
                    ...(normalUvMapping ? [
                        'vReliefNormalUv = (reliefWorldPosition.xz - uReliefNormalUvOffset) / uReliefNormalUvRepeat;'
                    ] : []),
                    '#ifdef USE_MAP',
                    'if (uReliefWorldUvLayout < 2.5) {',
                    '    vec2 masonryWorldAxes = vec2(reliefWorldPosition.x, reliefWorldPosition.z);',
                    '    if (uReliefWorldUvLayout > 1.5) masonryWorldAxes = mix(masonryWorldAxes, masonryWorldAxes.yx, uReliefSurfaceOrientation);',
                    '    vMapUv = (masonryWorldAxes - uReliefWorldUvOffset) / uReliefWorldUvRepeat;',
                    '}',
                    '#endif'
                ].join('\n')
            );

        if (options.gothicWindowCutouts === true) {
            shader.vertexShader = shader.vertexShader
                .replace(
                    '#include <common>',
                    '#include <common>\nvarying vec2 vGothicWindowScreenUv;'
                )
                .replace(
                    '#include <project_vertex>',
                    '#include <project_vertex>\nvGothicWindowScreenUv = gl_Position.xy / gl_Position.w * 0.5 + 0.5;'
                );
        }

        shader.fragmentShader = shader.fragmentShader
            .replace(
                '#include <common>',
                [
                    '#include <common>',
                    'uniform sampler2D uReliefNormalMap;',
                    'uniform float uReliefNormalMappingEnabled;',
                    'uniform float uReliefNormalStrength;',
                    'uniform sampler2D uReliefRoughnessMap;',
                    'uniform float uReliefWetnessSeed;',
                    'uniform float uSurfaceMaterialMapsEnabled;',
                    'uniform vec4 uReliefLights[' + FLOOR_NORMAL_MAX_LIGHTS + '];',
                    'uniform float uReliefLightFlickers[' + FLOOR_NORMAL_MAX_LIGHTS + '];',
                    'uniform int uReliefLightCount;',
                    'uniform vec4 uReliefMoonLights[' + FLOOR_MOON_MAX_LIGHTS + '];',
                    'uniform vec3 uReliefMoonLightColors[' + FLOOR_MOON_MAX_LIGHTS + '];',
                    'uniform int uReliefMoonLightCount;',
                    'uniform float uReliefSurfaceOrientation;',
                    'uniform float uReliefWallLighting;',
                    'varying vec3 vReliefWorldPosition;',
                    ...(options.geometryNormalLighting ? ['varying vec3 vReliefGeometryNormal;'] : []),
                    ...(normalUvMapping ? [
                        'varying vec2 vReliefNormalUv;',
                        'uniform vec2 uReliefNormalUvOffset;',
                        'uniform vec2 uReliefNormalUvRepeat;'
                    ] : []),
                    ...(options.gothicWindowCutouts === true ? [
                        'uniform sampler2D uGothicWindowMask;',
                        'varying vec2 vGothicWindowScreenUv;'
                    ] : []),
                    'float reliefWetHash(vec2 cell) {',
                    '    return fract(sin(dot(cell, vec2(127.1, 311.7)) + uReliefWetnessSeed * 0.017) * 43758.5453);',
                    '}',
                    'float reliefWetNoise(vec2 point) {',
                    '    vec2 cell = floor(point);',
                    '    vec2 fraction = fract(point);',
                    '    fraction = fraction * fraction * (3.0 - 2.0 * fraction);',
                    '    float top = mix(reliefWetHash(cell), reliefWetHash(cell + vec2(1.0, 0.0)), fraction.x);',
                    '    float bottom = mix(reliefWetHash(cell + vec2(0.0, 1.0)), reliefWetHash(cell + vec2(1.0, 1.0)), fraction.x);',
                    '    return mix(top, bottom, fraction.y);',
                    '}',
                    'vec2 reliefWetRotate(vec2 point, float angle) {',
                    '    float cosine = cos(angle);',
                    '    float sine = sin(angle);',
                    '    return vec2(point.x * cosine - point.y * sine, point.x * sine + point.y * cosine);',
                    '}',
                    'float reliefWorldWetness(vec2 worldXZ) {',
                    '    vec2 point = vec2(worldXZ.x * 0.009 + worldXZ.y * 0.0021, -worldXZ.x * 0.0048 + worldXZ.y * 0.0085);',
                    '    vec2 warpPointA = reliefWetRotate(point, 0.47);',
                    '    vec2 warpPointB = reliefWetRotate(point, -0.71);',
                    '    float warpX = reliefWetNoise(warpPointA * 0.43 + vec2(11.7, 4.1));',
                    '    float warpY = reliefWetNoise(warpPointB * 0.49 + vec2(-7.3, 19.2));',
                    '    vec2 warped = point + (vec2(warpX, warpY) - 0.5) * 1.45;',
                    '    vec2 broadPoint = reliefWetRotate(warped, -0.31);',
                    '    vec2 mediumPoint = reliefWetRotate(warped, 0.83);',
                    '    vec2 finePoint = reliefWetRotate(warped, -1.13);',
                    '    vec2 detailPoint = reliefWetRotate(warped, 1.37);',
                    '    float broad = reliefWetNoise(broadPoint * 0.62 + vec2(uReliefWetnessSeed * 0.0007, -uReliefWetnessSeed * 0.0003));',
                    '    float medium = reliefWetNoise(mediumPoint * 1.47 + vec2(17.1, -6.3));',
                    '    float fine = reliefWetNoise(finePoint * 3.35 + vec2(-3.7, 22.4));',
                    '    float detail = reliefWetNoise(detailPoint * 6.1 + vec2(3.2, -13.8));',
                    '    float field = broad * 0.32 + medium * 0.38 + fine * 0.23 + (detail - 0.5) * 0.07;',
                    '    return smoothstep(0.52, 0.65, field);',
                    '}'
                ].join('\n')
            )
            .replace(
                '#include <map_fragment>',
                options.gothicWindowCutouts === true
                    ? 'if (texture2D(uGothicWindowMask, vGothicWindowScreenUv).r < 0.5) discard;\n#include <map_fragment>'
                    : '#include <map_fragment>'
            )
            .replace(
                '#include <color_fragment>',
                [
                    '#include <color_fragment>',
                    'vec3 reliefTangentNormalSample = texture2D(uReliefNormalMap, ' +
                        (normalUvMapping ? 'vReliefNormalUv' : 'vMapUv') + ').xyz * 2.0 - 1.0;',
                    'reliefTangentNormalSample.xy *= uReliefNormalStrength;',
                    'vec3 reliefTangentNormal = normalize(mix(vec3(0.0, 0.0, 1.0), reliefTangentNormalSample, clamp(uReliefNormalMappingEnabled, 0.0, 1.0)));',
                    'vec3 reliefHorizontalNormal = vec3(reliefTangentNormal.x, reliefTangentNormal.z, -reliefTangentNormal.y);',
                    'vec3 reliefVerticalNormal = vec3(-reliefTangentNormal.y, reliefTangentNormal.z, -reliefTangentNormal.x);',
                    'vec3 reliefMappedWorldNormal = normalize(mix(reliefHorizontalNormal, reliefVerticalNormal, uReliefSurfaceOrientation));',
                    'vec3 reliefWallBaseNormal = normalize(vec3(0.0, 0.84, -0.54));',
                    'vec3 reliefWallFacingNormal = normalize(vec3(reliefTangentNormal.x, reliefTangentNormal.y * 0.54 + reliefTangentNormal.z * 0.84, reliefTangentNormal.y * 0.84 - reliefTangentNormal.z * 0.54));',
                    ...(options.geometryNormalLighting ? [
                        'vec3 reliefWorldNormal = normalize(vReliefGeometryNormal + (reliefWallFacingNormal - reliefWallBaseNormal));',
                        'vec3 reliefBaseWorldNormal = normalize(vReliefGeometryNormal);'
                    ] : [
                        'vec3 reliefWorldNormal = normalize(mix(reliefMappedWorldNormal, reliefWallFacingNormal, uReliefWallLighting));',
                        'vec3 reliefBaseWorldNormal = normalize(mix(vec3(0.0, 1.0, 0.0), reliefWallBaseNormal, uReliefWallLighting));'
                    ]),
                    'vec3 reliefAmbientLightDirection = normalize(vec3(-0.42, 0.78, 0.46));',
                    'float reliefAmbientBase = max(dot(reliefBaseWorldNormal, reliefAmbientLightDirection), 0.0);',
                    'float reliefAmbientSurface = max(dot(reliefWorldNormal, reliefAmbientLightDirection), 0.0);',
                    'float reliefAmbientResponse = clamp((reliefAmbientSurface - reliefAmbientBase) * 1.35, -0.18, 0.18);',
                    'float floorReliefDelta = 0.0;',
                    'float floorLightWeight = 0.0;',
                    'float floorPositiveRelief = 0.0;',
                    'float floorPositiveReliefFlicker = 0.0;',
                    'float surfaceMaterialMapBlend = clamp(uSurfaceMaterialMapsEnabled, 0.0, 1.0);',
                    'float surfaceRoughness = mix(0.94, texture2D(uReliefRoughnessMap, vMapUv).r, surfaceMaterialMapBlend);',
                    'float stoneSurfaceMask = 1.0 - smoothstep(0.88, 0.96, surfaceRoughness);',
                    'float surfaceWetness = reliefWorldWetness(vReliefWorldPosition.xz) * stoneSurfaceMask * surfaceMaterialMapBlend;',
                    'float effectiveRoughness = mix(surfaceRoughness, 0.16, surfaceWetness);',
                    'vec3 reliefViewDirection = normalize(cameraPosition - vReliefWorldPosition);',
                    'float floorMaterialSpecular = 0.0;',
                    'float floorWallWetBounce = 0.0;',
                    'for (int floorLightIndex = 0; floorLightIndex < ' + FLOOR_NORMAL_MAX_LIGHTS + '; floorLightIndex++) {',
                    '    if (floorLightIndex >= uReliefLightCount) break;',
                    '    vec4 floorLight = uReliefLights[floorLightIndex];',
                    '    vec3 toFloorLight = floorLight.xyz - vReliefWorldPosition;',
                    '    float floorDistance = length(toFloorLight.xz);',
                    '    if (floorLight.w <= 0.0 || floorDistance >= floorLight.w) continue;',
                    '    vec3 floorLightDirection = normalize(toFloorLight);',
                    '    float floorAttenuation = 1.0 - smoothstep(floorLight.w * 0.18, floorLight.w, floorDistance);',
                    '    float floorFacingResponse = max(floorLightDirection.y, 0.0);',
                    '    float wallFacingResponse = max(dot(' +
                        (options.geometryNormalLighting ? 'reliefBaseWorldNormal' : 'reliefWallBaseNormal') +
                        ', floorLightDirection), 0.0);',
                    '    floorWallWetBounce += wallFacingResponse * surfaceWetness * floorAttenuation * uReliefLightFlickers[floorLightIndex];',
                    '    float flatSurfaceResponse = mix(floorFacingResponse, wallFacingResponse, uReliefWallLighting);',
                    '    float reliefSurfaceResponse = max(dot(reliefWorldNormal, floorLightDirection), 0.0);',
                    '    float lightReliefDelta = reliefSurfaceResponse - flatSurfaceResponse;',
                    '    float positiveReliefWeight = max(lightReliefDelta, 0.0) * floorAttenuation;',
                    '    floorReliefDelta += lightReliefDelta * floorAttenuation;',
                    '    floorLightWeight += floorAttenuation;',
                    '    floorPositiveRelief += positiveReliefWeight;',
                    '    floorPositiveReliefFlicker += positiveReliefWeight * (uReliefLightFlickers[floorLightIndex] - 1.0);',
                    '    vec3 reliefHalfDirection = normalize(floorLightDirection + reliefViewDirection);',
                    '    float reliefHalfCosine = max(dot(reliefWorldNormal, reliefHalfDirection), 0.0);',
                    '    float polishedSurface = max(surfaceWetness, (1.0 - surfaceRoughness) * 0.6);',
                    '    float specularExponent = mix(28.0, 5.0, clamp(polishedSurface, 0.0, 1.0));',
                    '    float torchSpecular = pow(reliefHalfCosine, specularExponent);',
                    '    float wetSpecular = torchSpecular * surfaceWetness * 0.36;',
                    '    float dryPolishSpecular = torchSpecular * (1.0 - surfaceRoughness) * (1.0 - surfaceWetness) * 0.025;',
                    '    float wallHalfCosine = max(dot(reliefWorldNormal, reliefHalfDirection), 0.0);',
                    '    float wallWetExponent = mix(10.0, 3.0, clamp(surfaceWetness, 0.0, 1.0));',
                    '    float wallWetSpecular = pow(wallHalfCosine, wallWetExponent) * surfaceWetness * 0.72;',
                    '    float wallSpecular = (torchSpecular * 0.06 + wallWetSpecular) * (1.0 - surfaceRoughness * 0.25);',
                    '    float surfaceSpecular = mix(wetSpecular + dryPolishSpecular, wallSpecular, uReliefWallLighting);',
                    '    floorMaterialSpecular += surfaceSpecular * floorAttenuation * uReliefLightFlickers[floorLightIndex];',
                    '}',
                    'if (floorLightWeight > 0.0001) {',
                    '    float normalizedRelief = floorReliefDelta / floorLightWeight;',
                    '    float reliefResponse = clamp(normalizedRelief * ' +
                        (options.columnVolumeLighting ? '2.25' : '1.65') +
                        ', ' + (options.columnVolumeLighting ? '-0.46, 0.46' : '-0.34, 0.34') + ');',
                    '    float reliefBlend = clamp(floorLightWeight, 0.0, 1.0);',
                    '    diffuseColor.rgb *= 1.0 + reliefResponse * reliefBlend;',
                    '    if (floorPositiveRelief > 0.0001) {',
                    '        float highlightMask = clamp((floorPositiveRelief / floorLightWeight) * 0.9, 0.0, ' +
                        (options.columnVolumeLighting ? '0.38' : '0.275') + ');',
                    '        float torchPulse = clamp((floorPositiveReliefFlicker / floorPositiveRelief) * 4.0, -0.18, 0.18);',
                    '        diffuseColor.rgb *= 1.0 + highlightMask * (0.12 + torchPulse * 0.85);',
                    '    }',
                    '    if (floorMaterialSpecular > 0.0001) {',
                    '        diffuseColor.rgb += vec3(1.0, 0.82, 0.64) * min(floorMaterialSpecular, 0.24);',
                    '    }',
                    '}',
                    'if (uReliefWallLighting > 0.5 && floorWallWetBounce > 0.0001) {',
                    '    float wallWetReflection = clamp(floorWallWetBounce * 0.12, 0.0, 0.10);',
                    '    diffuseColor.rgb += vec3(1.0, 0.82, 0.66) * wallWetReflection;',
                    '}',
                    'float moonWindowEnergy = 0.0;',
                    'vec3 moonWindowTint = vec3(0.0);',
                    'for (int moonLightIndex = 0; moonLightIndex < ' + FLOOR_MOON_MAX_LIGHTS + '; moonLightIndex++) {',
                    '    if (moonLightIndex >= uReliefMoonLightCount) break;',
                    '    vec4 moonLight = uReliefMoonLights[moonLightIndex];',
                    '    vec3 toMoonLight = moonLight.xyz - vReliefWorldPosition;',
                    '    float moonDistance = length(toMoonLight.xz);',
                    '    if (moonLight.w <= 0.0 || moonDistance >= moonLight.w) continue;',
                    '    vec3 moonDirection = normalize(toMoonLight);',
                    '    float moonAttenuation = 1.0 - smoothstep(moonLight.w * 0.12, moonLight.w, moonDistance);',
                    '    float moonFloorFacing = max(dot(reliefWorldNormal, moonDirection), 0.0);',
                    '    float moonWallFacing = max(dot(' +
                        (options.geometryNormalLighting ? 'reliefBaseWorldNormal' : 'reliefWallBaseNormal') +
                        ', moonDirection), 0.0);',
                    '    float moonSurfaceFacing = mix(moonFloorFacing, moonWallFacing, uReliefWallLighting);',
                    '    float moonEnergy = moonAttenuation * (0.16 + moonSurfaceFacing * 0.84);',
                    '    moonWindowEnergy += moonEnergy;',
                    '    moonWindowTint += uReliefMoonLightColors[moonLightIndex] * moonEnergy;',
                    '}',
                    'if (moonWindowEnergy > 0.0001) {',
                    '    vec3 moonTint = moonWindowTint / max(moonWindowEnergy, 0.0001);',
                    '    float moonDiffuse = clamp(moonWindowEnergy * 0.022, 0.0, 0.035);',
                    '    diffuseColor.rgb += moonTint * moonDiffuse;',
                    '}',
                    // A low-cost fixed soft key keeps carved relief visible on dry stone too.',
                    // Wet specular remains an extra layer; this response never depends on moisture or torch range.
                    'diffuseColor.rgb *= 1.0 + reliefAmbientResponse;',
                    ...(options.columnVolumeLighting ? [
                        'float columnFacing = dot(normalize(reliefWorldNormal), normalize(vec3(-0.58, 0.76, 0.28)));',
                        'float columnKey = smoothstep(-0.58, 0.62, columnFacing);',
                        'float columnVolumeShade = mix(0.43, 1.16, columnKey);',
                        'float columnGrazingRim = pow(1.0 - abs(columnFacing), 3.0) * 0.06;',
                        'diffuseColor.rgb *= columnVolumeShade;',
                        'diffuseColor.rgb += vec3(0.13, 0.105, 0.075) * columnGrazingRim;'
                    ] : []),
                    // Damp stone remains visible as a slightly darker patch even',
                    // when the torch/view angle does not produce a specular glint.
                    'if (surfaceWetness > 0.015) {',
                    '    diffuseColor.rgb *= 1.0 - surfaceWetness * 0.09;',
                    '}'
                ].join('\n')
            );
    };
    reliefMaterial.customProgramCacheKey = function () {
        const previousKey = typeof previousProgramCacheKey === 'function'
            ? previousProgramCacheKey.call(this)
            : '';
        return previousKey + '|black-knight-surface-relief-v22-mortarless-niche-bricks' +
            (options.gothicWindowCutouts === true ? '|gothic-window-floor-cutouts-v1' : '') +
            (normalUvMapping ? '|niche-normal-uv-v1' : '') +
            (options.geometryNormalLighting === true ? '|geometry-normal-lighting-v1' : '') +
            (options.columnVolumeLighting === true ? '|column-volume-lighting-v1' : '');
    };
    reliefMaterial.userData.blackKnightSurfaceRelief = true;
    reliefMaterial.userData.surfaceOrientation = orientation;
    return { legacy: legacyMaterial, normalMapped: reliefMaterial };
}

let nicheOpeningNormalTexture = null;
let nicheStoneAlbedoTexture = null;
let nicheStoneNormalTexture = null;
let nicheStoneRoughnessTexture = null;

function createNicheDataTexture(image, colorSpace = THREE.NoColorSpace) {
    const texture = new THREE.DataTexture(image.data, image.width, image.height, THREE.RGBAFormat);
    texture.colorSpace = colorSpace;
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.magFilter = THREE.LinearFilter;
    texture.minFilter = THREE.LinearMipmapLinearFilter;
    texture.generateMipmaps = true;
    texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    texture.needsUpdate = true;
    return texture;
}

function getNicheStoneMaps() {
    if (nicheStoneAlbedoTexture && nicheStoneNormalTexture && nicheStoneRoughnessTexture) {
        return { albedo: nicheStoneAlbedoTexture, normal: nicheStoneNormalTexture, roughness: nicheStoneRoughnessTexture };
    }
    const maps = dungeonNiches.createNicheStoneMaterialMapData(512);
    nicheStoneAlbedoTexture = createNicheDataTexture(
        { width: maps.width, height: maps.height, data: maps.albedo }, THREE.SRGBColorSpace
    );
    nicheStoneNormalTexture = createNicheDataTexture(
        { width: maps.width, height: maps.height, data: maps.normal }
    );
    nicheStoneRoughnessTexture = createNicheDataTexture(
        { width: maps.width, height: maps.height, data: maps.roughness }
    );
    // Niche geometry uses its own local UVs. One large 48-unit texture field
    // keeps all blocks sharp and continuous without the dungeon-wall UV scale.
    nicheStoneAlbedoTexture.repeat.set(1 / 48, 1 / 48);
    return { albedo: nicheStoneAlbedoTexture, normal: nicheStoneNormalTexture, roughness: nicheStoneRoughnessTexture };
}

function getNicheOpeningNormalTexture() {
    if (nicheOpeningNormalTexture) return nicheOpeningNormalTexture;
    const image = dungeonNiches.createOpeningNormalMapData(512);
    nicheOpeningNormalTexture = createNicheDataTexture(image, THREE.NoColorSpace);
    nicheOpeningNormalTexture.wrapS = THREE.ClampToEdgeWrapping;
    nicheOpeningNormalTexture.wrapT = THREE.ClampToEdgeWrapping;
    nicheOpeningNormalTexture.generateMipmaps = false;
    return nicheOpeningNormalTexture;
}

function createDungeonFloorMaterials() {
    const legacyMaterial = new THREE.MeshBasicMaterial({
        map: dungeonTextures.floor,
        color: 0xffffff,
        // Albedo and relief maps use continuous world-space UVs across tile instances.
        vertexColors: false
    });
    return createDungeonReliefMaterialPair(
        legacyMaterial,
        dungeonTextures.floorNormal,
        dungeonTextures.floorRoughness,
        'horizontal',
        'floor',
        'floor',
        null,
        { gothicWindowCutouts: true }
    );
}

function registerDungeonReliefMesh(mesh, materials) {
    if (!mesh || !materials?.legacy || !materials?.normalMapped) return;
    mesh.userData.reliefMaterials = materials;
    // Keep the world-UV material installed in both modes; the shared uniform
    // switches only normal mapping and never changes albedo or roughness UVs.
    mesh.material = materials.normalMapped;
    reliefSurfaceMeshes.push(mesh);
}

let gothicArchMaterials = null;
const gothicWallTorchAnchors = [];
const gothicMoonlightSources = [];

function getGothicArchMaterials() {
    if (gothicArchMaterials) return gothicArchMaterials;
    const createPair = color => createDungeonReliefMaterialPair(
        new THREE.MeshBasicMaterial({
            map: dungeonTextures.wall,
            color,
            side: THREE.DoubleSide,
            polygonOffset: true,
            polygonOffsetFactor: -1,
            polygonOffsetUnits: -2
        }),
        dungeonTextures.wallNormal,
        dungeonTextures.wallRoughness,
        'horizontal',
        'wall',
        'wall'
    );
    // Match the un-tinted wall albedo used by all ordinary masonry.
    // The carved geometry and normal map provide depth; no cool-gray color cast.
    gothicArchMaterials = {
        outer: createPair(0xffffff),
        inner: createPair(0xffffff)
    };
    return gothicArchMaterials;
}

// The Bézier shoulder eases into the vertical jamb with a matching tangent,
// while the crown remains a crisp lancet point. Sixty-four curve segments keep
// the rounded-to-point transition from looking polygonal.
function createGothicWindowShape(centerX, halfWidth, topY, springY, bottomY) {
    const shape = new THREE.Shape();
    const rise = Math.max(1, topY - springY);
    shape.moveTo(centerX, topY);
    shape.bezierCurveTo(
        centerX - halfWidth * 0.12, topY - rise * 0.08,
        centerX - halfWidth, springY + rise * 0.12,
        centerX - halfWidth, springY
    );
    shape.lineTo(centerX - halfWidth, bottomY);
    shape.lineTo(centerX + halfWidth, bottomY);
    shape.lineTo(centerX + halfWidth, springY);
    shape.bezierCurveTo(
        centerX + halfWidth, springY + rise * 0.12,
        centerX + halfWidth * 0.12, topY - rise * 0.08,
        centerX, topY
    );
    shape.closePath();
    return shape;
}

// Hole paths use the opposite winding from the outer wall shape.
function createGothicWindowHolePath(centerX, halfWidth, topY, springY, bottomY) {
    const path = new THREE.Path();
    const rise = Math.max(1, topY - springY);
    path.moveTo(centerX, topY);
    path.bezierCurveTo(
        centerX + halfWidth * 0.12, topY - rise * 0.08,
        centerX + halfWidth, springY + rise * 0.12,
        centerX + halfWidth, springY
    );
    path.lineTo(centerX + halfWidth, bottomY);
    path.lineTo(centerX - halfWidth, bottomY);
    path.lineTo(centerX - halfWidth, springY);
    path.bezierCurveTo(
        centerX - halfWidth, springY + rise * 0.12,
        centerX - halfWidth * 0.12, topY - rise * 0.08,
        centerX, topY
    );
    path.closePath();
    return path;
}

function createNicheArchShape(centerX, halfWidth, topY, springY, bottomY) {
    const shape = new THREE.Shape();
    const left = centerX - halfWidth;
    const right = centerX + halfWidth;
    const peak = centerX;
    const rise = Math.max(1, topY - springY);
    const crownControlY = topY - rise * 0.03;
    const shoulderControlY = springY + rise * 0.48;
    shape.moveTo(peak, topY);
    shape.bezierCurveTo(
        peak - halfWidth * 0.42, crownControlY,
        left + halfWidth * 0.05, shoulderControlY,
        left, springY
    );
    shape.lineTo(left, bottomY);
    shape.lineTo(right, bottomY);
    shape.lineTo(right, springY);
    shape.bezierCurveTo(
        right - halfWidth * 0.05, shoulderControlY,
        peak + halfWidth * 0.42, crownControlY,
        peak, topY
    );
    shape.closePath();
    return shape;
}

// Opposite winding from createNicheArchShape so ShapeGeometry cuts a real opening.
function createNicheArchHolePath(centerX, halfWidth, topY, springY, bottomY) {
    const path = new THREE.Path();
    const left = centerX - halfWidth;
    const right = centerX + halfWidth;
    const peak = centerX;
    const rise = Math.max(1, topY - springY);
    const crownControlY = topY - rise * 0.03;
    const shoulderControlY = springY + rise * 0.48;
    path.moveTo(peak, topY);
    path.bezierCurveTo(
        peak + halfWidth * 0.42, crownControlY,
        right - halfWidth * 0.05, shoulderControlY,
        right, springY
    );
    path.lineTo(right, bottomY);
    path.lineTo(left, bottomY);
    path.lineTo(left, springY);
    path.bezierCurveTo(
        left + halfWidth * 0.05, shoulderControlY,
        peak - halfWidth * 0.42, crownControlY,
        peak, topY
    );
    path.closePath();
    return path;
}

function createNicheWallFaceGeometry(width, depth, niches) {
    const shape = new THREE.Shape();
    shape.moveTo(-width / 2, -depth / 2);
    shape.lineTo(width / 2, -depth / 2);
    shape.lineTo(width / 2, depth / 2);
    shape.lineTo(-width / 2, depth / 2);
    shape.closePath();
    for (const niche of niches) {
        shape.holes.push(createNicheArchHolePath(
            niche.centerOffsetX, niche.outerHalfWidth,
            niche.topY, niche.springY, niche.bottomY
        ));
    }
    return new THREE.ShapeGeometry(shape, 48);
}

function createNicheCrackRibbonGeometry(paths, centerX, wallCenterZ, surfaceY, width, sideOffset = 0, side = 1) {
    const positions = [];
    const halfWidth = Math.max(0.025, width * 0.5);

    const pushQuad = (a, b, tangentX, tangentZ, normalX, normalZ) => {
        const startX = a.x - tangentX * halfWidth + normalX * sideOffset;
        const startZ = a.z - tangentZ * halfWidth + normalZ * sideOffset;
        const endX = b.x + tangentX * halfWidth + normalX * sideOffset;
        const endZ = b.z + tangentZ * halfWidth + normalZ * sideOffset;
        const offsetX = normalX * halfWidth;
        const offsetZ = normalZ * halfWidth;
        positions.push(
            startX + offsetX, surfaceY, startZ + offsetZ,
            startX - offsetX, surfaceY, startZ - offsetZ,
            endX + offsetX, surfaceY, endZ + offsetZ,
            endX + offsetX, surfaceY, endZ + offsetZ,
            startX - offsetX, surfaceY, startZ - offsetZ,
            endX - offsetX, surfaceY, endZ - offsetZ
        );
    };

    for (const path of paths || []) {
        if (!Array.isArray(path) || path.length < 2) continue;
        for (let index = 0; index < path.length - 1; index++) {
            const first = path[index];
            const next = path[index + 1];
            const dx = next.x - first.x;
            const dz = -(next.y - first.y);
            const length = Math.hypot(dx, dz);
            if (length < 0.0001) continue;
            const tangentX = dx / length;
            const tangentZ = dz / length;
            const normalX = -tangentZ * side;
            const normalZ = tangentX * side;
            pushQuad(
                { x: centerX + first.x, z: wallCenterZ - first.y },
                { x: centerX + next.x, z: wallCenterZ - next.y },
                tangentX, tangentZ, normalX, normalZ
            );
        }
    }

    if (!positions.length) return null;
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.computeVertexNormals();
    geometry.computeBoundingSphere();
    return geometry;
}

let nicheCrackMaterials = null;
function getNicheCrackMaterials() {
    if (nicheCrackMaterials) return nicheCrackMaterials;
    nicheCrackMaterials = {
        core: new THREE.MeshBasicMaterial({
            color: 0x25292c,
            transparent: true,
            opacity: 0.9,
            depthTest: true,
            depthWrite: false,
            side: THREE.DoubleSide
        }),
        lip: new THREE.MeshBasicMaterial({
            color: 0x777d80,
            transparent: true,
            opacity: 0.25,
            depthTest: true,
            depthWrite: false,
            side: THREE.DoubleSide
        })
    };
    return nicheCrackMaterials;
}

function addNicheStoneCracks(block, niche, blockIndex, centerX, wallCenterZ, surfaceY, renderOrder) {
    const crackGenerator = globalThis.DungeonTextures?.createStonePolygonDamage;
    if (typeof crackGenerator !== 'function') return;
    const blockSeed = (
        (gameState.dungeonSeed >>> 0) ^
        Math.imul((Number(niche.line) | 0) + 31, 374761393) ^
        Math.imul((Number(niche.startTile) | 0) + 17, 668265263) ^
        Math.imul((Number(niche.endTile) | 0) + 23, 2246822519) ^
        Math.imul(blockIndex + 1, 0x9e3779b1)
    ) >>> 0;
    const pixelsPerWorldUnit = 512 / 48;
    const damage = crackGenerator(block.points, blockSeed, pixelsPerWorldUnit);
    if (!damage?.paths?.length) return;

    const coreWidth = damage.type === 'fracture' ? 0.22 : 0.16;
    const highlightWidth = 0.08;
    const highlightSide = (blockSeed & 1) === 0 ? 1 : -1;
    const coreGeometry = createNicheCrackRibbonGeometry(
        damage.paths, centerX, wallCenterZ, surfaceY + 0.0025,
        coreWidth
    );
    if (!coreGeometry) return;

    const materials = getNicheCrackMaterials();
    const core = new THREE.Mesh(coreGeometry, materials.core);
    core.name = 'Procedural wall-style crack on niche stone ' + block.id;
    core.renderOrder = renderOrder + 0.00002;
    core.userData.dungeonNiche = niche.id;
    core.userData.nicheStoneBlock = block.id;
    core.userData.nicheStoneDamage = damage.type;
    scene.add(core);

    const lipGeometry = createNicheCrackRibbonGeometry(
        damage.paths, centerX, wallCenterZ, surfaceY + 0.0028,
        highlightWidth, coreWidth * 0.43, highlightSide
    );
    if (lipGeometry) {
        const lip = new THREE.Mesh(lipGeometry, materials.lip);
        lip.name = 'Raised edge glint beside niche stone crack ' + block.id;
        lip.renderOrder = renderOrder + 0.00003;
        lip.userData.dungeonNiche = niche.id;
        lip.userData.nicheStoneBlock = block.id;
        scene.add(lip);
    }
}

function createUpperWallColumnProfile(placement, embedIntoJointStones = false) {
    // The two actual plinth strips are each one brick wide. Bury the whole
    // shortened end moulding inside that strip instead of leaving most of it
    // exposed beyond the inner edge.
    const embedDepth = embedIntoJointStones ? WALL_EDGE_BAND_WIDTH * 0.99 : 0;
    const halfLength = placement.halfDepth + embedDepth;
    // Start the collar just inside the wall panel, then flatten its relief
    // before it reaches the actual plinth strip.
    const collarLength = embedIntoJointStones
        ? WALL_EDGE_BAND_WIDTH * 1.28
        : Math.min(TILE_SIZE * 0.18, halfLength * 0.22) * 1.24;
    const shaftHalfLength = halfLength - collarLength;
    const shaft = placement.shaftHalfWidth;
    const radiusY = Math.max(8.25, placement.reliefHeight);

    // Keep the shaft as a true half-cylinder. Its ends meet the rounded
    // capital/base mouldings at two clean, horizontal cut planes.
    return [
        { z: -shaftHalfLength, radiusX: shaft, radiusY },
        { z: 0, radiusX: shaft, radiusY },
        { z: shaftHalfLength, radiusX: shaft, radiusY }
    ];
}
function createUpperWallColumnEndProfile(placement, direction, embedIntoJointStones = true) {
    // The two actual plinth strips are each one brick wide. Bury the whole
    // shortened end moulding inside that strip instead of leaving most of it
    // exposed beyond the inner edge.
    const embedDepth = embedIntoJointStones ? WALL_EDGE_BAND_WIDTH * 0.99 : 0;
    const halfLength = placement.halfDepth + embedDepth;
    // Start the collar just inside the wall panel, then flatten its relief
    // before it reaches the actual plinth strip.
    const collarLength = embedIntoJointStones
        ? WALL_EDGE_BAND_WIDTH * 1.28
        : Math.min(TILE_SIZE * 0.18, halfLength * 0.22) * 1.24;
    const shaftHalfLength = halfLength - collarLength;
    const shaft = placement.shaftHalfWidth;
    const outer = Math.max(shaft, placement.outerHalfWidth);
    const radiusY = Math.max(8.25, placement.reliefHeight);
    const sign = direction < 0 ? -1 : 1;

    // Each end is a swept half-elliptical moulding. It grows outward while
    // tapering its relief quickly to the wall plane. By the inner edge of the
    // one-course plinth the profile is effectively flush, so the brick course
    // can genuinely pass in front of the column instead of being covered by it.
    const stations = [
        { distance: 0, radiusX: shaft, radiusY },
        {
            distance: collarLength * 0.08,
            radiusX: shaft + (outer - shaft) * 0.20,
            radiusY: radiusY * 0.82
        },
        {
            distance: collarLength * 0.18,
            radiusX: shaft + (outer - shaft) * 0.55,
            radiusY: radiusY * 0.22
        },
        {
            distance: collarLength * 0.24,
            radiusX: shaft + (outer - shaft) * 0.82,
            radiusY: radiusY * 0.02
        },
        {
            distance: collarLength * 0.48,
            radiusX: outer,
            radiusY: radiusY * 0.012
        },
        {
            distance: collarLength * 0.75,
            radiusX: outer * 0.98,
            radiusY: radiusY * 0.01
        },
        {
            distance: collarLength,
            radiusX: outer * 0.9,
            radiusY: radiusY * 0.008
        }
    ];
    const profile = stations.map(station => ({
        z: sign * (shaftHalfLength + station.distance),
        radiusX: station.radiusX,
        radiusY: station.radiusY
    }));

    // The geometry builder expects rings in increasing Z order for both ends.
    return sign < 0 ? profile.reverse() : profile;
}
function createUpperWallColumnFullProfile(placement, embedIntoJointStones = true) {
    const upperEnd = createUpperWallColumnEndProfile(placement, -1, embedIntoJointStones);
    const shaft = createUpperWallColumnProfile(placement, embedIntoJointStones);
    const lowerEnd = createUpperWallColumnEndProfile(placement, 1, embedIntoJointStones);
    return [
        ...upperEnd.slice(0, -1),
        ...shaft,
        ...lowerEnd.slice(1)
    ];
}
function createUpperWallColumnBandGeometry(placement) {
    const profile = createUpperWallColumnFullProfile(placement, true);
    const radialSegments = 28;
    const ringSize = radialSegments + 1;
    const halfLength = Math.max(...profile.map(ring => Math.abs(ring.z)));
    const positions = [];
    const uvs = [];
    const indices = [];

    // One continuous swept half-cylinder forms the shaft and both rounded
    // capital/base shoulders. Every cross-section has real geometric depth.
    for (const ring of profile) {
        for (let segment = 0; segment <= radialSegments; segment++) {
            const angle = -Math.PI / 2 + Math.PI * segment / radialSegments;
            const x = ring.radiusX * Math.sin(angle);
            const y = ring.radiusY * Math.cos(angle);
            positions.push(x, y, ring.z);
            const averageRadius = (ring.radiusX + ring.radiusY) * 0.5;
            uvs.push(ring.z + halfLength, angle * averageRadius);
        }
    }

    for (let ring = 0; ring < profile.length - 1; ring++) {
        for (let segment = 0; segment < radialSegments; segment++) {
            const a = ring * ringSize + segment;
            const b = (ring + 1) * ringSize + segment;
            const c = b + 1;
            const d = a + 1;
            indices.push(a, b, c, a, c, d);
        }
    }
    const sideIndexCount = indices.length;

    // Both terminal faces are cut on a level plane. Their lower chord is
    // perfectly flat and disappears into the upper/lower horizontal plinth.
    const appendFlatEndCap = (ring, normalDirection) => {
        const centerIndex = positions.length / 3;
        positions.push(0, ring.radiusY * 0.43, ring.z);
        uvs.push(ring.z + halfLength, ring.radiusY * 0.43);

        const boundary = [];
        for (let segment = 0; segment <= radialSegments; segment++) {
            const angle = -Math.PI / 2 + Math.PI * segment / radialSegments;
            const x = ring.radiusX * Math.sin(angle);
            const y = ring.radiusY * Math.cos(angle);
            boundary.push(positions.length / 3);
            positions.push(x, y, ring.z);
            uvs.push(ring.z + halfLength, angle * ring.radiusX);
        }
        // Close the semicircle with a straight baseline instead of a pointed end.
        for (let segment = 1; segment < radialSegments; segment++) {
            const fraction = segment / radialSegments;
            const x = ring.radiusX * (1 - 2 * fraction);
            boundary.push(positions.length / 3);
            positions.push(x, 0, ring.z);
            uvs.push(ring.z + halfLength, x);
        }
        for (let segment = 0; segment < boundary.length; segment++) {
            const a = boundary[segment];
            const b = boundary[(segment + 1) % boundary.length];
            if (normalDirection < 0) indices.push(centerIndex, a, b);
            else indices.push(centerIndex, b, a);
        }
    };

    const capIndexStart = indices.length;
    appendFlatEndCap(profile[0], -1);
    appendFlatEndCap(profile[profile.length - 1], 1);
    const capIndexCount = indices.length - capIndexStart;

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    geometry.addGroup(0, sideIndexCount, 0);
    geometry.addGroup(sideIndexCount, capIndexCount, 1);
    geometry.computeVertexNormals();
    geometry.setAttribute('reliefColumnNormal', geometry.attributes.normal.clone());
    geometry.computeBoundingSphere();
    return geometry;
}

function addUpperWallColumnContactShadow(placement, columnRoot) {
    // The column is a raised half-cylinder above the upper-wall surface. Keep
    // its actual vertical cross-sections so DungeonLighting can project every
    // part of the 3D silhouette from each flame onto the XZ wall plane.
    const shadowProxy = {
        name: 'Vertical 3D wall-column shadow caster ' + placement.id,
        userData: {
            shadowProjectionMode: 'vertical-wall-column',
            shadowAnchor: new THREE.Vector3(
                placement.centerX,
                WALL_DIVIDER_LIFT + 0.003,
                placement.centerZ
            ),
            shadowColumnProfile: createUpperWallColumnFullProfile(placement, true),
            // Shorten cast reach through the projected geometry itself, not a hard edge clip.
            shadowProjectionHeightScale: 0.32,
            shadowStrengthScale: 0.64,
            shadowTorchOnly: true,
            columnId: placement.id
        }
    };
    dungeonLighting.registerShadowCaster(shadowProxy);
    columnRoot.userData.columnShadowProxy = shadowProxy;
    return shadowProxy;
}
function addUpperWallColumnMesh(placement) {
    const geometry = createUpperWallColumnBandGeometry(placement);
    const stoneMaps = getNicheStoneMaps();

    // The carved stone uses a smooth, non-brick albedo with the same cool
    // limestone palette as the upper-wall masonry (106, 114, 120 vs 106, 114, 121).
    const columnTints = [0xffffff, 0xf7f4ee, 0xf1f3f2, 0xf4f1e9];
    const columnTint = columnTints[(placement.seed >>> 4) % columnTints.length];
    const frontBase = new THREE.MeshBasicMaterial({
        map: stoneMaps.albedo,
        color: columnTint,
        side: THREE.DoubleSide
    });
    const frontMaterials = createDungeonReliefMaterialPair(
        frontBase,
        stoneMaps.normal,
        stoneMaps.roughness,
        'horizontal', 'wall', 'corner', null,
        {
            normalStrength: 3.0,
            geometryNormalLighting: true,
            columnVolumeLighting: true
        }
    );
    const revealBase = new THREE.MeshBasicMaterial({
        map: stoneMaps.albedo,
        color: columnTint,
        side: THREE.DoubleSide
    });
    const revealMaterials = createDungeonReliefMaterialPair(
        revealBase,
        stoneMaps.normal,
        stoneMaps.roughness,
        'vertical', 'wall', 'corner', null,
        {
            normalStrength: 3.0,
            geometryNormalLighting: true,
            columnVolumeLighting: true
        }
    );
    for (const material of [revealMaterials.legacy, revealMaterials.normalMapped]) {
        material.color.multiplyScalar(placement.condition === 'chipped' ? 0.72 : 0.79);
    }

    const materials = {
        legacy: [frontMaterials.legacy, revealMaterials.legacy],
        normalMapped: [frontMaterials.normalMapped, revealMaterials.normalMapped]
    };
    const columnRoot = new THREE.Group();
    columnRoot.name = 'Upper wall engaged stone column ' + placement.condition + ' ' + placement.id;
    columnRoot.position.set(
        placement.centerX,
        WALL_DIVIDER_LIFT + 0.003,
        placement.centerZ
    );
    // Stay above the masonry face but below its joint-stone courses; the
    // courses naturally overlap the tapered column tenons at both ends.
    columnRoot.renderOrder = WALL_CONTOUR_RENDER_ORDER + 0.02;
    columnRoot.userData.dungeonColumn = true;
    columnRoot.userData.dungeonColumnRoot = true;
    columnRoot.userData.columnId = placement.id;
    columnRoot.userData.columnCondition = placement.condition;
    columnRoot.userData.columnLength = placement.length;
    columnRoot.userData.reliefHeight = placement.reliefHeight;

    addUpperWallColumnContactShadow(placement, columnRoot);

    const band = new THREE.Mesh(geometry, materials.normalMapped);
    band.name = columnRoot.name + ' / straight side-elevation half-cylinder';
    band.renderOrder = columnRoot.renderOrder;
    band.castShadow = true;
    band.receiveShadow = true;
    band.userData.dungeonColumn = true;
    band.userData.columnId = placement.id;
    band.userData.columnPart = 'continuous-rounded-column-with-flat-cut-ends';
    band.userData.reliefHeight = placement.reliefHeight;
    registerDungeonReliefMesh(band, materials);
    columnRoot.add(band);
    scene.add(columnRoot);
}

function addUpperWallNicheMeshes(niche, centerX, wallCenterZ) {
    const isBlockedArch = niche.kind === 'blocked-arch';
    const isSlenderArch = niche.kind === 'slender-arch';
    const isBaseFlushArch = isBlockedArch || isSlenderArch;
    const reliefLayout = dungeonNiches.createReliefLayout(niche, WALL_DIVIDER_LIFT);
    if (!reliefLayout) return;

    // The slender-arch frame terminates at the inner edges of both textured plinth courses.
    const rimOverlap = isSlenderArch ? 0 : 1.6;
    const frameShape = createNicheArchShape(
        niche.centerOffsetX,
        niche.outerHalfWidth + rimOverlap,
        niche.topY + rimOverlap,
        niche.springY + rimOverlap * 0.45,
        isBaseFlushArch ? niche.bottomY : niche.bottomY - rimOverlap
    );
    frameShape.holes.push(createNicheArchHolePath(
        niche.centerOffsetX, niche.innerHalfWidth,
        niche.innerTopY, niche.innerSpringY, niche.innerBottomY
    ));

    // A dark stone bed sits behind the separate blocks. The visible joints are
    // narrow natural shadow lines, never a mortar or cement texture.
    const underlayGeometry = new THREE.ShapeGeometry(frameShape, 48);
    underlayGeometry.rotateX(-Math.PI / 2);
    const underlay = new THREE.Mesh(underlayGeometry, new THREE.MeshBasicMaterial({
        color: 0x252a2d,
        side: THREE.DoubleSide
    }));
    underlay.name = 'Dark shadow bed behind mortarless niche masonry' +
        (isBlockedArch ? ' / blocked doorway arch' :
            isSlenderArch ? ' / narrow arched recess' : '');
    underlay.position.set(centerX, reliefLayout.frameBaseY - 0.002, wallCenterZ);
    underlay.renderOrder = 0.16;
    underlay.userData.dungeonNiche = niche.id;
    underlay.userData.dungeonBlockedArch = isBlockedArch;
    underlay.userData.dungeonSlenderArch = isSlenderArch;
    scene.add(underlay);

    const masonry = dungeonNiches.createMasonryBlockLayout(niche, {
        jointGap: isSlenderArch ? 0.34 : isBlockedArch ? 0.48 : 0.56,
        rimOverlap,
        archSegments: isBlockedArch ? 5 : 4,
        jambCourses: isBlockedArch ? 3 : 2,
        sillBlocks: isBaseFlushArch ? 0 : 3,
        baseFlush: isBaseFlushArch
    });
    if (!masonry.blocks.length) return;

    const stoneMaps = getNicheStoneMaps();
    const frontBase = new THREE.MeshBasicMaterial({
        map: stoneMaps.albedo,
        color: 0xffffff,
        side: THREE.DoubleSide
    });
    const frontMaterials = createDungeonReliefMaterialPair(
        frontBase,
        stoneMaps.normal,
        stoneMaps.roughness,
        'horizontal', 'wall', 'corner', null,
        { normalStrength: 3.0 }
    );

    const revealBase = new THREE.MeshBasicMaterial({
        map: stoneMaps.albedo,
        color: 0xb0b5b8,
        side: THREE.DoubleSide
    });
    const revealMaterials = createDungeonReliefMaterialPair(
        revealBase,
        stoneMaps.normal,
        stoneMaps.roughness,
        'vertical', 'wall', 'corner', null,
        { normalStrength: 3.0 }
    );

    const bevelThickness = 0.006;
    const bevelSize = 0.16;
    const blockDepth = Math.max(
        0.02, reliefLayout.extrusionDepth - bevelThickness * 2
    );
    const wallShadowShapes = masonry.blocks.map(block => ({
        surfaceY: reliefLayout.frameBaseY + bevelThickness + blockDepth,
        shadowHeight: WALL_EDGE_BAND_WIDTH * 0.32,
        contours: [block.points.map(point => ({
            x: centerX + point.x,
            z: wallCenterZ - point.y
        }))]
    }));
    const wallShadowPoints = masonry.blocks.flatMap(block =>
        block.points.map(point => ({
            x: centerX + point.x,
            z: wallCenterZ - point.y
        }))
    );
    if (wallShadowPoints.length) {
        let minX = Infinity;
        let maxX = -Infinity;
        let minZ = Infinity;
        let maxZ = -Infinity;
        for (const point of wallShadowPoints) {
            minX = Math.min(minX, point.x);
            maxX = Math.max(maxX, point.x);
            minZ = Math.min(minZ, point.z);
            maxZ = Math.max(maxZ, point.z);
        }
        addUpperWallReliefShapeShadow(
            niche.id,
            (minX + maxX) * 0.5,
            (minZ + maxZ) * 0.5,
            wallShadowShapes,
            0.58
        );
    }

    masonry.blocks.forEach((block, index) => {
        const blockShape = new THREE.Shape();
        blockShape.moveTo(block.points[0].x, block.points[0].y);
        for (let pointIndex = 1; pointIndex < block.points.length; pointIndex++) {
            blockShape.lineTo(
                block.points[pointIndex].x,
                block.points[pointIndex].y
            );
        }
        blockShape.closePath();

        const geometry = new THREE.ExtrudeGeometry(blockShape, {
            depth: blockDepth,
            bevelEnabled: true,
            bevelSegments: 1,
            bevelThickness,
            bevelSize,
            steps: 1,
            curveSegments: 8
        });
        geometry.rotateX(-Math.PI / 2);

        const frontLegacy = frontMaterials.legacy.clone();
        const frontRelief = frontMaterials.normalMapped.clone();
        const revealLegacy = revealMaterials.legacy.clone();
        const revealRelief = revealMaterials.normalMapped.clone();
        frontLegacy.color.multiplyScalar(block.shade);
        frontRelief.color.multiplyScalar(block.shade);
        revealLegacy.color.multiplyScalar(block.shade * 0.82);
        revealRelief.color.multiplyScalar(block.shade * 0.82);

        const materials = {
            legacy: [frontLegacy, revealLegacy],
            normalMapped: [frontRelief, revealRelief]
        };
        const brick = new THREE.Mesh(geometry, materials.normalMapped);
        brick.name = 'Mortarless niche masonry ' + block.kind + ' ' + block.id +
            (isBlockedArch ? ' / blocked doorway arch' : isSlenderArch ? ' / narrow arched recess' : '');
        brick.position.set(
            centerX,
            reliefLayout.frameBaseY + bevelThickness,
            wallCenterZ
        );
        brick.renderOrder = 0.21 + index * 0.0001;
        brick.userData.dungeonNiche = niche.id;
        brick.userData.dungeonBlockedArch = isBlockedArch;
        brick.userData.dungeonSlenderArch = isSlenderArch;
        brick.userData.nicheStoneBlock = block.id;
        registerDungeonReliefMesh(brick, materials);
        scene.add(brick);
        addNicheStoneCracks(
            block, niche, index, centerX, wallCenterZ,
            reliefLayout.frameTopY,
            brick.renderOrder
        );
    });

    const backingShape = createNicheArchShape(
        niche.centerOffsetX, niche.innerHalfWidth,
        niche.innerTopY, niche.innerSpringY, niche.innerBottomY,
        niche.innerApexOffsetX
    );
    const backingGeometry = new THREE.ShapeGeometry(backingShape, 48);
    backingGeometry.rotateX(-Math.PI / 2);
    const backingBaseMaterial = new THREE.MeshBasicMaterial({
        map: stoneMaps.albedo,
        color: 0x737a7f,
        side: THREE.DoubleSide
    });
    const openingNormalUvMapping = {
        offset: new THREE.Vector2(
            centerX + niche.centerOffsetX - niche.innerHalfWidth,
            wallCenterZ - niche.innerBottomY
        ),
        repeat: new THREE.Vector2(
            niche.innerHalfWidth * 2,
            -(niche.innerTopY - niche.innerBottomY)
        )
    };
    const backingMaterials = createDungeonReliefMaterialPair(
        backingBaseMaterial,
        getNicheOpeningNormalTexture(),
        stoneMaps.roughness,
        'horizontal', 'wall', 'corner', null,
        { normalStrength: 3.0, normalUvMapping: openingNormalUvMapping }
    );
    const backing = new THREE.Mesh(backingGeometry, backingMaterials.normalMapped);
    backing.name = 'Recessed niche backing with strengthened carved-edge normals' +
        (isBlockedArch ? ' / blocked doorway infill' : '');
    backing.position.set(centerX, reliefLayout.backingY, wallCenterZ);
    backing.renderOrder = 0.15;
    backing.userData.dungeonNiche = niche.id;
    backing.userData.dungeonBlockedArch = isBlockedArch;
    backing.userData.dungeonSlenderArch = isSlenderArch;
    registerDungeonReliefMesh(backing, backingMaterials);
    scene.add(backing);

    // Outline the outside edge with the exact wall-mortar base tone:
    // WALL_MASONRY_PROFILE.mortar = [39, 41, 45] (#27292d).
    // It sits just above the stone faces and does not alter their geometry.
    const contourPoints = frameShape.getPoints(128).map(point =>
        new THREE.Vector3(point.x, 0, -point.y)
    );
    const contourGeometry = new THREE.BufferGeometry().setFromPoints(contourPoints);
    const contour = new THREE.LineLoop(contourGeometry,
        new THREE.LineBasicMaterial({
            color: 0x27292d,
            depthTest: true,
            depthWrite: false
        })
    );
    contour.name = 'Wall-mortar colored outline around niche masonry' +
        (isBlockedArch ? ' / blocked doorway arch' : isSlenderArch ? ' / narrow arched recess' : '');
    contour.position.set(centerX, reliefLayout.frameTopY + 0.0015, wallCenterZ);
    contour.renderOrder = 0.24;
    contour.userData.dungeonNiche = niche.id;
    contour.userData.dungeonBlockedArch = isBlockedArch;
    contour.userData.dungeonSlenderArch = isSlenderArch;
    scene.add(contour);
}

function getGothicWindowLayout(run, wallDepth) {
    const tileCount = Math.max(1, run.endTile - run.startTile);
    const archCount = Math.min(4, Math.max(2, Math.round(tileCount / 3.1)));
    const bayWidth = run.length / archCount;
    const runCenterX = (run.startTile + run.endTile) * TILE_SIZE / 2;
    const topInset = Math.max(WALL_EDGE_BAND_WIDTH * 1.8, wallDepth * 0.065);
    const springInset = Math.min(wallDepth * 0.48, topInset + wallDepth * 0.285);
    const bottomInset = Math.max(
        springInset + WALL_EDGE_BAND_WIDTH * 2.2,
        wallDepth - WALL_EDGE_BAND_WIDTH * 2.6
    );
    const windows = [];

    for (let index = 0; index < archCount; index++) {
        const centerX = run.startTile * TILE_SIZE + (index + 0.5) * bayWidth;
        windows.push({
            index,
            centerX,
            centerOffsetX: centerX - runCenterX,
            halfWidth: bayWidth * 0.31,
            topInset,
            springInset,
            bottomInset,
            centerDepth: (springInset + bottomInset) * 0.5
        });
    }
    return { archCount, bayWidth, runCenterX, windows };
}

function createGothicWallFaceGeometry(width, depth, windows) {
    const shape = new THREE.Shape();
    shape.moveTo(-width / 2, -depth / 2);
    shape.lineTo(width / 2, -depth / 2);
    shape.lineTo(width / 2, depth / 2);
    shape.lineTo(-width / 2, depth / 2);
    shape.closePath();

    for (const window of windows) {
        shape.holes.push(createGothicWindowHolePath(
            window.centerOffsetX,
            window.halfWidth,
            depth / 2 - window.topInset,
            depth / 2 - window.springInset,
            depth / 2 - window.bottomInset
        ));
    }

    const geometry = new THREE.ShapeGeometry(shape, 64);
    geometry.rotateX(-Math.PI / 2);
    return geometry;
}

function createGothicArchBandShape(window, wallDepth, outerPad, innerPad) {
    const outerHalfWidth = window.halfWidth + outerPad;
    const outerTop = wallDepth / 2 - Math.max(0, window.topInset - outerPad * 0.5);
    const outerSpring = wallDepth / 2 - Math.max(0, window.springInset - outerPad * 0.62);
    const outerBottom = wallDepth / 2 - Math.min(wallDepth, window.bottomInset + outerPad);
    const innerHalfWidth = Math.max(4, window.halfWidth - innerPad);
    const innerTop = wallDepth / 2 - Math.min(wallDepth, window.topInset + innerPad * 0.2);
    const innerSpring = wallDepth / 2 - Math.min(wallDepth, window.springInset + innerPad * 0.12);
    const innerBottom = wallDepth / 2 - Math.max(0, window.bottomInset - innerPad);

    const shape = createGothicWindowShape(
        window.centerOffsetX,
        outerHalfWidth,
        outerTop,
        outerSpring,
        outerBottom
    );
    shape.holes.push(createGothicWindowHolePath(
        window.centerOffsetX,
        innerHalfWidth,
        innerTop,
        innerSpring,
        innerBottom
    ));
    return shape;
}

function createGothicArchBandGeometry(window, wallDepth, outerPad, innerPad, shape = null) {
    const geometry = new THREE.ShapeGeometry(
        shape || createGothicArchBandShape(window, wallDepth, outerPad, innerPad),
        64
    );
    geometry.rotateX(-Math.PI / 2);
    return geometry;
}

function addGothicArchWallDetails(run, wallDepth, layout) {
    const materials = getGothicArchMaterials();
    const band = Math.max(7, WALL_EDGE_BAND_WIDTH * 0.82);
    const wallStartZ = run.boundary - wallDepth;
    const wallCenterZ = wallStartZ + wallDepth / 2;

    for (const window of layout.windows) {
        // Reuse the same Bézier outline as the wall aperture for every
        // floor, water and lighting cutout. No rectangular approximation.
        const cutoutShape = createGothicWindowShape(
            window.centerOffsetX,
            window.halfWidth,
            wallDepth / 2 - window.topInset,
            wallDepth / 2 - window.springInset,
            wallDepth / 2 - window.bottomInset
        );
        const cutout = {
            centerX: window.centerX,
            halfWidth: window.halfWidth,
            topZ: wallStartZ + window.topInset,
            springZ: wallStartZ + window.springInset,
            bottomZ: wallStartZ + window.bottomInset,
            points: cutoutShape.getPoints(64).map(point => ({
                x: layout.runCenterX + point.x,
                z: wallCenterZ - point.y
            }))
        };
        gothicWindowCutouts.push(cutout);

        const outerBandShape = createGothicArchBandShape(
            window, wallDepth, band * 1.7, band * 0.62
        );
        const outerBand = new THREE.Mesh(
            createGothicArchBandGeometry(
                window, wallDepth, band * 1.7, band * 0.62, outerBandShape
            ),
            materials.outer.normalMapped
        );
        outerBand.name = 'Gothic outer carved lancet frame';
        outerBand.position.set(
            layout.runCenterX,
            WALL_DIVIDER_LIFT + 0.145,
            wallCenterZ
        );
        // Keep carved stone below the global darkness and glow overlays.
        outerBand.renderOrder = WALL_CONTOUR_RENDER_ORDER + 0.2;
        outerBand.userData.gothicWallDetail = true;
        registerDungeonReliefMesh(outerBand, materials.outer);
        scene.add(outerBand);

        const innerBandShape = createGothicArchBandShape(
            window, wallDepth, band * 0.72, band * 0.10
        );
        const innerBand = new THREE.Mesh(
            createGothicArchBandGeometry(
                window, wallDepth, band * 0.72, band * 0.10, innerBandShape
            ),
            materials.inner.normalMapped
        );
        innerBand.name = 'Gothic inner smoothly rounded arch reveal';
        innerBand.position.set(
            layout.runCenterX,
            WALL_DIVIDER_LIFT + 0.17,
            wallCenterZ
        );
        innerBand.renderOrder = WALL_CONTOUR_RENDER_ORDER + 0.25;
        innerBand.userData.gothicWallDetail = true;
        registerDungeonReliefMesh(innerBand, materials.inner);
        scene.add(innerBand);

        addUpperWallReliefShapeShadow(
            'gothic window frame ' + run.line + ':' + window.index,
            window.centerX,
            wallCenterZ - window.centerDepth,
            [
                {
                    surfaceY: WALL_DIVIDER_LIFT + 0.145,
                    shadowHeight: WALL_EDGE_BAND_WIDTH * 0.32,
                    contours: createUpperWallShadowContours(
                        outerBandShape, layout.runCenterX, wallCenterZ
                    )
                },
                {
                    surfaceY: WALL_DIVIDER_LIFT + 0.17,
                    shadowHeight: WALL_EDGE_BAND_WIDTH * 0.32,
                    contours: createUpperWallShadowContours(
                        innerBandShape, layout.runCenterX, wallCenterZ
                    )
                }
            ],
            0.58
        );

        gothicMoonlightSources.push({
            key: 'gothic-moonlight:' + run.line + ':' + run.startTile + ':' + window.index,
            moonlight: true,
            glowPosition: new THREE.Vector3(
                window.centerX,
                WALL_DIVIDER_LIFT + 0.24,
                wallStartZ + window.bottomInset - TILE_SIZE * 0.24
            ),
            glowSizeWorld: 238,
            glowColor: new THREE.Color(0x91b5e8),
            lightColor: new THREE.Vector3(0.52, 0.67, 0.94),
            lightStrength: 0.58,
            shadowStrength: 0.24,
            steady: true
        });
    }

    // One fixed room-sconce per inter-window pier; no random scatter on this wall.
    for (let index = 0; index < layout.windows.length - 1; index++) {
        const leftWindow = layout.windows[index];
        const rightWindow = layout.windows[index + 1];
        const x = (leftWindow.centerX + rightWindow.centerX) * 0.5;
        const tileX = Math.floor(x / TILE_SIZE);
        const room = gameState.rooms.find(candidate =>
            candidate.y === run.line &&
            tileX >= candidate.x && tileX < candidate.x + candidate.w
        );
        gothicWallTorchAnchors.push({
            key: 'gothic-pier:' + run.line + ':' + tileX,
            kind: 'room',
            roomId: room?.id ?? -1,
            tileX,
            x,
            z: wallStartZ + wallDepth * 0.57,
            direction: 'south_front',
            wallSide: 'north',
            primary: index === 0
        });
    }
}

async function buildDungeonScene() {
    gothicWindowCutouts.length = 0;
    gothicWallTorchAnchors.length = 0;
    gothicMoonlightSources.length = 0;
    const upperWallSegmentsByRun = new Map(upperWallSegments.map(segment => [
        segment.line + ':' + segment.startTile + ':' + segment.endTile,
        segment
    ]));
    const floorEntries = [];
    pitFloorInstanceIds.clear();
    for (let tileY = 0; tileY < GRID_HEIGHT; tileY++) {
        for (let tileX = 0; tileX < GRID_WIDTH; tileX++) {
            if (gameState.grid[tileY][tileX] !== 1) continue;
            const px = tileX * TILE_SIZE;
            const pz = tileY * TILE_SIZE;
            const instanceId = floorEntries.length;
            floorEntries.push({
                x: px + TILE_SIZE / 2,
                y: 0,
                z: pz + TILE_SIZE / 2
            });
            if (gameState.pitTileKeys.has(tileX + ':' + tileY)) {
                pitFloorInstanceIds.set(tileX + ':' + tileY, instanceId);
            }
        }
        if (tileY % 9 === 8 || tileY === GRID_HEIGHT - 1) {
            updateLoadingScreen(50 + Math.round((tileY + 1) / GRID_HEIGHT * 6),
                'Собираем геометрию уровня');
            await yieldToLoadingScreen();
        }
    }

    const floorGeometry = new THREE.PlaneGeometry(TILE_SIZE, TILE_SIZE);
    floorGeometry.rotateX(-Math.PI / 2);
    floorMaterials = createDungeonFloorMaterials();
    floorMesh = createInstances(
        floorGeometry,
        floorMaterials.normalMapped,
        floorEntries,
        'Walkable floor tiles'
    );
    if (floorMesh) {
        floorMesh.userData.normalMappingEnabled = floorNormalMappingEnabled;
        floorMesh.userData.legacyFloorMaterialAvailable = true;
    }

    // Upper contours receive a vertical masonry face. Its base is exactly
    // on the grid boundary; the player may bring the feet anchor to that line.
    // The billboard is intentionally rendered over the wall face.
    const cornerPoints = new Map();
    const registerCorner = (x, z) => cornerPoints.set(x + ':' + z, { x, z });

    let processedWallRuns = 0;
    const yieldAfterWallRun = async () => {
        processedWallRuns++;
        if (processedWallRuns % 8 !== 0) return;
        updateLoadingScreen(58, 'Собираем стены и контуры уровня');
        await yieldToLoadingScreen();
    };

    for (const run of wallRuns) {
        const horizontal = run.orientation === 'horizontal';
        const centerX = horizontal
            ? (run.startTile + run.endTile) * TILE_SIZE / 2
            : run.boundary;
        const centerZ = horizontal
            ? run.boundary
            : (run.startTile + run.endTile) * TILE_SIZE / 2;

        if (run.side === 'top') {
            const upperWallSegment = upperWallSegmentsByRun.get(
                run.line + ':' + run.startTile + ':' + run.endTile
            );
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
            const wallDepth = upperWallSegment?.wallDepth ?? Math.min(
                TOP_WALL_DEPTH_LIMIT,
                continuousRows * TILE_SIZE
            );
            const wallStartZ = upperWallSegment?.wallStart ?? run.boundary;
            const wallCenterZ = wallStartZ + wallDepth / 2;
            const wallFaceEnd = upperWallSegment?.wallFaceEnd ??
                run.boundary + wallDepth;
            const halfBrickDepth = TOP_WALL_DEPTH_LIMIT /
                (globalThis.DungeonTextures.wallPattern.courses * 2);
            const footContactLine = upperWallSegment?.footContactLine ??
                wallFaceEnd + halfBrickDepth;
            if (wallDepth > 0) {
                const texture = dungeonTextures.wall.clone();
                texture.wrapS = THREE.RepeatWrapping;
                // World-space UVs keep stone courses continuous across adjacent wall runs.
                texture.needsUpdate = true;

                // Lay the masonry face onto the floor so it extends down
                // from the upper contour into the playable room.
                const gothicLayout = upperWallSegment?.style === 'gothic-arch'
                    ? getGothicWindowLayout(run, wallDepth)
                    : null;
                const nicheKey = run.line + ':' + run.startTile + ':' + run.endTile;
                const wallNiches = gothicLayout ? [] : (nichesByWallRun.get(nicheKey) || []);
                const geometry = gothicLayout
                    ? createGothicWallFaceGeometry(joinedWallLength, wallDepth, gothicLayout.windows)
                    : wallNiches.length
                        ? createNicheWallFaceGeometry(joinedWallLength, wallDepth, wallNiches)
                        : new THREE.PlaneGeometry(joinedWallLength, wallDepth);
                if (!gothicLayout) geometry.rotateX(-Math.PI / 2);
                const wallBaseMaterial = new THREE.MeshBasicMaterial({
                    map: texture,
                    color: 0xffffff,
                    side: THREE.DoubleSide
                });
                const wallMaterials = createDungeonReliefMaterialPair(
                    wallBaseMaterial,
                    dungeonTextures.wallNormal,
                    dungeonTextures.wallRoughness,
                    'horizontal',
                    'wall',
                    'wall'
                );
                const wall = new THREE.Mesh(
                    geometry,
                    floorNormalMappingEnabled ? wallMaterials.normalMapped : wallMaterials.legacy
                );
                wall.name = 'Upper contour wall face ' + run.startTile + '-' + run.endTile;
                wall.renderOrder = 0;
                wall.position.set(centerX, WALL_DIVIDER_LIFT, wallCenterZ);
                // The Gothic plane sits outside the room. Its inner edge and
                // movement stop line align with the room's north boundary.
                wall.userData.wallRun = {
                    side: run.side,
                    startTile: run.startTile,
                    endTile: run.endTile,
                    wallStart: wallStartZ,
                    wallDepth,
                    wallFaceEnd,
                    halfBrickDepth,
                    joinOverlap: WALL_DIVIDER_DEPTH / 2,
                    footContactLine: upperWallSegment?.footContactLine ?? footContactLine,
                    style: upperWallSegment?.style ?? 'standard'
                };
                registerDungeonReliefMesh(wall, wallMaterials);
                scene.add(wall);
                const columnKey = run.line + ':' + run.startTile + ':' + run.endTile;
                const wallColumns = gothicLayout ? [] : (columnsByWallRun.get(columnKey) || []);
                for (const column of wallColumns) {
                    addUpperWallColumnMesh(column);
                }
                for (const niche of wallNiches) {
                    addUpperWallNicheMeshes(niche, centerX, wallCenterZ);
                }
                if (gothicLayout) {
                    addGothicArchWallDetails(run, wallDepth, gothicLayout);
                }
            }

            // A dedicated one-course strip ends at the inner faces of the
            // corner caps; its UVs contain only complete tile-aligned bricks.
            const contourUvMapping = createDividerRunUvMapping(run);
            const contourTexture = dungeonTextures.divider.clone();
            contourTexture.wrapS = THREE.RepeatWrapping;
            contourTexture.needsUpdate = true;

            const contourGeometry = new THREE.PlaneGeometry(
                contourUvMapping.length,
                WALL_DIVIDER_DEPTH
            );
            contourGeometry.rotateX(-Math.PI / 2);
            const contourBaseMaterial = new THREE.MeshBasicMaterial({
                map: contourTexture,
                color: 0xffffff,
                polygonOffset: true,
                polygonOffsetFactor: -1,
                polygonOffsetUnits: -2
            });
            const contourMaterials = createDungeonReliefMaterialPair(
                contourBaseMaterial,
                dungeonTextures.dividerNormal,
                dungeonTextures.dividerRoughness,
                'horizontal',
                'floor',
                'divider',
                contourUvMapping
            );
            const contour = new THREE.Mesh(
                contourGeometry,
                floorNormalMappingEnabled ? contourMaterials.normalMapped : contourMaterials.legacy
            );
            contour.name = 'Top contour horizontal brick divider ' +
                run.startTile + '-' + run.endTile;
            contour.renderOrder = WALL_CONTOUR_RENDER_ORDER;
            contour.position.set(centerX, WALL_DIVIDER_LIFT, wallStartZ);
            contour.userData.wallRun = {
                side: 'top-contour',
                startTile: run.startTile,
                endTile: run.endTile,
                length: contourUvMapping.length
            };
            registerDungeonReliefMesh(contour, contourMaterials);
            scene.add(contour);

            // The Gothic face extends north of the original dungeon boundary.
            // Continue the same one-course perimeter up both sides so its outline
            // joins the existing room-side dividers and the outer corner caps.
            // Decorative meshes only: wall dimensions and collision stay untouched.
            const addGothicSideContour = (side, boundaryX) => {
                const sideContourUvMapping = createGothicSideContourUvMapping(
                    wallStartZ,
                    wallFaceEnd,
                    boundaryX
                );
                if (sideContourUvMapping.length <= 0) return;

                const sideContourTexture = dungeonTextures.divider.clone();
                sideContourTexture.wrapS = THREE.RepeatWrapping;
                sideContourTexture.needsUpdate = true;

                const sideContourGeometry = new THREE.PlaneGeometry(
                    sideContourUvMapping.length,
                    WALL_DIVIDER_DEPTH
                );
                sideContourGeometry.rotateX(-Math.PI / 2);
                sideContourGeometry.rotateY(Math.PI / 2);
                const sideContourBaseMaterial = new THREE.MeshBasicMaterial({
                    map: sideContourTexture,
                    color: 0xffffff,
                    polygonOffset: true,
                    polygonOffsetFactor: -1,
                    polygonOffsetUnits: -2
                });
                const sideContourMaterials = createDungeonReliefMaterialPair(
                    sideContourBaseMaterial,
                    dungeonTextures.dividerNormal,
                    dungeonTextures.dividerRoughness,
                    'vertical',
                    'floor',
                    'divider',
                    sideContourUvMapping
                );
                const sideContour = new THREE.Mesh(
                    sideContourGeometry,
                    floorNormalMappingEnabled
                        ? sideContourMaterials.normalMapped
                        : sideContourMaterials.legacy
                );
                sideContour.name = 'Gothic ' + side + ' one-course perimeter contour';
                sideContour.renderOrder = WALL_CONTOUR_RENDER_ORDER;
                sideContour.position.set(
                    boundaryX,
                    WALL_DIVIDER_LIFT,
                    wallStartZ + (wallFaceEnd - wallStartZ) / 2
                );
                sideContour.userData.wallRun = {
                    side: 'gothic-' + side + '-contour',
                    startTile: run.startTile,
                    endTile: run.endTile,
                    wallStart: wallStartZ,
                    wallFaceEnd
                };
                registerDungeonReliefMesh(sideContour, sideContourMaterials);
                scene.add(sideContour);
            };

            if (upperWallSegment?.style === 'gothic-arch') {
                addGothicSideContour('left', run.startTile * TILE_SIZE);
                addGothicSideContour('right', run.endTile * TILE_SIZE);
            }

            const addUpperWallEdgeRow = (side, bandStartZ, tileOffset = 0) => {
                const edgeUvMapping = createUpperWallEdgeUvMapping(
                    run, bandStartZ, tileOffset
                );
                const edgeTexture = dungeonTextures.wallEdge.clone();
                edgeTexture.wrapS = THREE.RepeatWrapping;
                edgeTexture.wrapT = THREE.ClampToEdgeWrapping;
                edgeTexture.needsUpdate = true;
                const edgeGeometry = createRaisedUpperWallEdgeGeometry(
                    edgeUvMapping.length
                );
                const edgeBaseMaterial = new THREE.MeshBasicMaterial({
                    map: edgeTexture,
                    color: 0xffffff,
                    side: THREE.DoubleSide,
                    // Joint-stone plinths are the foreground finish: they must
                    // cover the ends of wall columns instead of depth-testing
                    // behind their raised half-cylinder relief.
                    depthTest: false,
                    depthWrite: false,
                    polygonOffset: true,
                    polygonOffsetFactor: -1,
                    polygonOffsetUnits: -2
                });
                const edgeMaterials = createDungeonReliefMaterialPair(
                    edgeBaseMaterial,
                    dungeonTextures.wallEdgeNormal,
                    dungeonTextures.wallEdgeRoughness,
                    'horizontal',
                    'wall',
                    'divider',
                    edgeUvMapping
                );
                const edgeRow = new THREE.Mesh(
                    edgeGeometry,
                    edgeMaterials.normalMapped
                );
                edgeRow.name = 'Upper wall ' + side + ' joint stone row ' +
                    run.startTile + '-' + run.endTile;
                edgeRow.renderOrder = WALL_CONTOUR_RENDER_ORDER + 0.08;
                edgeRow.position.set(
                    centerX,
                    WALL_DIVIDER_LIFT,
                    bandStartZ + WALL_EDGE_BAND_WIDTH / 2
                );
                edgeRow.userData.upperWallPlinthRow = true;
                edgeRow.userData.wallRun = {
                    side: 'top-' + side + '-joint',
                    startTile: run.startTile,
                    endTile: run.endTile,
                    bandWidth: WALL_EDGE_BAND_WIDTH
                };
                registerDungeonReliefMesh(edgeRow, edgeMaterials);
                // registerDungeonReliefMesh installs the cloned normal-mapped
                // material, so enforce foreground depth state on that exact
                // active material after registration.
                edgeRow.material.depthTest = false;
                edgeRow.material.depthWrite = false;
                scene.add(edgeRow);
            };

            if (wallDepth >= WALL_EDGE_BAND_WIDTH * 2) {
                const contourSideBandStart =
                    wallStartZ + WALL_DIVIDER_DEPTH / 2;
                const floorSideBandStart =
                    wallFaceEnd - WALL_EDGE_BAND_WIDTH;
                addUpperWallEdgeRow('contour', contourSideBandStart);
                // Shift by one complete tile segment so the floor-side course
                // gets a different sequence while keeping every end joint whole.
                addUpperWallEdgeRow(
                    'floor',
                    floorSideBandStart,
                    run.length / Math.max(1, run.endTile - run.startTile)
                );
            }

            // The side dividers join the upper face at its visible top corners.
            registerCorner(run.startTile * TILE_SIZE, wallStartZ);
            registerCorner(run.endTile * TILE_SIZE, wallStartZ);
            await yieldAfterWallRun();
            continue;
        }
        const texture = dungeonTextures.divider.clone();
        texture.wrapS = THREE.RepeatWrapping;
        texture.needsUpdate = true;

        const dividerUvMapping = createDividerRunUvMapping(run);
        const geometry = new THREE.PlaneGeometry(
            dividerUvMapping.length,
            WALL_DIVIDER_DEPTH
        );
        geometry.rotateX(-Math.PI / 2);
        if (!horizontal) geometry.rotateY(Math.PI / 2);

        const dividerBaseMaterial = new THREE.MeshBasicMaterial({
            map: texture,
            color: 0xffffff,
            // Keep the contour deterministically in front of the upper face at joins.
            polygonOffset: true,
            polygonOffsetFactor: -1,
            polygonOffsetUnits: -2
        });
        const dividerMaterials = createDungeonReliefMaterialPair(
            dividerBaseMaterial,
            dungeonTextures.dividerNormal,
            dungeonTextures.dividerRoughness,
            horizontal ? 'horizontal' : 'vertical',
            'floor',
            'divider',
            dividerUvMapping
        );
        const wall = new THREE.Mesh(
            geometry,
            floorNormalMappingEnabled ? dividerMaterials.normalMapped : dividerMaterials.legacy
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
        registerDungeonReliefMesh(wall, dividerMaterials);
        scene.add(wall);
        await yieldAfterWallRun();
    }
    const cornerGeometry = new THREE.PlaneGeometry(
        WALL_DIVIDER_DEPTH,
        WALL_DIVIDER_DEPTH
    );
    cornerGeometry.rotateX(-Math.PI / 2);
    const cornerBaseMaterial = new THREE.MeshBasicMaterial({
        map: dungeonTextures.corner,
        color: 0xffffff,
        polygonOffset: true,
        polygonOffsetFactor: -1,
        polygonOffsetUnits: -2
    });
    const cornerMaterials = createDungeonReliefMaterialPair(
        cornerBaseMaterial,
        dungeonTextures.cornerNormal,
        dungeonTextures.cornerRoughness,
        'horizontal',
        'floor',
        'corner'
    );
    let processedCorners = 0;
    for (const point of cornerPoints.values()) {
        const corner = new THREE.Mesh(
            cornerGeometry,
            floorNormalMappingEnabled ? cornerMaterials.normalMapped : cornerMaterials.legacy
        );
        corner.name = 'Flat brick corner joint';
        corner.renderOrder = WALL_CONTOUR_RENDER_ORDER + 1;
        corner.position.set(point.x, WALL_CORNER_LIFT, point.z);
        corner.userData.wallCorner = true;
        registerDungeonReliefMesh(corner, cornerMaterials);
        scene.add(corner);
        processedCorners++;
        if (processedCorners % 64 === 0) {
            updateLoadingScreen(62, 'Завершаем геометрию подземелья');
            await yieldToLoadingScreen();
        }
    }
}
await buildDungeonScene();
const wallDartRuntime = dungeonHazards.createRuntime(
    THREE,
    scene,
    gameState.hazardPlan,
    {
        tileSize: TILE_SIZE,
        getTargetHitbox: target => combatSystem.getBodyHitbox(target),
        onEvent: event => {
            const gain = dungeonHazards.getWallDartAudibilityGain(
                event.trap,
                gameState.player,
                gameState.rooms,
                gameState.connections,
                TILE_SIZE
            );
            if (gain <= 0) return;
            gameSfx.play(
                event.type === 'warning' ? 'trapWarning' : 'dartLaunch',
                { gain }
            );
        }
    }
);
const fallingFloorRuntime = dungeonHazards.createPitRuntime(
    THREE,
    scene,
    gameState.pitPlan,
    {
        tileSize: TILE_SIZE,
        floorMaterial: floorMaterials.normalMapped,
        setFloorTileVisible: setPitFloorTileVisible,
        onEvent: event => {
            if (event.type === 'approach' || event.type === 'rattle' || event.type === 'warning') {
                gameSfx.play('pitWarning', { gain: 1.45 });
            } else if (event.type === 'collapse') {
                gameSfx.play('pitCollapse');
            }
        }
    }
);
updateLoadingScreen(66, 'Загружаем настоящие спрайты персонажей');

function configureSpriteTexture(texture) {
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.magFilter = THREE.NearestFilter;
    texture.minFilter = THREE.NearestFilter;
    texture.generateMipmaps = false;
    texture.wrapS = THREE.ClampToEdgeWrapping;
    texture.wrapT = THREE.ClampToEdgeWrapping;
    texture.needsUpdate = true;
}

// No temporary character art is loaded. The billboard stays hidden until the
// validated PixelLab atlas has been decoded and attached.
let playerTexture = null;

const playerMaterial = new THREE.MeshBasicMaterial({
    map: null,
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
playerSprite.visible = false;
playerSprite.userData.baseY = PLAYER_ARTWORK_SIZE * PIXEL_ART_SCALE / (2 * CAMERA_ZOOM);
playerSprite.userData.directionalAtlas = true;
// The camera looks down at the dungeon, so a world-upright plane would be
// vertically foreshortened. Keep the hero upright in screen space instead.
const spriteWorldUp = new THREE.Vector3(0, 1, 0);
const spriteScreenUp = new THREE.Vector3();
const spriteScreenRight = new THREE.Vector3(1, 0, 0);
const spriteFloorAnchor = new THREE.Vector3();
const spriteLocalNormal = new THREE.Vector3(0, 0, 1);
const attackSpriteRotationQuaternion = new THREE.Quaternion();
playerSprite.userData.shadowAnchor = spriteFloorAnchor;
// All billboards share screen-space foot sorting: the lower character draws last.
playerSprite.renderOrder = PLAYER_SPRITE_RENDER_ORDER;
scene.add(playerSprite);
registerCharacterDepthEntry(playerSprite, spriteFloorAnchor);
bloodReflectionSystem.registerObject(playerSprite, {
    mode: 'billboard',
    kind: 'character',
    anchor: spriteFloorAnchor
});
// Every character billboard can join the shared per-light silhouette shadow pass.
dungeonLighting.registerCharacter(playerSprite);

const skeletonSpawnPlan = gameState.monsterSpawnPlan;
// Each occupied room has a deterministic 20% chance to replace one skeleton
// with a ghost. Its own AI/stat profile never mutates the Ashen Warden preset.
const ghostReplacementSpawns = ghostAI.selectReplacementSpawns(
    skeletonSpawnPlan,
    (gameState.dungeonSeed ^ 0x47484f53) >>> 0
);
const ghostSpawnKeys = new Set(ghostReplacementSpawns.map(spawn =>
    spawn.roomId + ':' + spawn.tileX + ':' + spawn.tileY
));

for (const spawn of skeletonSpawnPlan) {
    const isGhost = ghostSpawnKeys.has(spawn.roomId + ':' + spawn.tileX + ':' + spawn.tileY);
    const ghostSeed = (
        gameState.dungeonSeed ^
        Math.imul((spawn.tileX + 1) >>> 0, 0x9e3779b1) ^
        Math.imul((spawn.tileY + 1) >>> 0, 0x85ebca6b)
    ) >>> 0;
    const monster = isGhost
        ? ghostAI.createGhost(spawn.x, spawn.y, {
            tileSize: TILE_SIZE,
            playerMoveSpeed: gameState.player.moveSpeed,
            seed: ghostSeed
        })
        : monsterAI.createMonster(
            'ashenWarden', spawn.x, spawn.y,
            { tileSize: TILE_SIZE, playerMoveSpeed: gameState.player.moveSpeed }
        );
    monster.spawnRoomId = spawn.roomId;
    monster.spawnTileX = spawn.tileX;
    monster.spawnTileY = spawn.tileY;

    const initialMonsterDx =
        gameState.player.x + gameState.player.width / 2 -
        (monster.x + monster.width / 2);
    const initialMonsterDy =
        gameState.player.y + gameState.player.height / 2 -
        (monster.y + monster.height / 2);
    monster.direction = Math.abs(initialMonsterDx) > Math.abs(initialMonsterDy)
        ? (initialMonsterDx >= 0 ? 'east' : 'west')
        : (initialMonsterDy >= 0 ? 'south' : 'north');
    if (isGhost) {
        const angle = Math.atan2(initialMonsterDy, initialMonsterDx);
        const idleDirectionsByAngle = [
            'east', 'south-east', 'south', 'south-west',
            'west', 'north-west', 'north', 'north-east'
        ];
        const idleIndex = (Math.round(angle / (Math.PI / 4)) + 8) % 8;
        monster.idleDirection = idleDirectionsByAngle[idleIndex];
        monster.aimAxis = Math.abs(initialMonsterDy) >= Math.abs(initialMonsterDx) * 0.72
            ? 'vertical' : 'horizontal';
        monster.aimSign = monster.aimAxis === 'vertical'
            ? (initialMonsterDy >= 0 ? 1 : -1)
            : (initialMonsterDx >= 0 ? 1 : -1);
    } else {
        monster.homeDirection = monster.direction;
        monster.idleScanIndex = ['south', 'west', 'north', 'east'].indexOf(monster.homeDirection);
    }
    gameState.monsters.push(monster);
}
const portalBoss = crystalPenitentAI.createBoss(gameState.portalBossSpawn.x, gameState.portalBossSpawn.y, {
    tileSize:TILE_SIZE,playerMoveSpeed:gameState.player.moveSpeed,room:gameState.portalRoom
});
portalBoss.spawnRoomId=gameState.portalBossSpawn.roomId;
portalBoss.spawnTileX=gameState.portalBossSpawn.tileX;
portalBoss.spawnTileY=gameState.portalBossSpawn.tileY;
const portalBossDx=gameState.player.x+gameState.player.width/2-(portalBoss.x+portalBoss.width/2);
const portalBossDy=gameState.player.y+gameState.player.height/2-(portalBoss.y+portalBoss.height/2);
portalBoss.direction=Math.abs(portalBossDx)>Math.abs(portalBossDy)
 ? (portalBossDx>=0?'east':'west') : (portalBossDy>=0?'south':'north');
gameState.portalBoss=portalBoss;
gameState.portalSealed=true;
gameState.monsters.push(portalBoss);
console.info('[Black Knight] Portal-room boss spawn:',{
 roomId:portalBoss.spawnRoomId,tile:[portalBoss.spawnTileX,portalBoss.spawnTileY],
 footprint:[portalBoss.width,portalBoss.height],hp:portalBoss.maxHp
});
console.info('[Black Knight] Flying ghost replacements:', {
    rooms: ghostReplacementSpawns.length,
    chancePerRoom: 0.2
});

// The debug panel continues to represent the skeleton, even if a ghost occupies
// the first spawn slot in a particular dungeon seed.
const ashenWarden = gameState.monsters.find(monster =>
    monster.presetId === 'ashenWarden'
) || null;

let ashenWardenAnimationSet = null;
let monsterAtlasTexture = null;
let ghostAnimationSet = null;
let ghostAtlasTexture = null;
let crystalPenitentAnimationSet = null;
let crystalPenitentAtlasTexture = null;
let ghostArrowTexture = null;
let ghostBoltGeometry = null;
let ghostBoltMaterial = null;
let ghostParticleGeometry = null;
const ghostBolts = [];
const ghostDissolveParticles = [];

function createMonsterVisual(monster) {
    // Materials are independent for hit flashes; the atlas texture is shared.
    // Each geometry owns UVs, so skeletons never overwrite one another's frame.
    const material = new THREE.MeshBasicMaterial({
        map: null,
        transparent: true,
        alphaTest: 0.04,
        depthWrite: false,
        depthTest: false,
        side: THREE.DoubleSide
    });
    const sprite = new THREE.Mesh(
        new THREE.PlaneGeometry(TILE_SIZE, TILE_SIZE),
        material
    );
    sprite.name = (monster.presetId === ghostAI.PRESET.id
        ? 'Floating Ghost Crossbow PixelLab billboard '
        : (monster.presetId === crystalPenitentAI.PRESET.id
            ? 'Crystal Penitent PixelLab boss billboard '
            : 'Ashen Warden PixelLab billboard ')) + monster.id;
    sprite.visible = false;
    sprite.renderOrder = PLAYER_SPRITE_RENDER_ORDER;
    sprite.userData.baseY = TILE_SIZE / 2;
    const floorAnchor = new THREE.Vector3();
    sprite.userData.shadowAnchor = floorAnchor;

    const visual = {
        sprite,
        material,
        floorAnchor,
        baseUvs: Float32Array.from(sprite.geometry.getAttribute('uv').array),
        uvFrameKey: ''
    };
    monster.visual = visual;

    scene.add(sprite);
    registerCharacterDepthEntry(sprite, floorAnchor);
    bloodReflectionSystem.registerObject(sprite, {
        mode: 'billboard',
        kind: 'character',
        anchor: floorAnchor
    });
    dungeonLighting.registerCharacter(sprite);
    return visual;
}

for (const monster of gameState.monsters) createMonsterVisual(monster);

function updateMonsterSpriteFrameUV(visual, frame, image) {
    const uv = visual.sprite.geometry.getAttribute('uv');
    const baseUvs = visual.baseUvs;
    if (!uv || !baseUvs || baseUvs.length !== uv.array.length) return;

    const minU = frame.x / image.width;
    const maxU = (frame.x + frame.w) / image.width;
    const minV = 1 - (frame.y + frame.h) / image.height;
    const maxV = 1 - frame.y / image.height;
    for (let index = 0; index < uv.count; index++) {
        const baseU = baseUvs[index * 2];
        const baseV = baseUvs[index * 2 + 1];
        uv.setXY(index,
            minU + baseU * (maxU - minU),
            minV + baseV * (maxV - minV));
    }
    uv.needsUpdate = true;
}

function updateMonsterSprite(monster, dt = 0) {
    const visual = monster.visual;
    if (!visual) return;
    const { sprite, material, floorAnchor } = visual;
    const isGhost = monster.presetId === ghostAI.PRESET.id;
    const isBoss = monster.presetId === crystalPenitentAI.PRESET.id;
    const activeAtlas = isGhost ? ghostAtlasTexture : (isBoss ? crystalPenitentAtlasTexture : monsterAtlasTexture);
    const activeAnimationSet = isGhost ? ghostAnimationSet : (isBoss ? crystalPenitentAnimationSet : ashenWardenAnimationSet);
    if (!activeAtlas || !activeAnimationSet || monster.dissolved) {
        sprite.visible = false;
        return;
    }
    sprite.quaternion.copy(camera.quaternion);
    floorAnchor.set(
        monster.x + monster.width / 2,
        0,
        monster.y + monster.height
    );
    const hoverOffset = isGhost ? ghostAI.getHoverOffset(monster) : 0;
    sprite.position.copy(floorAnchor)
        .addScaledVector(spriteScreenUp, sprite.userData.baseY + hoverOffset);

    const frame = isGhost
        ? ghostAI.getFrame(monster, activeAnimationSet)
        : (isBoss ? crystalPenitentAnimation.advance(monster, crystalPenitentAnimationSet, dt)
            : monsterAnimation.advance(monster, ashenWardenAnimationSet, dt));
    const image = material.map?.image;
    if (frame && image?.width && image?.height) {
        const frameKey = [frame.x, frame.y, frame.w, frame.h].join(':');
        if (visual.uvFrameKey !== frameKey) {
            updateMonsterSpriteFrameUV(visual, frame, image);
            visual.uvFrameKey = frameKey;
        }
        sprite.userData.shadowFrame = frame;
        sprite.scale.x = 1;
    } else {
        sprite.userData.shadowFrame = null;
        sprite.scale.x = monster.direction === 'west' ? -1 : 1;
    }

    if (isGhost) {
        const opacity = ghostAI.getVisualOpacity(monster);
        material.opacity = opacity;
        material.color.setHex(monster.hitFlashMs > 0 ? 0xd9fbff : 0xffffff);
        sprite.visible = opacity > 0.01;
    } else if (isBoss) {
        material.opacity = 1;
        material.color.setHex(monster.hitFlashMs > 0 ? 0xb9f8ff : 0xffffff);
        sprite.visible = true;
    } else {
        material.opacity = 1;
        material.color.setHex(monster.hitFlashMs > 0 ? 0xffedb5 : 0xffffff);
        sprite.visible = true;
    }
}


function applyLoadedMonsterAtlas(monster) {
    const visual = monster?.visual;
    if (!visual) return false;
    const isGhost = monster.presetId === ghostAI.PRESET.id;
    const atlas = isGhost ? ghostAtlasTexture : monsterAtlasTexture;
    const animationSet = isGhost ? ghostAnimationSet : ashenWardenAnimationSet;
    if (!atlas || !animationSet) return false;

    const width = animationSet.cellWidth * PIXEL_ART_SCALE / CAMERA_ZOOM;
    const height = animationSet.cellHeight * PIXEL_ART_SCALE / CAMERA_ZOOM;
    const previousGeometry = visual.sprite.geometry;
    visual.sprite.geometry = new THREE.PlaneGeometry(width, height);
    visual.baseUvs = Float32Array.from(visual.sprite.geometry.getAttribute('uv').array);
    visual.sprite.userData.baseY =
        animationSet.artworkHeight * PIXEL_ART_SCALE / (2 * CAMERA_ZOOM);
    visual.material.map = atlas;
    visual.material.needsUpdate = true;
    visual.uvFrameKey = '';
    monster.visualAnimationKey = '';
    monster.currentFrame = 0;
    monster.animTime = 0;
    updateMonsterSprite(monster, 0);
    previousGeometry.dispose();
    return true;
}

function spawnBossReinforcements(boss, player) {
    if (!boss || boss.reinforcementsSpawned || boss.isDead) return [];
    boss.reinforcementsSpawned = true;
    const plan = monsterSpawning.createBossReinforcementSpawns({
        grid: gameState.monsterGrid,
        room: gameState.portalRoom,
        player,
        boss,
        tileSize: TILE_SIZE,
        seed: (gameState.dungeonSeed ^ 0x5245494e) >>> 0
    });
    if (plan.length !== 3) {
        console.warn('[Black Knight] Portal boss reinforcement plan could not fit all three enemies:', {
            roomId: gameState.portalRoom?.id,
            planned: plan.length
        });
        return [];
    }

    const target = {
        x: player.x + player.width / 2,
        y: player.y + player.height / 2
    };
    const spawned = [];
    for (const spawn of plan) {
        const isGhost = spawn.monsterType === ghostAI.PRESET.id;
        const spawnSeed = (
            gameState.dungeonSeed ^
            Math.imul((spawn.tileX + 1) >>> 0, 0x9e3779b1) ^
            Math.imul((spawn.tileY + 1) >>> 0, 0x85ebca6b) ^
            0x42535352
        ) >>> 0;
        const monster = isGhost
            ? ghostAI.createGhost(spawn.x, spawn.y, {
                tileSize: TILE_SIZE,
                playerMoveSpeed: player.moveSpeed,
                seed: spawnSeed
            })
            : monsterAI.createMonster('ashenWarden', spawn.x, spawn.y, {
                tileSize: TILE_SIZE,
                playerMoveSpeed: player.moveSpeed
            });

        monster.spawnRoomId = spawn.roomId;
        monster.spawnTileX = spawn.tileX;
        monster.spawnTileY = spawn.tileY;
        monster.bossReinforcement = true;
        monster.lastKnownTarget = { ...target };
        monster.targetMemoryRemainingMs = Math.max(
            Number(monster.targetMemoryMs) || 0,
            crystalPenitentAI.PRESET.targetMemoryMs
        );
        monster.provoked = true;
        const dx = target.x - (monster.x + monster.width / 2);
        const dy = target.y - (monster.y + monster.height / 2);
        monster.direction = Math.abs(dx) > Math.abs(dy)
            ? (dx >= 0 ? 'east' : 'west')
            : (dy >= 0 ? 'south' : 'north');

        if (isGhost) {
            const angle = Math.atan2(dy, dx);
            const idleDirections = [
                'east', 'south-east', 'south', 'south-west',
                'west', 'north-west', 'north', 'north-east'
            ];
            monster.idleDirection = idleDirections[
                (Math.round(angle / (Math.PI / 4)) + 8) % 8
            ];
            monster.aimAxis = Math.abs(dy) >= Math.abs(dx) * 0.72
                ? 'vertical' : 'horizontal';
            monster.aimSign = monster.aimAxis === 'vertical'
                ? (dy >= 0 ? 1 : -1)
                : (dx >= 0 ? 1 : -1);
            monster.attackCooldownRemainingMs = 0;
            monster.state = 'hover';
        } else {
            monsterAI.provoke(monster, player);
            // Bypass the normal idle-alert pause: the ambush attacks on spawn.
            monster.state = 'chase';
            monster.targetMemoryRemainingMs = crystalPenitentAI.PRESET.targetMemoryMs;
        }

        gameState.monsters.push(monster);
        createMonsterVisual(monster);
        applyLoadedMonsterAtlas(monster);
        spawned.push(monster);
    }

    console.info('[Black Knight] Crystal Penitent summoned its portal-room reinforcements:', {
        ghost: spawned.filter(monster => monster.presetId === ghostAI.PRESET.id).length,
        skeletons: spawned.filter(monster => monster.presetId === 'ashenWarden').length,
        roomId: gameState.portalRoom?.id
    });
    return spawned;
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
        monsterAtlasTexture = atlasTexture;
        ashenWardenAnimationSet = animationSet;
        const spriteWidth = animationSet.cellWidth * PIXEL_ART_SCALE / CAMERA_ZOOM;
        const spriteHeight = animationSet.cellHeight * PIXEL_ART_SCALE / CAMERA_ZOOM;

        for (const monster of gameState.monsters) {
            if (monster.presetId !== 'ashenWarden') continue;
            const visual = monster.visual;
            if (!visual) continue;
            const previousGeometry = visual.sprite.geometry;
            visual.sprite.geometry = new THREE.PlaneGeometry(spriteWidth, spriteHeight);
            visual.baseUvs = Float32Array.from(visual.sprite.geometry.getAttribute('uv').array);
            visual.sprite.userData.baseY =
                animationSet.artworkHeight * PIXEL_ART_SCALE / (2 * CAMERA_ZOOM);
            visual.material.map = monsterAtlasTexture;
            visual.material.needsUpdate = true;
            visual.uvFrameKey = '';
            monster.visualAnimationKey = '';
            monster.currentFrame = 0;
            monster.animTime = 0;
            updateMonsterSprite(monster, 0);
            previousGeometry.dispose();
        }

        console.info('Loaded Ashen Warden PixelLab atlas:', {
            monsters: gameState.monsters.filter(monster => monster.presetId === 'ashenWarden').length,
            idleRotations: 4,
            runFrames: animationSet.animations.run.length,
            attackFrames: animationSet.animations.attack.length,
            deathFrames: animationSet.animations.death.length,
            cellWidth: animationSet.cellWidth,
            cellHeight: animationSet.cellHeight
        });
    } catch (error) {
        console.error('Could not load required Ashen Warden PixelLab atlas.', error);
        throw error;
    }
}

const ashenWardenAtlasLoad = loadAshenWardenAtlas();
for (const monster of gameState.monsters) updateMonsterSprite(monster, 0);

async function loadFloatingGhostAtlas() {
    try {
        const manifestUrl = new URL(
            './assets/monsters/floating-ghost-grim-reap-Idle.json?v=ghost-ranged-ai-01',
            window.location.href
        );
        const response = await fetch(manifestUrl.href);
        if (!response.ok) {
            throw new Error('Floating Ghost atlas manifest request failed: ' + response.status);
        }
        const manifest = await response.json();
        if (!manifest.projectile?.path) {
            throw new Error('Floating Ghost manifest has no extracted projectile sprite.');
        }
        const animationSet = ghostAI.createAnimationSet(manifest);
        const sheet = manifest.spritesheet;
        const atlasUrl = new URL(sheet.path, manifestUrl);
        atlasUrl.searchParams.set('v', 'ghost-ranged-ai-01');
        const projectileUrl = new URL(manifest.projectile.path, manifestUrl);
        projectileUrl.searchParams.set('v', 'ghost-bolt-01');
        const loadTexture = url => new Promise((resolve, reject) => {
            new THREE.TextureLoader().load(url.href, resolve, undefined, reject);
        });
        const [atlasTexture, arrowTexture] = await Promise.all([
            loadTexture(atlasUrl),
            loadTexture(projectileUrl)
        ]);
        if (atlasTexture.image.width !== sheet.sheet_size.width ||
            atlasTexture.image.height !== sheet.sheet_size.height) {
            atlasTexture.dispose();
            arrowTexture.dispose();
            throw new Error('Floating Ghost atlas dimensions do not match its manifest.');
        }
        if (arrowTexture.image.width !== manifest.projectile.cell_size.width ||
            arrowTexture.image.height !== manifest.projectile.cell_size.height) {
            atlasTexture.dispose();
            arrowTexture.dispose();
            throw new Error('Floating Ghost bolt dimensions do not match its manifest.');
        }

        configureSpriteTexture(atlasTexture);
        configureSpriteTexture(arrowTexture);
        ghostAtlasTexture = atlasTexture;
        ghostArrowTexture = arrowTexture;
        ghostAnimationSet = animationSet;
        const spriteWidth = animationSet.cellWidth * PIXEL_ART_SCALE / CAMERA_ZOOM;
        const spriteHeight = animationSet.cellHeight * PIXEL_ART_SCALE / CAMERA_ZOOM;
        for (const monster of gameState.monsters) {
            if (monster.presetId !== ghostAI.PRESET.id) continue;
            const visual = monster.visual;
            if (!visual) continue;
            const previousGeometry = visual.sprite.geometry;
            visual.sprite.geometry = new THREE.PlaneGeometry(spriteWidth, spriteHeight);
            visual.baseUvs = Float32Array.from(visual.sprite.geometry.getAttribute('uv').array);
            visual.sprite.userData.baseY =
                animationSet.artworkHeight * PIXEL_ART_SCALE / (2 * CAMERA_ZOOM);
            visual.material.map = ghostAtlasTexture;
            visual.material.needsUpdate = true;
            visual.uvFrameKey = '';
            monster.currentFrame = 0;
            monster.animTime = 0;
            updateMonsterSprite(monster, 0);
            previousGeometry.dispose();
        }

        const boltWidth = TILE_SIZE * 0.36;
        const boltHeight = boltWidth * manifest.projectile.cell_size.height /
            manifest.projectile.cell_size.width;
        ghostBoltGeometry = new THREE.PlaneGeometry(boltWidth, boltHeight);
        ghostBoltMaterial = new THREE.MeshBasicMaterial({
            map: ghostArrowTexture,
            transparent: true,
            alphaTest: 0.04,
            depthWrite: false,
            depthTest: false,
            side: THREE.DoubleSide,
            toneMapped: false
        });
        ghostParticleGeometry = new THREE.PlaneGeometry(4.8, 4.8);
        console.info('Loaded Floating Ghost Crossbow atlas:', {
            ghosts: gameState.monsters.filter(monster => monster.presetId === ghostAI.PRESET.id).length,
            idleRotations: 8,
            shootingDirections: 4,
            shootingFrames: animationSet.shoot.length,
            boltSize: [manifest.projectile.cell_size.width, manifest.projectile.cell_size.height]
        });
    } catch (error) {
        console.error('Could not load required Floating Ghost atlas and bolt sprite.', error);
        throw error;
    }
}

const floatingGhostAtlasLoad = loadFloatingGhostAtlas();

async function loadCrystalPenitentAtlas() {
    try {
        const manifestUrl = new URL('./assets/gaunt_dark_fantasy_penit-Idle.json?v=crystal-penitent-atlas-01',window.location.href);
        const response = await fetch(manifestUrl.href);
        if(!response.ok)throw new Error('Crystal Penitent atlas manifest request failed: '+response.status);
        const manifest=await response.json();
        const animationSet=crystalPenitentAnimation.createAnimationSet(manifest);
        const sheet=manifest.spritesheet,imageUrl=new URL(sheet.path,manifestUrl);
        imageUrl.searchParams.set('v','crystal-penitent-atlas-01');
        const atlasTexture=await new Promise((resolve,reject)=>new THREE.TextureLoader().load(imageUrl.href,resolve,undefined,reject));
        if(atlasTexture.image.width!==sheet.sheet_size.width||atlasTexture.image.height!==sheet.sheet_size.height){
            atlasTexture.dispose();throw new Error('Crystal Penitent PNG dimensions do not match its manifest.');
        }
        configureSpriteTexture(atlasTexture);
        crystalPenitentAtlasTexture=atlasTexture;crystalPenitentAnimationSet=animationSet;
        const extractedShardCount=portalBossEffects.setAtlasTexture(atlasTexture);
        if(extractedShardCount===0)console.warn('[Black Knight] Crystal Penitent atlas contained no extractable cyan shard fragments.');
        for(const monster of gameState.monsters){
            if(monster.presetId!==crystalPenitentAI.PRESET.id)continue;
            const visual=monster.visual;if(!visual)continue;
            const scale=Number(monster.visualScale)||2;
            const spriteWidth=animationSet.cellWidth*PIXEL_ART_SCALE/CAMERA_ZOOM*scale;
            const spriteHeight=animationSet.cellHeight*PIXEL_ART_SCALE/CAMERA_ZOOM*scale;
            const previousGeometry=visual.sprite.geometry;
            visual.sprite.geometry=new THREE.PlaneGeometry(spriteWidth,spriteHeight);
            visual.baseUvs=Float32Array.from(visual.sprite.geometry.getAttribute('uv').array);
            visual.sprite.userData.baseY=animationSet.artworkHeight*PIXEL_ART_SCALE/(2*CAMERA_ZOOM)*scale;
            visual.material.map=crystalPenitentAtlasTexture;visual.material.needsUpdate=true;
            visual.uvFrameKey='';monster.visualAnimationKey='';monster.currentFrame=0;monster.animTime=0;
            updateMonsterSprite(monster,0);previousGeometry.dispose();
        }
        console.info('Loaded Crystal Penitent PixelLab boss atlas:',{
            bosses:gameState.monsters.filter(m=>m.presetId===crystalPenitentAI.PRESET.id).length,
            idleRotations:Object.keys(animationSet.animations.idle.byDirection).length,
            walkFrames:animationSet.animations.walk.length,comboFrames:animationSet.animations.combo.length,
            slamFrames:animationSet.animations.slam.length,deathFrames:animationSet.animations.death.length,
            cellWidth:animationSet.cellWidth,cellHeight:animationSet.cellHeight,visibleArtworkWorldSize:[128,128]
        });
    }catch(error){console.error('Could not load required Crystal Penitent PixelLab boss atlas.',error);throw error;}
}
const crystalPenitentAtlasLoad=loadCrystalPenitentAtlas();

function spawnGhostBolt(ghost) {
    if (!ghostBoltGeometry || !ghostBoltMaterial || !ghostArrowTexture) return false;
    const direction = {
        north: { x: 0, y: -1, angle: Math.PI / 2 },
        south: { x: 0, y: 1, angle: -Math.PI / 2 },
        east: { x: 1, y: 0, angle: 0 },
        west: { x: -1, y: 0, angle: Math.PI }
    }[ghost.direction] || { x: 0, y: 1, angle: -Math.PI / 2 };
    const centerX = ghost.x + ghost.width / 2;
    const centerY = ghost.y + ghost.height / 2;
    const offset = ghost.width * 0.48;
    const x = centerX + direction.x * offset;
    const y = centerY + direction.y * offset;
    const floorAnchor = new THREE.Vector3(x, 0, y);
    const sprite = new THREE.Mesh(ghostBoltGeometry, ghostBoltMaterial);
    sprite.name = 'Floating Ghost fired crossbow bolt';
    sprite.quaternion.copy(camera.quaternion);
    sprite.rotateZ(direction.angle);
    sprite.position.copy(floorAnchor)
        .addScaledVector(spriteScreenUp, ghostAI.getHoverOffset(ghost) + TILE_SIZE * 0.20);
    sprite.renderOrder = PLAYER_SPRITE_RENDER_ORDER;
    scene.add(sprite);
    registerCharacterDepthEntry(sprite, floorAnchor);
    ghostBolts.push({
        sprite,
        floorAnchor,
        owner: ghost,
        x,
        y,
        previousX: x,
        previousY: y,
        dx: direction.x,
        dy: direction.y,
        angle: direction.angle,
        height: ghostAI.getHoverOffset(ghost) + TILE_SIZE * 0.20,
        distance: 0,
        radius: TILE_SIZE * 0.055,
        alive: true
    });
    gameSfx.play('ghostCrossbow');
    return true;
}

function ghostBoltCrossesWall(bolt, nextX, nextY) {
    const travel = Math.hypot(nextX - bolt.x, nextY - bolt.y);
    const samples = Math.max(1, Math.ceil(travel / (TILE_SIZE * 0.12)));
    for (let sample = 1; sample <= samples; sample++) {
        const amount = sample / samples;
        const x = bolt.x + (nextX - bolt.x) * amount;
        const y = bolt.y + (nextY - bolt.y) * amount;
        const tileX = Math.floor(x / TILE_SIZE);
        const tileY = Math.floor(y / TILE_SIZE);
        if (gameState.monsterGrid[tileY]?.[tileX] !== 1) return true;
    }
    return false;
}

function segmentIntersectsAabb(startX, startY, endX, endY, bounds, padding = 0) {
    const minX = bounds.x - padding;
    const maxX = bounds.x + bounds.width + padding;
    const minY = bounds.y - padding;
    const maxY = bounds.y + bounds.height + padding;
    const dx = endX - startX;
    const dy = endY - startY;
    let tMin = 0;
    let tMax = 1;
    const clip = (origin, delta, minimum, maximum) => {
        if (Math.abs(delta) < 0.000001) return origin >= minimum && origin <= maximum;
        let first = (minimum - origin) / delta;
        let last = (maximum - origin) / delta;
        if (first > last) [first, last] = [last, first];
        tMin = Math.max(tMin, first);
        tMax = Math.min(tMax, last);
        return tMin <= tMax;
    };
    return clip(startX, dx, minX, maxX) && clip(startY, dy, minY, maxY);
}

function removeGhostBolt(index) {
    const bolt = ghostBolts[index];
    if (!bolt) return;
    scene.remove(bolt.sprite);
    unregisterCharacterDepthEntry(bolt.sprite);
    ghostBolts.splice(index, 1);
}

function updateGhostBolts(dt, timestamp) {
    const p = gameState.player;
    for (let index = ghostBolts.length - 1; index >= 0; index--) {
        const bolt = ghostBolts[index];
        const step = ghostAI.PRESET.projectileSpeed * dt / 1000;
        const nextX = bolt.x + bolt.dx * step;
        const nextY = bolt.y + bolt.dy * step;
        const hitbox = combatSystem.getBodyHitbox(p);
        const hitPlayer = !p.isDead && segmentIntersectsAabb(
            bolt.x, bolt.y, nextX, nextY, hitbox, bolt.radius
        );
        const hitWall = ghostBoltCrossesWall(bolt, nextX, nextY);

        if (hitPlayer && !hitWall) {
            const damage = combatSystem.applyDamage(p, ghostAI.PRESET.projectileDamage);
            if (damage.applied) {
                knightAudio.play(damage.killed ? 'playerDeath' : 'playerDamage');
                if (!damage.killed) gameSfx.play('playerHurt');
                else beginPlayerDeathSequence(timestamp);
                spawnBloodBurst(p, bolt.owner);
                gameSfx.play('ghostHit');
            }
            removeGhostBolt(index);
            continue;
        }
        if (hitWall || bolt.distance + step >= ghostAI.PRESET.projectileRangeTiles * TILE_SIZE) {
            removeGhostBolt(index);
            continue;
        }

        bolt.previousX = bolt.x;
        bolt.previousY = bolt.y;
        bolt.x = nextX;
        bolt.y = nextY;
        bolt.distance += step;
        bolt.floorAnchor.set(bolt.x, 0, bolt.y);
        bolt.sprite.quaternion.copy(camera.quaternion);
        bolt.sprite.rotateZ(bolt.angle);
        bolt.sprite.position.copy(bolt.floorAnchor)
            .addScaledVector(spriteScreenUp, bolt.height);
    }
}

function spawnGhostDissolveParticles(ghost) {
    if (!ghostParticleGeometry) return;
    const palette = [0x9af5ff, 0x54c7ed, 0xd5fbff, 0x78b8e8, 0x357fb6];
    const centerX = ghost.x + ghost.width / 2;
    const centerY = ghost.y + ghost.height / 2;
    const baseHeight = ghostAI.getHoverOffset(ghost) + TILE_SIZE * 0.14;
    for (let index = 0; index < 16; index++) {
        const material = new THREE.MeshBasicMaterial({
            color: palette[index % palette.length],
            transparent: true,
            opacity: 0.96,
            depthWrite: false,
            depthTest: false,
            toneMapped: false
        });
        const sprite = new THREE.Mesh(ghostParticleGeometry, material);
        sprite.name = 'Floating Ghost dissolve wisp';
        sprite.quaternion.copy(camera.quaternion);
        const x = centerX + (Math.random() - 0.5) * ghost.width * 0.65;
        const y = centerY + (Math.random() - 0.5) * ghost.height * 0.65;
        const floorAnchor = new THREE.Vector3(x, 0, y);
        const baseScale = 0.65 + Math.random() * 0.75;
        sprite.scale.setScalar(baseScale);
        sprite.position.set(x, baseHeight, y);
        sprite.renderOrder = PLAYER_SPRITE_RENDER_ORDER;
        scene.add(sprite);
        registerCharacterDepthEntry(sprite, floorAnchor);
        ghostDissolveParticles.push({
            sprite,
            material,
            floorAnchor,
            x,
            y,
            height: baseHeight,
            vx: (Math.random() - 0.5) * 54,
            vy: 18 + Math.random() * 34,
            vz: (Math.random() - 0.5) * 54,
            ageMs: 0,
            durationMs: 560 + Math.random() * 300,
            baseScale
        });
    }
}

function updateGhostDissolveParticles(dt) {
    for (let index = ghostDissolveParticles.length - 1; index >= 0; index--) {
        const particle = ghostDissolveParticles[index];
        particle.ageMs += dt;
        const progress = Math.min(1, particle.ageMs / particle.durationMs);
        if (progress >= 1) {
            scene.remove(particle.sprite);
            unregisterCharacterDepthEntry(particle.sprite);
            particle.material.dispose();
            ghostDissolveParticles.splice(index, 1);
            continue;
        }
        const seconds = dt / 1000;
        particle.x += particle.vx * seconds;
        particle.y += particle.vz * seconds;
        particle.height += particle.vy * seconds;
        particle.vx *= Math.exp(-seconds * 1.25);
        particle.vz *= Math.exp(-seconds * 1.25);
        particle.vy *= Math.exp(-seconds * 1.4);
        particle.floorAnchor.set(particle.x, 0, particle.y);
        particle.sprite.quaternion.copy(camera.quaternion);
        particle.sprite.rotateZ(progress * 1.4);
        particle.sprite.position.set(particle.x, particle.height, particle.y);
        particle.material.opacity = Math.pow(1 - progress, 1.35);
        particle.sprite.scale.setScalar(particle.baseScale * (0.72 + progress * 0.6));
    }
}

const BLOOD_DROP_RENDER_ORDER = PLAYER_SPRITE_RENDER_ORDER + 1.25;
// Ground blood stains stay behind every character, regardless of screen depth.
// Keep blood after the base illumination mask, but behind torch sprites and characters.
const BLOOD_PUDDLE_RENDER_ORDER = WALL_CONTOUR_RENDER_ORDER + 1.2;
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
const pendingBloodBlobs = [];
let bloodBlobFlushRemainingMs = 0;

const BLOOD_PERF_ENABLED =
    new URLSearchParams(window.location.search).get('bloodPerf') === '1' ||
    new URLSearchParams(window.location.search).get('perf') === '1';
const BLOOD_NO_REFLECTION_ENABLED =
    BLOOD_PERF_ENABLED && new URLSearchParams(window.location.search).get('bloodNoReflection') === '1';
let bloodDropsVisible = true;
let bloodStainsVisible = true;
const BLOOD_TEST_ENABLED =
    BLOOD_PERF_ENABLED && new URLSearchParams(window.location.search).get('bloodTest') === '1';
const BOSS_TEST_ENABLED = new URLSearchParams(window.location.search).get('bossTest') === '1';
const BLOOD_TEST_SKIP_RENDER = BLOOD_TEST_ENABLED &&
    new URLSearchParams(window.location.search).get('bloodTestRender') !== '1';
let bloodTestSession = null;
let bloodMergePerfPending = null;
let bloodDeathPerfPending = [];
let bloodPerfCurrentFrameTimestamp = 0;
let bloodPerfPreviousFrameTimestamp = 0;
let bloodPerfCurrentFrameIntervalMs = 0;
let bloodPerfLastFrameUpdateCpuMs = 0;
let bloodPerfLastFrameLightingCpuMs = 0;
let bloodPerfLastFrameBloodEffectsCpuMs = 0;
const bloodPerfFrameIntervals = [];
let bloodPerfLastSummaryAt = 0;
let bloodPerfLastFrameBloodEffectsBreakdown = null;
let bloodPerfLastFrameReflectionCpuMs = 0;
let bloodPerfLastFrameRenderCpuMs = 0;
let bloodPerfLastFrameRenderGpuMs = null;
let bloodPerfLastFrameRenderGpuAgeFrames = null;
let bloodPerfLastLongFrameLogAt = -Infinity;

// Measure asynchronous GPU execution time for the main scene render. CPU time
// around renderer.render() alone does not include queued GPU work.
const bloodGpuTimer = (() => {
    if (!BLOOD_PERF_ENABLED) return null;
    const gl = renderer.getContext();
    const extension = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    if (!extension || typeof gl.createQuery !== 'function') {
        console.info('[BloodPerf] GPU timer', { supported: false });
        return Object.freeze({
            supported: false,
            begin: () => null,
            end: () => {},
            poll: () => null,
            pendingCount: () => 0
        });
    }

    const pending = [];
    let activeQuery = null;
    let latest = null;
    console.info('[BloodPerf] GPU timer', { supported: true });

    function begin() {
        if (activeQuery || pending.length >= 8) return null;
        const query = gl.createQuery();
        if (!query) return null;
        try {
            gl.beginQuery(extension.TIME_ELAPSED_EXT, query);
            activeQuery = query;
            return query;
        } catch (error) {
            gl.deleteQuery(query);
            return null;
        }
    }

    function end(query) {
        if (!query || activeQuery !== query) return;
        try {
            gl.endQuery(extension.TIME_ELAPSED_EXT);
            pending.push(query);
        } catch (error) {
            gl.deleteQuery(query);
        } finally {
            activeQuery = null;
        }
    }

    function poll() {
        if (latest) latest.ageFrames++;
        while (pending.length) {
            const query = pending[0];
            let available = false;
            try {
                available = gl.getQueryParameter(query, gl.QUERY_RESULT_AVAILABLE);
            } catch (error) {
                pending.shift();
                gl.deleteQuery(query);
                continue;
            }
            if (!available) break;
            pending.shift();
            try {
                const disjoint = gl.getParameter(extension.GPU_DISJOINT_EXT);
                if (!disjoint) {
                    const nanoseconds = gl.getQueryParameter(query, gl.QUERY_RESULT);
                    if (Number.isFinite(nanoseconds) && nanoseconds >= 0) {
                        latest = { gpuMs: nanoseconds / 1e6, ageFrames: 0 };
                    }
                }
            } finally {
                gl.deleteQuery(query);
            }
        }
        if (!latest) return null;
        return { ...latest };
    }

    return Object.freeze({
        supported: true,
        begin,
        end,
        poll,
        pendingCount: () => pending.length
    });
})();
const MAX_BLOOD_DROPS = 56;
const MAX_BLOOD_STAINS = 2048;
const BLOOD_STAIN_LIFETIME_MS = 90000;
const BLOOD_DEATH_STAIN_LIFETIME_MS = 135000;

function removeBloodDropAt(index) {
    const [entry] = bloodDrops.splice(index, 1);
    if (entry) scene.remove(entry.group);
}


const BLOOD_PUDDLE_CIRCLE_SEGMENTS = 24;
const BLOOD_PUDDLE_VERTICES_PER_CIRCLE = BLOOD_PUDDLE_CIRCLE_SEGMENTS + 1;
const BLOOD_PUDDLE_INDICES_PER_CIRCLE = BLOOD_PUDDLE_CIRCLE_SEGMENTS * 3;
const BLOOD_PUDDLE_HEIGHT = 0.172;
// Wall stains sit just above the raised upper-wall joint stones so the trim
// cannot depth-occlude the blood painted onto the wall face.
const BLOOD_WALL_STAIN_HEIGHT =
    WALL_DIVIDER_LIFT + UPPER_WALL_EDGE_CROWN_HEIGHT + 0.06;

const bloodPuddlePositions = new Float32Array(
    MAX_BLOOD_STAINS * BLOOD_PUDDLE_VERTICES_PER_CIRCLE * 3
);
const bloodPuddleUvs = new Float32Array(
    MAX_BLOOD_STAINS * BLOOD_PUDDLE_VERTICES_PER_CIRCLE * 2
);
const bloodPuddleOpacity = new Float32Array(
    MAX_BLOOD_STAINS * BLOOD_PUDDLE_VERTICES_PER_CIRCLE
);
const bloodPuddleReflectionMask = new Float32Array(
    MAX_BLOOD_STAINS * BLOOD_PUDDLE_VERTICES_PER_CIRCLE
);
const bloodPuddleGlossMask = new Float32Array(
    MAX_BLOOD_STAINS * BLOOD_PUDDLE_VERTICES_PER_CIRCLE
);
const bloodPuddleIndices = new Uint16Array(
    MAX_BLOOD_STAINS * BLOOD_PUDDLE_INDICES_PER_CIRCLE
);

for (let slot = 0; slot < MAX_BLOOD_STAINS; slot++) {
    const vertexBase = slot * BLOOD_PUDDLE_VERTICES_PER_CIRCLE;
    const indexBase = slot * BLOOD_PUDDLE_INDICES_PER_CIRCLE;
    for (let segment = 0; segment < BLOOD_PUDDLE_CIRCLE_SEGMENTS; segment++) {
        const offset = indexBase + segment * 3;
        const center = vertexBase;
        const current = vertexBase + 1 + segment;
        const next = vertexBase + 1 + (segment + 1) % BLOOD_PUDDLE_CIRCLE_SEGMENTS;
        bloodPuddleIndices[offset] = center;
        bloodPuddleIndices[offset + 1] = next;
        bloodPuddleIndices[offset + 2] = current;
    }
}

const bloodPuddleGeometry = new THREE.BufferGeometry();
let bloodPuddleBuffersDirty = false;
const bloodPuddlePositionAttribute = new THREE.BufferAttribute(
    bloodPuddlePositions, 3
).setUsage(THREE.DynamicDrawUsage);
const bloodPuddleUvAttribute = new THREE.BufferAttribute(bloodPuddleUvs, 2);
const bloodPuddleOpacityAttribute = new THREE.BufferAttribute(
    bloodPuddleOpacity, 1
).setUsage(THREE.DynamicDrawUsage);
const bloodPuddleReflectionAttribute = new THREE.BufferAttribute(
    bloodPuddleReflectionMask, 1
).setUsage(THREE.DynamicDrawUsage);
const bloodPuddleGlossAttribute = new THREE.BufferAttribute(
    bloodPuddleGlossMask, 1
).setUsage(THREE.DynamicDrawUsage);
bloodPuddleGeometry.setAttribute('position', bloodPuddlePositionAttribute);
bloodPuddleGeometry.setAttribute('uv', bloodPuddleUvAttribute);
bloodPuddleGeometry.setAttribute('bloodPuddleOpacity', bloodPuddleOpacityAttribute);
bloodPuddleGeometry.setAttribute('bloodPuddleReflection', bloodPuddleReflectionAttribute);
bloodPuddleGeometry.setAttribute('bloodPuddleGloss', bloodPuddleGlossAttribute);
bloodPuddleGeometry.setIndex(new THREE.BufferAttribute(bloodPuddleIndices, 1));
bloodPuddleGeometry.setDrawRange(0, 0);

const bloodPuddleWhiteTexture = new THREE.DataTexture(
    new Uint8Array([255, 255, 255, 255]),
    1, 1, THREE.RGBAFormat
);
bloodPuddleWhiteTexture.colorSpace = THREE.SRGBColorSpace;
bloodPuddleWhiteTexture.magFilter = THREE.NearestFilter;
bloodPuddleWhiteTexture.minFilter = THREE.NearestFilter;
bloodPuddleWhiteTexture.generateMipmaps = false;
bloodPuddleWhiteTexture.needsUpdate = true;

const bloodPuddleMaterial = new THREE.MeshBasicMaterial({
    map: bloodPuddleWhiteTexture,
    color: 0x760817,
    transparent: true,
    opacity: 1,
    depthTest: true,
    depthWrite: false,
    // Upper-wall blood shares a batch with floor stains. Bias the transparent
    // pass toward the camera so the two raised masonry trims cannot depth-occlude
    // the wall drips; depth testing remains enabled for actual scene geometry.
    polygonOffset: true,
    polygonOffsetFactor: -3,
    polygonOffsetUnits: -6,
    side: THREE.DoubleSide,
    toneMapped: false
});
bloodReflectionSystem.applyTo(bloodPuddleMaterial, {
    maskAttribute: 'bloodPuddleReflection',
    sharedSurfaceReflection: {
        texture: dungeonTextures.floor,
        roomTexture: unifiedRoomCeilingTexture,
        corridorTexture: unifiedCorridorCeilingTexture,
        layoutMap: unifiedWaterReflectionLayoutMapTexture,
        transitionMask: unifiedWaterReflectionTransitionMaskTexture,
        gridSizeUniform: unifiedWaterReflectionCeilingGridSizeUniform,
        tileSizeUniform: unifiedWaterReflectionCeilingTileSizeUniform,
        roomTextureAspectUniform: unifiedWaterReflectionRoomTextureAspectUniform,
        enabledUniform: unifiedWaterReflectionEnabledUniform,
        timeUniform: waterReflectionTimeUniform,
        worldRepeatUniform: unifiedWaterReflectionWorldRepeatUniform,
        cameraGridPositionUniform: unifiedWaterReflectionCameraGridPositionUniform,
        parallaxUniform: unifiedWaterReflectionParallaxUniform,
        settings: bloodReflectionSettings
    }
});
const bloodPuddleReflectionCompile = bloodPuddleMaterial.onBeforeCompile;
bloodPuddleMaterial.onBeforeCompile = function (shader, activeRenderer) {
    bloodPuddleReflectionCompile.call(this, shader, activeRenderer);
    shader.vertexShader = shader.vertexShader.replace(
        '#include <common>',
        [
            '#include <common>',
            'attribute float bloodPuddleOpacity;',
            'attribute float bloodPuddleGloss;',
            'varying float vBloodPuddleOpacity;',
            'varying float vBloodPuddleGloss;',
            'varying vec2 vBloodPuddleUv;'
        ].join('\n')
    );
    shader.vertexShader = shader.vertexShader.replace(
        '#include <uv_vertex>',
        [
            '#include <uv_vertex>',
            'vBloodPuddleOpacity = bloodPuddleOpacity;',
            'vBloodPuddleGloss = bloodPuddleGloss;',
            'vBloodPuddleUv = uv;'
        ].join('\n')
    );
    shader.fragmentShader = shader.fragmentShader.replace(
        '#include <common>',
        [
            '#include <common>',
            'varying float vBloodPuddleOpacity;',
            'varying float vBloodPuddleGloss;',
            'varying vec2 vBloodPuddleUv;'
        ].join('\n')
    );
    shader.fragmentShader = shader.fragmentShader.replace(
        '#include <opaque_fragment>',
        [
            'vec2 bloodGlossPoint = (vBloodPuddleUv - vec2(0.30, 0.29)) * vec2(1.25, 1.7);',
            'float bloodGlossSpot = exp(-dot(bloodGlossPoint, bloodGlossPoint) * 22.0);',
            'float bloodGlossSoftLine = exp(-pow((vBloodPuddleUv.y - (0.17 + vBloodPuddleUv.x * 0.32)) * 24.0, 2.0))',
            '    * smoothstep(0.08, 0.22, vBloodPuddleUv.x)',
            '    * (1.0 - smoothstep(0.68, 0.86, vBloodPuddleUv.x));',
            'float bloodGlossSharpLine = exp(-pow((vBloodPuddleUv.y - (0.17 + vBloodPuddleUv.x * 0.32)) * 68.0, 2.0))',
            '    * smoothstep(0.12, 0.25, vBloodPuddleUv.x)',
            '    * (1.0 - smoothstep(0.64, 0.82, vBloodPuddleUv.x));',
            'float bloodGlossStrength = clamp((bloodGlossSpot * 0.34 + bloodGlossSoftLine * 0.48 + bloodGlossSharpLine * 0.72) * vBloodPuddleGloss, 0.0, 0.94);',
            'vec3 bloodGlossColor = mix(vec3(1.0, 0.58, 0.61), vec3(1.0, 0.91, 0.88), clamp(bloodGlossSharpLine * 0.85 + bloodGlossSpot * 0.35, 0.0, 1.0));',
            'diffuseColor.rgb = mix(diffuseColor.rgb, bloodGlossColor, bloodGlossStrength);',
            'diffuseColor.a *= vBloodPuddleOpacity;',
            '#include <opaque_fragment>'
        ].join('\n')
    );
};
const bloodPuddleReflectionCacheKey = bloodPuddleMaterial.customProgramCacheKey;
bloodPuddleMaterial.customProgramCacheKey = function () {
    return bloodPuddleReflectionCacheKey.call(this) + '|blood-puddle-oval-drip-gloss-v3';
};
bloodPuddleMaterial.needsUpdate = true;

const bloodPuddleMesh = new THREE.Mesh(bloodPuddleGeometry, bloodPuddleMaterial);
bloodPuddleMesh.name = 'Blood puddle oval and wall-drip batch';
bloodPuddleMesh.position.set(0, 0, 0);
bloodPuddleMesh.renderOrder = BLOOD_PUDDLE_RENDER_ORDER;
bloodPuddleMesh.frustumCulled = false;
bloodPuddleMesh.visible = bloodStainsVisible;
scene.add(bloodPuddleMesh);

function findUpperWallBloodSurface(x, z) {
    return upperWallSegments.find(segment =>
        x >= segment.startX && x <= segment.endX &&
        z >= segment.wallStart - WALL_DIVIDER_DEPTH / 2 &&
        z <= segment.wallFaceEnd + WALL_DIVIDER_DEPTH / 2
    ) || null;
}

function writeBloodPuddleCircle(stain) {
    const vertexBase = stain.slot * BLOOD_PUDDLE_VERTICES_PER_CIRCLE;
    const positionOffset = vertexBase * 3;
    const uvOffset = vertexBase * 2;
    const scale = stain.currentScale ?? 0.04;
    const isWall = stain.kind === 'wall';
    // Wall drips always follow the vertical wall-down axis. Death splashes
    // may carry random floor-oval rotations, which must never tilt a wall run.
    const rotation = isWall ? 0 : (stain.angle ?? 0);
    const cosRotation = Math.cos(rotation);
    const sinRotation = Math.sin(rotation);
    const opacity = stain.currentOpacity ?? stain.baseOpacity;
    const stainHeight = isWall ? BLOOD_WALL_STAIN_HEIGHT : BLOOD_PUDDLE_HEIGHT;
    const isFootprint = stain.kind === 'footprint';
    const flowProgress = isWall
        ? Math.min(1, stain.ageMs / stain.flowMs)
        : 0;
    if (stain.lastWrittenScale === scale &&
        stain.lastWrittenOpacity === opacity &&
        stain.lastWrittenFlowProgress === flowProgress) {
        return;
    }

    let centerZ = stain.z;
    let radiusX;
    let radiusZ;
    if (isWall) {
        // The top edge is anchored at the impact point. The stain grows only
        // toward positive Z (down the visible upper-wall face), never upward.
        radiusX = stain.radius * 0.62 * scale;
        radiusZ = stain.radius * 0.62 * scale + stain.flowDistance * flowProgress;
        centerZ = stain.z + radiusZ;
    } else {
        radiusX = stain.radius * stain.widthRatio * scale;
        radiusZ = stain.radius * stain.depthRatio * scale;
    }

    bloodPuddlePositions[positionOffset] = stain.x;
    bloodPuddlePositions[positionOffset + 1] = stainHeight;
    bloodPuddlePositions[positionOffset + 2] = centerZ;
    bloodPuddleUvs[uvOffset] = 0.5;
    bloodPuddleUvs[uvOffset + 1] = 0.5;
    bloodPuddleOpacity[vertexBase] = opacity;
    bloodPuddleReflectionMask[vertexBase] = stain.reflectionMask;
    bloodPuddleGlossMask[vertexBase] = stain.glossMask;

    for (let segment = 0; segment < BLOOD_PUDDLE_CIRCLE_SEGMENTS; segment++) {
        const angle = segment / BLOOD_PUDDLE_CIRCLE_SEGMENTS * Math.PI * 2;
        const cosAngle = Math.cos(angle);
        const sinAngle = Math.sin(angle);
        const edgeNoise = 1 +
            Math.sin(angle * 3 + stain.edgeSeed) * (isWall ? 0.09 : 0.065) +
            Math.sin(angle * 5 - stain.edgeSeed * 1.7) * 0.035;
        const wallTaper = isWall && sinAngle > 0
            ? 1 - sinAngle * 0.32
            : 1;
        const localX = cosAngle * radiusX * edgeNoise * wallTaper;
        const localZ = sinAngle * radiusZ * edgeNoise;
        const vertex = vertexBase + 1 + segment;
        const p = vertex * 3;
        const uv = vertex * 2;
        const worldX = localX * cosRotation - localZ * sinRotation;
        const worldZ = localX * sinRotation + localZ * cosRotation;

        bloodPuddlePositions[p] = stain.x + worldX;
        bloodPuddlePositions[p + 1] = stainHeight;
        bloodPuddlePositions[p + 2] = isWall
            ? Math.max(stain.z, centerZ + worldZ)
            : centerZ + worldZ;
        bloodPuddleUvs[uv] = 0.5 + cosAngle * 0.5;
        bloodPuddleUvs[uv + 1] = 0.5 + sinAngle * 0.5;
        bloodPuddleOpacity[vertex] = opacity;
        bloodPuddleReflectionMask[vertex] = stain.reflectionMask;
        bloodPuddleGlossMask[vertex] = stain.glossMask;
    }
    stain.currentCenterZ = centerZ;
    stain.currentRadiusX = radiusX;
    stain.currentRadiusZ = radiusZ;
    stain.lastWrittenScale = scale;
    stain.lastWrittenOpacity = opacity;
    stain.lastWrittenFlowProgress = flowProgress;
    bloodPuddleBuffersDirty = true;
}

function syncBloodPuddleBuffers(uvChanged = false) {
    bloodPuddleGeometry.setDrawRange(
        0, bloodStains.length * BLOOD_PUDDLE_INDICES_PER_CIRCLE
    );
    if (!bloodPuddleBuffersDirty && !uvChanged) return;
    bloodPuddlePositionAttribute.needsUpdate = true;
    if (uvChanged) bloodPuddleUvAttribute.needsUpdate = true;
    bloodPuddleOpacityAttribute.needsUpdate = true;
    bloodPuddleReflectionAttribute.needsUpdate = true;
    bloodPuddleGlossAttribute.needsUpdate = true;
    bloodPuddleBuffersDirty = false;
}

function removeBloodStainAt(index) {
    if (index < 0 || index >= bloodStains.length) return;
    const removed = bloodStains[index];
    const lastIndex = bloodStains.length - 1;
    if (index !== lastIndex) {
        const moved = bloodStains[lastIndex];
        moved.slot = removed.slot;
        moved.lastWrittenScale = undefined;
        bloodStains[index] = moved;
        writeBloodPuddleCircle(moved);
    }
    bloodStains.pop();
    syncBloodPuddleBuffers();
}

function createBloodPuddles(circles, options = {}) {
    const totalStart = BLOOD_PERF_ENABLED ? performance.now() : 0;
    const perfProfile = BLOOD_PERF_ENABLED && options.perfProfile &&
        typeof options.perfProfile === 'object' ? options.perfProfile : null;
    const bufferWriteStart = BLOOD_PERF_ENABLED ? performance.now() : 0;

    for (const circle of circles) {
        const x = Number(circle?.x);
        const z = Number(circle?.z);
        const radius = Number(circle?.radius);
        if (![x, z, radius].every(Number.isFinite) || radius <= 0) continue;

        while (bloodStains.length >= MAX_BLOOD_STAINS) removeBloodStainAt(0);
        const surface = findUpperWallBloodSurface(x, z);
        const kind = circle.kind || options.kind || (surface ? 'wall' : 'floor');
        const isFloorPuddle = kind === 'floor';
        const isFootprint = kind === 'footprint';
        const opacity = isFootprint
            ? Math.max(0.06, Math.min(0.92, options.opacity ?? 0.78))
            : Math.max(0.95, options.opacity ?? 0.96);
        const stain = {
            slot: bloodStains.length,
            kind,
            x,
            z,
            radius,
            angle: Number.isFinite(circle.angle)
                ? circle.angle
                : (kind === 'wall' ? 0 : Math.random() * Math.PI * 2),
            widthRatio: Number.isFinite(circle.widthRatio)
                ? circle.widthRatio
                : (isFootprint ? 0.42 : 1.22),
            depthRatio: Number.isFinite(circle.depthRatio)
                ? circle.depthRatio
                : (isFootprint ? 0.96 : 0.86),
            ageMs: 0,
            growMs: options.growMs ?? (kind === 'wall' ? 580 : 135),
            lifeMs: options.lifeMs ?? (isFootprint ? 2600 : BLOOD_STAIN_LIFETIME_MS),
            fadeStartMs: options.fadeStartMs ?? (isFootprint ? 850 : 58000),
            baseOpacity: opacity,
            currentOpacity: opacity,
            currentScale: 0.04,
            edgeSeed: Math.random() * Math.PI * 2,
            reflectionMask: isFloorPuddle ? 1 : 0,
            glossMask: isFloorPuddle ? 1 : 0,
            flowMs: options.flowMs ?? 1900,
            flowDistance: surface
                ? Math.min(
                    TILE_SIZE * 0.66,
                    Math.max(0, (surface.wallFaceEnd - z) * 0.5 - radius * 0.62)
                )
                : 0
        };
        bloodStains.push(stain);
        writeBloodPuddleCircle(stain);
    }

    syncBloodPuddleBuffers(true);
    const bufferWriteMs = BLOOD_PERF_ENABLED ? performance.now() - bufferWriteStart : 0;
    const totalPuddleMs = BLOOD_PERF_ENABLED ? performance.now() - totalStart : 0;
    if (perfProfile) {
        perfProfile.createdCircleCount = circles.length;
        perfProfile.createdBlobCount = circles.length;
        perfProfile.circleBufferWriteMs = bufferWriteMs;
        perfProfile.totalPuddleMs = totalPuddleMs;
        perfProfile.sharedGeometryCreatedOnce = true;
        perfProfile.sharedMaterialCreatedOnce = true;
        perfProfile.canvasTextureBuildMs = 0;
        perfProfile.mergeSearchMs = 0;
        perfProfile.reflectionMaterialApplyMs = 0;
    }

    if (BLOOD_TEST_ENABLED && bloodTestSession) {
        const elapsedMs = performance.now() - bloodTestSession.startedAt;
        bloodTestSession.puddleBuilds.push({
            elapsedMs,
            simulationElapsedMs: bloodTestSession.simulatedElapsedMs,
            circleCount: circles.length,
            blobCount: circles.length,
            stainsAfter: bloodStains.length,
            bufferWriteMs,
            totalPuddleMs
        });
        bloodTestSession.lastPuddleBuildElapsedMs = elapsedMs;
        bloodTestSession.lastPuddleBuildSimulationMs = bloodTestSession.simulatedElapsedMs;
    }
}

function createDeathBloodMark(monster, perfProfile = null) {
    const deathMarkStart = perfProfile ? performance.now() : 0;
    const circleBuildStart = perfProfile ? performance.now() : 0;
    const centerX = monster.x + monster.width / 2;
    const centerZ = monster.y + monster.height * 0.68;
    const mainRadius = 17 + Math.random() * 7;
    const circles = [{
        x: centerX,
        z: centerZ,
        radius: mainRadius,
        widthRatio: 1.24,
        depthRatio: 0.88
    }];

    // A wide center pool and four irregular side splashes retain the large death stain.
    for (let index = 0; index < 4; index++) {
        const angle = index / 4 * Math.PI * 2 + Math.random() * 0.5;
        const distance = mainRadius * (0.55 + Math.random() * 0.48);
        circles.push({
            x: centerX + Math.cos(angle) * distance,
            z: centerZ + Math.sin(angle) * distance,
            radius: 4.5 + Math.random() * 5.5,
            widthRatio: 1.28,
            depthRatio: 0.84,
            angle
        });
    }

    if (perfProfile) {
        perfProfile.createdCircleCount = circles.length;
        perfProfile.createdBlobCount = circles.length;
        perfProfile.circleLayoutBuildMs = performance.now() - circleBuildStart;
    }
    createBloodPuddles(circles, {
        lifeMs: BLOOD_DEATH_STAIN_LIFETIME_MS,
        fadeStartMs: 93000,
        growMs: 170,
        opacity: 0.96,
        perfProfile
    });
    if (perfProfile) {
        perfProfile.deathMarkTotalMs = performance.now() - deathMarkStart;
    }
}

const BLOOD_FOOTSTEP_INTERVAL_MS = 133;
const BLOOD_FOOTSTEP_TRAIL_STEPS = 6;
const bloodFootstepState = {
    elapsedMs: 0,
    nextSide: -1,
    wasOnPuddle: false,
    stepsRemaining: 0,
    opacity: 0.82
};

function isPointInsideFloorBloodPuddle(x, z) {
    for (const stain of bloodStains) {
        if (stain.kind !== 'floor' || stain.currentOpacity <= 0.05) continue;
        const dx = x - stain.x;
        const dz = z - stain.z;
        const cos = Math.cos(stain.angle);
        const sin = Math.sin(stain.angle);
        const localX = dx * cos + dz * sin;
        const localZ = -dx * sin + dz * cos;
        const scale = Math.max(0.12, stain.currentScale);
        const radiusX = Math.max(1, stain.radius * stain.widthRatio * scale);
        const radiusZ = Math.max(1, stain.radius * stain.depthRatio * scale);
        if ((localX / radiusX) ** 2 + (localZ / radiusZ) ** 2 <= 1.18) return true;
    }
    return false;
}

const PLAYER_FOOTSTEP_AUDIO_INTERVAL_MS = 342;
const playerFootstepAudioState = { elapsedMs: PLAYER_FOOTSTEP_AUDIO_INTERVAL_MS * 0.35 };

function updatePlayerFootstepAudio(player, dt) {
    const moving = !player.isDead && !player.isShielding && !player.isAttacking &&
        (player.vx !== 0 || player.vy !== 0);
    if (!moving) {
        playerFootstepAudioState.elapsedMs = PLAYER_FOOTSTEP_AUDIO_INTERVAL_MS * 0.35;
        return;
    }
    playerFootstepAudioState.elapsedMs += Math.min(dt, 100);
    if (playerFootstepAudioState.elapsedMs >= PLAYER_FOOTSTEP_AUDIO_INTERVAL_MS) {
        playerFootstepAudioState.elapsedMs %= PLAYER_FOOTSTEP_AUDIO_INTERVAL_MS;
        gameSfx.play('footstep');
    }
}

function updateBloodFootsteps(player, dt) {
    const moving = !player.isDead && !player.isShielding &&
        (player.vx !== 0 || player.vy !== 0);
    if (!moving) {
        bloodFootstepState.elapsedMs = 0;
        bloodFootstepState.wasOnPuddle = false;
        bloodFootstepState.stepsRemaining = 0;
        bloodFootstepState.opacity = 0.82;
        return;
    }

    const anchorX = player.x + player.width / 2;
    const anchorZ = player.y + player.height;
    const contactZ = player.y + player.height * 0.72;
    const onPuddle =
        isPointInsideFloorBloodPuddle(anchorX, contactZ) ||
        isPointInsideFloorBloodPuddle(player.x + player.width * 0.28, contactZ) ||
        isPointInsideFloorBloodPuddle(player.x + player.width * 0.72, contactZ) ||
        isPointInsideFloorBloodPuddle(anchorX, anchorZ);
    if (onPuddle && !bloodFootstepState.wasOnPuddle) {
        bloodFootstepState.stepsRemaining = BLOOD_FOOTSTEP_TRAIL_STEPS;
        bloodFootstepState.opacity = 0.82;
    }
    bloodFootstepState.wasOnPuddle = onPuddle;

    bloodFootstepState.elapsedMs += dt;
    let steps = 0;
    while (bloodFootstepState.elapsedMs >= BLOOD_FOOTSTEP_INTERVAL_MS &&
        steps < 3) {
        bloodFootstepState.elapsedMs -= BLOOD_FOOTSTEP_INTERVAL_MS;
        steps++;
        if (bloodFootstepState.stepsRemaining <= 0) continue;

        const side = bloodFootstepState.nextSide;
        bloodFootstepState.nextSide *= -1;
        const sideX = -player.vy * side;
        const sideZ = player.vx * side;
        const sideOffset = PLAYER_WORLD_SIZE * 0.12;
        const lead = PLAYER_WORLD_SIZE * 0.045;
        const stepX = anchorX - player.vx * lead + sideX * sideOffset;
        const stepZ = anchorZ - player.vy * lead + sideZ * sideOffset;
        const angle = Math.atan2(-player.vx, player.vy);

        createBloodPuddles([{
            x: stepX,
            z: stepZ,
            radius: PLAYER_WORLD_SIZE * 0.115,
            angle,
            kind: 'footprint',
            widthRatio: 0.42,
            depthRatio: 0.96
        }], {
            kind: 'footprint',
            opacity: bloodFootstepState.opacity,
            growMs: 80,
            lifeMs: 120000,
            fadeStartMs: 60000
        });

        bloodFootstepState.stepsRemaining--;
        bloodFootstepState.opacity *= 0.72;
    }
}
function spawnBloodBurst(target, source, options = {}, perfProfile = null) {
    const particleStart = perfProfile ? performance.now() : 0;
    const particles = impactEffects.createBurst(target, source, options, Math.random, perfProfile);
    if (perfProfile) {
        perfProfile.particleGenerationMs = performance.now() - particleStart;
        perfProfile.particleCount = particles.length;
    }
    const objectStart = perfProfile ? performance.now() : 0;
    for (const particle of particles) {
        while (bloodDrops.length >= MAX_BLOOD_DROPS) removeBloodDropAt(0);

        const group = new THREE.Group();
        group.visible = bloodDropsVisible;
        const materialIndex = Math.floor(Math.random() * bloodDropMaterials.length);
        const body = new THREE.Mesh(bloodDropGeometry, bloodDropMaterials[materialIndex]);
        body.renderOrder = BLOOD_DROP_RENDER_ORDER;
        body.frustumCulled = false;
        group.add(body);

        group.position.set(particle.position.x, particle.position.y, particle.position.z);
        scene.add(group);
        bloodDrops.push({ group, body, particle });
    }
    if (perfProfile) {
        perfProfile.dropObjectCreationMs = performance.now() - objectStart;
        perfProfile.createdDropCount = particles.length;
        perfProfile.totalBurstMs = performance.now() - particleStart;
    }
}

function updateBloodEffects(dt) {
    const profileBloodStages = BLOOD_PERF_ENABLED ? {
        dropLoopMs: 0,
        blobShapeCreationMs: 0,
        batchHandlingMs: 0,
        puddleCreationMs: 0,
        stainAnimationMs: 0
    } : null;
    const dropLoopStart = BLOOD_PERF_ENABLED ? performance.now() : 0;
    const landedBloodCircles = [];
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
            if (BLOOD_TEST_ENABLED && bloodTestSession) {
                const impactElapsedMs = performance.now() - bloodTestSession.startedAt;
                bloodTestSession.impactCount++;
                if (bloodTestSession.firstImpactElapsedMs === null) {
                    bloodTestSession.firstImpactElapsedMs = impactElapsedMs;
                    bloodTestSession.firstImpactSimulationMs = bloodTestSession.simulatedElapsedMs;
                }
                bloodTestSession.lastImpactElapsedMs = impactElapsedMs;
                bloodTestSession.lastImpactSimulationMs = bloodTestSession.simulatedElapsedMs;
            }
            landedBloodCircles.push({
                x: particle.position.x,
                z: particle.position.z,
                radius: particle.radius * (1.65 + Math.random() * 0.7)
            });
            removeBloodDropAt(index);
        } else if (state === 'expired') {
            if (BLOOD_TEST_ENABLED && bloodTestSession) bloodTestSession.expiredCount++;
            removeBloodDropAt(index);
        }
    }

    if (profileBloodStages) {
        profileBloodStages.dropLoopMs = performance.now() - dropLoopStart;
    }

    // All landed drops are appended to the same shared circle buffer.
    const batchHandlingStart = BLOOD_PERF_ENABLED ? performance.now() : 0;
    if (landedBloodCircles.length) {
        const batchStartedAt = BLOOD_PERF_ENABLED ? performance.now() : 0;
        createBloodPuddles(landedBloodCircles, { growMs: 125, opacity: 0.96 });
        if (profileBloodStages) {
            profileBloodStages.puddleCreationMs += performance.now() - batchStartedAt;
        }
        if (BLOOD_TEST_ENABLED && bloodTestSession) {
            bloodTestSession.flushes.push({
                elapsedMs: performance.now() - bloodTestSession.startedAt,
                circleCount: landedBloodCircles.length,
                createPuddleMs: performance.now() - batchStartedAt,
                stainsAfter: bloodStains.length
            });
        }
    }
    pendingBloodBlobs.length = 0;
    bloodBlobFlushRemainingMs = 0;
    if (profileBloodStages) {
        profileBloodStages.batchHandlingMs = performance.now() - batchHandlingStart -
            profileBloodStages.puddleCreationMs;
    }

    const stainAnimationStart = BLOOD_PERF_ENABLED ? performance.now() : 0;
    for (let index = bloodStains.length - 1; index >= 0; index--) {
        const stain = bloodStains[index];
        stain.ageMs += dt;
        const growth = Math.min(1, stain.ageMs / stain.growMs);
        const ease = 1 - Math.pow(1 - growth, 3);
        stain.currentScale = 0.04 + 0.96 * ease;

        const fadeProgress = stain.ageMs <= stain.fadeStartMs
            ? 0
            : Math.min(1, (stain.ageMs - stain.fadeStartMs) /
                Math.max(1, stain.lifeMs - stain.fadeStartMs));
        stain.currentOpacity = stain.baseOpacity * (1 - fadeProgress);
        writeBloodPuddleCircle(stain);
        if (stain.ageMs >= stain.lifeMs) removeBloodStainAt(index);
    }
    syncBloodPuddleBuffers();
    if (profileBloodStages) {
        profileBloodStages.stainAnimationMs = performance.now() - stainAnimationStart;
        bloodPerfLastFrameBloodEffectsBreakdown = profileBloodStages;
    }
}
function updateHitFlashTimer(entity, dt) {
    if (entity && entity.hitFlashMs > 0) {
        entity.hitFlashMs = Math.max(0, entity.hitFlashMs - dt);
    }
}

function updatePlayerSprite() {
    if (!playerTexture?.image?.width) {
        playerSprite.visible = false;
        return;
    }
    const player = gameState.player;
    const experimentalAttackPose = diagonalAttackExperimentEnabled &&
        player.currentAnimation === 'attack';
    const frameDirection = experimentalAttackPose
        ? (player.attackFrameDirection || player.direction)
        : player.direction;
    const spriteRotation = experimentalAttackPose
        ? (player.attackSpriteRotation || 0)
        : 0;
    const fallProgress = Math.max(0, Math.min(1, Number(player.pitFallProgress) || 0));
    const fallLean = player.isFalling
        ? Math.sin(fallProgress * Math.PI) * 0.16 + fallProgress * 0.10
        : 0;
    playerMaterial.color.setHex(player.hitFlashMs > 0 ? 0xff3438 : 0xffffff);
    // Character billboards normally ignore depth so walls cannot cut through
    // their atlas. During a pit fall, restore depth testing so the shaft and
    // floor opening physically occlude the descending knight.
    playerMaterial.depthTest = Boolean(player.isFalling || player.pitFallHidden);
    const sinkFade = player.isFalling
        ? Math.max(0, Math.min(1, (fallProgress - 0.72) / 0.28))
        : 0;
    const easedSinkFade = sinkFade * sinkFade * (3 - 2 * sinkFade);
    playerMaterial.opacity = player.pitFallHidden ? 0 : 1 - easedSinkFade;
    playerSprite.quaternion.copy(camera.quaternion);
    if (Math.abs(spriteRotation + fallLean) > 0.0001) {
        attackSpriteRotationQuaternion.setFromAxisAngle(
            spriteLocalNormal, spriteRotation + fallLean
        );
        playerSprite.quaternion.multiply(attackSpriteRotationQuaternion);
    }
    spriteScreenUp.copy(spriteWorldUp).applyQuaternion(camera.quaternion).normalize();
    spriteScreenRight.set(1, 0, 0).applyQuaternion(camera.quaternion).normalize();
    spriteFloorAnchor.set(
        player.x + player.width / 2,
        0,
        player.y + player.height
    );
    // Rotate around the visible feet anchor, not around the atlas-cell centre.
    const baseY = playerSprite.userData.baseY;
    playerSprite.position.copy(spriteFloorAnchor)
        .addScaledVector(spriteScreenUp, baseY * Math.cos(spriteRotation))
        .addScaledVector(spriteScreenRight, -baseY * Math.sin(spriteRotation));
    // Keep the final depth offset after the hero has passed below the floor,
    // until the death transition takes over; never snap the sprite back upward.
    const fallDrop = Number(player.pitFallDepth) || 0;
    const fallScale = 1 - fallProgress * 0.14;
    playerSprite.position.y -= fallDrop;
    playerSprite.scale.set(
        (playerSprite.userData.directionalAtlas ? 1 : player.facing) * fallScale,
        fallScale,
        1
    );

    const animation = player.animations[player.currentAnimation];
    const directionalFrames = animation?.byDirection?.[frameDirection];
    const frames = directionalFrames?.length ? directionalFrames : animation?.frames;
    const frame = frames?.length ? frames[player.currentFrame % frames.length] : null;
    // Do not leave a standing shadow on the floor while the hero descends.
    playerSprite.userData.shadowFrame =
        player.isFalling || player.pitFallHidden ? null : (frame || null);
    const image = playerTexture.image;

    if (frame && image && image.width && image.height) {
        playerTexture.repeat.set(frame.w / image.width, frame.h / image.height);
        playerTexture.offset.set(frame.x / image.width, 1 - (frame.y + frame.h) / image.height);
        playerTexture.updateMatrix();
    }
    playerSprite.visible = Boolean(
        frame && image?.width && image?.height && !player.pitFallHidden
    );
}

const debugPanel = document.getElementById('debug-panel');
const debugLevelStatus = document.getElementById('debug-level-status');
const debugSkyOnly = document.getElementById('debug-sky-only');
const cosmicLayerVisibility = Object.create(null);
const cosmicLayerControls = [
    {
        key: 'moon', label: 'Луна',
        element: document.getElementById('debug-sky-moon'),
        apply: visible => skyMoon.setVisible?.(visible)
    },
    {
        key: 'milkyWay', label: 'Млечный Путь · туманность',
        element: document.getElementById('debug-sky-milky-way'),
        apply: visible => skyStars.setLayerVisible?.('milkyWay', visible)
    },
    {
        key: 'clouds', label: 'Облака',
        element: document.getElementById('debug-sky-clouds'),
        defaultVisible: false,
        apply: visible => skyClouds.setVisible?.(visible)
    },
    {
        key: 'near', label: 'Звёзды · ближний слой (720)',
        element: document.getElementById('debug-sky-stars-near'),
        apply: visible => skyStars.setLayerVisible?.('near', visible)
    },
    {
        key: 'middle', label: 'Звёзды · средний слой (2 880)',
        element: document.getElementById('debug-sky-stars-middle'),
        apply: visible => skyStars.setLayerVisible?.('middle', visible)
    },
    {
        key: 'far', label: 'Звёзды · дальний слой (9 000)',
        element: document.getElementById('debug-sky-stars-far'),
        apply: visible => skyStars.setLayerVisible?.('far', visible)
    },
    {
        key: 'binaries', label: 'Двойные системы (36)',
        element: document.getElementById('debug-sky-binaries'),
        apply: visible => skyStructures.setLayerVisible?.('binaries', visible)
    },
    {
        key: 'clusters', label: 'Звёздные скопления (71)',
        element: document.getElementById('debug-sky-clusters'),
        apply: visible => skyStructures.setLayerVisible?.('clusters', visible)
    },
    {
        key: 'constellations', label: 'Реальные созвездия (10)',
        element: document.getElementById('debug-sky-constellations'),
        apply: visible => skyStructures.setLayerVisible?.('constellations', visible)
    },
    {
        key: 'meteors', label: 'Метеоры (3 траектории)',
        element: document.getElementById('debug-sky-meteors'),
        apply: visible => skyPhenomena.setLayerVisible?.('meteors', visible)
    },
    {
        key: 'bolides', label: 'Болиды',
        element: document.getElementById('debug-sky-bolides'),
        apply: visible => skyPhenomena.setLayerVisible?.('bolides', visible)
    }
];
for (const control of cosmicLayerControls) {
    cosmicLayerVisibility[control.key] = control.defaultVisible !== false;
}

function updateCosmicLayerControls() {
    for (const control of cosmicLayerControls) {
        if (!control.element) continue;
        const visible = cosmicLayerVisibility[control.key] !== false;
        control.element.textContent = control.label + ': ' + (visible ? 'ВКЛ' : 'ВЫКЛ');
        control.element.setAttribute('aria-pressed', visible ? 'true' : 'false');
    }
}

function setCosmicLayerVisibility(key, enabled) {
    const control = cosmicLayerControls.find(item => item.key === key);
    if (!control) return false;
    const visible = Boolean(enabled);
    cosmicLayerVisibility[key] = visible;
    control.apply(visible);
    updateCosmicLayerControls();
    return true;
}
const debugPlayerStatus = document.getElementById('debug-player-status');
const debugMonsterStatus = document.getElementById('debug-monster-status');
const debugPlayerVulnerability = document.getElementById('debug-player-vulnerability');
const debugMonsterVulnerability = document.getElementById('debug-monster-vulnerability');
const debugBloodDrops = document.getElementById('debug-blood-drops');
const debugBloodStains = document.getElementById('debug-blood-stains');
const debugFloorNormal = document.getElementById('debug-floor-normal');
const debugSurfaceMaps = document.getElementById('debug-surface-maps');
const debugWaterReflections = document.getElementById('debug-water-reflections');
const debugUnifiedWaterReflections = document.getElementById('debug-unified-water-reflections');
const debugWaterVirtualLights = document.getElementById('debug-water-virtual-lights');
const debugWaterVirtualLightSettings = document.getElementById('debug-water-virtual-settings');
const debugFloorTraps = document.getElementById('debug-floor-traps');
let floorTrapsDebugVisible = false;
let debugVisible = false;
let skyOnlyMode = false;
const skyOnlySceneVisibility = new Map();

function updateSkyOnlyControl() {
    if (!debugSkyOnly) return;
    debugSkyOnly.textContent = skyOnlyMode
        ? 'Вернуть подземелье'
        : 'Показать только небо';
    debugSkyOnly.setAttribute('aria-pressed', skyOnlyMode ? 'true' : 'false');
}

function setSkyOnlyMode(enabled) {
    const nextEnabled = Boolean(enabled);
    if (nextEnabled === skyOnlyMode) return true;
    if (!skyLayer || skyLayer.parent !== scene) return false;

    if (nextEnabled) {
        skyOnlySceneVisibility.clear();
        for (const child of scene.children) {
            skyOnlySceneVisibility.set(child, child.visible);
            child.visible = child === skyLayer;
        }
        skyOnlyMode = true;
        gameState.keys = {};
        gameState.player.vx = 0;
        gameState.player.vy = 0;
        inputControls.setGameplayActive(false);
        hud.classList.add('hidden');
        pauseButton.classList.add('hidden');
    } else {
        skyOnlyMode = false;
        for (const [child, wasVisible] of skyOnlySceneVisibility) {
            if (child.parent === scene) child.visible = wasVisible;
        }
        skyOnlySceneVisibility.clear();
        if (gameState.running && !gamePaused) {
            inputControls.setGameplayActive(true);
            hud.classList.remove('hidden');
            pauseButton.classList.remove('hidden');
        }
    }

    updateCamera(0);
    updateSkyOnlyControl();
    return true;
}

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
    if (rect.oriented) {
        const shape = rect.oriented;
        const rightX = -shape.forwardY;
        const rightY = shape.forwardX;
        const corners = [
            [-1, -1], [1, -1], [1, 1], [-1, 1]
        ].map(([along, across]) => ({
            x: shape.centerX +
                shape.forwardX * shape.halfLength * along +
                rightX * shape.halfWidth * across,
            y: shape.centerY +
                shape.forwardY * shape.halfLength * along +
                rightY * shape.halfWidth * across
        }));
        positions.set(corners.flatMap(point => [point.x, 0.35, point.y]));
    } else {
        const x0 = rect.x, x1 = rect.x + rect.width;
        const z0 = rect.y, z1 = rect.y + rect.height;
        positions.set([x0, 0.35, z0, x1, 0.35, z0, x1, 0.35, z1, x0, 0.35, z1]);
    }
    line.geometry.attributes.position.needsUpdate = true;
    line.material.opacity = opacity;
    line.visible = true;
}

function updateFloorNormalControls() {
    const enabled = floorNormalMappingEnabled;
    if (debugFloorNormal) {
        debugFloorNormal.textContent = 'Рельеф поверхностей: ' + (enabled ? 'ВКЛ' : 'ВЫКЛ');
        debugFloorNormal.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    }
}

function updateSurfaceMaterialControls() {
    const enabled = surfaceMaterialMapsEnabled;
    if (debugSurfaceMaps) {
        debugSurfaceMaps.textContent = 'Влажность / шероховатость: ' +
            (enabled ? 'ВКЛ' : 'ВЫКЛ');
        debugSurfaceMaps.setAttribute('aria-pressed', enabled ? 'true' : 'false');
    }
}

function updateWaterReflectionControls() {
    if (!debugWaterReflections) return;
    debugWaterReflections.textContent = 'Отражения света в воде: ' +
        (waterReflectionsEnabled ? 'ВКЛ' : 'ВЫКЛ');
    debugWaterReflections.setAttribute(
        'aria-pressed', waterReflectionsEnabled ? 'true' : 'false'
    );
}

function updateUnifiedWaterReflectionControls() {
    if (!debugUnifiedWaterReflections) return;
    const enabled = unifiedWaterReflectionEnabledUniform.value > 0.5;
    debugUnifiedWaterReflections.textContent = 'Отражение потолка: ' +
        (enabled ? 'ВКЛ' : 'ВЫКЛ');
    debugUnifiedWaterReflections.setAttribute(
        'aria-pressed', enabled ? 'true' : 'false'
    );
}

function updateWaterVirtualLightControls() {
    if (!debugWaterVirtualLights) return;
    const enabled = waterVirtualLightsEnabledUniform.value > 0.5;
    debugWaterVirtualLights.checked = enabled;
    if (debugWaterVirtualLightSettings) debugWaterVirtualLightSettings.hidden = !enabled;
}

function bindDebugRange(inputId, outputId, applyValue, decimalPlaces = 2) {
    const input = document.getElementById(inputId);
    const output = document.getElementById(outputId);
    if (!input || !output || typeof applyValue !== 'function') return;
    const update = () => {
        const value = Number(input.value);
        if (!Number.isFinite(value)) return;
        applyValue(value);
        output.textContent = decimalPlaces === 0
            ? String(Math.round(value))
            : Number(value.toFixed(decimalPlaces)).toString();
    };
    input.addEventListener('input', update);
    update();
}

function showSurfaceModeNotice(message) {
    const notice = document.getElementById('floor-mode-indicator');
    if (!notice) return;
    notice.textContent = message;
    notice.classList.remove('hidden');
    if (floorModeNoticeTimer !== null) window.clearTimeout(floorModeNoticeTimer);
    floorModeNoticeTimer = window.setTimeout(() => {
        notice.classList.add('hidden');
        floorModeNoticeTimer = null;
    }, 1400);
}

function showFloorModeNotice() {
    showSurfaceModeNotice(floorNormalMappingEnabled
        ? 'РЕЛЬЕФ СТЕН И ПОЛА · ВКЛ'
        : 'СТАРЫЕ ПОВЕРХНОСТИ · РЕЛЬЕФ ВЫКЛ');
}

function showSurfaceMaterialNotice() {
    showSurfaceModeNotice(surfaceMaterialMapsEnabled
        ? 'ROUGHNESS / WETNESS · ВКЛ'
        : 'ROUGHNESS / WETNESS · ВЫКЛ');
}

function setWaterReflectionsEnabled(enabled, showNotice = true) {
    const nextEnabled = Boolean(enabled);
    if (nextEnabled === waterReflectionsEnabled) return;
    waterReflectionsEnabled = nextEnabled;
    waterReflectionEnabledUniform.value = nextEnabled ? 1 : 0;
    updateWaterReflectionControls();
    if (showNotice) {
        showSurfaceModeNotice(nextEnabled
            ? 'ОТРАЖЕНИЯ СВЕТА В ВОДЕ · ВКЛ'
            : 'ОТРАЖЕНИЯ СВЕТА В ВОДЕ · ВЫКЛ');
    }
}

function setUnifiedWaterReflectionsEnabled(enabled, showNotice = true) {
    const nextEnabled = Boolean(enabled);
    if (nextEnabled === (unifiedWaterReflectionEnabledUniform.value > 0.5)) return;
    unifiedWaterReflectionEnabledUniform.value = nextEnabled ? 1 : 0;
    updateUnifiedWaterReflectionControls();
    if (showNotice) {
        showSurfaceModeNotice(nextEnabled
            ? 'ЕДИНАЯ СИСТЕМА ОТРАЖЕНИЙ · ТЕСТ ВКЛ'
            : 'ЕДИНАЯ СИСТЕМА ОТРАЖЕНИЙ · ВЫКЛ');
    }
}

function setFloorNormalMappingEnabled(enabled, showNotice = true) {
    const nextEnabled = Boolean(enabled);
    if (!floorMesh || !floorMaterials || nextEnabled === floorNormalMappingEnabled) return;
    floorNormalMappingEnabled = nextEnabled;
    floorNormalMappingEnabledUniform.value = nextEnabled ? 1 : 0;
    floorMesh.userData.normalMappingEnabled = nextEnabled;
    for (const mesh of reliefSurfaceMeshes) {
        mesh.userData.normalMappingEnabled = nextEnabled;
    }
    updateFloorNormalControls();
    refreshDebugPanel();
    if (showNotice) showFloorModeNotice();
}

function setSurfaceMaterialMapsEnabled(enabled, showNotice = true) {
    const nextEnabled = Boolean(enabled);
    if (nextEnabled === surfaceMaterialMapsEnabled) return;
    surfaceMaterialMapsEnabled = nextEnabled;
    surfaceMaterialMapsEnabledUniform.value = nextEnabled ? 1 : 0;
    updateSurfaceMaterialControls();
    if (showNotice) showSurfaceMaterialNotice();
}

function refreshDebugPanel() {
    if (!debugVisible) return;
    if (debugLevelStatus) {
        debugLevelStatus.textContent = 'УРОВЕНЬ: ' + resolveLevelNumber(window.location.search);
    }
    const player = gameState.player;
    const monster = ashenWarden;
    debugPlayerStatus.textContent =
        'Игрок · HP ' + player.hp + '/' + player.maxHp +
        ' · потеря HP: ' + (player.debugNoHpLoss ? 'ОТКЛ.' : 'ВКЛ.') +
        ' · ' + (player.canReceiveDamage ? 'уязвим' : 'неуязвим') +
        ' · ' + player.currentAnimation + ' #' + player.currentFrame;
    debugPlayerVulnerability.textContent =
        'Игрок теряет HP: ' + (player.debugNoHpLoss ? 'НЕТ' : 'ДА');
    debugBloodDrops.textContent = 'Капли крови: ' + (bloodDropsVisible ? 'ПОКАЗАНЫ' : 'СКРЫТЫ');
    debugBloodStains.textContent = 'Пятна крови: ' + (bloodStainsVisible ? 'ПОКАЗАНЫ' : 'СКРЫТЫ');
    if (debugFloorTraps) {
        debugFloorTraps.textContent = 'Ловушки пола: ' + (floorTrapsDebugVisible ? 'ПОКАЗАНЫ' : 'СКРЫТЫ');
        debugFloorTraps.setAttribute('aria-pressed', floorTrapsDebugVisible ? 'true' : 'false');
    }
    updateFloorNormalControls();
    updateSurfaceMaterialControls();
    updateSkyOnlyControl();
    updateCosmicLayerControls();
    updateWaterReflectionControls();
    updateUnifiedWaterReflectionControls();
    updateWaterVirtualLightControls();
    if (!monster) {
        debugMonsterStatus.textContent = 'Скелеты не созданы';
        debugMonsterVulnerability.textContent = 'Нет монстров';
        debugMonsterVulnerability.disabled = true;
        return;
    }
    debugMonsterVulnerability.disabled = false;
    debugMonsterStatus.textContent =
        'Скелет #1 · HP ' + monster.hp + '/' + monster.maxHp +
        ' · потеря HP: ' + (monster.debugNoHpLoss ? 'ОТКЛ.' : 'ВКЛ.') +
        ' · ' + (monster.canReceiveDamage ? 'уязвим' : 'неуязвим') +
        ' · AI: ' + monster.state +
        (monster.attackPhase ? ' / ' + monster.attackPhase : '');
    debugMonsterVulnerability.textContent =
        'Скелет #1 теряет HP: ' + (monster.debugNoHpLoss ? 'НЕТ' : 'ДА');
}

function updateCombatDebug() {
    if (!debugVisible) {
        Object.values(debugRectangles).forEach(line => { line.visible = false; });
        return;
    }
    const player = gameState.player;
    const monster = ashenWarden;
    if (!monster) {
        debugRectangles.monsterBody.visible = false;
        debugRectangles.monsterAttack.visible = false;
        refreshDebugPanel();
        return;
    }
    const playerAttackFrameDirection = diagonalAttackExperimentEnabled
        ? (player.attackFrameDirection || player.direction)
        : player.direction;
    const playerAttackDirection = diagonalAttackExperimentEnabled
        ? (player.attackDirection || player.direction)
        : player.direction;
    const playerFrames =
        player.animations.attack.byDirection?.[playerAttackFrameDirection]?.length ||
        player.animations.attack.length ||
        player.animations.attack.frames?.length || 0;
    const playerAttackIsActive = player.isAttacking &&
        combatSystem.isAttackFrameActive(player.currentFrame, playerFrames);
    updateDebugRectangle(debugRectangles.playerMovement,
        combatSystem.getMovementHitbox(player), 0.52);
    updateDebugRectangle(debugRectangles.playerBody,
        combatSystem.getBodyHitbox(player), player.canReceiveDamage ? 0.95 : 0.3);
    updateDebugRectangle(debugRectangles.playerAttack,
        combatSystem.createDirectionalAttackHitbox(
            player, playerAttackDirection, player.hitboxes.attack
        ),
        playerAttackIsActive ? 0.95 : 0.25);
    updateDebugRectangle(debugRectangles.monsterBody,
        combatSystem.getBodyHitbox(monster), monster.canReceiveDamage ? 0.95 : 0.3);
    updateDebugRectangle(debugRectangles.monsterAttack,
        combatSystem.createDirectionalAttackHitbox(monster, monster.direction, monster.hitboxes.attack),
        monster.attackPhase === 'active' ? 0.95 : 0.25);
    refreshDebugPanel();
}

if (debugSkyOnly) {
    debugSkyOnly.addEventListener('click', () => {
        setSkyOnlyMode(!skyOnlyMode);
        refreshDebugPanel();
    });
}
for (const control of cosmicLayerControls) {
    control.element?.addEventListener('click', () => {
        setCosmicLayerVisibility(
            control.key,
            cosmicLayerVisibility[control.key] === false
        );
    });
}
debugPlayerVulnerability.addEventListener('click', () => {
    gameState.player.debugNoHpLoss = !gameState.player.debugNoHpLoss;
    refreshDebugPanel();
});
debugMonsterVulnerability.addEventListener('click', () => {
    if (!ashenWarden) return;
    ashenWarden.debugNoHpLoss = !ashenWarden.debugNoHpLoss;
    refreshDebugPanel();
});
debugBloodDrops.addEventListener('click', () => {
    bloodDropsVisible = !bloodDropsVisible;
    for (const entry of bloodDrops) entry.group.visible = bloodDropsVisible;
    refreshDebugPanel();
});
debugBloodStains.addEventListener('click', () => {
    bloodStainsVisible = !bloodStainsVisible;
    bloodPuddleMesh.visible = bloodStainsVisible;
    refreshDebugPanel();
});
if (debugFloorTraps) {
    debugFloorTraps.addEventListener('click', () => {
        floorTrapsDebugVisible = !floorTrapsDebugVisible;
        fallingFloorRuntime.setDebugVisible(floorTrapsDebugVisible);
        refreshDebugPanel();
    });
}
debugFloorNormal.addEventListener('click', () => {
    setFloorNormalMappingEnabled(!floorNormalMappingEnabled);
});
if (debugSurfaceMaps) {
    debugSurfaceMaps.addEventListener('click', () => {
        setSurfaceMaterialMapsEnabled(!surfaceMaterialMapsEnabled);
    });
}
if (debugWaterReflections) {
    debugWaterReflections.addEventListener('click', () => {
        setWaterReflectionsEnabled(!waterReflectionsEnabled);
    });
}
if (debugUnifiedWaterReflections) {
    debugUnifiedWaterReflections.addEventListener('click', () => {
        setUnifiedWaterReflectionsEnabled(
            unifiedWaterReflectionEnabledUniform.value < 0.5
        );
    });
}
if (debugWaterVirtualLights) {
    debugWaterVirtualLights.addEventListener('change', () => {
        waterVirtualLightsEnabledUniform.value = debugWaterVirtualLights.checked ? 1 : 0;
        updateWaterVirtualLightControls();
    });
}
bindDebugRange('debug-water-light-strength', 'debug-value-water-light-strength',
    value => { waterVirtualLightStrengthUniform.value = value; });
bindDebugRange('debug-water-light-range', 'debug-value-water-light-range',
    value => { waterVirtualLightRangeUniform.value = value; }, 0);
bindDebugRange('debug-water-light-height', 'debug-value-water-light-height',
    value => { waterVirtualLightHeightScaleUniform.value = value; });
bindDebugRange('debug-water-object-strength', 'debug-value-water-object-strength',
    value => { waterObjectReflectionStrengthUniform.value = value; });
bindDebugRange('debug-water-object-blur', 'debug-value-water-object-blur',
    value => { waterObjectReflectionBlurUniform.value = value; });
bindDebugRange('debug-water-ripple', 'debug-value-water-ripple',
    value => { waterReflectionDistortionUniform.value = value; });
bindDebugRange('debug-water-ceiling-strength', 'debug-value-water-ceiling-strength',
    value => { waterCeilingStrengthUniform.value = value; });
bindDebugRange('debug-water-ceiling-brightness', 'debug-value-water-ceiling-brightness',
    value => { waterCeilingBrightnessUniform.value = value; });
bindDebugRange('debug-water-ceiling-blur', 'debug-value-water-ceiling-blur',
    value => { waterCeilingBlurUniform.value = value; });
bindDebugRange('debug-water-ceiling-parallax', 'debug-value-water-ceiling-parallax',
    value => { unifiedWaterReflectionParallaxUniform.value = value; });
bindDebugRange('debug-blood-strength', 'debug-value-blood-strength',
    value => { bloodReflectionSettings.strength.value = value; });
bindDebugRange('debug-blood-scene-tint', 'debug-value-blood-scene-tint',
    value => { bloodReflectionSettings.sceneTint.value = value; });
bindDebugRange('debug-blood-scene-blur', 'debug-value-blood-scene-blur',
    value => { bloodReflectionSettings.sceneBlur.value = value; });
bindDebugRange('debug-blood-ceiling-mix', 'debug-value-blood-ceiling-mix',
    value => { bloodReflectionSettings.ceilingMix.value = value; });
bindDebugRange('debug-blood-ceiling-brightness', 'debug-value-blood-ceiling-brightness',
    value => { bloodReflectionSettings.ceilingBrightness.value = value; });
bindDebugRange('debug-blood-ripple', 'debug-value-blood-ripple',
    value => { bloodReflectionSettings.ceilingRipple.value = value; });
bindDebugRange('debug-blood-ceiling-blur', 'debug-value-blood-ceiling-blur',
    value => { bloodReflectionSettings.ceilingBlur.value = value; });
bindDebugRange('debug-blood-capture-scale', 'debug-value-blood-capture-scale',
    value => { bloodReflectionSystem.setResolutionScale(value); });
const bloodReflectionUpdateIntervalInput = document.getElementById('debug-blood-update-interval');
if (mobileRenderProfileEnabled && bloodReflectionUpdateIntervalInput) {
    bloodReflectionUpdateIntervalInput.value =
        String(MOBILE_RENDER_PROFILE.REFLECTION_UPDATE_MS);
}
bindDebugRange('debug-blood-update-interval', 'debug-value-blood-update-interval',
    value => { bloodReflectionSystem.setUpdateIntervalMs(value); }, 0);
updateWaterVirtualLightControls();
updateFloorNormalControls();
updateSurfaceMaterialControls();
updateWaterReflectionControls();
updateUnifiedWaterReflectionControls();

const torchFixtures = [];
let torchAnimationClock = 0;
// Draw after the darkness cutout pass (9.0) so the reflected flame is not
// buried under the 85% global darkness overlay. Keep it before torch glow (9.1).
// Four virtual ceiling emitters. They exist only as shader vectors:
// no THREE.Light objects are created and no dungeon surfaces are illuminated.
const WATER_REFLECTION_RENDER_ORDER = 9.05;
const WATER_REFLECTION_PLANE_HEIGHT = 0.045;
const waterReflectionCameraCenter = new THREE.Vector2();

function updateWaterReflectionSources() {
    waterReflectionTimeUniform.value = torchAnimationClock * 0.001;
    waterReflectionCameraCenter.set(gameState.camera.x, gameState.camera.y);
    unifiedWaterReflectionCameraGridPositionUniform.value.set(gameState.camera.x/TILE_SIZE,gameState.camera.y/TILE_SIZE);
    for (let index = 0; index < WATER_REFLECTION_SOURCE_LAYOUT.length; index++) {
        const source = WATER_REFLECTION_SOURCE_LAYOUT[index];
        waterReflectionSourceVectors[index].set(
            gameState.camera.x + source.x,
            source.y,
            gameState.camera.y + source.z,
            source.intensity
        );
    }
}

function createWaterReflectionOverlay() {
    const geometry = new THREE.PlaneGeometry(
        GRID_WIDTH * TILE_SIZE,
        GRID_HEIGHT * TILE_SIZE
    );
    geometry.rotateX(-Math.PI / 2);

    const material = new THREE.ShaderMaterial({
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthTest: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
        uniforms: {
            uWaterFloorMask: { value: waterReflectionFloorMaskTexture },
            uWaterFloorRoughness: { value: dungeonTextures.floorRoughness },
            uWaterFloorWorldRepeat: { value: new THREE.Vector2(TILE_SIZE * 8 * FLOOR_MATERIAL_SCALE, TILE_SIZE * 8 * FLOOR_MATERIAL_SCALE) },
            uWaterWetnessSeed: surfaceWetnessSeedUniform,
            uWaterSurfaceMapsEnabled: surfaceMaterialMapsEnabledUniform,
            uWaterReflectionEnabled: waterReflectionEnabledUniform,
            uWaterReflectionTime: waterReflectionTimeUniform,
            uWaterReflectionSources: { value: waterReflectionSourceVectors },
            uWaterVirtualLightsEnabled: waterVirtualLightsEnabledUniform,
            uWaterVirtualLightStrength: waterVirtualLightStrengthUniform,
            uWaterVirtualLightRange: waterVirtualLightRangeUniform,
            uWaterVirtualLightHeightScale: waterVirtualLightHeightScaleUniform,
            uWaterObjectReflectionStrength: waterObjectReflectionStrengthUniform,
            uWaterObjectReflectionBlur: waterObjectReflectionBlurUniform,
            uWaterReflectionDistortion: waterReflectionDistortionUniform,
            uWaterCeilingStrength: waterCeilingStrengthUniform,
            uWaterCeilingBrightness: waterCeilingBrightnessUniform,
            uWaterCeilingBlur: waterCeilingBlurUniform,
            uWaterObjectReflectionMap: { value: bloodReflectionSystem.texture },
            uWaterObjectReflectionMatrix: { value: bloodReflectionSystem.textureMatrix },
            uWaterUnifiedSurfaceMap: { value: dungeonTextures.floor },
            uWaterUnifiedRoomCeilingMap: { value: unifiedRoomCeilingTexture },
            uWaterUnifiedCorridorCeilingMap: { value: unifiedCorridorCeilingTexture },
            uWaterUnifiedLayoutMap:{value:unifiedWaterReflectionLayoutMapTexture},
            uWaterUnifiedTransitionMask:{value:unifiedWaterReflectionTransitionMaskTexture},
            uWaterUnifiedCeilingGridSize:unifiedWaterReflectionCeilingGridSizeUniform,
            uWaterUnifiedCeilingTileSize:unifiedWaterReflectionCeilingTileSizeUniform,
            uWaterUnifiedRoomTextureAspect:unifiedWaterReflectionRoomTextureAspectUniform,
            uWaterUnifiedSurfaceEnabled:unifiedWaterReflectionEnabledUniform,
            uWaterUnifiedSurfaceWorldRepeat:unifiedWaterReflectionWorldRepeatUniform,
            uWaterUnifiedCameraGridPosition:unifiedWaterReflectionCameraGridPositionUniform,
            uWaterUnifiedParallax:unifiedWaterReflectionParallaxUniform,
            uWaterWindowMask: { value: dungeonLighting.dungeonMaskTexture }
        },
        vertexShader: [
            'uniform mat4 uWaterObjectReflectionMatrix;',
            'varying vec3 vWaterWorldPosition;',
            'varying vec2 vWaterWindowScreenUv;',
            'varying vec4 vWaterObjectReflectionCoord;',
            'void main() {',
            '    vec4 worldPosition = modelMatrix * vec4(position, 1.0);',
            '    vWaterWorldPosition = worldPosition.xyz;',
            '    vWaterObjectReflectionCoord = uWaterObjectReflectionMatrix * worldPosition;',
            '    gl_Position = projectionMatrix * viewMatrix * worldPosition;',
            '    vec4 windowFloorClip = projectionMatrix * viewMatrix * vec4(worldPosition.x, 0.0, worldPosition.z, 1.0);',
            '    vWaterWindowScreenUv = windowFloorClip.xy / windowFloorClip.w * 0.5 + 0.5;',
            '}'
        ].join('\n'),
        fragmentShader: [
            'uniform sampler2D uWaterFloorMask;',
            'uniform sampler2D uWaterFloorRoughness;',
            'uniform sampler2D uWaterWindowMask;',
            'uniform vec2 uWaterFloorWorldRepeat;',
            'uniform sampler2D uWaterObjectReflectionMap;',
            'uniform sampler2D uWaterUnifiedSurfaceMap;',
            'uniform sampler2D uWaterUnifiedRoomCeilingMap;',
            'uniform sampler2D uWaterUnifiedCorridorCeilingMap;',
            'uniform sampler2D uWaterUnifiedLayoutMap;',
            'uniform sampler2D uWaterUnifiedTransitionMask;',
            'uniform vec2 uWaterUnifiedCeilingGridSize;',
            'uniform float uWaterUnifiedCeilingTileSize;',
            'uniform float uWaterUnifiedRoomTextureAspect;',
            'uniform float uWaterUnifiedSurfaceEnabled;',
            'uniform vec2 uWaterUnifiedSurfaceWorldRepeat;',
            'uniform vec2 uWaterUnifiedCameraGridPosition;',
            'uniform float uWaterUnifiedParallax;',
            'uniform float uWaterWetnessSeed;',
            'varying vec4 vWaterObjectReflectionCoord;',
            'uniform float uWaterSurfaceMapsEnabled;',
            'uniform float uWaterReflectionEnabled;',
            'uniform float uWaterReflectionTime;',
            'uniform vec4 uWaterReflectionSources[4];',
            'uniform float uWaterVirtualLightsEnabled;',
            'uniform float uWaterVirtualLightStrength;',
            'uniform float uWaterVirtualLightRange;',
            'uniform float uWaterVirtualLightHeightScale;',
            'uniform float uWaterObjectReflectionStrength;',
            'uniform float uWaterObjectReflectionBlur;',
            'uniform float uWaterReflectionDistortion;',
            'uniform float uWaterCeilingStrength;',
            'uniform float uWaterCeilingBrightness;',
            'uniform float uWaterCeilingBlur;',
            'varying vec3 vWaterWorldPosition;',
            'varying vec2 vWaterWindowScreenUv;',
            'float waterReflectionHash(vec2 cell) {',
            '    return fract(sin(dot(cell, vec2(127.1, 311.7)) + uWaterWetnessSeed * 0.017) * 43758.5453);',
            '}',
            'float waterReflectionNoise(vec2 point) {',
            '    vec2 cell = floor(point);',
            '    vec2 fraction = fract(point);',
            '    fraction = fraction * fraction * (3.0 - 2.0 * fraction);',
            '    float top = mix(waterReflectionHash(cell), waterReflectionHash(cell + vec2(1.0, 0.0)), fraction.x);',
            '    float bottom = mix(waterReflectionHash(cell + vec2(0.0, 1.0)), waterReflectionHash(cell + vec2(1.0, 1.0)), fraction.x);',
            '    return mix(top, bottom, fraction.y);',
            '}',
            'vec2 waterReflectionRotate(vec2 point, float angle) {',
            '    float cosine = cos(angle);',
            '    float sine = sin(angle);',
            '    return vec2(point.x * cosine - point.y * sine, point.x * sine + point.y * cosine);',
            '}',
            'float waterReflectionWetness(vec2 worldXZ) {',
            '    vec2 point = vec2(worldXZ.x * 0.009 + worldXZ.y * 0.0021, -worldXZ.x * 0.0048 + worldXZ.y * 0.0085);',
            '    vec2 warpPointA = waterReflectionRotate(point, 0.47);',
            '    vec2 warpPointB = waterReflectionRotate(point, -0.71);',
            '    float warpX = waterReflectionNoise(warpPointA * 0.43 + vec2(11.7, 4.1));',
            '    float warpY = waterReflectionNoise(warpPointB * 0.49 + vec2(-7.3, 19.2));',
            '    vec2 warped = point + (vec2(warpX, warpY) - 0.5) * 1.45;',
            '    vec2 broadPoint = waterReflectionRotate(warped, -0.31);',
            '    vec2 mediumPoint = waterReflectionRotate(warped, 0.83);',
            '    vec2 finePoint = waterReflectionRotate(warped, -1.13);',
            '    vec2 detailPoint = waterReflectionRotate(warped, 1.37);',
            '    float broad = waterReflectionNoise(broadPoint * 0.62 + vec2(uWaterWetnessSeed * 0.0007, -uWaterWetnessSeed * 0.0003));',
            '    float medium = waterReflectionNoise(mediumPoint * 1.47 + vec2(17.1, -6.3));',
            '    float fine = waterReflectionNoise(finePoint * 3.35 + vec2(-3.7, 22.4));',
            '    float detail = waterReflectionNoise(detailPoint * 6.1 + vec2(3.2, -13.8));',
            '    float field = broad * 0.32 + medium * 0.38 + fine * 0.23 + (detail - 0.5) * 0.07;',
            '    return smoothstep(0.52, 0.65, field);',
            '}',
            "vec3 blurUnifiedCeilingTexture(sampler2D t,vec2 uv){vec2 s=clamp(uv,vec2(.001),vec2(.999)),o=vec2(.0021,.0016)*uWaterCeilingBlur;vec3 c=texture2D(t,s).rgb*.52;c+=texture2D(t,s+vec2(o.x,0.)).rgb*.12;c+=texture2D(t,s-vec2(o.x,0.)).rgb*.12;c+=texture2D(t,s+vec2(0.,o.y)).rgb*.12;c+=texture2D(t,s-vec2(0.,o.y)).rgb*.12;return c;}",
            "float ceilingTransitionFade(vec2 p){vec2 gp=p/max(uWaterUnifiedCeilingTileSize,1.),cell=floor(gp),mu=clamp((cell+vec2(.5))/uWaterUnifiedCeilingGridSize,vec2(.001),vec2(.999));vec4 e=texture2D(uWaterUnifiedTransitionMask,mu);vec2 l=fract(gp);float d=1.;if(e.r>.5)d=min(d,l.x);if(e.g>.5)d=min(d,1.-l.x);if(e.b>.5)d=min(d,l.y);if(e.a>.5)d=min(d,1.-l.y);return smoothstep(0.,.16,d);}",
            "vec3 sampleUnifiedCeiling(vec2 p,vec2 rg){vec2 gp=p/max(uWaterUnifiedCeilingTileSize,1.),cell=floor(gp),mu=clamp((cell+vec2(.5))/uWaterUnifiedCeilingGridSize,vec2(.001),vec2(.999));vec4 i=texture2D(uWaterUnifiedLayoutMap,mu);float sh=1.-uWaterUnifiedParallax;",
            "if(i.a>0.){vec2 sz=max(i.ba,vec2(1.)),l=gp-i.rg;float ar=sz.x/sz.y;vec2 cam=clamp((uWaterUnifiedCameraGridPosition-(i.rg+sz*.5))/sz,vec2(-.5),vec2(.5));vec2 uv,co,ri;",
            "if(ar>1.15){uv=vec2(l.x/sz.x,l.y/sz.y);co=cam*sh;ri=rg/sz;}else if(ar<.85){uv=vec2(l.y/sz.y,1.-l.x/sz.x);co=vec2(cam.y,-cam.x)*sh;ri=vec2(rg.y/sz.y,-rg.x/sz.x);}else{uv=vec2(.5+(l.x-sz.x*.5)/sz.y/max(uWaterUnifiedRoomTextureAspect,.001),l.y/sz.y);co=vec2(cam.x*ar/max(uWaterUnifiedRoomTextureAspect,.001),cam.y)*sh;ri=vec2(rg.x/sz.y/max(uWaterUnifiedRoomTextureAspect,.001),rg.y/sz.y);}return blurUnifiedCeilingTexture(uWaterUnifiedRoomCeilingMap,uv-co+ri);}",
            "if(i.a<0.){float run=max(i.b,1.);vec2 uv,co,ri;if(i.a> -1.5){uv=vec2((gp.x-i.r)/run,(gp.y-i.g)/3.);co=vec2(clamp((uWaterUnifiedCameraGridPosition.x-(i.r+run*.5))/run,-.5,.5),clamp((uWaterUnifiedCameraGridPosition.y-(i.g+1.5))/3.,-.5,.5))*sh;ri=vec2(rg.x/run,rg.y/3.);}else{uv=vec2((gp.y-i.r)/run,(gp.x-i.g)/3.);co=vec2(clamp((uWaterUnifiedCameraGridPosition.y-(i.r+run*.5))/run,-.5,.5),clamp((uWaterUnifiedCameraGridPosition.x-(i.g+1.5))/3.,-.5,.5))*sh;ri=vec2(rg.y/run,rg.x/3.);}return blurUnifiedCeilingTexture(uWaterUnifiedCorridorCeilingMap,uv-co+ri);}",
            "return blurUnifiedCeilingTexture(uWaterUnifiedSurfaceMap,fract(p/max(uWaterUnifiedSurfaceWorldRepeat,vec2(1.)))+rg);}",
            'void main() {',
            '    if (uWaterReflectionEnabled < 0.5 || uWaterSurfaceMapsEnabled < 0.5) discard;',
            '    vec2 worldXZ = vWaterWorldPosition.xz;',
            '    if (texture2D(uWaterWindowMask, vWaterWindowScreenUv).r < 0.5) discard;',
            '    vec2 tile = floor(worldXZ / 64.0);',
            '    float insideFloor = step(0.0, worldXZ.x) * step(worldXZ.x, 6143.999) * step(0.0, worldXZ.y) * step(worldXZ.y, 3455.999);',
            '    vec2 floorGridUv = (tile + vec2(0.5)) / vec2(96.0, 54.0);',
            '    float floorCoverage = texture2D(uWaterFloorMask, floorGridUv).r * insideFloor;',
            '    if (floorCoverage < 0.5) discard;',
            '    vec2 roughnessUv = fract(worldXZ / uWaterFloorWorldRepeat);',
            '    float floorRoughness = texture2D(uWaterFloorRoughness, roughnessUv).r;',
            '    float stoneMask = 1.0 - smoothstep(0.88, 0.96, floorRoughness);',
            '    float wetness = waterReflectionWetness(worldXZ) * stoneMask * floorCoverage;',
            '    if (wetness < 0.025) discard;',
            '    vec3 viewDirection = normalize(cameraPosition - vWaterWorldPosition);',
            '    vec2 waterEffectWorldXZ = worldXZ * ' + FLOOR_MATERIAL_EFFECT_SCALE + ';',
            '    float surfaceWarpA = waterReflectionNoise(waterEffectWorldXZ * 0.018 + vec2(uWaterReflectionTime * 0.09, 13.7));',
            '    float surfaceWarpB = waterReflectionNoise(waterEffectWorldXZ * 0.024 + vec2(-8.3, uWaterReflectionTime * 0.075));',
            '    vec2 unevenWorldXZ = worldXZ + (vec2(surfaceWarpA, surfaceWarpB) - 0.5) * vec2(12.0, 9.0);',
            '    vec2 unevenEffectWorldXZ = unevenWorldXZ * ' + FLOOR_MATERIAL_EFFECT_SCALE + ';',
            '    float reflectedEnergy = 0.0;',
            '    if (uWaterVirtualLightsEnabled > 0.5) {',
            '    for (int sourceIndex = 0; sourceIndex < 4; sourceIndex++) {',
            '        vec4 source = uWaterReflectionSources[sourceIndex];',
            '        if (source.w <= 0.0) continue;',
            '        vec3 deformedSurfacePosition = vec3(unevenWorldXZ.x, vWaterWorldPosition.y, unevenWorldXZ.y);',
            '        vec3 virtualSourcePosition = vec3(source.x, source.y * uWaterVirtualLightHeightScale, source.z);',
            '        vec3 toSource = virtualSourcePosition - deformedSurfacePosition;',
            '        float sourceDistance = length(toSource);',
            '        vec3 sourceDirection = normalize(toSource);',
            '        vec3 reflectedDirection = reflect(-sourceDirection, vec3(0.0, 1.0, 0.0));',
            '        float alignment = max(dot(reflectedDirection, viewDirection), 0.0);',
            '        float broadReflection = pow(alignment, 8.0) * 0.14;',
            '        float brightCore = pow(alignment, 24.0) * 0.28;',
            '        float sourceFalloff = 1.0 - smoothstep(uWaterVirtualLightRange * 0.394, uWaterVirtualLightRange, sourceDistance);',
            '        float rippleWaveA = 0.5 + 0.5 * sin(unevenEffectWorldXZ.x * 0.065 + uWaterReflectionTime * 1.35 + source.x * 0.002);',
            '        float rippleWaveB = 0.5 + 0.5 * sin(unevenEffectWorldXZ.y * 0.092 - uWaterReflectionTime * 1.1 + source.z * 0.002);',
            '        float brokenReflection = 0.72 + (rippleWaveA * rippleWaveB) * 0.28;',
            '        reflectedEnergy += (broadReflection + brightCore) * source.w * sourceFalloff * brokenReflection;',
            '    }',
            '    }',
            '    float waterLightStrength = clamp(reflectedEnergy * wetness * 0.232 * uWaterVirtualLightStrength, 0.0, 0.12);',
            '    vec2 reflectedUv = vWaterObjectReflectionCoord.xy / max(vWaterObjectReflectionCoord.w, 0.0001);',
            '    float reflectedInside = step(0.001, reflectedUv.x) * step(0.001, reflectedUv.y) * step(reflectedUv.x, 0.999) * step(reflectedUv.y, 0.999);',
            '    float rippleNoise = waterReflectionNoise(unevenEffectWorldXZ * 0.035 + vec2(uWaterReflectionTime * 0.17, -uWaterReflectionTime * 0.11));',
            '    vec2 reflectionWarp = ((vec2(surfaceWarpA, surfaceWarpB) - 0.5) * vec2(0.010, 0.007) + vec2(sin(unevenEffectWorldXZ.y * 0.055 + uWaterReflectionTime), cos(unevenEffectWorldXZ.x * 0.049 - uWaterReflectionTime * 0.8)) * 0.0028 + (rippleNoise - 0.5) * vec2(0.0032, 0.0024)) * uWaterReflectionDistortion;',
            '    vec2 softOffset = vec2(0.0021, 0.0016) * uWaterObjectReflectionBlur;',
            '    vec2 sampleUv = clamp(reflectedUv + reflectionWarp, vec2(0.001), vec2(0.999));',
            '    vec4 reflectedCenter = texture2D(uWaterObjectReflectionMap, sampleUv) * 0.64;',
            '    vec4 reflectedBlur = reflectedCenter;',
            '    reflectedBlur += texture2D(uWaterObjectReflectionMap, sampleUv + vec2(softOffset.x, 0.0)) * 0.09;',
            '    reflectedBlur += texture2D(uWaterObjectReflectionMap, sampleUv - vec2(softOffset.x, 0.0)) * 0.09;',
            '    reflectedBlur += texture2D(uWaterObjectReflectionMap, sampleUv + vec2(0.0, softOffset.y)) * 0.09;',
            '    reflectedBlur += texture2D(uWaterObjectReflectionMap, sampleUv - vec2(0.0, softOffset.y)) * 0.09;',
            '    float objectReflectionStrength = reflectedBlur.a * reflectedInside * wetness * uWaterObjectReflectionStrength;',
            '    vec3 objectReflectionColor = reflectedBlur.rgb * vec3(0.98, 0.94, 0.96);',
            '    float unifiedSurfaceReflectionStrength = 0.0;',
            '    vec3 unifiedSurfaceReflectionColor = vec3(0.0);',
            "if(uWaterUnifiedSurfaceEnabled>.5){",
            "vec2 r=vec2(sin(worldXZ.y*.055+uWaterReflectionTime),cos(worldXZ.x*.049-uWaterReflectionTime*.8))*.0028;",
            "vec2 rg=r*120./max(uWaterUnifiedCeilingTileSize,1.);",
            "vec3 sharedSurfaceBlur = sampleUnifiedCeiling(worldXZ,rg);",
            "float fade=ceilingTransitionFade(worldXZ);",
            "unifiedSurfaceReflectionStrength=wetness*uWaterCeilingStrength*fade;",
            "unifiedSurfaceReflectionColor = max(sharedSurfaceBlur - vec3(0.016, 0.018, 0.021), vec3(0.0)) * vec3(uWaterCeilingBrightness);",
            "}",
            // Compose the ceiling as the background, then put reflected objects
            // and characters over it using their own alpha. The floor stays visible
            // through both layers, but the ceiling no longer shines through sprites.
            '    float objectLayerAlpha = clamp(objectReflectionStrength, 0.0, 1.0);',
            '    float ceilingLayerAlpha = clamp(unifiedSurfaceReflectionStrength, 0.0, 1.0);',
            '    float reflectionLayerAlpha = objectLayerAlpha + ceilingLayerAlpha * (1.0 - objectLayerAlpha);',
            '    vec3 reflectionLayerPremultiplied = objectReflectionColor * objectLayerAlpha + unifiedSurfaceReflectionColor * ceilingLayerAlpha * (1.0 - objectLayerAlpha);',
            '    float lightLayerAlpha = clamp(waterLightStrength, 0.0, 0.12);',
            '    float compositedAlpha = reflectionLayerAlpha + lightLayerAlpha * (1.0 - reflectionLayerAlpha);',
            '    float combinedStrength = clamp(compositedAlpha, 0.0, 0.40);',
            '    if (combinedStrength < 0.003) discard;',
            '    vec3 combinedPremultiplied = reflectionLayerPremultiplied + vec3(0.48, 0.56, 0.66) * lightLayerAlpha * (1.0 - reflectionLayerAlpha);',
            '    vec3 combinedColor = combinedPremultiplied / max(compositedAlpha, 0.001);',
            '    gl_FragColor = vec4(combinedColor, combinedStrength);',
            '    #include <colorspace_fragment>',
            '}'
        ].join('\n')
    });

    const mesh = new THREE.Mesh(geometry, material);
    mesh.name = 'Virtual ceiling-light reflections on wet floor';
    mesh.position.set(
        GRID_WIDTH * TILE_SIZE / 2,
        WATER_REFLECTION_PLANE_HEIGHT,
        GRID_HEIGHT * TILE_SIZE / 2
    );
    mesh.renderOrder = WATER_REFLECTION_RENDER_ORDER;
    mesh.frustumCulled = false;
    mesh.userData.excludeFromBloodReflection = true;
    mesh.userData.virtualReflectionSourceCount = WATER_REFLECTION_SOURCE_LAYOUT.length;
    scene.add(mesh);
    return { mesh, geometry, material };
}

const waterReflectionOverlay = createWaterReflectionOverlay();
updateWaterReflectionSources();

// Every torch receives its independent animation profile before gameplay starts.
// Reflection starts at the exposed lower edge of its upper-wall face, not at
// the mount point buried inside the wall mesh, so the floor can actually show it.
function getTorchReflectionAnchor(anchor) {
    const wallSegment = upperWallSegments.find(segment =>
        anchor.x >= segment.startX && anchor.x <= segment.endX &&
        anchor.z >= segment.wallStart - WALL_DIVIDER_DEPTH &&
        anchor.z <= segment.wallFaceEnd + WALL_DIVIDER_DEPTH
    );
    return new THREE.Vector3(
        anchor.x,
        WATER_REFLECTION_PLANE_HEIGHT,
        wallSegment ? wallSegment.footContactLine : anchor.z
    );
}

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
        const fixtureAnchor = new THREE.Vector3(
            anchor.x, WALL_DIVIDER_LIFT + 0.03, anchor.z
        );
        const torchReflectionAnchor = getTorchReflectionAnchor(anchor);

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
            mesh.userData.shadowAnchor = fixtureAnchor;
            scene.add(mesh);
            bloodReflectionSystem.registerObject(mesh, {
                mode: 'billboard',
                kind: 'torch',
                anchor: torchReflectionAnchor
            });
        }

        const fixture = {
            mesh,
            map,
            glowOnly,
            wallSide: anchor.wallSide,
            anchor: fixtureAnchor,
            reflectionAnchor: torchReflectionAnchor,
            glowPosition: new THREE.Vector3(),
            shadowFlicker: !glowOnly,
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
        };
        torchFixtures.push(fixture);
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

        const topmostRoomY = Math.min(...gameState.rooms.map(room => room.y));
        const gothicRoomIds = new Set(gameState.rooms
            .filter(room => room.y === topmostRoomY)
            .map(room => room.id));
        const northRoomAnchors = dungeonDecoration.getNorthWallTorchAnchors(
            gameState.grid,
            gameState.rooms,
            TILE_SIZE,
            ROOM_TORCH_NORTH_WALL_INSET
        ).filter(anchor => !gothicRoomIds.has(anchor.roomId));
        const southRoomAnchors = dungeonDecoration.getSouthWallTorchAnchors(
            gameState.grid,
            gameState.rooms,
            TILE_SIZE
        );
        const roomAnchors = [
            ...northRoomAnchors,
            ...gothicWallTorchAnchors,
            ...southRoomAnchors
        ];
        const corridorAnchors = finalCorridorTorchAnchors;

        createTorchFixtures(
            roomAnchors, roomTexture, roomAsset, rows, frameCount, frameDurationMs
        );
        createTorchFixtures(
            corridorAnchors, corridorTexture, corridorAsset, rows, frameCount, frameDurationMs
        );
        dungeonLighting.setSources([...torchFixtures, ...gothicMoonlightSources]);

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
        console.error('Could not load required wall torch atlases.', error);
        throw error;
    }
}


function updateFloorNormalLights() {
    // Keep torch specular and wet bounce active in both normal-map modes.
    const centerX = gameState.camera.x;
    const centerZ = gameState.camera.y;
    const viewHalfWidth = gameViewportWidth / (2 * ACTIVE_CAMERA_ZOOM);
    const viewHalfDepth = gameViewportHeight / (2 * ACTIVE_CAMERA_ZOOM * CAMERA_COS_PITCH);
    const reach = Math.hypot(viewHalfWidth, viewHalfDepth) +
        globalThis.DungeonLighting.CONFIG.ROOM_GLOW_SIZE_WORLD;
    const reachWithRadius = Math.sqrt(reach * reach);
    const candidates = [];

    for (const fixture of torchFixtures) {
        const position = fixture.glowPosition;
        const radius = Number(fixture.glowSizeWorld) || 0;
        if (!position || radius <= 0 ||
            !Number.isFinite(position.x) || !Number.isFinite(position.y) ||
            !Number.isFinite(position.z)) continue;

        const dx = position.x - centerX;
        const dz = position.z - centerZ;
        const distanceSquared = dx * dx + dz * dz;
        if (distanceSquared > (reachWithRadius + radius) ** 2) continue;
        candidates.push({ position, radius, fixture, player: false, distanceSquared });
    }

    candidates.sort((a, b) => a.distanceSquared - b.distanceSquared);
    const count = Math.min(candidates.length, FLOOR_NORMAL_MAX_LIGHTS);
    for (let index = 0; index < FLOOR_NORMAL_MAX_LIGHTS; index++) {
        if (index >= count) {
            floorNormalLightVectors[index].set(0, 0, 0, 0);
            floorNormalLightFlickers[index] = 0;
            continue;
        }

        const candidate = candidates[index];
        const position = candidate.position;
        floorNormalLightVectors[index].set(
            position.x, position.y, position.z, candidate.radius
        );
        const fixture = candidate.fixture;
        floorNormalLightFlickers[index] = 1 +
            Math.sin(torchAnimationClock * fixture.flickerSpeedA + fixture.flickerPhaseA) * 0.025 +
            Math.sin(torchAnimationClock * fixture.flickerSpeedB + fixture.flickerPhaseB) * 0.012;
    }
    floorNormalLightCount.value = count;
}

function updateGothicMoonlightMaterialLights() {
    const centerX = gameState.camera.x;
    const centerZ = gameState.camera.y;
    const viewHalfWidth = gameViewportWidth / (2 * ACTIVE_CAMERA_ZOOM);
    const viewHalfDepth = gameViewportHeight / (2 * ACTIVE_CAMERA_ZOOM * CAMERA_COS_PITCH);
    const viewReach = Math.hypot(viewHalfWidth, viewHalfDepth) + 260;
    const candidates = [];

    for (const source of gothicMoonlightSources) {
        const position = source.glowPosition;
        if (!position || !Number.isFinite(position.x) || !Number.isFinite(position.z)) continue;
        const dx = position.x - centerX;
        const dz = position.z - centerZ;
        const distanceSquared = dx * dx + dz * dz;
        if (distanceSquared > (viewReach + source.glowSizeWorld) ** 2) continue;
        candidates.push({ source, distanceSquared });
    }
    candidates.sort((a, b) => a.distanceSquared - b.distanceSquared);

    const count = Math.min(candidates.length, FLOOR_MOON_MAX_LIGHTS);
    for (let index = 0; index < FLOOR_MOON_MAX_LIGHTS; index++) {
        if (index >= count) {
            floorMoonLightVectors[index].set(0, 0, 0, 0);
            floorMoonLightColors[index].set(0.52, 0.67, 0.94);
            continue;
        }
        const source = candidates[index].source;
        floorMoonLightVectors[index].set(
            source.glowPosition.x,
            source.glowPosition.y,
            source.glowPosition.z,
            source.glowSizeWorld
        );
        floorMoonLightColors[index].copy(source.lightColor);
    }
    floorMoonLightCount.value = count;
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

const dungeonTorchFixturesLoad = loadDungeonTorchFixtures();

async function loadPixelLabPlayerAtlas() {
    try {
        const manifestUrl = new URL(
            './assets/Black_knight_in_black_st-Idle.json',
            window.location.href
        );
        manifestUrl.searchParams.set('v', 'player-atlas-metadata-02');
        const response = await fetch(manifestUrl.href);
        if (!response.ok) throw new Error('Atlas manifest request failed: ' + response.status);

        const manifest = await response.json();
        const atlasBuilder = globalThis.BlackKnightPlayerAtlas;
        if (!atlasBuilder?.buildAnimations) {
            throw new Error('PixelLab player atlas metadata parser was not loaded.');
        }

        // Use the four complete cardinal clips in this export. Diagonal x8 rows
        // are intentionally ignored until the complete eight-direction set exists.
        const atlas = atlasBuilder.buildAnimations(manifest, {
            idle: 180,
            run: 70,
            attack: 58,
            death: 115
        });
        const animations = atlas.animations;

        const imageUrl = new URL(atlas.imagePath, manifestUrl);
        imageUrl.searchParams.set('v', 'player-atlas-image-02');
        const atlasTexture = await new Promise((resolve, reject) => {
            new THREE.TextureLoader().load(imageUrl.href, resolve, undefined, reject);
        });

        if (atlasTexture.image.width !== atlas.sheetWidth ||
            atlasTexture.image.height !== atlas.sheetHeight) {
            atlasTexture.dispose();
            throw new Error('PixelLab PNG dimensions do not match the JSON manifest.');
        }

        if (atlas.artworkWidth !== PLAYER_ARTWORK_SIZE ||
            atlas.artworkHeight !== PLAYER_ARTWORK_SIZE) {
            atlasTexture.dispose();
            throw new Error('PixelLab character artwork must be 64x64 for the configured 2x pixel scale.');
        }

        configureSpriteTexture(atlasTexture);
        const previousTexture = playerTexture;
        playerTexture = atlasTexture;
        playerMaterial.map = atlasTexture;
        playerMaterial.needsUpdate = true;
        gameState.player.animations = animations;

        // The export uses padded 92px cells around a 64px character. Keep the
        // visible feet aligned to the existing world anchor and preserve scale.
        const spriteWidth = atlas.cellWidth * PIXEL_ART_SCALE / CAMERA_ZOOM;
        const spriteHeight = atlas.cellHeight * PIXEL_ART_SCALE / CAMERA_ZOOM;
        const previousGeometry = playerSprite.geometry;
        playerSprite.geometry = new THREE.PlaneGeometry(spriteWidth, spriteHeight);
        playerSprite.userData.baseY =
            atlas.artworkHeight * PIXEL_ART_SCALE / (2 * CAMERA_ZOOM);
        playerSprite.userData.directionalAtlas = true;
        previousGeometry.dispose();

        const activeAnimation = animations[gameState.player.currentAnimation] || animations.idle;
        const activeFrames = activeAnimation.byDirection?.[gameState.player.direction] ||
            activeAnimation.frames;
        if (gameState.player.currentFrame >= activeFrames.length) {
            gameState.player.currentFrame = Math.max(0, activeFrames.length - 1);
        }
        gameState.player.animTime = 0;
        updatePlayerSprite();

        if (previousTexture && previousTexture !== atlasTexture) previousTexture.dispose();

        console.info('Loaded PixelLab Black Knight atlas:', {
            directions: atlas.directions,
            idleFrames: animations.idle.length,
            runFrames: animations.run.length,
            attackFrames: animations.attack.length,
            deathFrames: animations.death.length,
            cellWidth: atlas.cellWidth,
            cellHeight: atlas.cellHeight
        });
    } catch (error) {
        console.error('Could not load required PixelLab player atlas.', error);
        throw error;
    }
}
const playerAtlasLoad = loadPixelLabPlayerAtlas();

const portalGroup=new THREE.Group();
let portalSealMesh=null;
let portalRingMaterial=null;
function setPortalSealed(sealed){
 gameState.portalSealed=Boolean(sealed);
 if(portalSealMesh)portalSealMesh.visible=gameState.portalSealed;
 if(portalRingMaterial)portalRingMaterial.color.setHex(gameState.portalSealed?0x4b6b78:0xb66bff);
}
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
    const sealMaterial=new THREE.MeshBasicMaterial({
        color:0x07131a,transparent:true,opacity:0.94,depthWrite:false,side:THREE.DoubleSide
    });
    portalSealMesh=new THREE.Mesh(
        new THREE.CircleGeometry(WORLD_SCALE.PORTAL_RING_RADIUS*0.84,48),sealMaterial
    );
    portalSealMesh.rotation.x=-Math.PI/2;
    portalSealMesh.position.y=WORLD_SCALE.PORTAL_RING_Y;
    portalGroup.add(portalSealMesh);
    portalRingMaterial=new THREE.MeshBasicMaterial({color:0x4b6b78});
    const ring=new THREE.Mesh(new THREE.TorusGeometry(
        WORLD_SCALE.PORTAL_RING_RADIUS,WORLD_SCALE.PORTAL_RING_TUBE,10,48
    ),portalRingMaterial);
    ring.rotation.x=Math.PI/2;
    ring.position.y=WORLD_SCALE.PORTAL_RING_Y;
    portalGroup.add(ring);
    setPortalSealed(gameState.portalSealed);
    portalGroup.position.set(gameState.portal.x,0,gameState.portal.y);
    scene.add(portalGroup);
}

function updateCamera(animationDeltaMs = 0) {
    const p=gameState.player;
    const worldWidth=GRID_WIDTH*TILE_SIZE, worldDepth=GRID_HEIGHT*TILE_SIZE;
    const viewWidth=gameViewportWidth/ACTIVE_CAMERA_ZOOM;
    const viewDepth=gameViewportHeight/(ACTIVE_CAMERA_ZOOM*CAMERA_COS_PITCH);
    const tx = skyOnlyMode
        ? skyPreviewTargetX
        : Math.max(viewWidth / 2, Math.min(worldWidth - viewWidth / 2, p.x + p.width / 2));
    const halfViewDepth = viewDepth / 2;
    const gothicCameraFraming = dungeonWalls.getGothicCameraFraming(
        upperWallSegments,
        p,
        halfViewDepth,
        TILE_SIZE
    );
    const requestedTargetZ = p.y + p.height / 2 -
        gothicCameraFraming.lookAhead;
    const tz = skyOnlyMode
        ? skyPreviewTargetZ
        : Math.max(
            gothicCameraFraming.minTargetZ,
            Math.min(worldDepth - halfViewDepth, requestedTargetZ)
        );
    gameState.camera.x=tx; gameState.camera.y=tz;
    camera.position.set(tx,CAMERA_HEIGHT,tz+CAMERA_DEPTH);
    camera.lookAt(tx,0,tz);
    skyMoon.update(tx,tz,animationDeltaMs,skyOnlyMode);
    camera.updateMatrixWorld();
    const moonCloudLightPosition = skyMoon.getWorldPosition?.(skyCloudsMoonPosition) || null;
    skyClouds.update(tx,tz,animationDeltaMs,moonCloudLightPosition);
    skyStars.update(tx,tz,animationDeltaMs,renderer.getPixelRatio());
    skyStructures.update(tx,tz,animationDeltaMs,renderer.getPixelRatio());
    skyPhenomena.update(tx,tz,animationDeltaMs,renderer.getPixelRatio());
}
let webglContextLost = false;

function resizeGame(forceRefresh = false) {
    if (webglContextLost) return false;

    const dprChanged = syncRenderPixelRatioToDevice();
    const viewport = readGameViewportSize();
    const sizeChanged = Math.abs(viewport.width - gameViewportWidth) > 0.5 ||
        Math.abs(viewport.height - gameViewportHeight) > 0.5;
    if (!sizeChanged && !dprChanged && !forceRefresh) return false;

    gameViewportWidth = viewport.width;
    gameViewportHeight = viewport.height;
    // setSize expects CSS/logical pixels and applies the active pixel ratio itself.
    // Passing drawing-buffer pixels to setViewport would multiply DPR twice on F11.
    renderer.resetState?.();
    renderer.setRenderTarget(null);
    renderer.setSize(gameViewportWidth, gameViewportHeight, false);
    // Three.js setViewport/setScissor use logical CSS pixels and apply DPR internally.
    // Reassert both after fullscreen transitions to avoid stale drawing-buffer bounds.
    renderer.setViewport(0, 0, gameViewportWidth, gameViewportHeight);
    renderer.setScissor(0, 0, gameViewportWidth, gameViewportHeight);
    renderer.setScissorTest(false);
    camera.left = -gameViewportWidth / (2 * ACTIVE_CAMERA_ZOOM);
    camera.right = gameViewportWidth / (2 * ACTIVE_CAMERA_ZOOM);
    camera.top = gameViewportHeight / (2 * ACTIVE_CAMERA_ZOOM);
    camera.bottom = -gameViewportHeight / (2 * ACTIVE_CAMERA_ZOOM);
    camera.updateProjectionMatrix();
    updateCamera(0);
    dungeonLighting.invalidateViewport();
    bloodReflectionSystem.invalidate();
    // Rebuild the torch, dungeon-coverage and character-shadow masks immediately.
    dungeonLighting.update(torchAnimationClock);
    gameState.lastTime = performance.now();
    return true;
}

let viewportResizeScheduled = false;
let viewportRefreshRequested = false;

const VIEWPORT_SETTLE_MIN_MS = 350;
const VIEWPORT_SETTLE_MIN_FRAMES = 18;
const VIEWPORT_SETTLE_STABLE_FRAMES = 6;
const VIEWPORT_SETTLE_MAX_FRAMES = 120;

function scheduleViewportResize(forceRefresh = false) {
    viewportRefreshRequested = viewportRefreshRequested || forceRefresh === true;
    if (viewportResizeScheduled) return;
    viewportResizeScheduled = true;

    // F11 can notify the page before Chrome has finished resizing its viewport.
    // Require both a sustained stable size and a short settling window; a second
    // F11 press must never be needed to finish synchronizing the renderer.
    const settleStartedAt = performance.now();
    let previousWidth = 0;
    let previousHeight = 0;
    let stableFrameCount = 0;
    let checkedFrameCount = 0;

    const settleViewport = () => {
        const viewport = readGameViewportSize();
        const isStable = Math.abs(viewport.width - previousWidth) <= 0.5 &&
            Math.abs(viewport.height - previousHeight) <= 0.5;

        stableFrameCount = isStable ? stableFrameCount + 1 : 0;
        previousWidth = viewport.width;
        previousHeight = viewport.height;
        checkedFrameCount++;

        const enoughTimeElapsed =
            performance.now() - settleStartedAt >= VIEWPORT_SETTLE_MIN_MS;
        const viewportSettled =
            checkedFrameCount >= VIEWPORT_SETTLE_MIN_FRAMES &&
            stableFrameCount >= VIEWPORT_SETTLE_STABLE_FRAMES &&
            enoughTimeElapsed;

        if (!viewportSettled && checkedFrameCount < VIEWPORT_SETTLE_MAX_FRAMES) {
            window.requestAnimationFrame(settleViewport);
            return;
        }

        viewportResizeScheduled = false;
        const forceRefreshNow = viewportRefreshRequested;
        viewportRefreshRequested = false;
        resizeGame(forceRefreshNow);

        // Catch a late browser-chrome/fullscreen layout commit that lands just
        // after the settling window. ResizeObserver will handle any later change.
        window.requestAnimationFrame(() => {
            const finalViewport = readGameViewportSize();
            if (Math.abs(finalViewport.width - gameViewportWidth) > 0.5 ||
                Math.abs(finalViewport.height - gameViewportHeight) > 0.5) {
                scheduleViewportResize(true);
            }
        });
    };

    window.requestAnimationFrame(settleViewport);
}

function handleBrowserFullscreenKey(event) {
    if (event.code !== 'F11' || event.repeat) return;
    scheduleViewportResize(true);
}
window.addEventListener('keydown', handleBrowserFullscreenKey, true);
window.addEventListener('keyup', handleBrowserFullscreenKey, true);

window.addEventListener('resize', () => scheduleViewportResize(true), { passive: true });
window.addEventListener('orientationchange', () => scheduleViewportResize(true), { passive: true });
document.addEventListener('fullscreenchange', () => scheduleViewportResize(true), { passive: true });
document.addEventListener('webkitfullscreenchange', () => scheduleViewportResize(true), { passive: true });
window.screen?.orientation?.addEventListener?.('change', () => scheduleViewportResize(true), { passive: true });
window.visualViewport?.addEventListener('resize', () => scheduleViewportResize(true), { passive: true });
window.visualViewport?.addEventListener('scroll', () => scheduleViewportResize(true), { passive: true });

const gameContainer = canvas.parentElement;
if (typeof ResizeObserver === 'function' && gameContainer) {
    const gameViewportObserver = new ResizeObserver(() => scheduleViewportResize(true));
    gameViewportObserver.observe(gameContainer);
    gameViewportObserver.observe(canvas);
}

function refreshGraphicsAfterPageResume() {
    if (document.hidden || webglContextLost) return;
    // Do not simulate a large time jump after the browser has suspended RAF.
    gameState.lastTime = performance.now();
    scheduleViewportResize(true);
}

window.addEventListener('pageshow', refreshGraphicsAfterPageResume, { passive: true });
document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refreshGraphicsAfterPageResume();
});

canvas.addEventListener('webglcontextlost', event => {
    // Three.js can restore its renderer only when the browser is allowed to
    // restore this context. Keep the game loop alive but pause GPU work.
    event.preventDefault();
    webglContextLost = true;
    console.warn('[Black Knight] WebGL context lost; waiting for browser recovery.');
}, false);

canvas.addEventListener('webglcontextrestored', () => {
    webglContextLost = false;
    gameState.lastTime = performance.now();
    // Rebuild size-dependent masks and the offscreen reflection capture even
    // when the CSS viewport itself did not change.
    scheduleViewportResize(true);
    console.info('[Black Knight] WebGL context restored; refreshing render resources.');
}, false);

function watchDevicePixelRatio() {
    if (typeof window.matchMedia !== 'function') return;
    const resolutionQuery = window.matchMedia(
        `(resolution: ${window.devicePixelRatio || 1}dppx)`
    );
    const handleResolutionChange = () => {
        resolutionQuery.removeEventListener?.('change', handleResolutionChange);
        resolutionQuery.removeListener?.(handleResolutionChange);
        scheduleViewportResize();
        watchDevicePixelRatio();
    };
    if (typeof resolutionQuery.addEventListener === 'function') {
        resolutionQuery.addEventListener('change', handleResolutionChange, { once: true });
    } else {
        resolutionQuery.addListener?.(handleResolutionChange);
    }
}

watchDevicePixelRatio();
resizeGame();
// Re-check after the first browser layout pass; mobile viewport units can settle
// after the module has already initialized the renderer.
scheduleViewportResize(true);
// Select ceiling texture from each puddle's own room/corridor tile.
updateWaterReflectionSources();
updatePlayerSprite();
updateCharacterDepthOrder();

// Input Handlers
window.addEventListener('keydown', (e) => {
    if (e.code === 'Escape' && gameState.running) {
        e.preventDefault();
        if (!e.repeat) {
            if (gamePaused) {
                if (!settingsScreen.classList.contains('hidden')) {
                    gameSfx.play('menuBack');
                    settingsScreen.classList.add('hidden');
                    mainMenuOptions.classList.remove('hidden');
                } else {
                    resumeGame();
                }
            } else {
                pauseGame();
            }
        }
        return;
    }
    if (gamePaused) return;
    if (e.code === 'KeyM') {
        e.preventDefault();
        if (!e.repeat) setSurfaceMaterialMapsEnabled(!surfaceMaterialMapsEnabled);
        return;
    }
    if (e.code === 'KeyN') {
        e.preventDefault();
        if (!e.repeat) setFloorNormalMappingEnabled(!floorNormalMappingEnabled);
        return;
    }
    if (e.code === 'F3') {
        e.preventDefault();
        if (!e.repeat) {
            debugVisible = !debugVisible;
            debugPanel.classList.toggle('hidden', !debugVisible);
            updatePlayerSprite();
            updateCombatDebug();
            refreshDebugPanel();
        }
        return;
    }
    gameState.keys[e.code] = true;
    const key = typeof e.key === 'string' ? e.key.toLowerCase() : '';
    if (key) gameState.keys[key] = true;
    const player = gameState.player;
    if (e.code === 'Space' && !e.repeat && !player.isShielding) {
        requestPlayerAttack(player);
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

function saveGameSettings() {
    try {
        window.localStorage.setItem(GAME_SETTINGS_STORAGE_KEY, JSON.stringify({
            musicVolume,
            soundVolume,
            resolutionMode: selectedGameResolutionMode
        }));
    } catch (_) {
        // Storage can be unavailable in private or restricted browser contexts.
    }
}

function applyMusicVolume(value, persist = true) {
    musicVolume = clampSettingVolume(value, musicVolume);
    menuMusicPlayer.setVolume(musicVolume);
    gameMusicPlayer.setVolume(musicVolume);
    if (musicVolumeInput) musicVolumeInput.value = String(Math.round(musicVolume * 100));
    if (musicVolumeOutput) musicVolumeOutput.textContent = Math.round(musicVolume * 100) + '%';
    if (persist) saveGameSettings();
}

function applySoundVolume(value, persist = true) {
    soundVolume = clampSettingVolume(value, soundVolume);
    gameSfx.setVolume(soundVolume);
    knightAudio.setVolume(Math.min(1, soundVolume * (0.96 / 0.58)));
    if (soundVolumeInput) soundVolumeInput.value = String(Math.round(soundVolume * 100));
    if (soundVolumeOutput) soundVolumeOutput.textContent = Math.round(soundVolume * 100) + '%';
    if (persist) saveGameSettings();
}

function applyGameResolutionMode(mode, persist = true) {
    selectedGameResolutionMode = mode === 'x1' ? 'x1' : 'x2';
    ACTIVE_CAMERA_ZOOM = inputControls.isMobileDevice
        ? MOBILE_CAMERA_ZOOM
        : (selectedGameResolutionMode === 'x1' ? MOBILE_CAMERA_ZOOM : CAMERA_ZOOM);
    gameState.camera.zoom = ACTIVE_CAMERA_ZOOM;
    if (resolutionModeInput) resolutionModeInput.value = selectedGameResolutionMode;
    if (resolutionModeOutput) {
        resolutionModeOutput.textContent = selectedGameResolutionMode === 'x1' ? '×1' : '×2';
    }
    resizeGame(true);
    if (persist) saveGameSettings();
}

function initializeGameSettingsControls() {
    applyMusicVolume(musicVolume, false);
    applySoundVolume(soundVolume, false);
    if (resolutionSettingRow) resolutionSettingRow.hidden = inputControls.isMobileDevice;
    if (mobileStickSettings) mobileStickSettings.hidden = !inputControls.isMobileDevice;
    if (resolutionModeInput) resolutionModeInput.value = selectedGameResolutionMode;
    if (resolutionModeOutput) {
        resolutionModeOutput.textContent = selectedGameResolutionMode === 'x1' ? '×1' : '×2';
    }
}

function showMainMenuOptions() {
    settingsScreen.classList.add('hidden');
    mainMenuOptions.classList.remove('hidden');
}

const PLAYER_PIT_FALL_DURATION_MS = 920;

function beginPlayerPitFall(timestamp, trapHit = null) {
    const p = gameState.player;
    if (!p || p.isDead || p.isFalling) return false;
    p.isDead = true;
    p.isFalling = true;
    p.canReceiveDamage = false;
    p.pitFallElapsedMs = 0;
    p.pitFallProgress = 0;
    p.pitFallDepth = 0;
    p.pitFallHidden = false;
    p.pitFallStartX = p.x;
    p.pitFallStartY = p.y;
    p.pitFallTargetX = Number.isInteger(trapHit?.tileX)
        ? trapHit.tileX * TILE_SIZE + (TILE_SIZE - p.width) / 2
        : p.x;
    p.pitFallTargetY = Number.isInteger(trapHit?.tileY)
        ? trapHit.tileY * TILE_SIZE + (TILE_SIZE - p.height) / 2
        : p.y;
    p.currentAnimation = 'death';
    p.currentFrame = 0;
    p.animTime = 0;
    p.vx = 0;
    p.vy = 0;
    p.isAttacking = false;
    p.queuedAttack = false;
    p.isShielding = false;
    gameState.keys = {};
    inputControls.setGameplayActive(false);
    pauseButton.classList.add('hidden');
    gameSfx.play('pitFall');
    return true;
}

function updatePlayerPitFall(p, dt, timestamp) {
    if (!p?.isFalling) return false;
    p.pitFallElapsedMs = Math.min(
        PLAYER_PIT_FALL_DURATION_MS,
        (Number(p.pitFallElapsedMs) || 0) + Math.max(0, dt)
    );
    const progress = p.pitFallElapsedMs / PLAYER_PIT_FALL_DURATION_MS;
    const easedCentering = progress * progress * (3 - 2 * progress);
    p.pitFallProgress = progress;
    p.x = p.pitFallStartX + (p.pitFallTargetX - p.pitFallStartX) * easedCentering;
    p.y = p.pitFallStartY + (p.pitFallTargetY - p.pitFallStartY) * easedCentering;
    // Accelerating gravity-like descent in world Y; the sprite is depth-tested
    // against the shaft and fades only during the final part of the fall.
    p.pitFallDepth = TILE_SIZE * 3.8 * progress * progress;
    const fallAnimation = p.animations?.death;
    const fallFrames = fallAnimation?.byDirection?.[p.direction]?.length ||
        fallAnimation?.frames?.length || 0;
    if (fallAnimation && fallFrames > 1) {
        p.animTime += dt;
        while (p.animTime >= fallAnimation.speed && p.currentFrame < fallFrames - 1) {
            p.animTime -= fallAnimation.speed;
            p.currentFrame++;
        }
    }
    if (progress >= 1) {
        p.pitFallHidden = true;
        p.isFalling = false;
        p.hp = 0;
        p.currentAnimation = 'death';
        p.currentFrame = 0;
        p.animTime = 0;
        knightAudio.play('playerDeath');
        beginPlayerDeathSequence(timestamp);
    }
    return true;
}

function beginPlayerDeathSequence(timestamp) {
    if (deathFlow.getState() !== 'idle' || !deathFlow.begin(timestamp)) return false;
    gameState.keys = {};
    gameState.player.vx = 0;
    gameState.player.vy = 0;
    gameState.player.isAttacking = false;
    gameState.player.queuedAttack = false;
    gameState.player.isShielding = false;
    inputControls.setGameplayActive(false);
    pauseButton.classList.add('hidden');
    return true;
}

function showPlayerDeathScreen() {
    if (skyOnlyMode) setSkyOnlyMode(false);
    gamePaused = true;
    gameState.running = false;
    gameState.keys = {};
    inputControls.setGameplayActive(false);
    gameSfx.stopAll();
    gameMusicPlayer.pause();
    hud.classList.add('hidden');
    pauseButton.classList.add('hidden');
    debugPanel.classList.add('hidden');
    debugVisible = false;
    mainMenuOptions.classList.add('hidden');
    settingsScreen.classList.add('hidden');
    deathTitleWrap.classList.add('hidden');
    deathMenuOptions.classList.add('hidden');
    menuScreen.classList.add('death-transition');
    menuScreen.classList.remove('hidden');
    menuScreen.inert = false;
    menuScreen.setAttribute('aria-hidden', 'false');
    ensureMenuRenderer().then(() => {
        if (menuScreen.classList.contains('death-transition')) {
            menuScreen.dispatchEvent(new Event('blackknight:death-screen'));
        }
    });
    menuMusicPlayer.start();
}

function revealPlayerDeathMenu() {
    deathTitleWrap.classList.remove('hidden');
    deathMenuOptions.classList.remove('hidden');
}

function returnToMainMenuFromDeath() {
    deathFlow.reset();
    gamePaused = false;
    mainMenuRequiresFreshRun = true;
    menuScreen.classList.remove('death-transition');
    menuScreen.dispatchEvent(new Event('blackknight:death-screen-reset'));
    deathTitleWrap.classList.add('hidden');
    deathMenuOptions.classList.add('hidden');
    settingsScreen.classList.add('hidden');
    resumeBtn.classList.add('hidden');
    startBtn.classList.remove('hidden');
    settingsBtn.classList.remove('hidden');
    mainMenuOptions.classList.remove('hidden');
    menuScreen.classList.remove('hidden');
    menuScreen.inert = false;
    menuScreen.setAttribute('aria-hidden', 'false');
    menuMusicPlayer.start();
}

function pauseGame() {
    if (!gameState.running || gamePaused) return false;
    if (skyOnlyMode) setSkyOnlyMode(false);
    gamePaused = true;
    if (debugVisible) {
        debugVisible = false;
        debugPanel.classList.add('hidden');
        updateCombatDebug();
    }
    gameState.lastTime = performance.now();
    gameState.keys = {};
    gameState.player.vx = 0;
    gameState.player.vy = 0;
    inputControls.setGameplayActive(false);
    gameSfx.stopAll();
    knightAudio.stop();
    gameMusicPlayer.pause();

    hud.classList.add('hidden');
    pauseButton.classList.add('hidden');
    resumeBtn.classList.remove('hidden');
    startBtn.classList.add('hidden');
    showMainMenuOptions();
    menuScreen.classList.remove('hidden');
    menuScreen.inert = false;
    menuScreen.setAttribute('aria-hidden', 'false');
    menuMusicPlayer.start();
    gameSfx.play('menuOpen');
    return true;
}

function resumeGame() {
    if (!gameState.running || !gamePaused) return false;
    gamePaused = false;
    gameState.lastTime = performance.now();
    gameState.keys = {};
    gameState.player.vx = 0;
    gameState.player.vy = 0;
    resumeBtn.classList.add('hidden');
    startBtn.classList.remove('hidden');
    menuScreen.classList.add('hidden');
    menuScreen.inert = true;
    menuScreen.setAttribute('aria-hidden', 'true');
    hud.classList.remove('hidden');
    pauseButton.classList.remove('hidden');
    inputControls.setGameplayActive(true);
    menuMusicPlayer.stop();
    if (!gameMusicPlayer.resume()) gameMusicPlayer.start();
    gameSfx.play('menuConfirm');
    return true;
}

initializeGameSettingsControls();
musicVolumeInput?.addEventListener('input', () => applyMusicVolume(Number(musicVolumeInput.value) / 100));
soundVolumeInput?.addEventListener('input', () => applySoundVolume(Number(soundVolumeInput.value) / 100));
resolutionModeInput?.addEventListener('change', () => applyGameResolutionMode(resolutionModeInput.value));

settingsBtn.addEventListener('click', () => {
    gameSfx.play('menuConfirm');
    mainMenuOptions.classList.add('hidden');
    settingsScreen.classList.remove('hidden');
});

backBtn.addEventListener('click', () => {
    gameSfx.play('menuBack');
    showMainMenuOptions();
});

resumeBtn.addEventListener('click', resumeGame);
pauseButton.addEventListener('click', pauseGame);

deathRestartBtn.addEventListener('click', () => {
    gameSfx.play('menuConfirm');
    window.location.replace(createSameSeedRestartUrl(
        window.location.href,
        gameState.dungeonSeed,
        resolveLevelNumber(window.location.search)
    ));
});

deathMainMenuBtn.addEventListener('click', () => {
    gameSfx.play('menuBack');
    returnToMainMenuFromDeath();
});

startBtn.addEventListener('click', () => {
    gameSfx.play('menuConfirm');
    if (mainMenuRequiresFreshRun) {
        window.location.replace(createSameSeedRestartUrl(
            window.location.href,
            makeFreshDungeonSeed(),
            1
        ));
        return;
    }
    inputControls.requestImmersiveMode();
    gamePaused = false;
    resumeBtn.classList.add('hidden');
    startBtn.classList.remove('hidden');
    menuScreen.classList.add('hidden');
    menuScreen.inert = true;
    menuScreen.setAttribute('aria-hidden', 'true');
    hud.classList.remove('hidden');
    pauseButton.classList.remove('hidden');
    gameState.running = true;
    gameState.lastTime = performance.now();
    inputControls.setGameplayActive(true);
    startGameMusic();
    knightAudio.play('dungeonIntro');
});

// Update logic
function update(timestamp) {
    if (!gameState.running || gamePaused) return;

    let dt = timestamp - gameState.lastTime;
    gameState.lastTime = timestamp;
    dt = Math.min(dt, 100);

    // The browser benchmark isolates the real blood simulation from unrelated
    // AI, lighting and WebGL work so virtual-GPU scheduling cannot distort it.
    if (skyOnlyMode) {
        // Freeze gameplay and keep only the sky animation/camera alive for visual inspection.
        updateCamera(dt);
        return;
    }

    if (BLOOD_TEST_SKIP_RENDER) {
        if (bloodTestSession) bloodTestSession.simulatedElapsedMs += dt;
        const bloodEffectsStart = performance.now();
        updateBloodEffects(dt);
        bloodPerfLastFrameBloodEffectsCpuMs = performance.now() - bloodEffectsStart;
        return;
    }

    const p = gameState.player;
    if (p.isFalling) {
        updatePlayerPitFall(p, dt, timestamp);
        updateCamera(dt);
        dungeonBeamRuntime.update(camera);
        updatePlayerSprite();
        updateCharacterDepthOrder();
        return;
    }
    const inputMovement = inputControls.update(dt);
    if (inputControls.consumeAttackPress()) requestPlayerAttack(p, inputMovement);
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
        p.vx = inputMovement.x;
        p.vy = inputMovement.y;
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
        if (p.isDead) {
            if (p.currentAnimation !== 'death') {
                p.currentAnimation = 'death';
                p.currentFrame = 0;
                p.animTime = 0;
            }
            p.isAttacking = false;
            p.queuedAttack = false;
        } else {
            p.currentAnimation = p.isShielding
                ? 'shield'
                : (p.isAttacking ? 'attack' : 'idle');
        }
    }

    // Animation Update — new atlas clips are stored in byDirection, not frames.
    const anim = p.animations[p.currentAnimation];
    const animationDirection = diagonalAttackExperimentEnabled &&
        p.currentAnimation === 'attack'
        ? (p.attackFrameDirection || p.direction)
        : p.direction;
    const directionalFrames = anim?.byDirection?.[animationDirection];
    const frameList = directionalFrames?.length ? directionalFrames : anim?.frames;
    const frameCount = frameList?.length || 0;
    if (anim && frameCount > 0) {
        const completedDeathClip = p.isDead &&
            p.currentAnimation === 'death' &&
            p.currentFrame >= frameCount - 1;
        if (!completedDeathClip) {
            p.animTime += dt;
            if (p.animTime >= anim.speed) {
                p.currentFrame++;
                if (p.currentFrame >= frameCount) {
                    if (p.isDead && p.currentAnimation === 'death') {
                        // Death is a one-shot animation; hold the final fallen pose.
                        p.currentFrame = frameCount - 1;
                        p.animTime = 0;
                    } else {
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
                    }
                } else {
                    p.animTime -= anim.speed;
                }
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

    // Mechanical wall darts update independently from the floor grid. Their swept collision
    // catches fast projectiles even when they cross the player between rendered frames.
    const wallDartHits = wallDartRuntime.update(dt, p);
    for (const hit of wallDartHits) {
        const damage = combatSystem.applyDamage(p, hit.damage);
        if (!damage.applied) continue;
        knightAudio.play(damage.killed ? 'playerDeath' : 'playerDamage');
        if (!damage.killed) gameSfx.play('playerHurt');
        const wallDartBloodSource = {
            x: hit.x - 4,
            y: hit.z - 4,
            width: 8,
            height: 8
        };
        const wallDartBloodOptions = { count: 4, intensity: 0.92 };
        spawnBloodBurst(p, wallDartBloodSource, wallDartBloodOptions);
        if (damage.killed) beginPlayerDeathSequence(timestamp);
    }

    // A falling floor is lethal: the player must leave before the plate completes its collapse.
    const fallingFloorHits = fallingFloorRuntime.update(dt, p);
    if (fallingFloorHits.length && !p.isDead) {
        beginPlayerPitFall(timestamp, fallingFloorHits[0]);
    }

    // Resolve hitboxes after advancing the visible animation frame.
    const attackHitboxDirection = diagonalAttackExperimentEnabled
        ? (p.attackDirection || p.direction)
        : p.direction;
    const attackAnimationDirection = diagonalAttackExperimentEnabled
        ? (p.attackFrameDirection || p.direction)
        : p.direction;
    const playerAttackFrameCount =
        p.animations.attack.byDirection?.[attackAnimationDirection]?.length ||
        p.animations.attack.length ||
        p.animations.attack.frames?.length || 0;
    const playerAttackActive = p.isAttacking &&
        combatSystem.isAttackFrameActive(p.currentFrame, playerAttackFrameCount);
    const playerAttackHitbox = playerAttackActive
        ? combatSystem.createDirectionalAttackHitbox(
            p, attackHitboxDirection, p.hitboxes.attack
        )
        : null;

    portalBossEffects.update(dt);
    for (const monster of gameState.monsters) {
        const isGhost = monster.presetId === ghostAI.PRESET.id;
        const isBoss = monster.presetId === crystalPenitentAI.PRESET.id;
        const world = {
            tileSize: TILE_SIZE,
            grid: gameState.monsterGrid,
            collision: dungeonCollision,
            upperWallSegments,
            epsilon: COLLISION_EPSILON,
            combat: combatSystem
        };
        if (isBoss) world.room = gameState.portalRoom;

        const aiResult = isGhost
            ? ghostAI.updateGhost(monster, p, dt, world)
            : (isBoss
                ? crystalPenitentAI.updateBoss(monster, p, dt, world)
                : monsterAI.updateMonster(monster, p, dt, world));

        if (isBoss) {
            if (aiResult.awakened) {
                spawnBossReinforcements(monster, p);
                gameSfx.play('penitentWake');
                gameSfx.play('penitentPresence', { gain: 0.62 });
            }
            if (aiResult.presenceSound) gameSfx.play('penitentPresence', { gain: 0.34 });
            if (aiResult.stepSound) gameSfx.play('penitentStep');
            if (aiResult.enteredEnrage) gameSfx.play('penitentEnrage');
            if (aiResult.slamStarted) {
                portalBossEffects.beginTell({
                    x: aiResult.slamCenterX,
                    y: aiResult.slamCenterY,
                    radius: aiResult.slamRadius,
                    durationMs: 1000
                });
                gameSfx.play('penitentSlamCharge');
            }
            if (aiResult.slideStarted) {
                portalBossEffects.beginSlide(aiResult.slidePath);
                gameSfx.play('penitentPunchWhoosh', { gain: 0.9 });
            }
            if (aiResult.slideTravelStarted) gameSfx.play('penitentPunchWhoosh', { gain: 0.75 });
            if (aiResult.slideFinisherStarted) {
                portalBossEffects.finishSlide();
                gameSfx.play('penitentPunchWhoosh');
            }

            // Advance the actual atlas frame before resolving frame-locked attacks.
            updateMonsterSprite(monster, dt);
            if (!monster.isDead) {
                const comboAttack = crystalPenitentAI.getComboAttack(monster, p, world);
                if (comboAttack) {
                    aiResult.attackHitbox = comboAttack.attackHitbox;
                    aiResult.attackHitIndex = comboAttack.attackHitIndex;
                    aiResult.attackDamage = comboAttack.attackDamage;
                    monster.comboDebugFrame = monster.currentFrame;
                    monster.comboDebugHitIndex = comboAttack.attackHitIndex;
                    monster.comboDebugHitbox = comboAttack.attackHitbox;
                    monster.comboDebugIntersects = combatSystem.intersects(
                        comboAttack.attackHitbox,
                        combatSystem.getBodyHitbox(p)
                    );
                    if (comboAttack.soundStarted) gameSfx.play('penitentPunchWhoosh');
                }
                const slideLane = crystalPenitentAI.getSlideLane(monster);
                if (slideLane) portalBossEffects.updateSlide(slideLane);

                const slamImpact = crystalPenitentAI.resolveSlamImpact(monster);
                if (slamImpact) {
                    portalBossEffects.beginWave(slamImpact);
                    gameSfx.play('penitentSlamImpact');
                    gameSfx.play('penitentWave', { gain: 0.88 });
                    gameSfx.play('penitentShards', { gain: 0.66 });
                }
            }
        }

        if (isGhost && aiResult.fireProjectile) spawnGhostBolt(monster);
        if (isGhost && aiResult.dissolved && !monster.dissolved) {
            monster.dissolved = true;
            if (monster.visual) monster.visual.sprite.visible = false;
        }

        if (playerAttackHitbox && !monster.isDead &&
            (!isGhost || ghostAI.getVisualOpacity(monster) > 0.35) &&
            !p.attackHitTargets.has(monster.id) &&
            combatSystem.intersects(playerAttackHitbox, combatSystem.getBodyHitbox(monster))) {
            const damage = combatSystem.applyDamage(monster, p.attackDamage);
            if (damage.applied) {
                gameSfx.play('swordImpact');
                p.attackHitTargets.add(monster.id);
                if (isGhost) {
                    if (damage.killed) {
                        ghostAI.beginDissolve(monster);
                        gameSfx.play('ghostDissolve');
                        spawnGhostDissolveParticles(monster);
                    } else {
                        ghostAI.interruptOnHit(monster, p);
                        gameSfx.play('ghostHit');
                    }
                } else if (isBoss) {
                    // Boss attack tells must not be cancelled by the skeleton's generic hit-stun.
                    crystalPenitentAI.provoke(monster, p);
                    gameSfx.play('penitentHit');
                    if (damage.killed) {
                        portalBossEffects.cancelTell();
                        portalBossEffects.cancelSlide();
                        gameSfx.play('penitentDeath');
                        setPortalSealed(false);
                    }
                } else {
                    gameSfx.play('skeletonHit');
                    if (!damage.killed) monsterAI.applyHitStun(monster, p);
                    const deathProfile = BLOOD_PERF_ENABLED && damage.killed ? {
                        monsterId: monster.id ?? null,
                        dropsBefore: bloodDrops.length,
                        stainsBefore: bloodStains.length,
                        hitBurst: {},
                        deathBurst: {},
                        puddle: {}
                    } : null;
                    const hitBurstStart = deathProfile ? performance.now() : 0;
                    spawnBloodBurst(monster, p, {}, deathProfile?.hitBurst);
                    if (deathProfile) {
                        deathProfile.hitBurstMs = performance.now() - hitBurstStart;
                    }
                    if (damage.killed) {
                        gameSfx.play('skeletonDeath');
                        knightAudio.playRandomKill();
                        const deathBurstStart = performance.now();
                        spawnBloodBurst(monster, p, { count: 8, intensity: 1.28 }, deathProfile?.deathBurst);
                        if (deathProfile) {
                            deathProfile.deathBurstMs = performance.now() - deathBurstStart;
                            deathProfile.puddle = {};
                        }
                        const deathMarkStart = performance.now();
                        createDeathBloodMark(monster, deathProfile?.puddle ?? null);
                        if (deathProfile) {
                            deathProfile.deathMarkCallMs = performance.now() - deathMarkStart;
                            deathProfile.dropsAfter = bloodDrops.length;
                            deathProfile.stainsAfter = bloodStains.length;
                            bloodDeathPerfPending.push(deathProfile);
                        }
                    }
                }
            }
        }

        if (isBoss && !monster.isDead) {
            const slideLane = crystalPenitentAI.getSlideLane(monster);
            if (slideLane && !monster.slideHitPlayer && !p.isDead &&
                crystalPenitentAI.intersectsSlideLane(
                    slideLane,
                    combatSystem.getBodyHitbox(p)
                )) {
                crystalPenitentAI.markSlideHit(monster);
                const damage = combatSystem.applyDamage(p, slideLane.damage);
                if (damage.applied) {
                    gameSfx.play('penitentWave', { gain: 0.9 });
                    knightAudio.play(damage.killed ? 'playerDeath' : 'playerDamage');
                    if (!damage.killed) gameSfx.play('playerHurt');
                    spawnBloodBurst(p, monster);
                    if (damage.killed) beginPlayerDeathSequence(timestamp);
                }
            }

            const slideFinisher = crystalPenitentAI.getSlideFinisherAttack(monster, world);
            if (slideFinisher && !monster.slideFinisherHit && !p.isDead &&
                combatSystem.intersects(
                    slideFinisher.attackHitbox,
                    combatSystem.getBodyHitbox(p)
                )) {
                crystalPenitentAI.markSlideFinisherHit(monster);
                monster.slideFinisherSoundPlayed = true;
                const damage = combatSystem.applyDamage(p, slideFinisher.attackDamage);
                if (damage.applied) {
                    gameSfx.play('penitentPunchImpact');
                    knightAudio.play(damage.killed ? 'playerDeath' : 'playerDamage');
                    if (!damage.killed) gameSfx.play('playerHurt');
                    spawnBloodBurst(p, monster);
                    if (damage.killed) beginPlayerDeathSequence(timestamp);
                }
            }

            if (aiResult.attackHitbox && aiResult.attackHitIndex >= 0 &&
                !monster.comboHitFlags[aiResult.attackHitIndex] &&
                combatSystem.intersects(
                    aiResult.attackHitbox,
                    combatSystem.getBodyHitbox(p)
                )) {
                monster.comboDebugDamageAttempted = true;
                monster.comboDebugDamageIndex = aiResult.attackHitIndex;
                crystalPenitentAI.markComboHit(monster, aiResult.attackHitIndex);
                const damage = combatSystem.applyDamage(
                    p,
                    aiResult.attackDamage || crystalPenitentAI.PRESET.comboDamage
                );
                monster.comboDebugDamageApplied = damage.applied;
                monster.comboDebugHpAfter = p.hp;
                if (damage.applied) {
                    gameSfx.play('penitentPunchImpact');
                    knightAudio.play(damage.killed ? 'playerDeath' : 'playerDamage');
                    if (!damage.killed) gameSfx.play('playerHurt');
                    spawnBloodBurst(p, monster);
                    if (damage.killed) beginPlayerDeathSequence(timestamp);
                }
            }

            const expandingWave = portalBossEffects.getWave();
            if (expandingWave && !monster.slamHitPlayer && !p.isDead &&
                crystalPenitentAI.intersectsExpandingWave(
                    expandingWave,
                    combatSystem.getBodyHitbox(p)
                )) {
                monster.slamHitPlayer = true;
                const damage = combatSystem.applyDamage(
                    p,
                    crystalPenitentAI.PRESET.slamDamage
                );
                if (damage.applied) {
                    knightAudio.play(damage.killed ? 'playerDeath' : 'playerDamage');
                    if (!damage.killed) gameSfx.play('playerHurt');
                    spawnBloodBurst(p, monster);
                    if (damage.killed) beginPlayerDeathSequence(timestamp);
                }
            }
        } else if (!isBoss && aiResult.attackHitbox && monster.hitStunRemainingMs <= 0 && !monster.attackHasHit &&
            combatSystem.intersects(aiResult.attackHitbox, combatSystem.getBodyHitbox(p))) {
            const damage = combatSystem.applyDamage(p, monster.attackDamage);
            if (damage.applied) {
                knightAudio.play(damage.killed ? 'playerDeath' : 'playerDamage');
                if (!damage.killed) gameSfx.play('playerHurt');
                spawnBloodBurst(p, monster);
                if (damage.killed) beginPlayerDeathSequence(timestamp);
            }
            monster.attackHasHit = true;
        }
        if (!isBoss) updateMonsterSprite(monster, dt);
    }
    updateGhostBolts(dt, timestamp);
    updateGhostDissolveParticles(dt);
    updatePlayerFootstepAudio(gameState.player, dt);
    updateBloodFootsteps(gameState.player, dt);
    const bloodEffectsStart = BLOOD_PERF_ENABLED ? performance.now() : 0;
    updateBloodEffects(dt);
    if (BLOOD_PERF_ENABLED) {
        bloodPerfLastFrameBloodEffectsCpuMs = performance.now() - bloodEffectsStart;
    }

    // Center the player at 2x zoom without exposing space outside the map.
    updateCamera(dt);
    dungeonBeamRuntime.update(camera);
    updatePlayerSprite();
    updateCharacterDepthOrder();
    updateTorchFixtures(dt);
    updateWaterReflectionSources();
    updateFloorNormalLights();
    updateGothicMoonlightMaterialLights();
    const lightingStart = BLOOD_PERF_ENABLED ? performance.now() : 0;
    dungeonLighting.update(torchAnimationClock);
    if (BLOOD_PERF_ENABLED) {
        bloodPerfLastFrameLightingCpuMs = performance.now() - lightingStart;
    }
    updateCombatDebug();
    // Portal detection uses the player's center, not the top-left corner.
    if (gameState.portal) {
        const playerCenterX = p.x + p.width / 2;
        const playerCenterY = p.y + p.height / 2;
        const dist = Math.hypot(playerCenterX - gameState.portal.x, playerCenterY - gameState.portal.y);
        if (dist < WORLD_SCALE.PORTAL_ACTIVATION_RADIUS &&
            !gameState.portalSealed && !levelTransitionStarted) {
            levelTransitionStarted = true;
            gameState.running = false;
            gamePaused = true;
            gameState.keys = {};
            inputControls.setGameplayActive(false);
            gameSfx.stopAll();
            knightAudio.stop();
            gameMusicPlayer.pause();
            hud.classList.add('hidden');
            bossHud?.classList.add('hidden');
            pauseButton.classList.add('hidden');

            loadingScreen?.show('level');
            loadingScreen?.update(0, 'Подготавливаем следующий уровень');
            const nextLevelUrl = createNextLevelUrl(
                window.location.href,
                resolveLevelNumber(window.location.search) + 1,
                gameState.dungeonSeed
            );
            window.requestAnimationFrame(() => {
                window.requestAnimationFrame(() => window.location.replace(nextLevelUrl));
            });
        }
    }

    hpFill.style.width = ((p.hp / p.maxHp) * 100) + "%";
    updateBossHud();
    goldDisplay.innerText = gameState.gold;
}


function startBloodTestScenario(monsterCount) {
    if (!BLOOD_TEST_ENABLED) throw new Error('Blood test mode is not enabled.');
    if (!gameState.running) throw new Error('Start the test game before killing monsters.');
    if (bloodTestSession) throw new Error('Only one blood test scenario is allowed per page.');
    if (![1, 2].includes(monsterCount)) throw new Error('Scenario must contain one or two monsters.');
    if (bloodDrops.length || bloodStains.length || pendingBloodBlobs.length) {
        throw new Error('A fresh page is required for each blood test scenario.');
    }

    const targets = gameState.monsters.filter(monster => !monster.isDead).slice(0, monsterCount);
    if (targets.length !== monsterCount) {
        throw new Error('Not enough living monsters in the generated dungeon.');
    }

    const player = gameState.player;
    const session = {
        monsterCount,
        expectedDropCount: monsterCount * 13,
        startedAt: performance.now(),
        dropsBefore: bloodDrops.length,
        stainsBefore: bloodStains.length,
        impactCount: 0,
        expiredCount: 0,
        firstImpactElapsedMs: null,
        lastImpactElapsedMs: null,
        firstImpactSimulationMs: null,
        lastImpactSimulationMs: null,
        lastPuddleBuildElapsedMs: 0,
        lastPuddleBuildSimulationMs: 0,
        simulatedElapsedMs: 0,
        deathEvents: [],
        puddleBuilds: [],
        flushes: [],
        frameIntervals: [],
        worstFrames: [],
        frameCount: 0,
        framesOver25Ms: 0,
        framesOver33Ms: 0,
        framesOver50Ms: 0,
        maxUpdateCpuMs: 0,
        maxBloodEffectsCpuMs: 0,
        maxReflectionCpuMs: 0,
        maxMainRenderCpuMs: 0,
        maxUnaccountedMs: 0,
        maxDrops: 0,
        maxStains: 0,
        maxPendingBlobs: 0,
        stableFrames: 0,
        result: null
    };
    bloodTestSession = session;

    const separation = TILE_SIZE * 0.72;
    for (let index = 0; index < targets.length; index++) {
        const monster = targets[index];
        monster.x = player.x + TILE_SIZE * 1.05 +
            (index - (targets.length - 1) / 2) * separation;
        monster.y = player.y + TILE_SIZE * 0.9;
        monster.vx = 0;
        monster.vy = 0;
        monster.attackPhase = null;
        monster.attackHasHit = false;
        monster.hitStunRemainingMs = 0;
        monster.direction = 'south';
        updateMonsterSprite(monster, 0);

        const damage = combatSystem.applyDamage(monster, Math.max(1, monster.hp));
        if (!damage.killed) throw new Error('Could not kill test monster: ' + monster.id);
    }

    updateCharacterDepthOrder();
    const deathSetupStart = performance.now();
    for (const monster of targets) {
        const deathEvent = {
            monsterId: monster.id,
            hitBurst: {},
            deathBurst: {},
            puddle: {}
        };
        const hitBurstStart = performance.now();
        spawnBloodBurst(monster, player, {}, deathEvent.hitBurst);
        deathEvent.hitBurstCallMs = performance.now() - hitBurstStart;
        const deathBurstStart = performance.now();
        spawnBloodBurst(monster, player, { count: 8, intensity: 1.28 }, deathEvent.deathBurst);
        deathEvent.deathBurstCallMs = performance.now() - deathBurstStart;
        const deathMarkStart = performance.now();
        createDeathBloodMark(monster, deathEvent.puddle);
        deathEvent.deathMarkCallMs = performance.now() - deathMarkStart;
        deathEvent.totalMs = deathEvent.hitBurstCallMs +
            deathEvent.deathBurstCallMs + deathEvent.deathMarkCallMs;
        session.deathEvents.push(deathEvent);
    }
    session.deathSetupMs = performance.now() - deathSetupStart;
    session.dropsAfterSetup = bloodDrops.length;
    session.stainsAfterSetup = bloodStains.length;

    return {
        monsterCount,
        monsterIds: targets.map(monster => monster.id),
        expectedDropCount: session.expectedDropCount,
        dropsAfterSetup: session.dropsAfterSetup,
        stainsAfterSetup: session.stainsAfterSetup,
        deathSetupMs: session.deathSetupMs,
        deathEvents: session.deathEvents
    };
}

function recordBloodTestFrame(timestamp) {
    const session = bloodTestSession;
    if (!BLOOD_TEST_ENABLED || !session || session.result) return;

    const elapsedMs = performance.now() - session.startedAt;
    const frameIntervalMs = bloodPerfCurrentFrameIntervalMs;
    const updateCpuMs = bloodPerfLastFrameUpdateCpuMs;
    const reflectionCpuMs = bloodPerfLastFrameReflectionCpuMs;
    const mainRenderCpuMs = bloodPerfLastFrameRenderCpuMs;
    const measuredCpuMs = updateCpuMs + reflectionCpuMs + mainRenderCpuMs;
    const unaccountedMs = Math.max(0, frameIntervalMs - measuredCpuMs);

    session.frameCount++;
    if (frameIntervalMs > 0) session.frameIntervals.push(frameIntervalMs);
    if (frameIntervalMs >= 25) session.framesOver25Ms++;
    if (frameIntervalMs >= 33) session.framesOver33Ms++;
    if (frameIntervalMs >= 50) session.framesOver50Ms++;
    session.maxUpdateCpuMs = Math.max(session.maxUpdateCpuMs, updateCpuMs);
    session.maxBloodEffectsCpuMs = Math.max(
        session.maxBloodEffectsCpuMs, bloodPerfLastFrameBloodEffectsCpuMs
    );
    session.maxReflectionCpuMs = Math.max(session.maxReflectionCpuMs, reflectionCpuMs);
    session.maxMainRenderCpuMs = Math.max(session.maxMainRenderCpuMs, mainRenderCpuMs);
    session.maxUnaccountedMs = Math.max(session.maxUnaccountedMs, unaccountedMs);
    session.maxDrops = Math.max(session.maxDrops, bloodDrops.length);
    session.maxStains = Math.max(session.maxStains, bloodStains.length);
    session.maxPendingBlobs = Math.max(session.maxPendingBlobs, pendingBloodBlobs.length);

    const frame = {
        elapsedMs: Math.round(elapsedMs * 10) / 10,
        frameIntervalMs: Math.round(frameIntervalMs * 10) / 10,
        updateCpuMs: Math.round(updateCpuMs * 10) / 10,
        bloodEffectsCpuMs: Math.round(bloodPerfLastFrameBloodEffectsCpuMs * 10) / 10,
        reflectionCpuMs: Math.round(reflectionCpuMs * 10) / 10,
        mainRenderCpuMs: Math.round(mainRenderCpuMs * 10) / 10,
        unaccountedMs: Math.round(unaccountedMs * 10) / 10,
        drops: bloodDrops.length,
        stains: bloodStains.length,
        pendingBlobs: pendingBloodBlobs.length,
        drawCalls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles
    };
    session.worstFrames.push(frame);
    session.worstFrames.sort((a, b) => b.frameIntervalMs - a.frameIntervalMs);
    if (session.worstFrames.length > 8) session.worstFrames.length = 8;

    const fullySettled = bloodDrops.length === 0 &&
        pendingBloodBlobs.length === 0 &&
        bloodBlobFlushRemainingMs <= 0 &&
        !bloodMergePerfPending;
    session.stableFrames = fullySettled ? session.stableFrames + 1 : 0;

    const growthFinishedAt = session.lastPuddleBuildSimulationMs + 180;
    const timedOut = elapsedMs >= 8000;
    if ((session.stableFrames >= 6 && session.simulatedElapsedMs >= growthFinishedAt) || timedOut) {
        const sortedIntervals = session.frameIntervals.slice().sort((a, b) => a - b);
        const p95Index = Math.max(0, Math.ceil(sortedIntervals.length * 0.95) - 1);
        const round = value => Math.round(value * 10) / 10;
        session.result = {
            monsterCount: session.monsterCount,
            expectedDropCount: session.expectedDropCount,
            dropsCreated: session.dropsAfterSetup - session.dropsBefore,
            impacts: session.impactCount,
            expired: session.expiredCount,
            firstImpactMs: session.firstImpactElapsedMs === null
                ? null : round(session.firstImpactElapsedMs),
            lastImpactMs: session.lastImpactElapsedMs === null
                ? null : round(session.lastImpactElapsedMs),
            firstImpactSimulationMs: session.firstImpactSimulationMs === null
                ? null : round(session.firstImpactSimulationMs),
            lastImpactSimulationMs: session.lastImpactSimulationMs === null
                ? null : round(session.lastImpactSimulationMs),
            lastPuddleBuildMs: round(session.lastPuddleBuildElapsedMs),
            lastPuddleBuildSimulationMs: round(session.lastPuddleBuildSimulationMs),
            settledMs: round(elapsedMs),
            simulatedSettledMs: round(session.simulatedElapsedMs),
            timedOut,
            deathSetupMs: round(session.deathSetupMs),
            deathEvents: session.deathEvents,
            puddleBuilds: session.puddleBuilds,
            flushes: session.flushes,
            frames: session.frameCount,
            p95FrameIntervalMs: sortedIntervals.length ? round(sortedIntervals[p95Index]) : 0,
            maxFrameIntervalMs: sortedIntervals.length ? round(sortedIntervals[sortedIntervals.length - 1]) : 0,
            framesOver25Ms: session.framesOver25Ms,
            framesOver33Ms: session.framesOver33Ms,
            framesOver50Ms: session.framesOver50Ms,
            renderSkipped: BLOOD_TEST_SKIP_RENDER,
            unrelatedGameUpdateSkipped: BLOOD_TEST_SKIP_RENDER,
            maxUpdateCpuMs: round(session.maxUpdateCpuMs),
            maxBloodEffectsCpuMs: round(session.maxBloodEffectsCpuMs),
            maxReflectionCpuMs: round(session.maxReflectionCpuMs),
            maxMainRenderCpuMs: round(session.maxMainRenderCpuMs),
            maxUnaccountedMs: round(session.maxUnaccountedMs),
            peakDrops: session.maxDrops,
            peakStains: session.maxStains,
            peakPendingBlobs: session.maxPendingBlobs,
            finalStains: bloodStains.length,
            finalDrops: bloodDrops.length,
            finalPendingBlobs: pendingBloodBlobs.length,
            finalFlushRemainingMs: round(bloodBlobFlushRemainingMs),
            mergePendingAtEnd: Boolean(bloodMergePerfPending),
            stableFramesAtEnd: session.stableFrames,
            worstFrames: session.worstFrames
        };
        console.info('[BloodPerf] lifecycle result', session.result);
    }
}

// Entire gameplay frame is rendered by Three.js WebGL.
function draw(timestamp) {
    if (!BLOOD_TEST_SKIP_RENDER) {
        // Drive the sky shader clocks from the exact frame being rendered.
        // This does not depend on camera movement or updateCamera() calls.
        skyStars.setAnimationTime(timestamp);
        skyStructures.setAnimationTime(timestamp);
        skyPhenomena.setAnimationTime(timestamp);
    }
    const mergeEvent = BLOOD_PERF_ENABLED ? bloodMergePerfPending : null;
    const deathEvents = BLOOD_PERF_ENABLED ? bloodDeathPerfPending : [];
    if (BLOOD_TEST_SKIP_RENDER) {
        bloodPerfLastFrameReflectionCpuMs = 0;
        bloodPerfLastFrameRenderCpuMs = 0;
    } else {
    if (BLOOD_PERF_ENABLED) bloodPerfLastFrameReflectionCpuMs = 0;
    const hasActiveBloodReflection = bloodStains.some(
        stain => stain.reflectionMask > 0 && stain.currentOpacity > 0.05
    ) && !BLOOD_NO_REFLECTION_ENABLED;
    if (!skyOnlyMode && (waterReflectionsEnabled || hasActiveBloodReflection)) {
        if (BLOOD_PERF_ENABLED) {
            const reflectionStart = performance.now();
            bloodReflectionSystem.render(timestamp);
            bloodPerfLastFrameReflectionCpuMs = performance.now() - reflectionStart;
            if (mergeEvent) {
                mergeEvent.reflectionRenderCpuMs = bloodPerfLastFrameReflectionCpuMs;
            }
        } else {
            bloodReflectionSystem.render(timestamp);
        }
    }

    if (BLOOD_PERF_ENABLED) {
        const renderStart = performance.now();
        const gpuQuery = bloodGpuTimer?.begin() ?? null;
        try {
            renderer.render(scene,camera);
        } finally {
            bloodGpuTimer?.end(gpuQuery);
        }
        bloodPerfLastFrameRenderCpuMs = performance.now() - renderStart;
        if (mergeEvent) {
            mergeEvent.mainRenderCpuMs = bloodPerfLastFrameRenderCpuMs;
        }
    } else {
        renderer.render(scene,camera);
    }

    }
    if (deathEvents.length > 0) {
        for (const deathEvent of deathEvents) {
            deathEvent.frameIntervalMs = bloodPerfCurrentFrameIntervalMs;
            deathEvent.updateCpuMs = bloodPerfLastFrameUpdateCpuMs;
            deathEvent.reflectionRenderCpuMs = bloodPerfLastFrameReflectionCpuMs;
            deathEvent.mainRenderCpuMs = bloodPerfLastFrameRenderCpuMs;
            deathEvent.drawCalls = renderer.info.render.calls;
            deathEvent.triangles = renderer.info.render.triangles;
            deathEvent.shaderPrograms = renderer.info.programs?.length ?? 0;
            deathEvent.geometries = renderer.info.memory.geometries;
            deathEvent.textures = renderer.info.memory.textures;
            console.info('[BloodPerf] monster death', deathEvent);
        }
        bloodDeathPerfPending = [];
    }
    if (BLOOD_TEST_ENABLED) recordBloodTestFrame(timestamp);
}
let mobilePerfWindowStartedAt = 0;
let mobilePerfLastFrameAt = 0;
let mobilePerfFrameCount = 0;
let mobilePerfFrameTimeTotal = 0;
let mobilePerfSlowFrameCount = 0;
let mobilePerfStableWindows = 0;

function updateMobileRenderProfile(timestamp) {
    if (!mobileRenderProfileEnabled) return;
    if (!gameState.running) {
        mobilePerfWindowStartedAt = 0;
        mobilePerfLastFrameAt = 0;
        mobilePerfFrameCount = 0;
        mobilePerfFrameTimeTotal = 0;
        mobilePerfSlowFrameCount = 0;
        mobilePerfStableWindows = 0;
        return;
    }

    if (mobilePerfLastFrameAt > 0) {
        const frameMs = timestamp - mobilePerfLastFrameAt;
        // Ignore resume/background gaps so they do not force a false downgrade.
        if (frameMs > 0 && frameMs <= 100) {
            mobilePerfFrameCount++;
            mobilePerfFrameTimeTotal += frameMs;
            if (frameMs >= 25) mobilePerfSlowFrameCount++;
        }
    }
    mobilePerfLastFrameAt = timestamp;
    if (!mobilePerfWindowStartedAt) mobilePerfWindowStartedAt = timestamp;

    if (timestamp - mobilePerfWindowStartedAt < MOBILE_RENDER_PROFILE.SAMPLE_WINDOW_MS ||
        mobilePerfFrameCount < 30) {
        return;
    }

    const averageFrameMs = mobilePerfFrameTimeTotal / mobilePerfFrameCount;
    const slowFrameRatio = mobilePerfSlowFrameCount / mobilePerfFrameCount;
    let nextPixelRatio = activeRenderPixelRatio;

    if (averageFrameMs >= MOBILE_RENDER_PROFILE.DOWNGRADE_AVERAGE_FRAME_MS ||
        slowFrameRatio >= 0.18) {
        nextPixelRatio = Math.max(
            mobileRenderPixelRatioMin,
            activeRenderPixelRatio - MOBILE_RENDER_PROFILE.PIXEL_RATIO_STEP_DOWN
        );
        mobilePerfStableWindows = 0;
    } else if (averageFrameMs <= MOBILE_RENDER_PROFILE.UPGRADE_AVERAGE_FRAME_MS &&
        slowFrameRatio <= 0.05) {
        mobilePerfStableWindows++;
        if (mobilePerfStableWindows >= MOBILE_RENDER_PROFILE.UPGRADE_STABLE_WINDOWS) {
            nextPixelRatio = Math.min(
                mobileRenderPixelRatioMax,
                activeRenderPixelRatio + MOBILE_RENDER_PROFILE.PIXEL_RATIO_STEP_UP
            );
            mobilePerfStableWindows = 0;
        }
    } else {
        mobilePerfStableWindows = 0;
    }

    nextPixelRatio = Math.round(nextPixelRatio * 100) / 100;
    if (Math.abs(nextPixelRatio - activeRenderPixelRatio) >= 0.01) {
        activeRenderPixelRatio = nextPixelRatio;
        renderer.setPixelRatio(activeRenderPixelRatio);
        // Keep render targets and masks in sync with adaptive drawing-buffer changes.
        resizeGame(true);
    }

    if (MOBILE_PERF_DEBUG) {
        console.info('[MobilePerf] gameplay sample', {
            averageFps: Math.round(1000 / averageFrameMs),
            averageFrameMs: Number(averageFrameMs.toFixed(2)),
            slowFramePercent: Math.round(slowFrameRatio * 100),
            renderPixelRatio: activeRenderPixelRatio,
            drawingBuffer: [canvas.width, canvas.height],
            drawCalls: renderer.info.render.calls,
            triangles: renderer.info.render.triangles,
            lightingMaskUpdateMs: MOBILE_RENDER_PROFILE.LIGHTING_MASK_UPDATE_MS,
            reflectionUpdateMs: MOBILE_RENDER_PROFILE.REFLECTION_UPDATE_MS,
            updateCpuMs: bloodPerfLastFrameUpdateCpuMs,
            reflectionCpuMs: bloodPerfLastFrameReflectionCpuMs,
            renderCpuMs: bloodPerfLastFrameRenderCpuMs,
            gpuRenderMs: bloodPerfLastFrameRenderGpuMs
        });
    }

    mobilePerfWindowStartedAt = timestamp;
    mobilePerfFrameCount = 0;
    mobilePerfFrameTimeTotal = 0;
    mobilePerfSlowFrameCount = 0;
}

let gameLoopFrameCount = 0;
function gameLoop(timestamp) {
    gameLoopFrameCount++;
    if (webglContextLost) {
        requestAnimationFrame(gameLoop);
        return;
    }
    if (!gamePaused) updateMobileRenderProfile(timestamp);
    if (BLOOD_PERF_ENABLED) {
        if (bloodMergePerfPending && bloodMergePerfPending.frameTimestamp !== timestamp) {
            bloodMergePerfPending.nextFrameIntervalMs =
                bloodPerfPreviousFrameTimestamp > 0
                    ? timestamp - bloodPerfPreviousFrameTimestamp
                    : 0;
            console.info('[BloodPerf] stain merge', bloodMergePerfPending);
            bloodMergePerfPending = null;
        }

        const frameIntervalMs = bloodPerfPreviousFrameTimestamp > 0
            ? timestamp - bloodPerfPreviousFrameTimestamp
            : 0;
        bloodPerfCurrentFrameIntervalMs = frameIntervalMs;
        if (gameState.running && !gamePaused && frameIntervalMs > 0) {
            bloodPerfFrameIntervals.push(frameIntervalMs);
            if (bloodPerfFrameIntervals.length > 600) bloodPerfFrameIntervals.shift();
            if (timestamp - bloodPerfLastSummaryAt >= 5000) {
                const samples = bloodPerfFrameIntervals.slice().sort((a, b) => a - b);
                const averageFrameMs = samples.length
                    ? samples.reduce((sum, value) => sum + value, 0) / samples.length
                    : 0;
                const p95Index = Math.max(0, Math.ceil(samples.length * 0.95) - 1);
                console.info('[Black Knight Perf] 5s frame summary', {
                    averageFps: averageFrameMs > 0
                        ? Math.round(1000 / averageFrameMs * 10) / 10
                        : 0,
                    p95FrameMs: samples.length
                        ? Math.round(samples[p95Index] * 10) / 10
                        : 0,
                    worstFrameMs: samples.length
                        ? Math.round(samples[samples.length - 1] * 10) / 10
                        : 0,
                    samples: samples.length,
                    updateCpuMs: Math.round(bloodPerfLastFrameUpdateCpuMs * 100) / 100,
                    lightingCpuMs: Math.round(bloodPerfLastFrameLightingCpuMs * 100) / 100,
                    reflectionCpuMs: Math.round(bloodPerfLastFrameReflectionCpuMs * 100) / 100,
                    mainRenderCpuMs: Math.round(bloodPerfLastFrameRenderCpuMs * 100) / 100,
                    mainRenderGpuMs: bloodPerfLastFrameRenderGpuMs,
                    drawCalls: renderer.info.render.calls,
                    triangles: renderer.info.render.triangles,
                    shaderPrograms: renderer.info.programs?.length ?? 0
                });
                bloodPerfFrameIntervals.length = 0;
                bloodPerfLastSummaryAt = timestamp;
            }
        }
        const gpuMeasurement = bloodGpuTimer?.poll() ?? null;
        if (gpuMeasurement) {
            bloodPerfLastFrameRenderGpuMs = gpuMeasurement.gpuMs;
            bloodPerfLastFrameRenderGpuAgeFrames = gpuMeasurement.ageFrames;
        }
        const diagnosticNow = performance.now();
        if (gameState.running && !gamePaused && frameIntervalMs >= 25 &&
            diagnosticNow - bloodPerfLastLongFrameLogAt >= 1000) {
            console.warn('[BloodPerf] long frame', {
                frameIntervalMs,
                previousUpdateCpuMs: bloodPerfLastFrameUpdateCpuMs,
                previousLightingCpuMs: bloodPerfLastFrameLightingCpuMs,
                previousBloodEffectsCpuMs: bloodPerfLastFrameBloodEffectsCpuMs,
                previousBloodEffectsStages: bloodPerfLastFrameBloodEffectsBreakdown,
                previousReflectionCpuMs: bloodPerfLastFrameReflectionCpuMs,
                previousMainRenderCpuMs: bloodPerfLastFrameRenderCpuMs,
                previousMainRenderGpuMs: bloodPerfLastFrameRenderGpuMs,
                mainRenderGpuSampleAgeFrames: bloodPerfLastFrameRenderGpuAgeFrames,
                gpuTimerSupported: bloodGpuTimer?.supported ?? false,
                gpuTimerPendingQueries: bloodGpuTimer?.pendingCount() ?? 0,
                currentDrops: bloodDrops.length,
                currentStains: bloodStains.length,
                currentPendingBlobs: pendingBloodBlobs.length,
                mergedEventPending: Boolean(bloodMergePerfPending),
                drawCalls: renderer.info.render.calls,
                triangles: renderer.info.render.triangles,
                shaderPrograms: renderer.info.programs?.length ?? 0,
                geometries: renderer.info.memory.geometries,
                textures: renderer.info.memory.textures
            });
            bloodPerfLastLongFrameLogAt = diagnosticNow;
        }
        bloodPerfCurrentFrameTimestamp = timestamp;
        bloodPerfPreviousFrameTimestamp = timestamp;
    }

    if (gameState.running && !gamePaused) {
        const updateStart = BLOOD_PERF_ENABLED ? performance.now() : 0;
        update(timestamp);
        if (BLOOD_PERF_ENABLED) {
            bloodPerfLastFrameUpdateCpuMs = performance.now() - updateStart;
            if (bloodMergePerfPending &&
                bloodMergePerfPending.frameTimestamp === timestamp) {
                bloodMergePerfPending.updateCpuMs = bloodPerfLastFrameUpdateCpuMs;
            }
        }
        draw(timestamp);
    }

    const deathFlowStep = deathFlow.update(timestamp);
    if (deathFlowStep.changed && deathFlowStep.state === 'filling') {
        showPlayerDeathScreen();
    } else if (deathFlowStep.changed && deathFlowStep.state === 'ready') {
        revealPlayerDeathMenu();
    }

    requestAnimationFrame(gameLoop);
}
requestAnimationFrame(gameLoop);

let bloodTestAssetsReady = false;
let completedStartupAssetCount = 0;
const reportStartupAssetReady = label => {
    completedStartupAssetCount++;
    updateLoadingScreen(
        66 + Math.round(completedStartupAssetCount / 9 * 10),
        'Загружено: ' + label
    );
};
const requiredStartupAssets = Promise.all([
    ashenWardenAtlasLoad.then(() => reportStartupAssetReady('атлас скелета')),
    floatingGhostAtlasLoad.then(() => reportStartupAssetReady('атлас призрака и спрайт болта')),
    crystalPenitentAtlasLoad.then(() => reportStartupAssetReady('атлас босса портальной комнаты')),
    dungeonTorchFixturesLoad.then(() => reportStartupAssetReady('спрайты факелов')),
    playerAtlasLoad.then(() => reportStartupAssetReady('атлас игрока')),
    ceilingTexturesLoad.then(() => reportStartupAssetReady('текстуры потолка')),
    Promise.resolve(skyStars.ready).then(loaded => reportStartupAssetReady(
        loaded ? 'туманность Млечного Пути' : 'пропуск необязательной туманности'
    )),
    Promise.resolve(skyClouds.ready).then(loaded => reportStartupAssetReady(
        loaded ? 'карты облачности' : 'пропуск необязательного слоя облаков'
    )),
    dungeonBeamRuntime.ready.then(result => reportStartupAssetReady(
        result.loaded ? 'деревянные балки' : 'пропуск необязательных деревянных балок'
    ))
]);
// Attach a rejection handler immediately; the same promise is awaited by the
// startup coordinator below, which owns the visible error and retry state.
requiredStartupAssets.catch(() => {});

async function completeGameStartup() {
    try {
        updateLoadingScreen(76, 'Загружаем ресурсы уровня',
            'Проверяем атласы скелета, призрака и босса, факелы, потолочные текстуры и небо');
        await requiredStartupAssets;

        updateLoadingScreen(86, 'Подготавливаем игровую сцену');
        await yieldToLoadingScreen();
        updateCamera();
        dungeonBeamRuntime.update(camera);
        updatePlayerSprite();
        updateCharacterDepthOrder();
        updateTorchFixtures(0);
        updateWaterReflectionSources();
        updateFloorNormalLights();
        updateGothicMoonlightMaterialLights();
        dungeonLighting.update(0);

        updateLoadingScreen(91, 'Компилируем графику',
            'Подготавливаем шейдеры и материалы до появления игрового экрана');
        await yieldToLoadingScreen();
        if (typeof renderer.compileAsync === 'function') {
            await renderer.compileAsync(scene, camera);
        } else {
            renderer.compile(scene, camera);
        }

        updateLoadingScreen(96, 'Подготавливаем первый кадр');
        await yieldToLoadingScreen();
        bloodReflectionSystem.render(performance.now());
        renderer.render(scene, camera);
        await yieldToLoadingScreen();
        bloodTestAssetsReady = true;

        updateLoadingScreen(100, 'Уровень готов');
        await yieldToLoadingScreen();

        if (autoStartOnLaunch) {
            const cleanUrl = new URL(window.location.href);
            cleanUrl.searchParams.delete('restart');
            cleanUrl.searchParams.delete('nextLevel');
            window.history.replaceState(null, '', cleanUrl.toString());
            introDismissed = true;
            introScreen.classList.add('hidden');
            menuScreen.classList.add('hidden');
            menuScreen.classList.remove('death-transition');
            menuScreen.inert = true;
            menuScreen.setAttribute('aria-hidden', 'true');
            deathTitleWrap.classList.add('hidden');
            deathMenuOptions.classList.add('hidden');
            hud.classList.remove('hidden');
            pauseButton.classList.remove('hidden');
            gamePaused = false;
            gameState.running = true;
            gameState.lastTime = performance.now();
            inputControls.setGameplayActive(true);

            // A navigation may lock audio autoplay; unlock on the first real gesture.
            let restartAudioPending = true;
            const unlockRestartAudio = () => {
                if (!restartAudioPending) return;
                restartAudioPending = false;
                startGameMusic();
            };
            window.addEventListener('pointerdown', unlockRestartAudio, {
                once: true, capture: true
            });
            window.addEventListener('keydown', unlockRestartAudio, {
                once: true, capture: true
            });
        } else {
            introScreen.classList.remove('hidden');
        }
        loadingScreen?.hide();
    } catch (error) {
        console.error('Game startup could not complete:', error);
        loadingScreen?.fail(
            'Не удалось загрузить обязательные ресурсы. Проверьте соединение и повторите загрузку.'
        );
    }
}

completeGameStartup();

if (BLOOD_TEST_ENABLED) {
    window.__BlackKnightBloodTest = Object.freeze({
        isReady: () => bloodTestAssetsReady,
        getAssetStatus: () => ({
            playerAtlasLoaded: Boolean(playerTexture?.image?.width),
            monsterAtlasLoaded: Boolean(monsterAtlasTexture),
            torchFixtureCount: torchFixtures.length,
            torchReflectionCount: bloodReflectionSystem.getRegisteredObjectCountsByKind().torch || 0,
            waterReflectionSourceCount: waterReflectionSourceVectors.length,
            reflectedObjectCountsByKind: bloodReflectionSystem.getRegisteredObjectCountsByKind(),
            waterReflectionEnabled: waterReflectionsEnabled,
            waterReflectionOverlayVisible: waterReflectionOverlay.mesh.visible,
            monsterCount: gameState.monsters.length
        }),
        getColumnDiagnostics: () => {
            camera.updateMatrixWorld(true);
            const viewProjection = new THREE.Matrix4().multiplyMatrices(
                camera.projectionMatrix,
                camera.matrixWorldInverse
            );
            const frustum = new THREE.Frustum().setFromProjectionMatrix(viewProjection);
            const meshes = [];
            scene.traverse(object => {
                if (!object.isGroup || object.userData?.dungeonColumnRoot !== true) return;
                object.updateWorldMatrix(true, true);
                const bounds = new THREE.Box3().setFromObject(object);
                const center = bounds.getCenter(new THREE.Vector3());
                const projected = center.clone().project(camera);
                const bandMeshes = object.children.filter(child => child.isMesh);
                const materials = bandMeshes.flatMap(child =>
                    Array.isArray(child.material) ? child.material : [child.material]
                );
                meshes.push({
                    name: object.name,
                    visible: object.visible && bandMeshes.every(child => child.visible),
                    renderOrder: Math.max(0, ...bandMeshes.map(child => child.renderOrder)),
                    partCount: bandMeshes.length,
                    worldCenter: center.toArray(),
                    boundsSize: bounds.getSize(new THREE.Vector3()).toArray(),
                    screenCenter: [
                        (projected.x + 1) * 0.5 * gameViewportWidth,
                        (1 - projected.y) * 0.5 * gameViewportHeight
                    ],
                    inViewport: projected.x >= -1 && projected.x <= 1 &&
                        projected.y >= -1 && projected.y <= 1 &&
                        projected.z >= -1 && projected.z <= 1,
                    intersectsFrustum: frustum.intersectsBox(bounds),
                    materials: materials.map(material => ({
                        depthTest: material.depthTest,
                        depthWrite: material.depthWrite,
                        map: Boolean(material.map),
                        side: material.side
                    }))
                });
            });
            return {
                seed: gameState.dungeonSeed,
                plan: {
                    eligibleWalls: dungeonColumnPlan.eligibleCount,
                    targetWalls: dungeonColumnPlan.targetWallCount,
                    placedWalls: dungeonColumnPlan.placedWallCount,
                    targetColumns: dungeonColumnPlan.targetCount,
                    placedColumns: dungeonColumnPlan.placements.length
                },
                scenePilasterCount: meshes.length,
                upperWallReliefShadowCount: upperWallReliefShadowProxies.length,
                upperWallReliefShadowShapeCount: upperWallReliefShadowProxies.reduce(
                    (total, proxy) => total + proxy.userData.shadowWallShapes.length,
                    0
                ),
                meshes
            };
        },
        focusColumn: (index = 0) => {
            const placement = dungeonColumnPlan.placements[
                Math.max(0, Math.min(dungeonColumnPlan.placements.length - 1, Number(index) || 0))
            ];
            if (!placement) return false;
            gameState.player.x = placement.centerX - gameState.player.width / 2;
            gameState.player.y = placement.centerZ - gameState.player.height / 2;
            // Freeze simulation before hiding billboards; otherwise the next
            // gameplay update immediately makes the player visible over the test column.
            gamePaused = true;
            gameState.running = false;
            for (const entry of characterDepthEntries) entry.sprite.visible = false;
            updateCamera();
            camera.updateMatrixWorld(true);
            renderer.render(scene, camera);
            return placement.id;
        },
        getWaterReflectionProbe: () => ({
            enabled: waterReflectionsEnabled,
            renderOrder: waterReflectionOverlay.mesh.renderOrder,
            sourceCount: waterReflectionSourceVectors.length,
            reflectedObjectCount: bloodReflectionSystem.getRegisteredObjectCount(),
            reflectedObjectCountsByKind: bloodReflectionSystem.getRegisteredObjectCountsByKind(),
            torchReflectionAnchors: torchFixtures.filter(fixture => !fixture.glowOnly)
                .slice(0, 12).map(fixture => fixture.reflectionAnchor.toArray()),
            objectCapture: bloodReflectionSystem.inspectCapture(),
            cameraCenter: waterReflectionCameraCenter.toArray(),
            sources: waterReflectionSourceVectors.map(source => source.toArray())
        }),
        inspectWaterReflectionCategory: kind =>
            bloodReflectionSystem.inspectCategoryCapture(kind),
        moveCameraForWaterReflectionTest: (deltaX, deltaZ) => {
            gameState.player.x += Number(deltaX) || 0;
            gameState.player.y += Number(deltaZ) || 0;
            updateCamera();
            updateWaterReflectionSources();
            return true;
        },
        startGame: () => {
            introScreen.classList.add('hidden');
            menuScreen.classList.add('hidden');
            menuScreen.inert = true;
            menuScreen.setAttribute('aria-hidden', 'true');
            hud.classList.remove('hidden');
            pauseButton.classList.remove('hidden');
            gamePaused = false;
            gameState.running = true;
            gameState.lastTime = performance.now();
            inputControls.setGameplayActive(true);
            return true;
        },
        startScenario: startBloodTestScenario,
        getResult: () => bloodTestSession?.result ?? null
    });
}

if (BOSS_TEST_ENABLED) {
    window.__BlackKnightBossTest = Object.freeze({
        isReady: () => bloodTestAssetsReady,
        startGame: () => {
            introScreen.classList.add('hidden');
            menuScreen.classList.add('hidden');
            menuScreen.inert = true;
            menuScreen.setAttribute('aria-hidden', 'true');
            hud.classList.remove('hidden');
            pauseButton.classList.remove('hidden');
            gamePaused = false;
            gameState.running = true;
            gameState.lastTime = performance.now();
            inputControls.setGameplayActive(true);
            return true;
        },
        advanceSimulation: (frames = 1, deltaMs = 100) => {
            if (!gameState.running || gamePaused) {
                throw new Error('Start the boss test game before manually advancing simulation.');
            }
            const frameCount = Math.max(1, Math.min(120, Math.floor(Number(frames) || 1)));
            const stepMs = Math.max(1, Math.min(100, Number(deltaMs) || 16));
            let advanced = 0;
            for (; advanced < frameCount && gameState.running && !gamePaused; advanced++) {
                const timestamp = (Number(gameState.lastTime) || performance.now()) + stepMs;
                update(timestamp);
            }
            // Return the clock to wall time so the real RAF loop can resume without
            // a negative delta after this test-only deterministic stepping helper.
            gameState.lastTime = performance.now();
            draw(gameState.lastTime);
            return {
                advanced,
                gameLoopFrameCount,
                bossState: gameState.portalBoss.state,
                playerHp: gameState.player.hp,
                bossHp: gameState.portalBoss.hp,
                webglContextLost,
                rendererContextLost: Boolean(renderer.getContext?.()?.isContextLost?.())
            };
        },
        setPlayerDistance: (distance, direction = 'south', minimumOffset = 58, requireStraightPath = false) => {
            const boss = gameState.portalBoss;
            const player = gameState.player;
            const centerX = boss.x + boss.width / 2;
            const centerY = boss.y + boss.height / 2;
            const requestedOffset = Math.max(0, Number(distance) || 0);
            const vectors = {
                north: [0, -1], east: [1, 0], south: [0, 1], west: [-1, 0]
            };
            const preferred = Object.prototype.hasOwnProperty.call(vectors, direction) ? direction : 'south';
            const directions = [...new Set([preferred, 'south', 'north', 'west', 'east'])];
            const offsets = [...new Set([
                requestedOffset, requestedOffset + 12, requestedOffset - 10,
                72, 82, 96, 112, 128
            ])].filter(value => value >= Math.max(58, Number(minimumOffset) || 58) &&
                value <= Math.min(boss.detectionRadius - 8, TILE_SIZE * 4.5));
            let selected = null;

            for (const facingDirection of directions) {
                const [dx, dy] = vectors[facingDirection];
                for (const offset of offsets) {
                    player.x = centerX + dx * offset - player.width / 2;
                    player.y = centerY + dy * offset - player.height / 2;
                    player.vx = 0;
                    player.vy = 0;
                    boss.direction = facingDirection;

                    const leftTile = Math.floor(player.x / TILE_SIZE);
                    const topTile = Math.floor(player.y / TILE_SIZE);
                    const rightTile = Math.floor((player.x + player.width - 0.001) / TILE_SIZE);
                    const bottomTile = Math.floor((player.y + player.height - 0.001) / TILE_SIZE);
                    let clearFootprint = true;
                    for (let tileY = topTile; tileY <= bottomTile && clearFootprint; tileY++) {
                        for (let tileX = leftTile; tileX <= rightTile; tileX++) {
                            if (gameState.monsterGrid[tileY]?.[tileX] !== 1) {
                                clearFootprint = false;
                                break;
                            }
                        }
                    }
                    if (!clearFootprint) continue;

                    if (requireStraightPath) {
                        const directionLength = Math.hypot(dx, dy) || 1;
                        const directionX = dx / directionLength;
                        const directionY = dy / directionLength;
                        const startX = boss.x;
                        const startY = boss.y;
                        const playerDistance = Math.hypot(
                            player.x + player.width / 2 - centerX,
                            player.y + player.height / 2 - centerY
                        );
                        const travelDistance = Math.max(
                            0,
                            playerDistance - TILE_SIZE * crystalPenitentAI.PRESET.slideStopOffsetTiles
                        );
                        let pathClear = true;
                        const sampleStep = TILE_SIZE * 0.2;
                        for (let distanceAlong = 0;
                            distanceAlong <= travelDistance && pathClear;
                            distanceAlong += sampleStep) {
                            const footprintX = Math.floor((startX + directionX * distanceAlong) / TILE_SIZE);
                            const footprintY = Math.floor((startY + directionY * distanceAlong) / TILE_SIZE);
                            for (let offsetY = 0; offsetY < 2 && pathClear; offsetY++) {
                                for (let offsetX = 0; offsetX < 2; offsetX++) {
                                    if (gameState.monsterGrid[footprintY + offsetY]?.[footprintX + offsetX] !== 1) {
                                        pathClear = false;
                                        break;
                                    }
                                }
                            }
                        }
                        if (!pathClear) continue;
                    }

                    const visible = monsterAI.isPlayerVisible(
                        boss, player, gameState.monsterGrid, TILE_SIZE
                    );
                    if (visible) {
                        selected = { x: player.x, y: player.y, direction: facingDirection, distance: offset };
                        break;
                    }
                }
                if (selected) break;
            }

            if (!selected) {
                throw new Error('Boss browser fixture could not find a clear player position inside the boss FOV/LOS.');
            }
            // Skip only the initial idle/alert reaction in this integration fixture;
            // attack choice, range checks, animation events and damage remain live AI.
            boss.state = 'chase';
            boss.stateTimerMs = 0;
            boss.currentAnimation = 'idle';
            boss.currentFrame = 0;
            boss.animTime = 0;
            boss.visualAnimationKey = '';
            updateCamera();
            return selected;
        },
        resetCooldowns: (values = {}) => {
            const boss = gameState.portalBoss;
            if (Number.isFinite(values.combo)) boss.comboCooldownRemainingMs = values.combo;
            if (Number.isFinite(values.slam)) boss.slamCooldownRemainingMs = values.slam;
            if (Number.isFinite(values.slide)) boss.slideCooldownRemainingMs = values.slide;
            return {
                combo: boss.comboCooldownRemainingMs,
                slam: boss.slamCooldownRemainingMs,
                slide: boss.slideCooldownRemainingMs
            };
        },
        resetBossToIdle: () => {
            const boss = gameState.portalBoss;
            boss.state = 'idle';
            boss.currentAnimation = 'idle';
            boss.currentFrame = 0;
            boss.animTime = 0;
            boss.visualAnimationKey = '';
            boss.lastKnownTarget = null;
            boss.targetMemoryRemainingMs = 0;
            boss.stateTimerMs = 0;
            return true;
        },
        forceComboFrame: frame => {
            const boss = gameState.portalBoss;
            if (boss.state !== 'combo') {
                throw new Error('Boss must enter its live combo before forcing an atlas contact frame.');
            }
            if (![4, 10].includes(frame)) throw new RangeError('Only the two authored contact frames may be tested.');
            boss.currentAnimation = 'combo';
            boss.currentFrame = frame;
            boss.animTime = 0;
            boss.visualAnimationKey = 'combo:' + boss.direction;
            return { frame: boss.currentFrame, state: boss.state, direction: boss.direction };
        },
        damageBoss: amount => {
            const boss = gameState.portalBoss;
            if (!boss || boss.isDead) return { applied: false, killed: Boolean(boss?.isDead), hp: boss?.hp ?? 0 };
            const damage = combatSystem.applyDamage(boss, Math.max(0, Number(amount) || 0));
            if (damage.applied) {
                crystalPenitentAI.provoke(boss, gameState.player);
                gameSfx.play(damage.killed ? 'penitentDeath' : 'penitentHit');
                if (damage.killed) {
                    portalBossEffects.cancelTell();
                    portalBossEffects.cancelSlide();
                    setPortalSealed(false);
                }
            }
            updateBossHud();
            return { ...damage, hp: boss.hp, enraged: boss.enraged, portalSealed: gameState.portalSealed };
        },
        getState: () => ({
            hp: gameState.portalBoss.hp,
            maxHp: gameState.portalBoss.maxHp,
            state: gameState.portalBoss.state,
            frame: gameState.portalBoss.currentFrame,
            animation: gameState.portalBoss.currentAnimation,
            direction: gameState.portalBoss.direction,
            enraged: gameState.portalBoss.enraged,
            dead: gameState.portalBoss.isDead,
            portalSealed: gameState.portalSealed,
            gameRunning: gameState.running,
            gamePaused,
            gameLastTime: gameState.lastTime,
            gameLoopFrameCount,
            webglContextLost,
            rendererContextLost: Boolean(renderer.getContext?.()?.isContextLost?.()),
            playerHp: gameState.player.hp,
            playerDead: gameState.player.isDead,
            playerCanReceiveDamage: gameState.player.canReceiveDamage,
            playerBodyHitbox: combatSystem.getBodyHitbox(gameState.player),
            playerPosition: { x: gameState.player.x, y: gameState.player.y },
            bossPosition: { x: gameState.portalBoss.x, y: gameState.portalBoss.y },
            bossToPlayerDistance: Math.hypot(
                gameState.portalBoss.x + gameState.portalBoss.width / 2 -
                    gameState.player.x - gameState.player.width / 2,
                gameState.portalBoss.y + gameState.portalBoss.height / 2 -
                    gameState.player.y - gameState.player.height / 2
            ),
            bossStateTimerMs: gameState.portalBoss.stateTimerMs,
            bossTargetMemoryRemainingMs: gameState.portalBoss.targetMemoryRemainingMs,
            bossLastKnownTarget: gameState.portalBoss.lastKnownTarget,
            bossMoveSpeed: gameState.portalBoss.moveSpeed,
            bossReinforcementsSpawned: gameState.portalBoss.reinforcementsSpawned,
            reinforcementCount: gameState.monsters.filter(monster => monster.bossReinforcement).length,
            reinforcements: gameState.monsters.filter(monster => monster.bossReinforcement).map(monster => ({
                presetId: monster.presetId,
                state: monster.state,
                provoked: monster.provoked,
                targetMemoryRemainingMs: monster.targetMemoryRemainingMs
            })),
            slideHitPlayer: gameState.portalBoss.slideHitPlayer,
            slideFinisherHit: gameState.portalBoss.slideFinisherHit,
            slideCooldownRemainingMs: gameState.portalBoss.slideCooldownRemainingMs,
            slidePhase: gameState.portalBoss.slidePhase,
            slidePhaseRemainingMs: gameState.portalBoss.slidePhaseRemainingMs,
            slideElapsedMs: gameState.portalBoss.slideElapsedMs,
            slideFinisherElapsedMs: gameState.portalBoss.slideFinisherElapsedMs,
            slideTravelled: gameState.portalBoss.slideTravelled,
            slideTravelDistance: gameState.portalBoss.slideTravelDistance,
            slideLane: crystalPenitentAI.getSlideLane(gameState.portalBoss),
            slideLaneIntersectsPlayer: (() => {
                const lane = crystalPenitentAI.getSlideLane(gameState.portalBoss);
                return Boolean(lane && crystalPenitentAI.intersectsSlideLane(
                    lane,
                    combatSystem.getBodyHitbox(gameState.player)
                ));
            })(),
            portalRoom: gameState.portalRoom,
            bossPlayerBodyGap: combatSystem.gapBetween(
                combatSystem.getBodyHitbox(gameState.portalBoss),
                combatSystem.getBodyHitbox(gameState.player)
            ),
            bossCanSeePlayer: monsterAI.isPlayerVisible(
                gameState.portalBoss, gameState.player, gameState.monsterGrid, TILE_SIZE
            ),
            bossSlamHitPlayer: gameState.portalBoss.slamHitPlayer,
            comboHitFlags: gameState.portalBoss.comboHitFlags,
            comboSoundFlags: gameState.portalBoss.comboSoundFlags,
            comboDebugFrame: gameState.portalBoss.comboDebugFrame,
            comboDebugHitIndex: gameState.portalBoss.comboDebugHitIndex,
            comboDebugHitbox: gameState.portalBoss.comboDebugHitbox,
            comboDebugIntersects: gameState.portalBoss.comboDebugIntersects,
            comboDebugDamageAttempted: gameState.portalBoss.comboDebugDamageAttempted,
            comboDebugDamageIndex: gameState.portalBoss.comboDebugDamageIndex,
            comboDebugDamageApplied: gameState.portalBoss.comboDebugDamageApplied,
            comboDebugHpAfter: gameState.portalBoss.comboDebugHpAfter,
            slamElapsedMs: gameState.portalBoss.slamElapsedMs,
            slamCooldownRemainingMs: gameState.portalBoss.slamCooldownRemainingMs,
            comboCooldownRemainingMs: gameState.portalBoss.comboCooldownRemainingMs,
            wave: portalBossEffects.getWave(),
            waveIntersectsPlayer: portalBossEffects.getWave()
                ? crystalPenitentAI.intersectsExpandingWave(
                    portalBossEffects.getWave(),
                    combatSystem.getBodyHitbox(gameState.player)
                )
                : false,
            effects: portalBossEffects.getState()
        }),
        getHudState: () => ({
            visible: !bossHud?.classList.contains('hidden'),
            hpWidth: bossHpFill?.style.width ?? '',
            phase: bossPhaseLabel?.textContent ?? '',
            enraged: bossHud?.classList.contains('is-enraged') ?? false
        })
    });
}

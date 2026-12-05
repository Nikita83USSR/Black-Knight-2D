const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const WORLD_SCALE = require('../world-scale.js');
const main = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');

assert.match(main, /import \* as THREE from ['"]https:\/\/cdn\.jsdelivr\.net\/npm\/three@0\.170\.0/);
assert.match(main, /new THREE\.WebGLRenderer/);
assert.match(main, /new THREE\.OrthographicCamera/);
assert.match(main, /dungeonWalls\.getRuns/);
assert.match(main, /UPPER_WALL_OVERLAP = WORLD_SCALE\.UPPER_WALL_OVERLAP/);
assert.match(main, /const GRID_WIDTH = 96/);
assert.match(main, /const GRID_HEIGHT = 54/);
assert.match(main, /renderer\.setSize\(window\.innerWidth, window\.innerHeight, false\)/);
assert.match(main, /-window\.innerWidth \/ \(2 \* CAMERA_ZOOM\)/);
assert.match(main, /const viewWidth=window\.innerWidth\/CAMERA_ZOOM/);
assert.match(main, /const viewDepth=window\.innerHeight\/\(CAMERA_ZOOM\*CAMERA_COS_PITCH\)/);
assert.match(main, /const CAMERA_VERTICAL_PROJECTION = CAMERA_COS_PITCH/);
assert.match(main, /const WORLD_SCALE = globalThis\.BlackKnightWorldScale/);
assert.match(main, /const PIXEL_ART_SCALE = WORLD_SCALE\.PIXEL_ART_SCALE/);
assert.match(main, /const PLAYER_WORLD_SIZE = WORLD_SCALE\.CHARACTER_WORLD_SIZE/);
assert.equal(WORLD_SCALE.TILE_SIZE, WORLD_SCALE.CHARACTER_WORLD_SIZE);
assert.equal(WORLD_SCALE.WALL_DEPTH, WORLD_SCALE.CHARACTER_WORLD_SIZE / 6);
assert.equal(WORLD_SCALE.CAMERA_ZOOM, 2);
assert.match(main, /width: PLAYER_WORLD_SIZE,[\s\S]*?height: PLAYER_WORLD_SIZE/);
assert.match(main, /spriteWidth = cellWidth \* PIXEL_ART_SCALE \/ CAMERA_ZOOM/);
assert.match(main, /spriteHeight = cellHeight \* PIXEL_ART_SCALE \/ CAMERA_ZOOM/);
assert.match(main, /2x nearest-neighbour scale/);
assert.match(main, /const TARGET_BRICK_SCREEN_RATIO = 2/);
assert.match(main, /const brickWorldHeight = brickWorldWidth \/[\s\S]*?CAMERA_VERTICAL_PROJECTION/);
assert.match(main, /const WALL_HEIGHT = brickWorldHeight \* wallPattern\.courses/);
assert.doesNotMatch(main, /GAME_VIEW_WIDTH|GAME_VIEW_HEIGHT|177\.7778vh|56\.25vw/);
assert.match(main, /new THREE\.BoxGeometry\(run\.length, WALL_HEIGHT, run\.depth\)/);
assert.match(main, /new THREE\.BoxGeometry\(run\.depth, WALL_HEIGHT, run\.length\)/);
assert.match(main, /new THREE\.MeshBasicMaterial\(\{ map: texture, color: 0xffffff \}\)/);
assert.match(main, /new THREE\.MeshBasicMaterial\(\{\s*map: dungeonTextures\.floor/);
assert.doesNotMatch(main, /WALL_FACE_VISIBLE_HEIGHT|WALL_FOOT_COLLISION_HEIGHT|WALL_FACE_FADE|Fog\(|PointLight|DirectionalLight|HemisphereLight|torchFixtures|playerLantern/);
assert.doesNotMatch(main, /getCorners|upperFaceMaterial|lowerFaceMaterial|WALL_FACE_FADE/);
assert.match(main, /dungeonCollision\.moveWithWallSlide/);
assert.match(main, /tileSize: TILE_SIZE,\s*epsilon: COLLISION_EPSILON/);
assert.match(main, /playerSprite\.name = '3D knight billboard'/);
assert.match(main, /playerSprite\.renderOrder = 10/);
assert.match(main, /BlackKnightMusic\.createMusicPlayer/);
assert.match(main, /tracks:\s*\[0\]/);
assert.match(main, /loopSingle:\s*true/);
assert.match(main, /tracks:\s*Array\.from\(\{ length: 20 \}/);
assert.match(main, /shuffle:\s*true/);
assert.match(main, /menuMusicPlayer\.preload\(\)/);
assert.match(main, /const introScreen = document\.getElementById\('intro-screen'\)/);
assert.match(main, /enterMainMenuFromGesture\(event\)/);
assert.match(main, /introScreen\.classList\.add\('hidden'\)/);
assert.match(main, /menuScreen\.inert = false/);
assert.match(main, /menuScreen\.setAttribute\('aria-hidden', 'false'\)/);
assert.match(main, /document\.addEventListener\('pointerdown', enterMainMenuFromGesture/);
assert.match(main, /document\.addEventListener\('keydown', enterMainMenuFromGesture/);
assert.match(main, /menuMusicPlayer\.start\(\)/);
assert.match(main, /gameMusicPlayer\.prepare\(\)/);
assert.match(main, /menuMusicPlayer\.stop\(\)/);
assert.match(main, /gameMusicPlayer\.start\(\)/);

const walls = require('../dungeon-walls.js');
assert.equal(typeof walls.getRuns, 'function');
const collision = require('../dungeon-collision.js');
assert.equal(typeof collision.isBlockedPosition, 'function');
assert.equal(typeof collision.moveWithWallSlide, 'function');
const textures = require('../dungeon-textures.js');
assert.equal(typeof textures.createWallPixels, 'function');
assert.equal(textures.wallPattern.bricksPerTile, 3);
assert.equal(textures.wallPattern.courses, 11);
const cameraVerticalProjection = WORLD_SCALE.CAMERA_HEIGHT /
    Math.hypot(WORLD_SCALE.CAMERA_HEIGHT, WORLD_SCALE.CAMERA_DEPTH);
const brickWorldWidth = WORLD_SCALE.TILE_SIZE / textures.wallPattern.bricksPerTile;
const brickWorldHeight = brickWorldWidth / textures.wallPattern.targetScreenRatio / cameraVerticalProjection;
const wallScreenHeight = brickWorldHeight * textures.wallPattern.courses *
    cameraVerticalProjection * WORLD_SCALE.CAMERA_ZOOM;
assert.ok(Math.abs(brickWorldWidth * WORLD_SCALE.CAMERA_ZOOM /
    (brickWorldHeight * cameraVerticalProjection * WORLD_SCALE.CAMERA_ZOOM) - 2) < 1e-12);
assert.ok(wallScreenHeight >=
    WORLD_SCALE.CHARACTER_ATLAS_CELL_HEIGHT *
    WORLD_SCALE.CAMERA_ZOOM *
    WORLD_SCALE.WALL_CLEARANCE_OVER_SPRITE_CELL,
    'procedural wall must stand at least 20% taller than the complete billboard cell');
assert.ok(Math.abs(WORLD_SCALE.PLAYER_MOVE_SPEED / WORLD_SCALE.CHARACTER_WORLD_SIZE - 4.6875) < 1e-12);
const music = require('../music-player.js');
assert.equal(typeof music.createMusicPlayer, 'function');

assert.match(html, /<link rel="preload" href="music\/0\.mp3" as="audio" type="audio\/mpeg">/);
assert.match(html, /id="intro-screen" class="intro-screen"/);
assert.match(html, /id="menu-screen"[^>]*aria-hidden="true" inert/);
assert.match(html, /<canvas id="gameCanvas"/);
assert.match(html, /world-scale\.js\?v=character-world-scale-01/);
assert.match(html, /dungeon-walls\.js\?v=character-world-scale-01/);
assert.match(html, /dungeon-collision\.js\?v=character-world-scale-01/);
assert.match(html, /dungeon-textures\.js\?v=character-world-scale-01/);
assert.match(html, /style\.css\?v=resolution-independent-game-01/);
assert.match(html, /main\.js\?v=character-world-scale-01/);
assert.match(html, /menu-renderer\.js\?v=menu-cover-art-01/);
assert.match(css, /#gameCanvas[\s\S]*?width: 100%;[\s\S]*?height: 100%/);
assert.match(css, /center center \/ cover no-repeat/);
assert.doesNotMatch(html, /dungeon-decoration\.js/);
assert.match(html, /music-player\.js\?v=lazy-music-04/);
assert.match(html, /menu-renderer\.js\?v=menu-cover-art-01/);

const atlasManifest = JSON.parse(fs.readFileSync(path.join(root, 'Black_knight_in_black_st-Idle.json'), 'utf8'));
const atlasPng = fs.readFileSync(path.join(root, atlasManifest.spritesheet.path));
assert.equal(atlasPng.readUInt32BE(16), atlasManifest.spritesheet.sheet_size.width);
assert.equal(atlasPng.readUInt32BE(20), atlasManifest.spritesheet.sheet_size.height);
assert.equal(atlasPng[25], 6, 'PixelLab PNG must retain its alpha channel');
assert.equal(atlasManifest.spritesheet.columns * atlasManifest.spritesheet.cell_size.width, atlasManifest.spritesheet.sheet_size.width);
assert.equal(atlasManifest.spritesheet.rows.length * atlasManifest.spritesheet.cell_size.height, atlasManifest.spritesheet.sheet_size.height);
assert.equal(atlasManifest.character.directions, 8);
const rotationRow = atlasManifest.spritesheet.rows.find(row => row.type === 'rotations');
assert.equal(rotationRow?.frame_count, 8);
for (const direction of ['south', 'east', 'north', 'west']) {
    const idleRow = atlasManifest.spritesheet.rows.find(row => row.type === 'animation' && row.animation === 'Idle' && row.direction === direction);
    const runRow = atlasManifest.spritesheet.rows.find(row => row.type === 'animation' && row.animation === 'Running' && row.direction === direction);
    const attackRow = atlasManifest.spritesheet.rows.find(row => row.type === 'animation' && row.direction === direction && row.animation !== 'Idle' && row.animation !== 'Running');
    assert.equal(idleRow?.frame_count, 8, 'Idle must have 8 frames for ' + direction);
    assert.equal(runRow?.frame_count, 8, 'Run must have 8 frames for ' + direction);
    assert.equal(attackRow?.frame_count, 9, 'Attack must have 9 frames for ' + direction);
}
assert.match(main, /loadPixelLabPlayerAtlas/);
assert.match(main, /byDirection/);
assert.match(main, /'run' : 'idle'/);
assert.match(main, /p\.direction = horizontalDominant/);
assert.match(main, /const spriteWidth = cellWidth \* PIXEL_ART_SCALE \/ CAMERA_ZOOM/);
assert.match(main, /const spriteHeight = cellHeight \* PIXEL_ART_SCALE \/ CAMERA_ZOOM/);
assert.match(main, /character\.size\.width !== PLAYER_ARTWORK_SIZE/);
assert.match(main, /character\.size\.height !== PLAYER_ARTWORK_SIZE/);
assert.match(main, /character\.size\.height \* PIXEL_ART_SCALE \/ \(2 \* CAMERA_ZOOM\)/);
assert.doesNotMatch(main, /const visualWidth = gameState\.player\.width|const visualHeight = 52|spriteScale = visualWidth/);
assert.match(main, /const directionalFrames = anim\?\.byDirection\?\.\[p\.direction\]/);
assert.match(main, /const frameCount = frameList\?\.length \|\| 0/);
assert.match(main, /if \(anim && frameCount > 0\)/);
assert.match(main, /Never leave movement locked if an animation clip is missing/);
assert.match(main, /!e\.repeat && !gameState\.player\.isAttacking/);

const menu = fs.readFileSync(path.join(root, 'menu-renderer.js'), 'utf8');
assert.match(menu, /shadowMaterial/);
assert.match(menu, /shadow\.position\.set\(centerX \+ 2\.5, centerY - 3, 6\.82\)/);
assert.match(css, /#intro-screen/);
assert.match(css, /\.intro-prompt/);
assert.match(css, /\.menu-actions[\s\S]*?top:\s*50%/);
assert.match(css, /font-size:\s*clamp\(35px,\s*3\.965vw,\s*52px\)/);

console.log('PASS: simple grid walls, unlit masonry, shared collision, 3D runtime and soundtrack.');

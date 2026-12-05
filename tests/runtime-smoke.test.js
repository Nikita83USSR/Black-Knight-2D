const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const main = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');

assert.match(main, /import \* as THREE from ['"]https:\/\/cdn\.jsdelivr\.net\/npm\/three@0\.170\.0/);
assert.match(main, /new THREE\.WebGLRenderer/);
assert.match(main, /new THREE\.OrthographicCamera/);
assert.match(main, /dungeonWalls\.getRuns/);
assert.match(main, /UPPER_WALL_OVERLAP = 18/);
assert.match(main, /new THREE\.BoxGeometry\(run\.length, WALL_HEIGHT, run\.depth\)/);
assert.match(main, /new THREE\.BoxGeometry\(run\.depth, WALL_HEIGHT, run\.length\)/);
assert.match(main, /new THREE\.MeshBasicMaterial\(\{ map: texture, color: 0xffffff \}\)/);
assert.match(main, /new THREE\.MeshBasicMaterial\(\{\s*map: dungeonTextures\.floor/);
assert.doesNotMatch(main, /WALL_FACE_VISIBLE_HEIGHT|WALL_FOOT_COLLISION_HEIGHT|WALL_FACE_FADE|Fog\(|PointLight|DirectionalLight|HemisphereLight|torchFixtures|playerLantern/);
assert.doesNotMatch(main, /getCorners|upperFaceMaterial|lowerFaceMaterial|WALL_FACE_FADE/);
assert.match(main, /dungeonCollision\.moveWithWallSlide/);
assert.match(main, /tileSize: TILE_SIZE,\s*epsilon: COLLISION_EPSILON/);
assert.match(main, /playerSprite\.name='3D knight billboard'/);
assert.match(main, /playerSprite\.renderOrder = 10/);
assert.match(main, /BlackKnightMusic\.createMusicPlayer/);
assert.match(main, /tracks:\s*\[0\]/);
assert.match(main, /loopSingle:\s*true/);
assert.match(main, /tracks:\s*Array\.from\(\{ length: 20 \}/);
assert.match(main, /shuffle:\s*true/);
assert.match(main, /menuMusicPlayer\.preload\(\)/);
assert.match(main, /menuMusicPlayer\.start\(\)/);
assert.match(main, /menuMusicPlayer\.stop\(\)/);
assert.match(main, /gameMusicPlayer\.start\(\)/);

const walls = require('../dungeon-walls.js');
assert.equal(typeof walls.getRuns, 'function');
const collision = require('../dungeon-collision.js');
assert.equal(typeof collision.isBlockedPosition, 'function');
assert.equal(typeof collision.moveWithWallSlide, 'function');
const textures = require('../dungeon-textures.js');
assert.equal(typeof textures.createWallPixels, 'function');
const music = require('../music-player.js');
assert.equal(typeof music.createMusicPlayer, 'function');

assert.match(html, /<link rel="preload" href="music\/0\.mp3" as="audio" type="audio\/mpeg">/);
assert.match(html, /<canvas id="gameCanvas"/);
assert.match(html, /dungeon-walls\.js\?v=straight-wall-runs-01/);
assert.match(html, /dungeon-collision\.js\?v=grid-aabb-01/);
assert.match(html, /dungeon-textures\.js\?v=simple-stone-01/);
assert.match(html, /main\.js\?v=three-engine-10/);
assert.doesNotMatch(html, /dungeon-decoration\.js/);
assert.match(html, /music-player\.js\?v=lazy-music-03/);
assert.match(html, /menu-renderer\.js\?v=three-menu-webgl-02/);

const menu = fs.readFileSync(path.join(root, 'menu-renderer.js'), 'utf8');
assert.match(menu, /shadowMaterial/);
assert.match(menu, /shadow\.position\.set\(centerX \+ 2\.5, centerY - 3, 6\.82\)/);
assert.match(css, /\.menu-actions[\s\S]*?top:\s*50%/);
assert.match(css, /font-size:\s*clamp\(35px,\s*3\.965vw,\s*52px\)/);

console.log('PASS: simple grid walls, unlit masonry, shared collision, 3D runtime and soundtrack.');

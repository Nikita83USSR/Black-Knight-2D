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
assert.match(main, /new THREE\.InstancedMesh/);
assert.match(main, /new THREE\.MeshStandardMaterial/);
assert.match(main, /new THREE\.PointLight/);
assert.match(main, /new THREE\.AmbientLight/);
assert.match(main, /DungeonDecoration\.getNorthWallTorchAnchors/);
assert.match(main, /TORCH_LIGHT_INTENSITY = 62/);
assert.match(main, /new THREE\.PointLight\(0xffa35c, TORCH_LIGHT_INTENSITY, TORCH_LIGHT_RANGE, 2\)/);
assert.match(main, /wallFaceLight\.position\.set\(0, 260, 900\)/);
assert.match(main, /depthWrite: false,\s*depthTest: false/);
assert.match(main, /Upper inner wall faces — back layer/);
assert.match(main, /Lower outer wall faces — character stays visible/);
assert.match(main, /Horizontal 10px wall perimeter/);
assert.match(main, /10px wall corner blocks/);
assert.match(main, /playerSprite\.renderOrder = 10/);
assert.match(main, /new THREE\.Fog\(0x08090c, 2400, 5200\)/);
assert.doesNotMatch(main, /selectTorchRooms/);
assert.match(main, /playerLantern\.position\.set/);
assert.match(main, /dungeonCollision\.moveWithWallSlide/);
assert.match(main, /dungeonWalls\.getSegments/);
assert.doesNotMatch(main, /WALL_FACE_FADE_HEIGHT|courses|joints/);
assert.match(main, /BlackKnightMusic\.createMusicPlayer/);
assert.match(main, /musicPlayer\.start\(\)/);
assert.match(main, /function buildDungeonScene/);
assert.doesNotMatch(main, /canvas\.getContext\(['"]2d['"]\)/);
assert.doesNotMatch(main, /ctx\.fillRect|ctx\.drawImage|ctx\.clearRect/);

const decoration = require('../dungeon-decoration.js');
assert.equal(typeof decoration.getNorthWallTorchAnchors, 'function');
const walls = require('../dungeon-walls.js');
assert.equal(typeof walls.getSegments, 'function');
assert.equal(typeof walls.getCorners, 'function');
const collision = require('../dungeon-collision.js');
assert.equal(typeof collision.isBlockedPosition, 'function');
assert.equal(typeof collision.moveWithWallSlide, 'function');
const music = require('../music-player.js');
assert.equal(typeof music.createMusicPlayer, 'function');

assert.match(html, /<canvas id="gameCanvas"/);
assert.match(html, /dungeon-walls\.js\?v=legacy-wall-layout-01/);
assert.match(html, /dungeon-collision\.js\?v=wall-slide-02/);
assert.match(html, /music-player\.js\?v=lazy-music-01/);
assert.match(html, /main\.js\?v=three-engine-05/)
assert.match(html, /menu-renderer\.js\?v=three-menu-webgl-02/);
const menu = fs.readFileSync(path.join(root, 'menu-renderer.js'), 'utf8');
assert.match(menu, /shadowMaterial/);
assert.match(menu, /shadow\.position\.set\(centerX \+ 2\.5, centerY - 3, 6\.82\)/);
assert.match(menu, /shadowMesh\.renderOrder = 7/);
assert.match(menu, /mesh\.userData\.shadowMesh\.material\.map = nextTexture/);
assert.match(css, /0 4px 8px rgba\(0, 0, 0, 0\.95\)/);
assert.match(css, /\.menu-actions[\s\S]*?top:\s*50%/);
assert.match(css, /font-size:\s*clamp\(35px,\s*3\.965vw,\s*52px\)/);

console.log('PASS: Three.js runtime, shared wall collision, lazy music hooks and no 2D gameplay renderer.');

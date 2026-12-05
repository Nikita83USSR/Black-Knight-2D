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
assert.match(main, /emissive:0x3b3f46,emissiveIntensity:1\.35,depthWrite:false/);
assert.match(main, /playerSprite\.renderOrder = 10/);
assert.match(main, /new THREE\.Fog\(0x08090c, 2400, 5200\)/);
assert.doesNotMatch(main, /selectTorchRooms/);
assert.match(main, /playerLantern\.position\.set/);
const decoration = require('../dungeon-decoration.js');
assert.equal(typeof decoration.getNorthWallTorchAnchors, 'function');
assert.match(main, /function isBlockedPosition/);
assert.match(main, /function buildDungeonScene/);
assert.doesNotMatch(main, /canvas\.getContext\(['"]2d['"]\)/);
assert.doesNotMatch(main, /ctx\.fillRect|ctx\.drawImage|ctx\.clearRect/);

assert.match(html, /<canvas id="gameCanvas"/);
assert.match(html, /<script src="dungeon-decoration\.js\?v=wall-torches-01"><\/script>/);
assert.match(html, /<script type="module" src="main\.js\?v=three-engine-03"><\/script>/);
assert.match(html, /menu-renderer\.js\?v=three-menu-webgl-02/);
const menu = fs.readFileSync(path.join(root, 'menu-renderer.js'), 'utf8');
assert.match(menu, /shadowMaterial/);
assert.match(menu, /shadow\.position\.set\(centerX \+ 2\.5, centerY - 3, 6\.82\)/);
assert.match(menu, /shadowMesh\.renderOrder = 7/);
assert.match(menu, /shadow\.material\.map = nextTexture/);
assert.match(css, /0 4px 8px rgba\(0, 0, 0, 0\.95\)/);
assert.match(css, /\.menu-actions[\s\S]*?top:\s*50%/);
assert.match(css, /font-size:\s*clamp\(35px,\s*3\.965vw,\s*52px\)/);

console.log('PASS: Three.js WebGL dungeon renderer, 3D floor/walls/portal/character, no 2D gameplay renderer.');

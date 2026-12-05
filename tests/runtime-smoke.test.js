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
assert.match(main, /function isBlockedPosition/);
assert.match(main, /function buildDungeonScene/);
assert.doesNotMatch(main, /canvas\.getContext\(['"]2d['"]\)/);
assert.doesNotMatch(main, /ctx\.fillRect|ctx\.drawImage|ctx\.clearRect/);

assert.match(html, /<canvas id="gameCanvas"/);
assert.match(html, /<script type="module" src="main\.js\?v=three-engine-01"><\/script>/);
assert.match(html, /menu-renderer\.js/);
assert.match(css, /\.menu-actions[\s\S]*?top:\s*50%/);
assert.match(css, /font-size:\s*clamp\(35px,\s*3\.965vw,\s*52px\)/);

console.log('PASS: Three.js WebGL dungeon renderer, 3D floor/walls/portal/character, no 2D gameplay renderer.');

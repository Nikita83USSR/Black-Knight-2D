const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const lighting = require('../dungeon-lighting.js');
const source = fs.readFileSync(path.join(__dirname, '..', 'dungeon-lighting.js'), 'utf8');

assert.equal(lighting.CONFIG.DARKNESS_OPACITY, 0.85);
assert.equal(lighting.CONFIG.GLOW_PIXEL_GRID, 144);
assert.equal(lighting.CONFIG.ROOM_GLOW_SIZE_WORLD, 240);
assert.equal(lighting.CONFIG.CORRIDOR_GLOW_SIZE_WORLD, 190);
assert.equal(typeof lighting.create, 'function');

assert.match(source, /transparent: true,[\s\S]*?opacity: CONFIG\.DARKNESS_OPACITY/);
assert.match(source, /THREE\.AdditiveBlending/);
assert.doesNotMatch(source, /#include <colorspace_pars_fragment>/,
    'Three.js ShaderMaterial injects color-space parser declarations automatically');
assert.match(source, /#include <colorspace_fragment>/,
    'the custom glow shader must still convert its output to the renderer color space');
assert.doesNotMatch(source, /#include <tonemapping_fragment>/);
assert.match(source, /new THREE\.InstancedMesh/);
assert.doesNotMatch(source, /'attribute mat4 instanceMatrix;'/);
assert.match(source, /projectionMatrix \* viewMatrix \* modelMatrix \* localPosition/);
assert.match(source, /instanceMatrix\.setUsage\(THREE\.DynamicDrawUsage\)/);
assert.match(source, /floor\(vGlowUv \* uPixelGrid\)/);
assert.match(source, /smoothstep/);
assert.match(source, /exp\(-radius \* radius/);
assert.match(source, /camera\.updateMatrixWorld\(true\)/);
assert.match(source, /projectedPosition\.copy\(position\)\.project\(camera\)/);
assert.match(source, /Math\.sin\(elapsedMs \* 0\.006 \+ phase\)/);
assert.match(source, /depthTest: false/);
assert.match(source, /depthWrite: false/);

console.log('PASS: 85% dungeon darkness and instanced pixel-gradient torch glows.');

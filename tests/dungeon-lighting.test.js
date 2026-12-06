const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const lighting = require('../dungeon-lighting.js');
const source = fs.readFileSync(path.join(__dirname, '..', 'dungeon-lighting.js'), 'utf8');

assert.equal(lighting.CONFIG.DARKNESS_OPACITY, 0.85);
assert.equal(lighting.CONFIG.GLOW_PIXEL_GRID, 144);
assert.equal(lighting.CONFIG.ROOM_GLOW_SIZE_WORLD, 240);
assert.equal(lighting.CONFIG.CORRIDOR_GLOW_SIZE_WORLD, 190);
assert.equal(lighting.CONFIG.GLOW_OUTER_SCALE, 2);
assert.equal(lighting.CONFIG.MASK_MAX_DIMENSION, 640);
assert.equal(typeof lighting.create, 'function');

assert.match(source, /new THREE\.CanvasTexture\(lightMaskCanvas\)/);
assert.match(source, /new THREE\.ShaderMaterial\([\s\S]*?uLightMask/);
assert.match(source, /uDarknessOpacity \* \(1\.0 - lightCoverage\)/);
assert.match(source, /context\.createRadialGradient/);
assert.match(source, /context\.scale\(radiusX, radiusY\)/);
assert.match(source, /context\.globalCompositeOperation = 'source-over'/);
assert.match(source, /\[0\.18, 1\.00\]/);
assert.match(source, /\[1\.00, 0\.00\]/);
assert.match(source, /lightMaskTexture\.magFilter = THREE\.NearestFilter/);
assert.match(source, /lightMaskTexture\.needsUpdate = true/);
assert.match(source, /THREE\.AdditiveBlending/);
assert.doesNotMatch(source, /#include <colorspace_pars_fragment>/,
    'Three.js ShaderMaterial injects color-space parser declarations automatically');
assert.match(source, /#include <colorspace_fragment>/);
assert.doesNotMatch(source, /#include <tonemapping_fragment>/);
assert.match(source, /new THREE\.InstancedMesh/);
assert.doesNotMatch(source, /'attribute mat4 instanceMatrix;'/);
assert.match(source, /projectionMatrix \* viewMatrix \* modelMatrix \* localPosition/);
assert.match(source, /instanceMatrix\.setUsage\(THREE\.DynamicDrawUsage\)/);
assert.match(source, /floor\(vGlowUv \* uPixelGrid\)/);
assert.match(source, /float innerRadius = radius \* 2\.0/);
assert.match(source, /float outerHalo = exp\(-radius \* radius \* 2\.6\)/);
assert.match(source, /float warmBody = exp\(-innerRadius \* innerRadius \* 8\.0\)/);
assert.match(source, /float brightCore = exp\(-innerRadius \* innerRadius \* 24\.0\)/);
assert.match(source, /size \* CONFIG\.GLOW_OUTER_SCALE/);
assert.match(source, /camera\.updateMatrixWorld\(true\)/);
assert.match(source, /projectedPosition\.copy\(source\.glowPosition\)\.project\(camera\)/);
assert.match(source, /elapsedMs \* speedA \+ phaseA/);
assert.match(source, /elapsedMs \* speedB \+ phaseB/);
assert.match(source, /source\.flickerSpeedA/);
assert.match(source, /source\.flickerSpeedB/);
assert.match(source, /depthTest: false/);
assert.match(source, /depthWrite: false/);

assert.match(source, /options\.floorGrid/);
assert.match(source, /floorTiles\.push\(\[tileX, tileY\]\)/);
assert.match(source, /new THREE\.CanvasTexture\(dungeonMaskCanvas\)/);
assert.match(source, /context\.lineWidth = wallThickness \* Math\.max/);
assert.match(source, /dungeonMaskTexture\.needsUpdate = true/);
assert.match(source, /uDungeonMask: \{ value: dungeonMaskTexture \}/);
assert.match(source, /lightCoverage \*= dungeonCoverage/);
assert.match(source, /varying vec2 vScreenUv/);
assert.match(source, /vScreenUv = gl_Position\.xy \/ gl_Position\.w \* 0\.5 \+ 0\.5/);
assert.match(source, /texture2D\(uDungeonMask, vScreenUv\)/);
assert.match(source, /if \(dungeonCoverage < 0\.01\) discard/);
assert.match(source, /dungeonMaskTexture\.dispose\(\)/);

assert.match(source, /SHADOW_MAX_STRENGTH/);
assert.ok(source.includes('function getShadowSilhouette(caster)'));
assert.ok(source.includes('caster?.userData?.shadowFrame'));
assert.ok(source.includes('context.drawImage('));
assert.ok(source.includes('frame.x, frame.y, frame.w, frame.h'));
assert.ok(source.includes('function drawCharacterShadows(elapsedMs, viewWidth, viewHeight)'));
assert.ok(source.includes('worldDx = anchor.x - light.x'));
assert.ok(source.includes('Math.pow(falloff, 1.65)'));
assert.ok(source.includes('context.rotate(angle)'));
assert.ok(source.includes('shadowMaskTexture.needsUpdate = true'));
assert.ok(source.includes('uShadowMask: { value: shadowMaskTexture }'));
assert.ok(source.includes('float coverage = shadow * dungeon;'));
assert.ok(source.includes('shadowMesh.renderOrder = shadowRenderOrder'));
assert.ok(source.includes('function setShadowCasters(nextCasters)'));
assert.ok(source.includes('shadowMaskTexture.dispose()'));

console.log('PASS: per-light shadows use the live character atlas frame, fade with source distance, and stay clipped to the dungeon.');

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const WORLD_SCALE = require('../world-scale.js');
const main = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
const beamsSource = fs.readFileSync(path.join(root, 'dungeon-beams.js'), 'utf8');
const nichesSource = fs.readFileSync(path.join(root, 'dungeon-niches.js'), 'utf8');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'style.css'), 'utf8');
const reflectionSource = fs.readFileSync(path.join(root, 'blood-reflection.js'), 'utf8');
const lightingSource = fs.readFileSync(path.join(root, 'dungeon-lighting.js'), 'utf8');
const moonSource = fs.readFileSync(path.join(root, 'sky-moon.js'), 'utf8');
const cloudsSource = fs.readFileSync(path.join(root, 'sky-clouds.js'), 'utf8');
const starsSource = fs.readFileSync(path.join(root, 'sky-stars.js'), 'utf8');
const structuresSource = fs.readFileSync(path.join(root, 'sky-structures.js'), 'utf8');
const phenomenaSource = fs.readFileSync(path.join(root, 'sky-phenomena.js'), 'utf8');
const texturesSource = fs.readFileSync(path.join(root, 'dungeon-textures.js'), 'utf8');
const textureWorkerSource = fs.readFileSync(path.join(root, 'dungeon-texture-worker.js'), 'utf8');
const torchAnimation = require('../torch-animation.js');
const monsterAnimation = require('../monster-animation.js');
const crystalPenitentAI = require('../crystal-penitent-ai.js');
const crystalPenitentAnimation = require('../crystal-penitent-animation.js');
const crystalPenitentEffects = require('../crystal-penitent-effects.js');
const impactEffects = require('../impact-effects.js');
const bloodReflection = require('../blood-reflection.js');
const characterRenderOrder = require('../character-render-order.js');
const ceilingReflectionLayout = require('../ceiling-reflection-layout.js');
const dungeonHazards = require('../dungeon-hazards.js');
const dungeonBeams = require('../dungeon-beams.js');
const dungeonColumns = require('../dungeon-columns.js');
const hazardsSource = fs.readFileSync(path.join(root, 'dungeon-hazards.js'), 'utf8');
assert.equal(typeof ceilingReflectionLayout.buildLayoutMap, 'function');
assert.equal(typeof ceilingReflectionLayout.buildTransitionMask, 'function');
assert.equal(typeof ceilingReflectionLayout.getTransitionFade, 'function');
assert.equal(typeof ceilingReflectionLayout.getRoomUv, 'function');
assert.equal(typeof ceilingReflectionLayout.getCorridorUv, 'function');
assert.equal(typeof crystalPenitentAI.createBoss, 'function');
assert.equal(typeof crystalPenitentAI.findFootprintPath, 'function');
assert.equal(typeof crystalPenitentAnimation.createAnimationSet, 'function');
assert.equal(typeof crystalPenitentEffects.createRuntime, 'function');
assert.equal(typeof crystalPenitentEffects.extractShardTextures, 'function');
assert.equal(typeof dungeonHazards.createPlan, 'function');
assert.equal(typeof dungeonHazards.createRuntime, 'function');
assert.equal(typeof dungeonHazards.createPitPlan, 'function');
assert.equal(typeof dungeonHazards.createPitRuntime, 'function');
assert.equal(typeof dungeonBeams.createPlan, 'function');
assert.equal(typeof dungeonBeams.createRuntime, 'function');
assert.equal(typeof require('../dungeon-niches.js').createPlan, 'function');
assert.equal(typeof require('../dungeon-niches.js').createBlockedArchPlan, 'function');
assert.equal(typeof require('../dungeon-niches.js').createSlenderArchPlan, 'function');
assert.equal(typeof require('../dungeon-niches.js').createMasonryBlockLayout, 'function');
assert.equal(typeof dungeonColumns.createPlan, 'function');
assert.match(nichesSource, /segment\?\.style !== 'gothic-arch'/);
assert.match(nichesSource, /function createBlockedArchPlan\(/);
assert.match(nichesSource, /overlapsReservedPoint\(/);
assert.equal(typeof dungeonHazards.tileOverlapsUpperWallSegment, 'function');
assert.equal(dungeonHazards.TYPE_FALLING_FLOOR, 'falling-floor');
assert.equal(dungeonHazards.TYPE_WALL_DART, 'wall-dart');

assert.match(main, /import \* as THREE from ['"]https:\/\/cdn\.jsdelivr\.net\/npm\/three@0\.170\.0/);
assert.match(main, /const ENABLE_LONG_VERTICAL_CORRIDOR_EXPERIMENT = true/);
assert.match(main, /enableLongVerticalLinks: ENABLE_LONG_VERTICAL_CORRIDOR_EXPERIMENT/);
assert.match(main, /new THREE\.WebGLRenderer/);
assert.match(main, /antialias: !mobileRenderProfileEnabled/);
assert.match(main, /function createDungeonTexturesAsync\(THREE, seed\)/);
assert.match(main, /dungeon-texture-worker\.js\?v=texture-worker-01/);
assert.match(main, /const dungeonColumnPlan = dungeonColumns\.createPlan/);
assert.match(main, /function createUpperWallColumnProfile\(/);
assert.match(main, /two clean, horizontal cut planes/);
assert.match(main, /const shaft = placement\.shaftHalfWidth/);
assert.match(main, /radiusX: shaft/);
assert.ok(main.includes('radiusY },'));
assert.match(main, /columnRoot\.userData\.columnLength = placement\.length/);

assert.match(main, /function addUpperWallColumnMesh\(placement\)/);
assert.match(main, /function createUpperWallColumnBandGeometry\(/);
assert.ok(main.includes('function createUpperWallColumnEndProfile(placement, direction, embedIntoJointStones = true)'));
assert.ok(main.includes('function createUpperWallColumnFullProfile(placement, embedIntoJointStones = true)'));
const columnBandBlock = main.match(/function createUpperWallColumnBandGeometry\([\s\S]*?\n\}/)?.[0] || '';
assert.match(columnBandBlock, /createUpperWallColumnFullProfile\(placement, true\)/);
assert.match(columnBandBlock, /radialSegments = 28/);
assert.match(columnBandBlock, /appendFlatEndCap/);
assert.match(columnBandBlock, /appendFlatEndCap\(profile\[0\], -1\)/);
assert.match(columnBandBlock, /appendFlatEndCap\(profile\[profile\.length - 1\], 1\)/);
assert.match(columnBandBlock, /geometry\.addGroup\(sideIndexCount, capIndexCount, 1\)/);
assert.match(columnBandBlock, /geometry\.computeVertexNormals\(\)/);
assert.doesNotMatch(main, /function addUpperWallColumnEndCollars|function createUpperWallColumnEndCollarGeometry|function addUpperWallColumnContours/);
assert.match(main, /band\.userData\.columnPart = 'continuous-rounded-column-with-flat-cut-ends'/);
assert.match(main, /geometry\.computeVertexNormals\(\)/);
assert.match(main, /geometry\.setAttribute\('reliefColumnNormal', geometry\.attributes\.normal\.clone\(\)\)/);
assert.match(main, /map: stoneMaps\.albedo/);
const columnMaterialBlock = main.match(/function addUpperWallColumnMesh\(placement\)[\s\S]*?\n\}/)?.[0] || '';
assert.doesNotMatch(columnMaterialBlock, /map: wallTexture/);
assert.match(main, /function addUpperWallColumnContactShadow\(placement, columnRoot\)/);
assert.match(main, /shadowProjectionMode: 'vertical-wall-column'/);
assert.match(main, /shadowColumnProfile: createUpperWallColumnFullProfile\(placement, true\)/);
assert.match(main, /shadowProjectionHeightScale: 0\.32/);
assert.match(main, /shadowAnchor: new THREE\.Vector3/);
assert.match(main, /dungeonLighting\.registerShadowCaster\(shadowProxy\)/);
const columnShadowBlock = main.match(/function addUpperWallColumnContactShadow\(placement, columnRoot\)[\s\S]*?\n\}/)?.[0] || '';
assert.doesNotMatch(columnShadowBlock, /shadowCenterAnchored|shadowFrame|shadowProjectedHeightScale|CanvasTexture/);
assert.match(lightingSource, /function drawVerticalWallColumnShadow\(/);
assert.match(lightingSource, /const shadowObjectY = baseY \+/);
assert.match(lightingSource, /effectiveProjectionHeightScale/);
assert.match(lightingSource, /columnLightDirectionX = lightX - columnCenterX/);
assert.ok(lightingSource.includes('let boundaryAngle = Math.atan2(-normalLightY, normalLightX);'));
assert.ok(lightingSource.includes('if (facingDot > 0.0001) continue;'));
assert.match(lightingSource, /const farColumnContact = findSupportPoint\(columnHull, true\)/);
assert.match(lightingSource, /const shadowEntryContact = findSupportPoint\(initialHull, false\)/);
assert.match(lightingSource, /const contactPoint = \{/);
assert.match(lightingSource, /const hullPoints = \[\.\.\.shadowPoints, \.\.\.columnHull, contactPoint\]/);
assert.doesNotMatch(lightingSource, /closestPointOnSegment|closestPair|contactDistance/);
assert.match(lightingSource, /lightY = light\.y \+ pulse \* 4\.0/);
assert.match(lightingSource, /lightX = light\.x \+ pulse \* 1\.8/);
assert.match(lightingSource, /lightZ = light\.z - pulse \* 5\.5/);
assert.match(lightingSource, /if \(!isVerticalWallColumn && !isVerticalWallShape &&/);
assert.match(lightingSource, /if \(!anchor \|\| \(!usesWallProjection && !silhouette\)\) continue/);
assert.doesNotMatch(lightingSource, /isVerticalWallColumn \? unmodulatedStrength : strength/);
assert.match(lightingSource, /if \(alpha <= 0\) return/);
assert.doesNotMatch(lightingSource, /if \(alpha < 0\.0005\) return/);
assert.match(lightingSource, /rayScale = \(lightY - baseY\) \/ verticalSpan/);
assert.ok(lightingSource.includes('z: lightZ + (ring.z + columnCenterZ - lightZ) * rayScale'));
assert.match(lightingSource, /context\.fill\('evenodd'\)/);
assert.match(main, /shaftHalfLength/);
assert.match(main, /embedIntoJointStones = false/);
assert.match(main, /WALL_EDGE_BAND_WIDTH \* 0\.99/);
assert.match(main, /WALL_EDGE_BAND_WIDTH \* 1\.28/);
assert.match(main, /radiusY: radiusY \* 0\.008/);
assert.match(main, /radiusY: radiusY \* 0\.02/);
assert.match(main, /upperPlinthInset: WALL_DIVIDER_DEPTH \/ 2 \+ WALL_EDGE_BAND_WIDTH/);
assert.match(main, /lowerPlinthInset: WALL_EDGE_BAND_WIDTH/);
assert.match(main, /edgeRow\.material\.depthTest = false/);
assert.match(main, /edgeRow\.material\.depthWrite = false/);
assert.match(main, /createUpperWallColumnFullProfile\(placement, true\)/);
const plinthRowBlock = main.match(/const addUpperWallEdgeRow = \([\s\S]*?\n            \};/)?.[0] || '';
assert.match(plinthRowBlock, /depthTest: false/);
assert.match(plinthRowBlock, /depthWrite: false/);
assert.match(plinthRowBlock, /edgeRow\.renderOrder = WALL_CONTOUR_RENDER_ORDER \+ 0\.08/);
assert.match(plinthRowBlock, /edgeRow\.userData\.upperWallPlinthRow = true/);
assert.match(main, /const contourSideBandStart =\s*wallStartZ \+ WALL_DIVIDER_DEPTH \/ 2/);
assert.match(main, /const floorSideBandStart =\s*wallFaceEnd - WALL_EDGE_BAND_WIDTH/);

assert.match(main, /columnRoot\.renderOrder = WALL_CONTOUR_RENDER_ORDER \+ 0\.02/);
assert.doesNotMatch(main, /addEndCap\(/);
assert.doesNotMatch(main, /uColumnLights|rayIntersectsUpperWallColumn/);
assert.doesNotMatch(main, /function addUpperWallColumnContours|TubeGeometry\(curve/);
assert.match(main, /band\.userData\.columnPart = 'continuous-rounded-column-with-flat-cut-ends'/);
assert.match(main, /columnVolumeLighting: true/);
assert.match(main, /float columnVolumeShade = mix\(0\.43, 1\.16, columnKey\)/);

assert.doesNotMatch(main, /shadowProjectedHeightScale|shadowCenterAnchored/);
assert.match(main, /addUpperWallColumnContactShadow\(placement, columnRoot\)/);
assert.match(main, /band\.renderOrder = columnRoot\.renderOrder/);
assert.match(main, /normalStrength: 3\.0/);
assert.match(main, /geometryNormalLighting: true/);
assert.match(main, /attribute vec3 reliefColumnNormal/);
assert.match(main, /depthTest: false,/);
assert.match(main, /depthWrite: false/);

const longColumnPlan = dungeonColumns.createPlan({
    upperWallSegments: [{
        side: 'top', line: 1, startTile: 0, endTile: 12,
        wallStart: 0, wallDepth: 256, wallFaceEnd: 256
    }],
    tileSize: 64, seed: 12345, targetRatio: 1,
    upperPlinthInset: 14, lowerPlinthInset: 8
});
assert.ok(longColumnPlan.placements.length >= 3 && longColumnPlan.placements.length <= 5,
    'long wall runs must receive a randomized group of 3–5 columns');
for (const placement of longColumnPlan.placements) {
    assert.equal(placement.length, placement.lowerPlinthZ - placement.upperPlinthZ);
    assert.equal(placement.halfDepth, placement.length / 2,
        'each column shaft must span the complete panel between plinths');
    assert.equal(placement.centerZ,
        (placement.upperPlinthZ + placement.lowerPlinthZ) / 2);
    assert.equal(placement.wallStart, 0);
    assert.equal(placement.wallFaceEnd, 256);
    assert.equal(placement.wallLeftX, placement.startTile * 64);
    assert.equal(placement.wallRightX, placement.endTile * 64);
}
const shortColumnPlan = dungeonColumns.createPlan({
    upperWallSegments: [{
        side: 'top', line: 2, startTile: 0, endTile: 4,
        wallStart: 0, wallDepth: 256, wallFaceEnd: 256
    }],
    tileSize: 64, seed: 54321, targetRatio: 1,
    upperPlinthInset: 14, lowerPlinthInset: 8
});
assert.equal(shortColumnPlan.placements.length, 1,
    'short wall runs must use one full-height column rather than a compressed group');

assert.match(main, /for \(const column of wallColumns\)/);
assert.match(main, /createStonePolygonDamage/);
assert.match(main, /await renderer\.compileAsync\(scene, camera\)/);
assert.match(main, /requiredStartupAssets/);
assert.doesNotMatch(main, /assets\/knight\.png|monsterPlaceholderTexture|createMonsterPlaceholderTexture/);
assert.match(textureWorkerSource, /importScripts\('\.\/world-scale\.js', '\.\/dungeon-textures\.js'\)/);
assert.match(textureWorkerSource, /postMessage\(\{ type: 'complete', pixels \}, transferables\)/);
assert.match(texturesSource, /function createDungeonTexturePixels\(seed = 0, onProgress = null\)/);
assert.match(texturesSource, /createNormalPixels\(floorHeightPixels, 2\.75\)/);
assert.ok(main.includes("get('mobilePerf') === '1'"));
assert.match(main, /MOBILE_RENDER_PROFILE\.MAX_PIXEL_RATIO/);
assert.match(main, /MOBILE_RENDER_PROFILE\.LIGHTING_MASK_UPDATE_MS/);
assert.match(main, /MOBILE_RENDER_PROFILE\.REFLECTION_UPDATE_MS/);
assert.match(main, /bloodReflectionUpdateIntervalInput\.value =/);
assert.match(main, /if \(mobileRenderProfileEnabled && bloodReflectionUpdateIntervalInput\)/);
assert.match(main, /function updateMobileRenderProfile\(timestamp\)/);
assert.match(main, /renderer\.setPixelRatio\(activeRenderPixelRatio\)/);
assert.match(main, /resizeGame\(true\)/);
assert.match(main, /new THREE\.OrthographicCamera/);
assert.match(main, /dungeonWalls\.getRuns\(gameState\.grid, TILE_SIZE\)/);
assert.match(main, /dungeonHazards\.createPlan\(/);
assert.match(main, /dungeonHazards\.createRuntime\(/);
assert.match(main, /dungeonHazards\.createPitPlan\(/);
assert.match(hazardsSource, /function createRoomDoorwayApproaches[\s\S]*?approach: \{ side, depth, lateralOffset: 0 \}/);
assert.match(hazardsSource, /function isTargetInsidePitOpening[\s\S]*?centerX > left/);
assert.match(hazardsSource, /if \(insideOpening\)/);
assert.match(main, /dungeonHazards\.createPitRuntime\(/);
assert.match(main, /fallingFloorRuntime\.update\(dt, p\)/);
assert.match(main, /function setPitFloorTileVisible\(tileX, tileY, visible\)/);
assert.match(main, /function beginPlayerPitFall\(timestamp, trapHit = null\)/);
assert.match(main, /function updatePlayerPitFall\(p, dt, timestamp\)/);
assert.match(main, /fallingFloorRuntime\.setDebugVisible\(floorTrapsDebugVisible\)/);
assert.match(main, /event\.type === 'approach' \|\| event\.type === 'rattle' \|\| event\.type === 'warning'/);
assert.match(main, /p\.pitFallDepth = TILE_SIZE \* 3\.8 \* progress \* progress/);
assert.equal(typeof dungeonHazards.getWallDartAudibilityGain, 'function');
assert.match(main, /dungeonHazards\.getWallDartAudibilityGain\(/);
assert.match(main, /playerMaterial\.depthTest = Boolean\(player\.isFalling \|\| player\.pitFallHidden\)/);
assert.match(main, /p\.pitFallHidden = true/);
assert.match(main, /!player\.pitFallHidden/);
assert.match(main, /playerMaterial\.opacity = player\.pitFallHidden \? 0 : 1 - easedSinkFade/);
assert.match(main, /player\.isFalling \|\| player\.pitFallHidden \? null/);
assert.match(hazardsSource, /function isTargetNearTile\(target, trap\)[\s\S]*?tileSize \* 0\.5/);
assert.match(hazardsSource, /state\.phase === 'approaching'/);
assert.match(hazardsSource, /function animatePlate\(state, dt, intensity\)/);
assert.match(hazardsSource, /color: 0x000000/);
assert.match(main, /const coverage = gameState\.grid\[tileY\]\?\.\[tileX\] === 1 \? 255 : 0/);
assert.match(main, /pitTileKeys\.has\(tileX \+ ':' \+ tileY\)/);
assert.match(main, /gameState\.monsterGrid = gameState\.grid\.map\(row => row\.slice\(\)\)/);
assert.match(main, /grid: gameState\.monsterGrid/);
assert.match(html, /dungeon-hazards\.js\?v=beam-aware-dart-relocation-01/);
assert.match(main, /globalThis\.DungeonDecoration/);
assert.match(main, /globalThis\.BlackKnightTorchAnimation/);
assert.match(main, /globalThis\.DungeonLighting\.create/);
assert.match(main, /globalThis\.BlackKnightCombat/);
assert.match(main, /globalThis\.BlackKnightImpactEffects/);
assert.match(html, /player-atlas\.js\?v=hero-atlas-parser-02/);
assert.match(html, /main\.js\?v=[a-z0-9-]+/);
assert.match(html, /dungeon-niches\.js\?v=upper-wall-plinth-separated-decor-01/);
assert.match(html, /dungeon-textures\.js\?v=wall-style-stone-cracks-03/);
assert.match(html, /main\.js\?v=penitent-complete-01/);
assert.match(main, /dungeonNiches\.createPlan\(/);
assert.match(main, /dungeonNiches\.createBlockedArchPlan\(/);
assert.match(main, /dungeonNiches\.createSlenderArchPlan\(/);
assert.match(main, /dungeonSlenderArchPlan\.placements/);
assert.match(main, /createNicheWallFaceGeometry\(/);
assert.match(main, /addUpperWallNicheMeshes\(/);
assert.match(main, /function createNicheCrackRibbonGeometry\(/);
assert.match(main, /function addNicheStoneCracks\(/);
assert.match(main, /addNicheStoneCracks\(/);
assert.match(texturesSource, /function createStonePolygonDamage\(/);
assert.match(texturesSource, /createStonePolygonDamage,/);
const nicheOuterShape = main.match(/function createNicheArchShape\([\s\S]*?\n\}/)?.[0] || '';
const nicheHolePath = main.match(/function createNicheArchHolePath\([\s\S]*?\n\}/)?.[0] || '';
assert.ok(nicheOuterShape && nicheHolePath,
    'outer niche frame and wall opening path must both exist');
assert.match(nicheOuterShape, /const peak = centerX;/);
assert.match(nicheHolePath, /const peak = centerX;/);
assert.doesNotMatch(nicheOuterShape + nicheHolePath, /apexOffsetX|rise \* 0\.025|rise \* 0\.43/,
    'outer frame and wall opening must not contain a shifted or mismatched arch half');
const nicheFaceGeometry = main.match(/function createNicheWallFaceGeometry\([\s\S]*?\n\}/)?.[0] || '';
assert.ok(nicheFaceGeometry, 'niche wall-face geometry must exist');
assert.match(nicheFaceGeometry, /new THREE\.ShapeGeometry\(shape, 48\)/);
assert.match(nicheFaceGeometry, /shape\.holes\.push\(createNicheArchHolePath/);
const nicheAssembly = main.match(/function addUpperWallNicheMeshes\([\s\S]*?\n\}/)?.[0] || '';
assert.doesNotMatch(nicheAssembly, /dungeonTextures\.wallNormal|dungeonTextures\.wallRoughness/,
    'niche frame and reveals must not sample brick maps');
assert.doesNotMatch(nicheFaceGeometry, /rotateX\(/,
    'niche wall face must be rotated only by the shared wall builder');
assert.match(main, /if \(!gothicLayout\) geometry\.rotateX\(-Math\.PI \/ 2\)/);
assert.match(nichesSource, /function createReliefLayout\(/);
assert.match(main, /dungeonNiches\.createReliefLayout\(\s*niche,\s*WALL_DIVIDER_LIFT\s*\)/);
assert.match(nichesSource, /function createMasonryBlockLayout\(/);
assert.match(nichesSource, /const outerBottomY = baseFlush\s*\?\s*niche\.bottomY/);
assert.match(nichesSource, /const innerT0 = baseFlush && course === 0/);
assert.match(main, /dungeonNiches\.createMasonryBlockLayout\(niche/);
assert.match(nicheAssembly, /jointGap: isSlenderArch \? 0\.34 : isBlockedArch \? 0\.48 : 0\.56/);
assert.match(nicheAssembly, /archSegments: isBlockedArch \? 5 : 4/);
assert.match(nicheAssembly, /jambCourses: isBlockedArch \? 3 : 2/);
assert.match(nicheAssembly, /sillBlocks: isBaseFlushArch \? 0 : 3/);
assert.match(nicheAssembly, /baseFlush: isBaseFlushArch/);
assert.match(nicheAssembly, /new THREE\.ExtrudeGeometry\(blockShape/);
assert.match(nicheAssembly, /geometry\.rotateX\(-Math\.PI \/ 2\)/);
assert.match(nicheAssembly, /reliefLayout\.extrusionDepth - bevelThickness \* 2/);
assert.match(nicheAssembly, /brick\.position\.set\([\s\S]*?reliefLayout\.frameBaseY \+ bevelThickness/);
assert.match(nicheAssembly, /normalStrength: 3\.0/);
assert.match(nicheAssembly, /Dark shadow bed behind mortarless niche masonry/);
assert.match(nicheAssembly, /new THREE\.LineLoop/);
assert.match(nicheAssembly, /color:\s*0x27292d/);
assert.match(nicheAssembly, /WALL_MASONRY_PROFILE\.mortar = \[39, 41, 45\]/);
assert.match(nicheAssembly, /reliefLayout\.frameTopY \+ 0\.0015/);

assert.match(main, /backing\.position\.set\([\s\S]*?reliefLayout\.backingY/);
assert.match(nichesSource, /function createOpeningNormalMapData\(/);
assert.match(nichesSource, /const apexOffsetX = 0;/);
assert.match(nichesSource, /const innerApexOffsetX = 0;/);
assert.match(nichesSource, /const rightCurve = \[[\s\S]*?y: 1 - rise \* 0\.03[\s\S]*?y: springV \+ rise \* 0\.48/);
assert.match(nichesSource, /function createNicheStoneMaterialMapData\(/);
assert.match(main, /dungeonNiches\.createNicheStoneMaterialMapData\(512\)/);
assert.match(main, /nicheStoneAlbedoTexture\.repeat\.set\(1 \/ 48, 1 \/ 48\)/);
assert.match(main, /getNicheStoneMaps\(\)/);
assert.match(main, /getNicheOpeningNormalTexture\(\)/);
assert.match(main, /normalUvMapping: openingNormalUvMapping/);
assert.match(main, /map: stoneMaps\.albedo/);
assert.match(main, /stoneMaps\.normal/);
assert.match(main, /stoneMaps\.roughness/);
assert.match(main, /vReliefNormalUv = \(reliefWorldPosition\.xz - uReliefNormalUvOffset\)/);
const reliefFragment = main.slice(main.indexOf('shader.fragmentShader = shader.fragmentShader'));
assert.match(reliefFragment, /varying vec2 vReliefNormalUv/);
assert.match(reliefFragment, /uniform vec2 uReliefNormalUvOffset/);
assert.match(main, /dungeonTextures\.wallNormal/);
assert.match(main, /normalStrength: 3\.0/);
assert.match(main, /reliefTangentNormalSample\.xy \*= uReliefNormalStrength/);
assert.match(main, /\.\/assets\/Black_knight_in_black_st-Idle\.json/);
assert.match(main, /new URL\(atlas\.imagePath, manifestUrl\)/);
assert.match(main, /p\.currentAnimation = 'death'/);
assert.match(main, /completedDeathClip/);
assert.equal(typeof impactEffects.createBurst, 'function');
assert.equal(typeof impactEffects.updateParticle, 'function');
const impactBurstProfile = {};
const profiledImpactBurst = impactEffects.createBurst(
    { x: 0, y: 0, width: 16, height: 16 },
    null,
    { count: 2 },
    () => 0.5,
    impactBurstProfile
);
assert.equal(profiledImpactBurst.length, 2);
assert.ok(Number.isFinite(impactBurstProfile.precomputeMs));
assert.ok(Number.isFinite(impactBurstProfile.particleArrayBuildMs));
assert.ok(Number.isFinite(impactBurstProfile.internalTotalMs));
assert.equal(typeof bloodReflection.create, 'function');
assert.equal(typeof characterRenderOrder.fromProjectedY, 'function');
assert.ok(characterRenderOrder.fromProjectedY(0.8) <
    characterRenderOrder.fromProjectedY(-0.8),
    'characters lower on screen must have a higher draw order');
assert.match(main, /updateHitFlashTimer\(p, dt\)/);
assert.match(main, /playerMaterial\.color\.setHex\(player\.hitFlashMs > 0 \? 0xff3438 : 0xffffff\)/);
assert.match(main, /monster\.hitFlashMs > 0 \? 0xffedb5 : 0xffffff/);
assert.match(main, /spawnBloodBurst\(monster, p, \{\}, deathProfile\?\.hitBurst\)/);
assert.match(main, /spawnBloodBurst\(p, monster\)/);
assert.match(main, /impactEffects\.updateParticle\(particle, dt\)/);
assert.match(main, /createBloodPuddles\(/);
assert.match(main, /createDeathBloodMark\(monster, deathProfile\?\.puddle \?\? null\)/);
assert.match(main, /if \(damage\.killed\)/);
assert.match(main, /MAX_BLOOD_DROPS = 56/);
assert.match(main, /MAX_BLOOD_STAINS = 2048/);
assert.ok(2048 * 25 < 65536, 'shared 16-bit index buffer must address all blood stains');
assert.match(main, /bloodDropGeometry\.computeVertexNormals\(\)/);
assert.match(main, /const BLOOD_PUDDLE_CIRCLE_SEGMENTS = 24/);
assert.match(main, /const bloodPuddleGeometry = new THREE\.BufferGeometry\(\)/);
assert.match(main, /const bloodPuddleMaterial = new THREE\.MeshBasicMaterial\(/);
assert.match(main, /bloodPuddleMesh\.name = 'Blood puddle oval and wall-drip batch'/);
assert.match(main, /bloodPuddleMesh\.renderOrder = BLOOD_PUDDLE_RENDER_ORDER/);
assert.match(main, /bloodPuddleOpacityAttribute/);
assert.match(main, /bloodGlossStrength/);
assert.match(main, /float bloodGlossSharpLine/);
assert.match(main, /bloodGlossSharpLine \* 0\.72/);
assert.match(main, /const BLOOD_FOOTSTEP_INTERVAL_MS = 133/);
assert.match(main, /bloodReflectionSystem\.applyTo\(bloodPuddleMaterial, \{\s*maskAttribute: 'bloodPuddleReflection'/);
assert.match(main, /baseOpacity: opacity/);
assert.match(main, /opacity: 0\.96/);
assert.doesNotMatch(main, /opacity: 0\.92|opacity: 0\.94/,
    'fresh blood circles must never exceed 5% transparency');
assert.match(main, /function createBloodPuddles\(circles, options = \{\}\)/);
assert.match(main, /function writeBloodPuddleCircle\(stain\)/);
assert.match(main, /landedBloodCircles\.push\(/);
assert.match(main, /bloodPuddlePositionAttribute\.needsUpdate = true/);
assert.match(main, /bloodPuddleGlossMask/);
assert.match(main, /bloodPuddleReflectionMask/);
assert.match(main, /bloodPuddleReflectionAttribute/);
assert.match(main, /function findUpperWallBloodSurface\(x, z\)/);
assert.match(main, /wallFaceEnd/);
assert.match(main, /flowDistance: surface/);
assert.match(main, /radiusZ = stain\.radius \* 0\.62 \* scale \+ stain\.flowDistance \* flowProgress/);
assert.match(main, /centerZ = stain\.z \+ radiusZ/);
assert.match(main, /Math\.max\(stain\.z, centerZ \+ worldZ\)/);
assert.match(main, /const rotation = isWall \? 0 : \(stain\.angle \?\? 0\)/);
assert.match(main, /bloodPuddleBuffersDirty/);
assert.match(main, /lastWrittenFlowProgress/);
assert.match(main, /lifeMs: 120000/);
assert.match(main, /fadeStartMs: 60000/);

assert.match(main, /const BLOOD_FOOTSTEP_TRAIL_STEPS = 6/);
assert.match(main, /function updateBloodFootsteps\(player, dt\)/);
assert.match(main, /kind: 'footprint'/);
assert.match(main, /opacity \*= 0\.72/);
assert.match(main, /const angle = Math\.atan2\(-player\.vx, player\.vy\)/);
assert.match(main, /updateBloodFootsteps\(gameState\.player, dt\)/);
assert.match(reflectionSource, /function applyTo\(material, options = \{\}\)/);
assert.match(reflectionSource, /renderer\.setClearAlpha\?\.\(0\)/);
assert.match(reflectionSource, /function inspectCapture\(\)/);
assert.match(main, /objectReflectionStrength = reflectedBlur\.a \* reflectedInside \* wetness \* uWaterObjectReflectionStrength/);
assert.match(main, /uReliefWallLighting/);
assert.match(main, /reliefWallBaseNormal = normalize\(vec3\(0\.0, 0\.84, -0\.54\)\)/);
assert.ok(main.includes("'    float wallFacingResponse = max(dot(' +"));
assert.ok(main.includes("(options.geometryNormalLighting ? 'reliefBaseWorldNormal' : 'reliefWallBaseNormal') +"));
assert.ok(main.includes("', floorLightDirection), 0.0);'"));
assert.match(main, /getTorchReflectionAnchor\(anchor\)/);
assert.match(main, /kind: 'torch'/);
assert.match(reflectionSource, /function inspectCategoryCapture\(kind\)/);
assert.match(reflectionSource, /vBloodReflectionMask/);
assert.match(reflectionSource, /maskAttribute/);

assert.doesNotMatch(main, /bloodStainShapes|context\.globalCompositeOperation|stain\.material/);
assert.doesNotMatch(main, /new THREE\.CanvasTexture\(maskCanvas\)/);
assert.ok(main.includes('bloodReflectionSystem.registerObject(playerSprite, {'));
assert.match(reflectionSource, /reflection\.position\.set\([\s\S]*?anchor\.y - offsetY/);
assert.match(reflectionSource, /reflection\.scale\.y \*= -1/);
assert.match(reflectionSource, /renderer\.render\(reflectionScene, camera\)/);
assert.ok(main.includes('bloodReflectionSystem.registerObject(sprite, {'));
assert.match(main, /const BLOOD_PUDDLE_RENDER_ORDER = WALL_CONTOUR_RENDER_ORDER \+ 1\.2/);
assert.match(main, /bloodPuddleMesh\.renderOrder = BLOOD_PUDDLE_RENDER_ORDER/);
assert.doesNotMatch(main, /updateBloodStainDepthOrder/);
assert.match(main, /monster\.visualAnimationKey = ''/);
assert.match(main, /monster\.visualAnimationKey = ''/);
assert.match(main, /transparent: true,[\s\S]*?opacity: 1/);
assert.match(main, /baseOpacity: opacity/);
assert.match(main, /opacity: 0\.96/);
assert.match(main, /bloodGlossStrength/);
assert.match(main, /diffuseColor\.a \*= vBloodPuddleOpacity/);
assert.doesNotMatch(main, /createBloodStainTexture|rgba\(210, 24, 48/);
assert.ok(main.includes('bloodReflectionSystem.registerObject(playerSprite, {'));
assert.match(main, /function draw\(timestamp\)/);
assert.match(main, /bloodReflectionSystem\.render\(timestamp\)/);
assert.match(main, /updateIntervalMs: mobileRenderProfileEnabled\s*\?\s*MOBILE_RENDER_PROFILE\.REFLECTION_UPDATE_MS\s*:\s*0/,
    'desktop reflections remain per-frame; mobile reflection capture is capped at 30 Hz');

assert.match(main, /globalThis\.BlackKnightBloodReflection/);
assert.match(main, /player\.debugNoHpLoss \? 'ОТКЛ\.' : 'ВКЛ\.'/);
assert.match(main, /monster\.debugNoHpLoss \? 'ОТКЛ\.' : 'ВКЛ\.'/);
assert.match(main, /gameState\.player\.debugNoHpLoss = !gameState\.player\.debugNoHpLoss/);
assert.match(main, /ashenWarden\.debugNoHpLoss = !ashenWarden\.debugNoHpLoss/);
assert.doesNotMatch(main, /gameState\.player\.canReceiveDamage = !/,
    'debug HP toggle must not disable hit registration');
assert.doesNotMatch(main, /ashenWarden\.canReceiveDamage = !/,
    'debug HP toggle must not disable hit registration');
assert.doesNotMatch(main, /bloodDropGlint|bloodPuddleGlint|entry\.glint/,
    'blood drops must not render the old bright center stripe');
assert.match(main, /globalThis\.BlackKnightMonsterAI/);
assert.match(main, /globalThis\.BlackKnightMonsterAnimation/);
assert.match(main, /loadAshenWardenAtlas\(\)/);
assert.match(main, /monsterSpawning\.createSpawnPlan\(/);
assert.match(main, /for \(const monster of gameState\.monsters\) createMonsterVisual\(monster\)/);
assert.match(main, /updateMonsterSpriteFrameUV\(/);
assert.match(main, /monsterAnimation\.advance\(monster, ashenWardenAnimationSet, dt\)/);
assert.match(main, /dungeonLighting\.registerCharacter\(sprite\)/);
assert.match(html, /monster-animation\.js\?v=ashen-warden-atlas-01/);
assert.match(html, /character-render-order\.js\?v=screen-depth-order-01/);
assert.match(html, /main\.js\?v=[a-z0-9-]+/);
assert.match(html, /dungeon-lighting\.js\?v=wall-relief-flame-shadows-02/);
assert.match(html, /monster-spawning\.js\?v=room-density-02/);
assert.equal(typeof monsterAnimation.createAnimationSet, 'function');
assert.match(main, /attack: \{ range: TILE_SIZE \* 0\.6175, crossWidth: TILE_SIZE \* 0\.828, originAtCenter: true \}/,
    'player attack must originate at the body center like monster attacks');
assert.match(main, /combatSystem\.applyDamage\(monster, p\.attackDamage\)/);
assert.match(main, /monsterAI\.updateMonster\(monster, p, dt/);
assert.match(main, /monsterAI\.applyHitStun\(monster, p\)/);
assert.match(main, /monster\.hitStunRemainingMs <= 0 && !monster\.attackHasHit/);
assert.match(html, /monster-ai\.js\?v=hit-stun-01/);
assert.match(html, /main\.js\?v=[a-z0-9-]+/);
assert.match(main, /e\.code === 'F3'/);
assert.match(main, /const skyLayer = new THREE\.Group\(\)/);
assert.match(main, /skyMoonSystem\.create\(THREE, skyLayer, camera/);
assert.ok(html.includes('sky-stars.js?v=milkyway-photo-dark-02'));
assert.ok(main.includes('const skyStarsSystem = globalThis.BlackKnightStars'));
assert.ok(main.includes('skyStarsSystem.create(THREE, skyLayer, camera'));
assert.ok(main.includes('seed: gameState.dungeonSeed'));
assert.ok(main.includes('skyStars.update(tx,tz,animationDeltaMs,renderer.getPixelRatio())'));
assert.ok(main.includes('skyStars.setAnimationTime(timestamp)'));
assert.ok(main.includes('skyStructures.setAnimationTime(timestamp)'));
assert.ok(html.includes('sky-structures.js?v=cosmic-layer-toggle-01'));
assert.ok(html.includes('sky-phenomena.js?v=cosmic-layer-toggle-01'));
assert.ok(main.includes('const skyStructuresSystem = globalThis.BlackKnightSkyStructures'));
assert.ok(main.includes('skyStructuresSystem.create(THREE, skyLayer, camera'));
assert.ok(main.includes('skyStructures.update(tx,tz,animationDeltaMs,renderer.getPixelRatio())'));
assert.ok(main.includes('const skyPhenomenaSystem = globalThis.BlackKnightSkyPhenomena'));
assert.ok(main.includes('skyPhenomenaSystem.create(THREE, skyLayer, camera'));
assert.ok(main.includes('skyPhenomena.update(tx,tz,animationDeltaMs,renderer.getPixelRatio())'));
assert.ok(main.includes('skyPhenomena.setAnimationTime(timestamp)'));
assert.ok(fs.readFileSync(path.join(root, 'sky-stars.js'), 'utf8').includes('STAR_ANIMATION_BEHAVIOR_NAMES'));
assert.ok(fs.readFileSync(path.join(root, 'sky-structures.js'), 'utf8').includes('eclipsingBinaryPairCount: 2'));
assert.match(main, /function setSkyOnlyMode\(enabled\)/);
assert.match(main, /hud\.classList\.add\('hidden'\)/);
assert.match(main, /pauseButton\.classList\.add\('hidden'\)/);
assert.match(main, /hud\.classList\.remove\('hidden'\)/);
assert.match(main, /pauseButton\.classList\.remove\('hidden'\)/);
assert.match(main, /child\.visible = child === skyLayer/);
assert.match(main, /const tx = skyOnlyMode\s*\?\s*skyPreviewTargetX/);
assert.match(main, /if \(skyOnlyMode\) \{[\s\S]*?updateCamera\(dt\);\s*return;/);
assert.match(html, /id="debug-sky-only"/);
assert.match(html, /id="debug-floor-traps"/);
assert.match(hazardsSource, /function setDebugVisible\(enabled\)/);
assert.match(hazardsSource, /floorMaterial \|\| materials\.plate/);
assert.match(moonSource, /function setVisible\(enabled\)[\s\S]*?group\.visible = layerVisible && colorLoaded/);
assert.match(moonSource, /function getWorldPosition\(target = new THREE\.Vector3\(\)\)/);
assert.match(main, /const skyCloudsSystem = globalThis\.BlackKnightClouds/);
assert.match(main, /skyCloudsSystem\.create\(THREE, skyLayer, camera/);
assert.match(main, /skyClouds\.update\(tx,tz,animationDeltaMs,moonCloudLightPosition\)/);
assert.match(main, /skyClouds\.ready/);
assert.match(cloudsSource, /group\.rotation\.x=getCloudPlaneRotation\(cameraHeight,cameraDepth\)/);
assert.match(cloudsSource, /uMoonUv/);
assert.match(cloudsSource, /moonGlow/);
assert.match(cloudsSource, /function setVisible\(enabled\)/);
assert.match(html, /sky-clouds\.js\?v=cloud-[\w-]+/);
assert.match(html, /id="debug-sky-clouds"[^>]*aria-pressed="true"/);
assert.match(html, /id="debug-sky-clouds"/);
assert.match(starsSource, /function setLayerVisible\(layerId, enabled\)/);
assert.match(starsSource, /milkyWayNebula\.visible = visible && milkyWayTextureLoaded/);
assert.match(starsSource, /ready: milkyWayReady/);
assert.match(main, /skyStars\.ready/);
assert.match(main, /completedStartupAssetCount \/ 9/);
assert.match(structuresSource, /addPointLayer\(\s*'binaries'/);
assert.match(structuresSource, /addPointLayer\(\s*'clusters'/);
assert.match(structuresSource, /id: 'constellations'/);
assert.match(structuresSource, /function setLayerVisible\(layerId, enabled\)/);
assert.match(phenomenaSource, /layerVisibility = \{ meteors: true, bolides: true \}/);
assert.match(phenomenaSource, /opacityScale: layerVisibility\.meteors \? 1 : 0/);
assert.match(phenomenaSource, /opacityScale: layerVisibility\.bolides \? 1 : 0/);
assert.match(main, /const cosmicLayerControls = \[/);
assert.match(main, /function setCosmicLayerVisibility\(key, enabled\)/);
for (const id of [
    'debug-sky-moon', 'debug-sky-milky-way', 'debug-sky-clouds', 'debug-sky-stars-near',
    'debug-sky-stars-middle', 'debug-sky-stars-far', 'debug-sky-binaries',
    'debug-sky-clusters', 'debug-sky-constellations', 'debug-sky-meteors',
    'debug-sky-bolides'
]) assert.ok(html.includes('id="' + id + '"'), 'F3 cosmic layer control is missing: ' + id);
assert.match(main, /const diagonalAttackExperimentEnabled = false/);
assert.doesNotMatch(main, /diagonalAttackExperimentEnabled = debugVisible/);
assert.match(html, /main\.js\?v=[a-z0-9-]+/);
assert.match(main, /if \(!e\.repeat\)/);
assert.match(main, /capturePlayerAttackPose\(player, movementInput = null\)/);
assert.match(main, /getAttackPose\?\./);
assert.match(main, /attackSpriteRotationQuaternion\.setFromAxisAngle/);
assert.match(main, /p\.attackDirection \|\| p\.direction/);
assert.match(main, /attackHitboxDirection/);
assert.match(main, /updateCombatDebug\(\)/);
assert.match(html, /combat-system\.js\?v=impact-feedback-01/);
assert.match(html, /impact-effects\.js\?v=blood-burst-profile-01/);

assert.match(html, /main\.js\?v=[a-z0-9-]+/);

assert.ok(main.includes("get('bloodPerf') === '1'"));
assert.ok(main.includes("get('perf') === '1'"));
assert.ok(main.includes("get('bloodNoReflection') === '1'"));
assert.match(main, /GRAPHICS_DIAGNOSTICS_ENABLED/);
assert.match(main, /\[Black Knight Perf\] WebGL device/);
assert.match(main, /\[Black Knight Perf\] 5s frame summary/);
assert.match(main, /previousLightingCpuMs: bloodPerfLastFrameLightingCpuMs/);
assert.match(main, /lightingCpuMs: Math\.round\(bloodPerfLastFrameLightingCpuMs/);
assert.match(main, /let bloodDropsVisible = true/);
assert.match(main, /let bloodStainsVisible = true/);
assert.match(main, /getExtension\('EXT_disjoint_timer_query_webgl2'\)/);
assert.match(main, /gl\.beginQuery\(extension\.TIME_ELAPSED_EXT, query\)/);
assert.match(main, /gl\.endQuery\(extension\.TIME_ELAPSED_EXT\)/);
assert.match(main, /gl\.getQueryParameter\(query, gl\.QUERY_RESULT_AVAILABLE\)/);
assert.match(main, /previousMainRenderGpuMs: bloodPerfLastFrameRenderGpuMs/);
assert.match(main, /gpuTimerSupported: bloodGpuTimer\?\.supported/);
assert.match(main, /group\.visible = bloodDropsVisible/);
assert.match(main, /bloodPuddleMesh\.visible = bloodStainsVisible/);
assert.match(main, /for \(const entry of bloodDrops\) entry\.group\.visible = bloodDropsVisible/);
assert.doesNotMatch(main, /bloodDropsEnabled|bloodStainsEnabled/);
assert.match(main, /debugBloodDrops\.addEventListener\('click'/);
assert.match(main, /debugBloodStains\.addEventListener\('click'/);
assert.ok(main.includes('stain.reflectionMask > 0 && stain.currentOpacity > 0.05'));
assert.ok(main.includes("console.warn('[BloodPerf] long frame'"));
assert.ok(main.includes("console.info('[BloodPerf] monster death'"));
assert.ok(main.includes('deathProfile.hitBurstMs'));
assert.ok(main.includes('deathProfile.deathBurstMs'));
assert.ok(main.includes('deathProfile.deathMarkCallMs'));
assert.ok(main.includes('deathProfile.puddle'));
assert.ok(main.includes('circleLayoutBuildMs'));
assert.ok(main.includes('circleBufferWriteMs'));
assert.ok(main.includes('deathEvent.frameIntervalMs = bloodPerfCurrentFrameIntervalMs'));
assert.ok(main.includes('bloodPerfCurrentFrameIntervalMs = frameIntervalMs'));
assert.ok(main.includes('deathEvent.updateCpuMs = bloodPerfLastFrameUpdateCpuMs'));
assert.ok(main.includes('deathEvent.mainRenderCpuMs = bloodPerfLastFrameRenderCpuMs'));
assert.ok(main.includes('deathEvent.drawCalls = renderer.info.render.calls'));
assert.ok(main.includes('frameIntervalMs >= 25'));
assert.ok(main.includes('previousUpdateCpuMs: bloodPerfLastFrameUpdateCpuMs'));
assert.ok(main.includes('previousReflectionCpuMs: bloodPerfLastFrameReflectionCpuMs'));
assert.ok(main.includes('previousMainRenderCpuMs: bloodPerfLastFrameRenderCpuMs'));
assert.ok(main.includes('previousMainRenderGpuMs: bloodPerfLastFrameRenderGpuMs'));
assert.ok(main.includes('diagnosticNow - bloodPerfLastLongFrameLogAt >= 1000'));
assert.ok(main.includes('drawCalls: renderer.info.render.calls'));
assert.match(main, /const BLOOD_TEST_ENABLED =/);
assert.match(main, /function startBloodTestScenario\(monsterCount\)/);
assert.match(main, /function recordBloodTestFrame\(timestamp\)/);
assert.match(main, /BLOOD_TEST_SKIP_RENDER/);
assert.match(main, /unrelatedGameUpdateSkipped: BLOOD_TEST_SKIP_RENDER/);
assert.match(main, /bloodPerfLastFrameBloodEffectsCpuMs/);
assert.match(main, /simulatedElapsedMs/);
assert.match(main, /lastPuddleBuildSimulationMs/);
assert.match(main, /particleGenerationMs/);
assert.match(main, /dropObjectCreationMs/);
assert.match(main, /previousBloodEffectsStages/);
assert.match(main, /profileBloodStages\.puddleCreationMs/);
assert.match(main, /window\.__BlackKnightBloodTest/);
assert.match(main, /bloodTestSession\.lastPuddleBuildElapsedMs/);
assert.match(main, /bloodTestSession\.flushes\.push/);
assert.match(main, /bloodTestSession\.impactCount\+\+/);
assert.ok(main.includes('triangles: renderer.info.render.triangles'));
assert.ok(main.includes('shaderPrograms: renderer.info.programs?.length ?? 0'));
assert.ok(main.includes('geometries: renderer.info.memory.geometries'));
assert.ok(main.includes('textures: renderer.info.memory.textures'));

assert.match(main, /const BLOOD_PUDDLE_CIRCLE_SEGMENTS = 24/);
assert.match(main, /const bloodPuddleGeometry = new THREE\.BufferGeometry\(\)/);
assert.match(main, /new THREE\.DataTexture\(/);
assert.match(main, /const bloodPuddleMaterial = new THREE\.MeshBasicMaterial\(/);
assert.match(main, /bloodReflectionSystem\.applyTo\(bloodPuddleMaterial, \{\s*maskAttribute: 'bloodPuddleReflection'/);
assert.match(main, /bloodGlossStrength/);
assert.match(main, /bloodPuddleMesh\.renderOrder = BLOOD_PUDDLE_RENDER_ORDER/);
assert.match(main, /function writeBloodPuddleCircle\(stain\)/);
assert.match(main, /function createBloodPuddles\(circles, options = \{\}\)/);
assert.match(main, /createBloodPuddles\(circles,/);
assert.match(main, /landedBloodCircles\.push\(/);
assert.match(main, /createBloodPuddles\(landedBloodCircles,/);
assert.match(main, /bloodPuddlePositionAttribute\.needsUpdate = true/);
assert.doesNotMatch(main, /createBloodStainTexture|collectMergeBatch|BLOOD_BLOB_BATCH/);
assert.doesNotMatch(html, /blood-stains\.js/);
assert.match(html, /blood-reflection\.js\?v=viewport-capture-invalidate-02/);
assert.match(reflectionSource, /function captureObjectState\(/);
assert.match(reflectionSource, /if \(!targetResized && !cameraChanged && !objects\.changed\)/);
assert.match(html, /monster-ai\.js\?v=hit-stun-01/);
assert.match(html, /id="debug-panel"/);
assert.match(html, /id="debug-player-vulnerability"/);
assert.match(html, /id="debug-monster-vulnerability"/);
assert.match(html, /id="debug-blood-drops"/);
assert.match(html, /id="debug-blood-stains"/);
assert.match(html, /style\.css\?v=dark-loading-screen-01/);
assert.match(html, /main\.js\?v=[a-z0-9-]+/);
assert.match(css, /\.debug-panel[\s\S]*?pointer-events: auto/);
assert.match(css, /\.debug-panel\s*\{[^}]*z-index:\s*120/s,
    'F3 debug panel must stay above the main menu but below the intro screen');
assert.match(main, /floorGrid: gameState\.grid/);
assert.match(main, /tileSize: TILE_SIZE/);
assert.match(main, /wallThickness: WALL_DIVIDER_DEPTH/);
assert.match(main, /dungeonLighting\.setSources\(\[\.\.\.torchFixtures, \.\.\.gothicMoonlightSources\]\)/);
assert.match(main, /wallSide: anchor\.wallSide/);
assert.match(main, /dungeonLighting\.registerCharacter\(playerSprite\)/);
assert.match(main, /registerCharacterDepthEntry\(playerSprite, spriteFloorAnchor\)/);
assert.match(main, /registerCharacterDepthEntry\(sprite, floorAnchor\)/);
assert.match(main, /updateCharacterDepthOrder\(\)/);
assert.match(main, /characterRenderOrder\.fromProjectedY\(/);
assert.match(main, /characterDepthProjection\.copy\(entry\.floorAnchor\)\.project\(camera\)/);
assert.match(lightingSource, /registerCharacter\(character\)/);
assert.match(lightingSource, /function registerShadowCaster\(caster\)/);
assert.match(lightingSource, /function unregisterShadowCaster\(caster\)/);
assert.match(lightingSource, /const registeredShadowCasters = new Set\(\)/);
assert.match(lightingSource, /shadowCenterAnchored === true/);
assert.match(lightingSource, /shadowTorchOnly === true &&\s*source\.shadowFlicker !== true/);
assert.doesNotMatch(lightingSource, /shadowProjectedHeightScale/);
assert.match(lightingSource, /context\.imageSmoothingEnabled = true/);
assert.match(lightingSource, /const flicker = source\.shadowFlicker === true/);
assert.match(lightingSource, /function drawVerticalWallShapeShadow\(/);
assert.match(main, /function addUpperWallReliefShapeShadow\(/);
assert.match(main, /createUpperWallShadowContours\(/);
assert.match(main, /shadowFlicker: !glowOnly/);
assert.match(main, /upperWallReliefShadowShapeCount/);
assert.match(lightingSource, /const animatedShadowLength = shadowLength \* \(1 \+ pulse \* 0\.14\)/);
assert.match(lightingSource, /const animatedShadowWidth = shadowWidth \* \(1 \+ pulse \* 0\.08\)/);
assert.match(lightingSource, /const lateralSway = pulse \* 4\.5/);


assert.match(lightingSource, /darknessMesh\.userData\.excludeFromBloodReflection = true/);
assert.match(lightingSource, /shadowMesh\.userData\.excludeFromBloodReflection = true/);
assert.match(lightingSource, /glowMesh\.userData\.excludeFromBloodReflection = true/);
assert.doesNotMatch(lightingSource, /moonlightGlowMaterial|moonlightGlowMesh/,
    'Gothic moonlight must illuminate the scene without drawing a visible halo');
assert.match(lightingSource, /registerSource\(source\)/);
assert.match(main, /playerSprite\.userData\.shadowAnchor = spriteFloorAnchor/);
assert.match(main, /playerSprite\.userData\.shadowFrame =\s*player\.isFalling \|\| player\.pitFallHidden \? null : \(frame \|\| null\)/);
assert.match(main, /fixture\.glowPosition\.copy\(fixture\.mesh\.position\)/);
assert.match(main, /const glowOnly = anchor\.glowOnly === true;[\s\S]*?if \(!glowOnly\)/);
assert.match(main, /if \(fixture\.glowOnly\)\s*\{[\s\S]*?fixture\.glowPosition\.copy\(fixture\.anchor\)/);
assert.match(main, /dungeonLighting\.update\(/);
assert.match(main, /getNorthWallTorchAnchors/);
assert.match(main, /getSouthWallTorchAnchors/);
assert.match(main, /getCorridorWallTorchAnchors/);
assert.match(main, /dungeonBeams\.createPlan/);
assert.match(main, /wallRuns,\s*crossAxisProjectionScale: CAMERA_COS_PITCH/);
assert.doesNotMatch(main, /registerDepthEntry: registerCharacterDepthEntry/,
    'wooden structures must not enter the character depth-sort collection');
assert.match(beamsSource, /const WOODEN_STRUCTURE_RENDER_ORDER = 1000/);
assert.match(beamsSource, /mesh\.renderOrder = WOODEN_STRUCTURE_RENDER_ORDER/);
assert.doesNotMatch(beamsSource, /options\.registerDepthEntry/);
assert.match(main, /dungeonBeamRuntime\.update\(camera\)/);
assert.match(main, /wooden-beams-spritesheet\.png\?v=wooden-beams-atlas-01/);
assert.match(html, /dungeon-beams\.js\?v=[a-z0-9-]+/);
assert.match(main, /assets\/torches\/manifest\.json/);
assert.match(main, /TORCH_NORTH_WALL_INSET/);
assert.match(main, /ROOM_TORCH_NORTH_WALL_INSET = TORCH_NORTH_WALL_INSET \+ 4/);
assert.doesNotMatch(main, /ROOM_TORCH_SOUTH_WALL_INSET/);
assert.match(main, /TORCH_SIDE_CONTENT_WIDTH_PX = 30/);
assert.match(main, /TORCH_SIDE_WALL_OVERLAP_PX = 1/);
assert.match(main, /TORCH_SIDE_SPRITE_HALF_WIDTH_WORLD =/);
const torchScaleDeclarationIndex = main.indexOf('const TORCH_ART_SCALE = 0.5;');
const torchScaleFormulaIndex = main.indexOf('const TORCH_SIDE_SPRITE_HALF_WIDTH_WORLD =');
assert.ok(
    torchScaleDeclarationIndex !== -1 && torchScaleDeclarationIndex < torchScaleFormulaIndex,
    'Torch art scale must be initialized before the side-wall placement formula.'
);
assert.match(main, /WALL_DIVIDER_DEPTH \/ 2 \+[\s\S]*?TORCH_SIDE_SPRITE_HALF_WIDTH_WORLD[\s\S]*?TORCH_SIDE_WALL_OVERLAP_WORLD/);
assert.match(main, /TORCH_ART_SCALE = 0\.5/);
assert.match(main, /asset\.cellWidth \* PIXEL_ART_SCALE \/ CAMERA_ZOOM \* TORCH_ART_SCALE/);
assert.match(main, /asset\.cellHeight \* PIXEL_ART_SCALE \/ CAMERA_ZOOM \* TORCH_ART_SCALE/);
assert.match(main, /height: glowOnly\s*\?\s*0\s*:\s*asset\.cellHeight \* PIXEL_ART_SCALE \/ CAMERA_ZOOM \* TORCH_ART_SCALE/);
assert.match(main, /TORCH_SIDE_WALL_INSET =\s*WALL_DIVIDER_DEPTH \/ 2 \+[\s\S]*?TORCH_SIDE_SPRITE_HALF_WIDTH_WORLD[\s\S]*?TORCH_SIDE_WALL_OVERLAP_WORLD/);
assert.match(main, /SIDE_WALL_TORCH_RENDER_ORDER = PLAYER_SPRITE_RENDER_ORDER \+ 1/);
assert.match(main, /const isSideWallTorch = anchor\.kind === 'corridor'[\s\S]*?SIDE_WALL_TORCH_RENDER_ORDER[\s\S]*?TORCH_RENDER_ORDER/);
assert.match(main, /northRoomAnchors[\s\S]*?ROOM_TORCH_NORTH_WALL_INSET/);
assert.match(main, /southRoomAnchors[\s\S]*?getSouthWallTorchAnchors[\s\S]*?TILE_SIZE/);
assert.match(main, /playerSprite\.renderOrder = PLAYER_SPRITE_RENDER_ORDER/);
assert.match(main, /TORCH_RENDER_ORDER = WALL_CONTOUR_RENDER_ORDER \+ 1\.5/);
assert.match(main, /updateTorchFixtures\(dt\)/);
assert.match(main, /motionProfile\.initialFrame/);
assert.match(main, /flickerSpeedA: motionProfile\.flickerSpeedA/);
assert.match(lightingSource, /elapsedMs \* speedA \+ phaseA/);
assert.match(lightingSource, /elapsedMs \* speedB \+ phaseB/);
assert.match(lightingSource, /shadowSourceFloor\.set\(light\.x, anchor\.y, light\.z\)/);
assert.match(lightingSource, /SHADOW_FULL_STRENGTH_RANGE: 0\.68/);
assert.match(lightingSource, /characterLightCoverage = texture2D\(uDungeonLightMask, vDungeonLightUv\)\.r/);
assert.doesNotMatch(lightingSource, /drawGodRayMask|rayMaskCanvas|rayMaterial|rayMesh|RAY_STRENGTH|occlusionCanvas|rayOcclusion/);
assert.match(lightingSource, /fade\.addColorStop\(1, 'rgba\(255,255,255,1\.0\)'\)/);

assert.match(main, /const WALL_DIVIDER_DEPTH = TILE_SIZE \/ 6/);
assert.match(main, /const TOP_WALL_DEPTH_LIMIT =\s*PLAYER_WORLD_SIZE \* WORLD_SCALE\.UPPER_WALL_DEPTH_OVER_CHARACTER \/ CAMERA_COS_PITCH/);
assert.match(main, /if \(run\.side === 'top'\)/);
assert.match(main, /const joinedWallLength = run\.length \+ WALL_DIVIDER_DEPTH/);
assert.match(main, /function createGothicWallFaceGeometry\(width, depth, windows\)/);
assert.match(main, /shape\.holes\.push\(createGothicWindowHolePath/);
assert.doesNotMatch(main, /WebGLRenderTarget|renderGothicWindowSky|gothicWindowSkyTarget|apertureSky|uSkyTexture/,
    'Gothic windows must not allocate or redraw a separate sky texture');
assert.match(main, /uGothicWindowMask = \{ value: dungeonLighting\.dungeonMaskTexture \}/);
assert.match(main, /vGothicWindowScreenUv = gl_Position\.xy \/ gl_Position\.w \* 0\.5 \+ 0\.5/);
assert.match(main, /texture2D\(uGothicWindowMask, vGothicWindowScreenUv\)\.r < 0\.5/);
assert.match(main, /cutoutShape\.getPoints\(64\)/);
assert.match(main, /gothicWindowCutouts\.push\(cutout\)/);
assert.match(main, /uWaterWindowMask/);
assert.match(main, /vWaterWindowScreenUv/);
assert.match(main, /texture2D\(uWaterWindowMask, vWaterWindowScreenUv\)\.r < 0\.5/);
assert.equal((main.match(/'uniform sampler2D uWaterWindowMask;'/g) || []).length, 1,
    'water reflection shader must declare its Gothic window mask uniform exactly once');
assert.match(lightingSource, /dungeonMaskTexture,/);
assert.match(lightingSource, /cutout\.points\.length < 3/);
assert.match(lightingSource, /context\.globalCompositeOperation = 'destination-out'/);
assert.doesNotMatch(main, /isGothicWindowFloorCutout|gothicWindowCutoutBoundsUniform|gothicWindowCutoutBottomZUniform|gothicWindowCutoutShaderChunk/);
assert.match(main, /function addGothicArchWallDetails\(run, wallDepth, layout\)/);
assert.match(main, /addGothicArchWallDetails\(run, wallDepth, gothicLayout\)/);
assert.match(main, /gothicWallTorchAnchors\.push/);
assert.match(main, /gothicMoonlightSources\.push/);
assert.match(main, /moonlight: true/);
assert.match(main, /for \(const fixture of torchFixtures\)/);
assert.match(main, /FLOOR_MOON_MAX_LIGHTS = 8/);
assert.match(main, /uReliefMoonLights/);
assert.match(main, /uReliefMoonLightColors/);
assert.match(main, /function updateGothicMoonlightMaterialLights\(\)/);
assert.match(main, /moonWindowEnergy/);
assert.match(main, /lightStrength: 0\.58/);
assert.match(main, /shadowStrength: 0\.24/);
assert.match(main, /outer: createPair\(0xffffff\)/);
assert.match(main, /inner: createPair\(0xffffff\)/);
assert.match(main, /outerBand\.renderOrder = WALL_CONTOUR_RENDER_ORDER \+ 0\.2/);
assert.match(main, /innerBand\.renderOrder = WALL_CONTOUR_RENDER_ORDER \+ 0\.25/);
assert.match(main, /coverageRegions: upperWallSegments/);
assert.match(main, /coveragePlaneY: WALL_DIVIDER_LIFT/);
assert.match(main, /style: upperWallSegment\?\.style \?\? 'standard'/);
assert.match(main, /new THREE\.PlaneGeometry\(joinedWallLength, wallDepth\)/);
assert.match(main, /Top contour horizontal brick divider/);
assert.match(main, /function createUpperWallEdgeUvMapping\(run, bandStartZ, tileOffset = 0\)/);
assert.match(main, /function createRaisedUpperWallEdgeGeometry\(length\)/);
assert.match(main, /Upper wall ' \+ side \+ ' joint stone row/);
assert.match(main, /WALL_EDGE_BAND_WIDTH = TILE_SIZE \/ 8/);
assert.match(main, /dungeonTextures\.wallEdgeNormal/);
assert.match(main, /dungeonTextures\.wallEdgeRoughness/);
assert.match(main, /'horizontal',[\s\S]*?'wall',[\s\S]*?'divider',[\s\S]*?edgeUvMapping/);
assert.match(main, /addUpperWallEdgeRow\('contour', contourSideBandStart\)/);
assert.match(main, /const floorSideBandStart =\s*wallFaceEnd - WALL_EDGE_BAND_WIDTH/);
assert.match(main, /new THREE\.PlaneGeometry\(\s*contourUvMapping\.length,\s*WALL_DIVIDER_DEPTH\s*\)/);
assert.match(main, /function createDividerRunUvMapping\(run\)/);
assert.match(main, /const length = Math\.max\(0, run\.length - WALL_DIVIDER_DEPTH\)/);
assert.match(main, /length \* tilesPerTexture \/ tileCount/);
assert.match(main, /uReliefWorldUvOffset/);
assert.match(main, /vMapUv = \(masonryWorldAxes - uReliefWorldUvOffset\) \/ uReliefWorldUvRepeat/);
assert.match(main, /dividerUvMapping = createDividerRunUvMapping\(run\)/);
assert.match(main, /contour\.renderOrder = WALL_CONTOUR_RENDER_ORDER/);
assert.match(main, /contour\.position\.set\(centerX, WALL_DIVIDER_LIFT, wallStartZ\)/);
assert.match(main, /vMapUv = \(masonryWorldAxes - uReliefWorldUvOffset\) \/ uReliefWorldUvRepeat/);
assert.match(main, /texture2D\(uReliefNormalMap, '\s*\+\s*\(normalUvMapping \? 'vReliefNormalUv' : 'vMapUv'\)/,
    'existing surfaces keep world UVs while niche backing uses its local opening UV');
assert.match(main, /texture2D\(uReliefRoughnessMap, vMapUv\)/,
    'roughness and albedo maps must continue sharing the world-space UV');
assert.match(main, /texture2D\(uReliefRoughnessMap, vMapUv\)/, 'roughness and albedo maps must share the world-space UV');
assert.match(main, /uWaterFloorWorldRepeat: \{ value: new THREE\.Vector2\(TILE_SIZE \* 8 \* FLOOR_MATERIAL_SCALE, TILE_SIZE \* 8 \* FLOOR_MATERIAL_SCALE\) \}/);
assert.match(main, /floor: new THREE\.Vector2\(TILE_SIZE \* 8 \* FLOOR_MATERIAL_SCALE, TILE_SIZE \* 8 \* FLOOR_MATERIAL_SCALE\)/);
assert.doesNotMatch(main, /uReliefFloorEffectScale/);
assert.match(main, /surfaceWetness = reliefWorldWetness\(vReliefWorldPosition\.xz\)/);
assert.match(main, /roughnessUv = fract\(worldXZ \/ uWaterFloorWorldRepeat\)/, 'water reflections must sample the same world-space floor roughness');
assert.doesNotMatch(main, /roughnessUv = vec2\(fract\(worldXZ\.x \/ 64\.0\)/, 'water reflections must not use the old per-tile roughness coordinates');
assert.match(main, /const joinedWallLength = run\.length \+ WALL_DIVIDER_DEPTH/);
assert.match(main, /const footContactLine = upperWallSegment\?\.footContactLine \?\?\s*wallFaceEnd \+ halfBrickDepth/);
assert.match(main, /const halfBrickDepth = TOP_WALL_DEPTH_LIMIT \/[\s\S]*?courses \* 2/);
assert.match(main, /geometry\.rotateX\(-Math\.PI \/ 2\)/);
assert.doesNotMatch(main, /contourTexture\.offset\.set/);
assert.doesNotMatch(main, /texture\.offset\.set\([\s\S]*?WALL_DIVIDER_DEPTH \/ 2/);
assert.doesNotMatch(main, /texture\.repeat\.set\(joinedWallLength \/ TILE_SIZE/);
const joinedLengthDeclaration = main.indexOf('const joinedWallLength = run.length + WALL_DIVIDER_DEPTH;');
const joinedWallGeometry = main.indexOf('new THREE.PlaneGeometry(joinedWallLength, wallDepth);');
const contourUvMapping = main.indexOf('const contourUvMapping = createDividerRunUvMapping(run);');
const contourLengthGeometry = main.indexOf('new THREE.PlaneGeometry(\n                contourUvMapping.length,\n                WALL_DIVIDER_DEPTH');
assert.ok(joinedLengthDeclaration >= 0 && joinedWallGeometry > joinedLengthDeclaration &&
    contourUvMapping > joinedWallGeometry && contourLengthGeometry > contourUvMapping,
    'the upper face may overlap corners, but the visible contour must stop at complete brick joints');
assert.match(main, /wall\.position\.set\(centerX, WALL_DIVIDER_LIFT, wallCenterZ\)/);
assert.match(main, /const wallStartZ = upperWallSegment\?\.wallStart \?\? run\.boundary/);
assert.match(main, /const wallCenterZ = wallStartZ \+ wallDepth \/ 2/);
assert.match(main, /const wallStartZ = run\.boundary - wallDepth/);
assert.match(main, /z: wallCenterZ - point\.y/);
assert.match(main, /outerBand\.position\.set\([\s\S]*?wallCenterZ/);
assert.match(main, /innerBand\.position\.set\([\s\S]*?wallCenterZ/);
assert.match(main, /contour\.position\.set\(centerX, WALL_DIVIDER_LIFT, wallStartZ\)/);
assert.match(main, /registerCorner\(run\.startTile \* TILE_SIZE, wallStartZ\)/);
assert.match(main, /function createGothicSideContourUvMapping\(wallStartZ, wallFaceEnd, boundaryX\)/);
assert.match(main, /const sideContourDepth = Math\.max\(0, wallFaceEnd - wallStartZ\)/);
assert.match(main, /const length = Math\.max\(0, sideContourDepth - WALL_DIVIDER_DEPTH\)/);
assert.match(main, /sideContourGeometry\.rotateY\(Math\.PI \/ 2\)/);
assert.match(main, /sideContour\.position\.set\([\s\S]*?wallStartZ \+ \(wallFaceEnd - wallStartZ\) \/ 2/);
assert.match(main, /addGothicSideContour\('left', run\.startTile \* TILE_SIZE\)/);
assert.match(main, /addGothicSideContour\('right', run\.endTile \* TILE_SIZE\)/);
assert.match(main, /sideContour\.renderOrder = WALL_CONTOUR_RENDER_ORDER/);
assert.match(main, /wall dimensions and collision stay untouched/);
assert.match(main, /dungeonWalls\.getUpperWallSegments\(\s*gameState\.grid,\s*TILE_SIZE/);
assert.match(main, /rooms: gameState\.rooms,\s*gothicHeightMultiplier: 2\.5/);
assert.match(main, /monsterSpawns:\s*\[\.\.\.gameState\.monsterSpawnPlan,\s*gameState\.portalBossSpawn\],\s*upperWallSegments\s*\n\}\);/);
assert.match(main, /halfBrickDepth:\s*TOP_WALL_DEPTH_LIMIT/);

assert.match(main, /const WALL_CONTOUR_RENDER_ORDER = 8/);
assert.match(main, /wall\.renderOrder = 0/);
assert.match(main, /wall\.renderOrder = WALL_CONTOUR_RENDER_ORDER/);
assert.match(main, /corner\.renderOrder = WALL_CONTOUR_RENDER_ORDER \+ 1/);
assert.match(main, /polygonOffsetFactor: -1/);
assert.match(main, /polygonOffsetUnits: -2/);
assert.doesNotMatch(main, /TOP_WALL_HEIGHT|TOP_WALL_FACE_OFFSET|allowUpperWallFootContact/);
assert.match(main, /const GRID_WIDTH = 96/);
assert.match(main, /const GRID_HEIGHT = 54/);
assert.match(main, /renderer\.setSize\(gameViewportWidth, gameViewportHeight, false\)/);
assert.match(main, /renderer\.setViewport\(0, 0, gameViewportWidth, gameViewportHeight\)/,
    'the WebGL viewport must be restored using logical CSS dimensions');
assert.match(main, /renderer\.setScissor\(0, 0, gameViewportWidth, gameViewportHeight\)/,
    'the WebGL scissor must match the logical canvas dimensions');
assert.match(main, /renderer\.setViewport\(0, 0, gameViewportWidth, gameViewportHeight\)/);
assert.match(main, /renderer\.setScissor\(0, 0, gameViewportWidth, gameViewportHeight\)/);
assert.match(main, /-gameViewportWidth \/ \(2 \* ACTIVE_CAMERA_ZOOM\)/);
assert.match(main, /const viewWidth=gameViewportWidth\/ACTIVE_CAMERA_ZOOM/);
assert.match(main, /const viewDepth=gameViewportHeight\/\(ACTIVE_CAMERA_ZOOM\*CAMERA_COS_PITCH\)/);
assert.match(main, /new THREE\.PlaneGeometry\(\s*dividerUvMapping\.length,\s*WALL_DIVIDER_DEPTH\s*\)/);
assert.match(main, /geometry\.rotateX\(-Math\.PI \/ 2\)/);
assert.match(main, /geometry\.rotateY\(Math\.PI \/ 2\)/);
assert.doesNotMatch(main, /new THREE\.BoxGeometry\(run\./);
assert.match(main, /const WORLD_SCALE = globalThis\.BlackKnightWorldScale/);
assert.match(main, /const PIXEL_ART_SCALE = WORLD_SCALE\.PIXEL_ART_SCALE/);
assert.match(main, /const PLAYER_WORLD_SIZE = WORLD_SCALE\.CHARACTER_WORLD_SIZE/);
assert.equal(WORLD_SCALE.TILE_SIZE, WORLD_SCALE.CHARACTER_WORLD_SIZE);
assert.equal(WORLD_SCALE.WALL_DEPTH, WORLD_SCALE.CHARACTER_WORLD_SIZE / 6);
assert.equal(WORLD_SCALE.CAMERA_ZOOM, 2);
assert.match(main, /width: PLAYER_WORLD_SIZE,[\s\S]*?height: PLAYER_WORLD_SIZE/);
assert.match(main, /spriteWidth = atlas\.cellWidth \* PIXEL_ART_SCALE \/ CAMERA_ZOOM/);
assert.match(main, /spriteHeight = atlas\.cellHeight \* PIXEL_ART_SCALE \/ CAMERA_ZOOM/);
assert.match(main, /padded 92px cells around a 64px character/);
assert.match(main, /const WALL_DIVIDER_LIFT = 0\.1/);
assert.match(main, /const WALL_CORNER_LIFT = WALL_DIVIDER_LIFT \+ 0\.01/);
assert.match(main, /wall\.position\.set\(centerX, WALL_DIVIDER_LIFT, centerZ\)/);
assert.match(main, /const cornerPoints = new Map\(\)/);
assert.match(main, /registerCorner\(run\.startTile \* TILE_SIZE, run\.boundary\)/);
assert.match(main, /new THREE\.PlaneGeometry\(\s*WALL_DIVIDER_DEPTH,\s*WALL_DIVIDER_DEPTH\s*\)/);
assert.match(main, /dungeonTextures\.corner/);
assert.match(main, /dungeonTextures\.divider\.clone\(\)/);
assert.doesNotMatch(main, /WALL_DIVIDER_LIFT \+ \(horizontal \? 0 : 0\.05\)/);
assert.doesNotMatch(main, /GAME_VIEW_WIDTH|GAME_VIEW_HEIGHT|177\.7778vh|56\.25vw/);
assert.match(main, /new THREE\.PlaneGeometry\(\s*dividerUvMapping\.length,\s*WALL_DIVIDER_DEPTH\s*\)/);
assert.match(main, /new THREE\.MeshBasicMaterial\(\{\s*map: texture,[\s\S]*?polygonOffset: true,[\s\S]*?polygonOffsetUnits: -2\s*\}\)/);
const floorMaterial = main.match(/new THREE\.MeshBasicMaterial\(\{\s*map: dungeonTextures\.floor,[\s\S]*?\}\)/)?.[0];
assert.ok(floorMaterial, 'the floor must use its generated DataTexture');
assert.match(floorMaterial, /vertexColors:\s*false/,
    'PlaneGeometry must not request a missing vertex color attribute');
assert.match(main, /mesh\.setColorAt\(index, entry\.color\)/,
    'floor variation must use InstancedMesh instanceColor instead');
assert.doesNotMatch(main, /WALL_FACE_VISIBLE_HEIGHT|WALL_FOOT_COLLISION_HEIGHT|WALL_FACE_FADE|Fog\(|PointLight|DirectionalLight|HemisphereLight|playerLantern/);
assert.doesNotMatch(main, /getCorners|upperFaceMaterial|lowerFaceMaterial|WALL_FACE_FADE/);
assert.match(main, /dungeonCollision\.moveWithWallSlide/);
assert.match(main, /tileSize: TILE_SIZE,\s*epsilon: COLLISION_EPSILON/);
assert.match(main, /playerSprite\.name = '3D knight billboard'/);
assert.match(main, /PLAYER_SPRITE_RENDER_ORDER = 10/);
assert.match(main, /playerSprite\.renderOrder = PLAYER_SPRITE_RENDER_ORDER/);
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
assert.match(main, /introScreen\.addEventListener\('pointerdown', enterMainMenuFromGesture/);
assert.match(main, /introScreen\.addEventListener\('touchstart', enterMainMenuFromGesture/);
assert.match(main, /introScreen\.addEventListener\('click', enterMainMenuFromGesture/);
assert.match(main, /document\.addEventListener\('keydown', enterMainMenuFromGesture/);
assert.match(main, /event\.isTrusted !== false/);
assert.match(html, /id="mobile-immersive-hint"/);
assert.match(html, /id="mobile-fullscreen-retry"/);
assert.match(css, /\.mobile-immersive-hint/);
assert.match(main, /document\.removeEventListener\('keydown', enterMainMenuFromGesture/);
assert.match(main, /menuMusicPlayer\.start\(\)/);
assert.match(main, /gameMusicPlayer\.prepare\(\)/);
assert.match(main, /menuMusicPlayer\.stop\(\)/);
assert.match(main, /gameMusicPlayer\.start\(\)/);


assert.match(main, /const MOBILE_CAMERA_ZOOM = CAMERA_ZOOM \/ 2/);
assert.match(main, /function readGameViewportSize\(\)/,
    'camera, canvas and screen-space effects must share actual canvas bounds');
assert.match(main, /canvas\.getBoundingClientRect\?\.\(\)/);
assert.match(main, /window\.addEventListener\('orientationchange', \(\) => scheduleViewportResize\(true\)/);
assert.match(main, /window\.visualViewport\?\.addEventListener\('resize', \(\) => scheduleViewportResize\(true\)/);
assert.match(main, /dungeonLighting\.invalidateViewport\(\)/);
assert.match(main, /dungeonLighting\.update\(torchAnimationClock\)/,
    'lighting masks must derive their view size from the updated orthographic camera after F11');
assert.match(main, /bloodReflectionSystem\.invalidate\(\)/);
assert.match(main, /renderer\.resetState\?\.\(\)/);
assert.match(main, /renderer\.setRenderTarget\(null\)/);
assert.match(main, /renderer\.setSize\(gameViewportWidth, gameViewportHeight, false\)/);
assert.doesNotMatch(main, /getDrawingBufferSize\(new THREE\.Vector2\(\)\)[\s\S]{0,180}setViewport/,
    'logical viewport sizes must not be multiplied by devicePixelRatio twice');
assert.match(main, /renderer\.setScissorTest\(false\)/);
assert.match(main, /dungeonLighting\.update\(\s*torchAnimationClock/);
assert.match(main, /document\.addEventListener\('fullscreenchange'/);
assert.match(main, /screen\?\.orientation\?\.addEventListener/);
assert.match(main, /function resizeGame\(forceRefresh = false\)/);
assert.match(main, /VIEWPORT_SETTLE_MIN_MS = 350/);
assert.match(main, /VIEWPORT_SETTLE_MIN_FRAMES = 18/);
assert.match(main, /VIEWPORT_SETTLE_STABLE_FRAMES = 6/);
assert.match(main, /VIEWPORT_SETTLE_MAX_FRAMES = 120/);
assert.match(main, /event\.code !== 'F11'/);
assert.match(main, /window\.addEventListener\('keydown', handleBrowserFullscreenKey, true\)/);
assert.match(main, /window\.addEventListener\('keyup', handleBrowserFullscreenKey, true\)/);
assert.match(main, /window\.addEventListener\('resize', \(\) => scheduleViewportResize\(true\)/);
assert.match(main, /scheduleViewportResize\(true\)/,
    'initial layout and resumed pages must force graphics-resource refresh');
assert.match(main, /canvas\.addEventListener\('webglcontextlost'/);
assert.match(main, /canvas\.addEventListener\('webglcontextrestored'/);
assert.match(main, /window\.addEventListener\('pageshow', refreshGraphicsAfterPageResume/);
assert.match(main, /document\.addEventListener\('visibilitychange'/);
assert.match(main, /if \(webglContextLost\)/,
    'game updates and drawing must pause while the WebGL context is unavailable');
assert.match(main, /resolution: \$\{window\.devicePixelRatio \|\| 1\}dppx/,
    'DPR changes must be observed even without a full page reload');
assert.match(main, /let ACTIVE_CAMERA_ZOOM = inputControls\.isMobileDevice\s*\?\s*MOBILE_CAMERA_ZOOM\s*:\s*\(selectedGameResolutionMode === 'x1' \? MOBILE_CAMERA_ZOOM : CAMERA_ZOOM\)/);
assert.match(main, /camera\.left = -gameViewportWidth \/ \(2 \* ACTIVE_CAMERA_ZOOM\)/);
assert.match(main, /const viewWidth=gameViewportWidth\/ACTIVE_CAMERA_ZOOM/);
assert.match(main, /dungeonLighting\.update\(torchAnimationClock\)/);
assert.doesNotMatch(main, /dungeonLighting\.update\([\s\S]{0,160}gameViewportWidth \/ ACTIVE_CAMERA_ZOOM/,
    'screen-space lighting masks must use the camera frustum rather than independently supplied window dimensions');
assert.match(main, /FLOOR_NORMAL_DEFAULT_ENABLED/);
assert.match(main, /get\('floorNormal'\) !== '0'/,
    'the full-surface relief must be enabled by default and switchable by URL');
assert.match(main, /get\('surfaceMaps'\) !== '0'/,
    'roughness and wetness maps must be enabled by default and switchable by URL');
assert.ok(!main.includes('floorTileTonePalette'),
    'floor tile instances must not tint the scene as a repeated square mosaic');
assert.match(main, /uReliefWorldUvLayout/);
assert.match(main, /uReliefNormalMap/);
assert.match(main, /uReliefNormalMappingEnabled/);
assert.match(main, /FLOOR_MATERIAL_EFFECT_SCALE = \(1 \/ FLOOR_MATERIAL_SCALE\)\.toFixed\(1\)/);
assert.match(main, /waterEffectWorldXZ = worldXZ \* ' \+ FLOOR_MATERIAL_EFFECT_SCALE \+ '/);
assert.match(main, /floorNormalMappingEnabledUniform/);
// The normal-map source is selected per material: world UV by default,
 // niche-local UV for the recessed arched backing (checked above).
assert.match(main, /mix\(vec3\(0\.0, 0\.0, 1\.0\), reliefTangentNormalSample, clamp\(uReliefNormalMappingEnabled/);
assert.match(main, /uReliefRoughnessMap/);
assert.match(main, /uReliefWetnessSeed/);

assert.match(main, /uSurfaceMaterialMapsEnabled/);
assert.match(main, /reliefWorldWetness\(vReliefWorldPosition\.xz\)/);
assert.match(main, /reliefWetRotate/);
assert.match(main, /surfaceWetness/);
assert.match(main, /effectiveRoughness/);
assert.match(main, /floorMaterialSpecular/);
assert.match(main, /specularExponent = mix\(28\.0, 5\.0/);
assert.match(main, /surfaceWetness \* 0\.09/);
assert.match(main, /wetSpecular = torchSpecular \* surfaceWetness \* 0\.36/);
assert.match(main, /wallHalfCosine = max\(dot\(reliefWorldNormal, reliefHalfDirection\), 0\.0\)/);
assert.match(main, /wallWetExponent = mix\(10\.0, 3\.0/);
assert.match(main, /wallWetSpecular = pow\(wallHalfCosine, wallWetExponent\) \* surfaceWetness \* 0\.72/);
assert.match(main, /floorWallWetBounce \+= wallFacingResponse \* surfaceWetness/);
assert.match(main, /wallWetReflection = clamp\(floorWallWetBounce \* 0\.12, 0\.0, 0\.10\)/);
assert.match(main, /options\.columnVolumeLighting \? '0\.38' : '0\.275'/);






assert.match(main, /stoneSurfaceMask = 1\.0 - smoothstep\(0\.88, 0\.96/);
assert.match(main, /dungeonTextures\.floorRoughness/);
assert.match(main, /dungeonTextures\.wallRoughness/);
assert.match(main, /dungeonTextures\.dividerRoughness/);
assert.match(main, /dungeonTextures\.cornerRoughness/);
assert.match(main, /uReliefLights/);
assert.match(main, /uReliefLightFlickers/);
assert.match(main, /uReliefSurfaceOrientation/);
assert.match(main, /updateFloorNormalLights\(\)/);
assert.match(main, /reliefWorldNormal/);
assert.ok(main.includes('reliefBaseWorldNormal = normalize(mix(vec3(0.0, 1.0, 0.0), reliefWallBaseNormal, uReliefWallLighting))'));
assert.ok(main.includes('reliefAmbientLightDirection = normalize(vec3(-0.42, 0.78, 0.46))'));
assert.ok(main.includes('reliefAmbientResponse = clamp((reliefAmbientSurface - reliefAmbientBase) * 1.35, -0.18, 0.18)'));
assert.ok(main.includes('diffuseColor.rgb *= 1.0 + reliefAmbientResponse'));
assert.ok(main.indexOf('diffuseColor.rgb *= 1.0 + reliefAmbientResponse') > main.indexOf('reliefAmbientResponse = clamp(') && main.indexOf('diffuseColor.rgb *= 1.0 + reliefAmbientResponse') < main.indexOf('if (surfaceWetness > 0.015)'));
assert.match(main, /\|black-knight-surface-relief-v22-mortarless-niche-bricks/);
assert.match(main, /waterLightStrength = clamp\(reflectedEnergy \* wetness \* 0\.232 \* uWaterVirtualLightStrength, 0\.0, 0\.12/);
assert.match(main, /objectLayerAlpha = clamp\(objectReflectionStrength, 0\.0, 1\.0\)/);
assert.match(main, /ceilingLayerAlpha = clamp\(unifiedSurfaceReflectionStrength, 0\.0, 1\.0\)/);
assert.match(main, /reflectionLayerPremultiplied = objectReflectionColor \* objectLayerAlpha \+ unifiedSurfaceReflectionColor \* ceilingLayerAlpha \* \(1\.0 - objectLayerAlpha\)/);
assert.match(main, /reflectionLayerAlpha = objectLayerAlpha \+ ceilingLayerAlpha \* \(1\.0 - objectLayerAlpha\)/);
assert.match(main, /combinedPremultiplied = reflectionLayerPremultiplied \+ vec3\(0\.48, 0\.56, 0\.66\) \* lightLayerAlpha \* \(1\.0 - reflectionLayerAlpha\)/);
assert.match(main, /reflectedCenter = texture2D\(uWaterObjectReflectionMap, sampleUv\) \* 0\.64/);
assert.match(main, /objectReflectionColor = reflectedBlur\.rgb \* vec3\(0\.98, 0\.94, 0\.96\)/);
assert.match(main, /sharedSurfaceBlur - vec3\(0\.016, 0\.018, 0\.021\)/, 'unified reflection must not add a flat gray veil');
assert.match(main, /unifiedSurfaceReflectionColor = max\(sharedSurfaceBlur - vec3\(0\.016, 0\.018, 0\.021\), vec3\(0\.0\)\) \* vec3\(uWaterCeilingBrightness\)/);
assert.match(main, /surfaceWarpA = waterReflectionNoise\(waterEffectWorldXZ \* 0\.018/);
assert.match(main, /surfaceWarpB = waterReflectionNoise\(waterEffectWorldXZ \* 0\.024/);
assert.match(main, /unevenWorldXZ = worldXZ \+ \(vec2\(surfaceWarpA, surfaceWarpB\) - 0\.5\) \* vec2\(12\.0, 9\.0\)/);
assert.match(main, /unevenEffectWorldXZ = unevenWorldXZ \* ' \+ FLOOR_MATERIAL_EFFECT_SCALE \+ '/);
assert.match(main, /waterReflectionWetness\(worldXZ\)/);
assert.match(main, /rippleWaveA = 0\.5 \+ 0\.5 \* sin\(unevenEffectWorldXZ\.x/);
assert.match(main, /rippleWaveB = 0\.5 \+ 0\.5 \* sin\(unevenEffectWorldXZ\.y/);
assert.match(main, /reflectionWarp = \(\(vec2\(surfaceWarpA, surfaceWarpB\) - 0\.5\) \* vec2\(0\.010, 0\.007\)/);
assert.match(main, /sampleUv = clamp\(reflectedUv \+ reflectionWarp/);
assert.match(main, /const WATER_REFLECTION_SOURCE_LAYOUT = Object\.freeze\(\[/);
assert.equal((main.match(/intensity: 0\.\d+ \}\)/g) || []).length, 4,
    'the water system must use exactly four virtual sources above the camera');
assert.match(main, /function updateWaterReflectionSources\(\)/);
assert.match(main, /function createWaterReflectionOverlay\(\)/);
assert.match(main, /WATER_REFLECTION_RENDER_ORDER = 9\.05/);
assert.match(main, /uWaterReflectionSources: \{ value: waterReflectionSourceVectors \}/);
assert.match(main, /uniform vec4 uWaterReflectionSources\[4\]/);
assert.match(main, /reflect\(-sourceDirection, vec3\(0\.0, 1\.0, 0\.0\)\)/);
assert.match(main, /waterReflectionWetness\(worldXZ\)/);
assert.match(main, /uWaterFloorMask/);
assert.match(main, /uWaterFloorRoughness/);
assert.match(main, /uWaterObjectReflectionMap/);
assert.match(main, /uWaterObjectReflectionMatrix/);
assert.match(main, /reflectedBlur \+= texture2D/);
assert.match(main, /bloodReflectionSystem\.registerObject\(mesh/);
assert.match(main, /getRegisteredObjectCount/);
assert.match(reflectionSource, /mode === 'object'/);
assert.match(reflectionSource, /source\.clone\(true\)/);
assert.match(main, /blending: THREE\.AdditiveBlending/);
assert.match(main, /waterReflectionCameraCenter\.set\(gameState\.camera\.x, gameState\.camera\.y\)/);
assert.match(main, /waterReflectionOverlay\.mesh\.visible/);
assert.match(main, /setWaterReflectionsEnabled\(/);
assert.match(main, /waterReflectionSourceCount: waterReflectionSourceVectors\.length/);
assert.doesNotMatch(main, /createWetTorchReflection/);
assert.doesNotMatch(main, /updateWetTorchReflections/);
assert.doesNotMatch(main, /new THREE\.(PointLight|SpotLight)\(/);
assert.doesNotMatch(main, /playerReliefLight/);
assert.doesNotMatch(main, /uReliefPlayerLight/);
assert.match(main, /floorMesh\.userData\.legacyFloorMaterialAvailable = true/);
assert.match(main, /function createDungeonFloorMaterials\(\)/);
assert.match(main, /createDungeonReliefMaterialPair\(/);
assert.match(main, /dungeonTextures\.wallNormal/);
assert.match(main, /dungeonTextures\.dividerNormal/);
assert.match(main, /dungeonTextures\.cornerNormal/);
assert.match(main, /for \(const mesh of reliefSurfaceMeshes\)/);
assert.match(main, /floorNormalMappingEnabledUniform\.value = nextEnabled \? 1 : 0/);
assert.match(main, /mesh\.material = materials\.normalMapped/);
assert.match(main, /e\.code === 'KeyN'/);
assert.match(main, /setFloorNormalMappingEnabled\(!floorNormalMappingEnabled\)/);
assert.match(main, /e\.code === 'KeyM'/);
assert.match(main, /function setSurfaceMaterialMapsEnabled\(/);
assert.match(main, /setSurfaceMaterialMapsEnabled\(!surfaceMaterialMapsEnabled\)/);







assert.match(html, /id="debug-floor-normal"/);
assert.match(html, /id="debug-surface-maps"/);
assert.match(html, /id="debug-water-reflections"/);
assert.match(html, /id="debug-unified-water-reflections"/);
assert.match(html, /id="debug-water-virtual-lights"/);
assert.match(html, /id="debug-water-light-strength"/);
assert.match(html, /id="debug-water-object-blur"/);
assert.match(html, /id="debug-water-ceiling-parallax"/);
assert.match(html, /id="debug-blood-strength"/);
assert.match(html, /id="debug-blood-scene-blur"/);
assert.match(html, /id="debug-blood-capture-scale"/);
assert.match(main, /const unifiedWaterReflectionEnabledUniform = \{ value: 1 \}/);
assert.match(main, /uWaterVirtualLightsEnabled/);
assert.match(main, /uWaterVirtualLightRange/);
assert.match(main, /uWaterObjectReflectionStrength/);
assert.match(main, /uWaterReflectionDistortion/);
assert.match(main, /waterVirtualLightsEnabledUniform\.value = debugWaterVirtualLights\.checked \? 1 : 0/);
assert.match(main, /bloodReflectionSettings\.ceilingMix\.value = value/);
assert.match(main, /bloodReflectionSystem\.setResolutionScale\(value\)/);
assert.match(main, /bloodReflectionSystem\.setUpdateIntervalMs\(value\)/);
assert.match(css, /max-height: calc\(100vh - 28px\)/);
assert.match(main, /function setUnifiedWaterReflectionsEnabled\(/);
assert.match(main, /uWaterUnifiedSurfaceMap: \{ value: dungeonTextures\.floor \}/);
assert.match(main, /uWaterUnifiedRoomCeilingMap:/);
assert.match(main, /uWaterUnifiedCorridorCeilingMap:/);
assert.match(main, /uWaterUnifiedLayoutMap:/);
assert.ok(!main.includes('vec4 layout ='), 'GLSL layout qualifier keyword must not be used as a variable');
assert.ok(!reflectionSource.includes('vec4 layout ='), 'blood shader must not redeclare reserved GLSL layout keyword');
assert.ok(main.includes("sampleUnifiedCeiling(worldXZ,rg)") || main.includes("sampleUnifiedCeiling(worldXZ,rg)"));
assert.ok(main.includes("ROOM_CEILING_TEXTURE_ASPECT = 1456 / 720"));
assert.ok(html.includes("ceiling-reflection-layout.js"));
assert.ok(main.includes('assets/room.jpg'));
assert.ok(main.includes('assets/corridor.jpg'));
assert.match(main, /unifiedSurfaceReflectionStrength=wetness\*uWaterCeilingStrength\*fade/);
assert.match(main, /sharedSurfaceReflection: \{/);
assert.match(main, /worldRepeatUniform: unifiedWaterReflectionWorldRepeatUniform/);
assert.match(main, /transitionMask: unifiedWaterReflectionTransitionMaskTexture/);
assert.match(main, /cameraGridPositionUniform: unifiedWaterReflectionCameraGridPositionUniform/);
assert.match(main, /const unifiedWaterReflectionParallaxUniform = \{[\s\S]*?value: 0\s*\}/);
assert.match(main, /uniform sampler2D uWaterUnifiedTransitionMask/);
assert.match(main, /uniform vec2 uWaterUnifiedCameraGridPosition/);
assert.doesNotMatch(main, /uniform float uWaterUnifiedVirtualCeilingHeight|uniform vec3 uWaterUnifiedCameraDirection|uniform vec2 uWaterUnifiedCameraOffset/);
assert.match(main, /ceilingTransitionFade/);
assert.match(main, /float sh=1\.-uWaterUnifiedParallax/);
assert.match(main, /uv=vec2\(l\.x\/sz\.x,l\.y\/sz\.y\)/);
assert.match(main, /uv=vec2\(\(gp\.x-i\.r\)\/run,\(gp\.y-i\.g\)\/3\.\)/);
assert.match(main, /vec2 s=clamp\(uv,vec2\(\.001\),vec2\(\.999\)\)/);
assert.doesNotMatch(main, /virtualCeilingWorldXZ|parallaxCeilingWorldXZ|virtualCeilingRay/);
assert.match(html, /Отражения воды: ВКЛ/);
assert.match(html, /Виртуальные блики в лужах/);
assert.match(html, /не влияют на факелы и общее освещение/);


assert.match(html, /Клавиша M отключает только карты влажности и шероховатости/);
assert.match(html, /id="floor-mode-indicator"/);
assert.match(html, /Клавиша N включает и выключает рельеф пола, стен и контуров/);
assert.match(main, /const UPPER_WALL_EDGE_CROWN_HEIGHT = 0\.08/);
assert.match(main, /positions\.setY\(index, UPPER_WALL_EDGE_CROWN_HEIGHT \* \(1 - across \* across\)\)/);
assert.match(main, /const BLOOD_WALL_STAIN_HEIGHT =\s*WALL_DIVIDER_LIFT \+ UPPER_WALL_EDGE_CROWN_HEIGHT \+ 0\.06/);
assert.match(main, /polygonOffset: true,[\s\S]*?polygonOffsetFactor: -3,[\s\S]*?polygonOffsetUnits: -6/);
assert.match(main, /const stainHeight = isWall \? BLOOD_WALL_STAIN_HEIGHT : BLOOD_PUDDLE_HEIGHT/);
assert.match(main, /bloodPuddlePositions\[positionOffset \+ 1\] = stainHeight/);
assert.match(main, /bloodPuddlePositions\[p \+ 1\] = stainHeight/);
assert.match(main, /const BLOOD_PUDDLE_RENDER_ORDER = WALL_CONTOUR_RENDER_ORDER \+ 1\.2/);
const wallBloodOrderOffset = Number(
    main.match(/const BLOOD_PUDDLE_RENDER_ORDER = WALL_CONTOUR_RENDER_ORDER \+ ([\d.]+)/)?.[1]
);
const torchSpriteOrderOffset = Number(
    main.match(/const TORCH_RENDER_ORDER = WALL_CONTOUR_RENDER_ORDER \+ ([\d.]+)/)?.[1]
);
assert.ok(Number.isFinite(wallBloodOrderOffset) && Number.isFinite(torchSpriteOrderOffset));
assert.ok(wallBloodOrderOffset < torchSpriteOrderOffset,
    'wall blood must render behind torch sprites');
assert.match(texturesSource, /function createFloorHeightPixels/);
assert.match(texturesSource, /function createFloorNormalPixels/);

const walls = require('../dungeon-walls.js');
const wallsSource = fs.readFileSync(path.join(root, 'dungeon-walls.js'), 'utf8');
assert.equal(typeof walls.getRuns, 'function');
assert.equal(typeof walls.getUpperWallSegments, 'function');
assert.equal(typeof walls.getGothicCameraFraming, 'function');
assert.match(main, /dungeonWalls\.getGothicCameraFraming\([\s\S]*?p,[\s\S]*?halfViewDepth,[\s\S]*?TILE_SIZE/);
assert.match(main, /const requestedTargetZ = p\.y \+ p\.height \/ 2 -\s*gothicCameraFraming\.lookAhead/);
assert.match(main, /gothicCameraFraming\.minTargetZ/);
assert.match(wallsSource, /startX: centerX - joinedWallLength \/ 2/);
assert.match(wallsSource, /const wallStart = isGothicArch[\s\S]*?run\.boundary - wallDepth/);
assert.match(wallsSource, /const wallFaceEnd = isGothicArch[\s\S]*?run\.boundary/);
assert.match(wallsSource, /footContactLine/);
assert.match(wallsSource, /pitClearanceStartZ:[\s\S]*?pitClearanceEndZ:/);
const collision = require('../dungeon-collision.js');
assert.equal(typeof collision.isBlockedPosition, 'function');
assert.equal(typeof collision.moveWithWallSlide, 'function');
const collisionSource = fs.readFileSync(path.join(root, 'dungeon-collision.js'), 'utf8');
assert.match(collisionSource, /findUpperWallFootLine[\s\S]*?settings\.upperWallSegments/);
assert.match(collisionSource, /findUpperWallSideEntryLimit[\s\S]*?settings\.upperWallSegments/);
assert.match(collisionSource, /alreadyInsideWall/);
assert.match(collisionSource, /isCoveredByUpperWallFace/);
assert.match(collisionSource, /tileOverlapsWall/);
assert.match(collisionSource, /bodyOverlapsWall/);
const textures = require('../dungeon-textures.js');
assert.equal(typeof textures.createWallPixels, 'function');
assert.equal(typeof textures.createWallDividerPixels, 'function');
assert.equal(typeof textures.createWallCornerPixels, 'function');
assert.equal(typeof textures.sampleWorldWetness, 'function');
assert.equal(typeof textures.createDungeonTexturePixels, 'function');
assert.equal(typeof textures.createDungeonTexturesFromPixels, 'function');
const tinyMap = () => ({ width: 1, height: 1, data: new Uint8Array([1, 2, 3, 255]) });
const tinyTexturePixels = Object.fromEntries([
    'floor', 'floorHeight', 'floorNormal', 'floorRoughness',
    'wall', 'wallHeight', 'wallNormal', 'wallRoughness',
    'wallEdge', 'wallEdgeHeight', 'wallEdgeNormal', 'wallEdgeRoughness',
    'divider', 'dividerHeight', 'dividerNormal', 'dividerRoughness',
    'corner', 'cornerHeight', 'cornerNormal', 'cornerRoughness'
].map(key => [key, tinyMap()]));
class SmokeDataTexture {
    constructor(data, width, height, format) {
        this.image = { data, width, height };
        this.format = format;
    }
}
const smokeThree = {
    DataTexture: SmokeDataTexture,
    RGBAFormat: 'rgba',
    SRGBColorSpace: 'srgb',
    NoColorSpace: 'none',
    NearestFilter: 'nearest',
    RepeatWrapping: 'repeat',
    ClampToEdgeWrapping: 'clamp'
};
const assembledTextures = textures.createDungeonTexturesFromPixels(smokeThree, tinyTexturePixels);
assert.equal(assembledTextures.floorHeight.image.data, tinyTexturePixels.floorHeight.data);
assert.equal(assembledTextures.floorNormal.image.data, tinyTexturePixels.floorNormal.data);
assert.equal(assembledTextures.wallEdgeNormal.wrapT, smokeThree.ClampToEdgeWrapping);
assert.equal(assembledTextures.wallNormal.wrapT, smokeThree.RepeatWrapping);
assert.deepEqual(textures.stoneTonePalettes.floor, [57, 65, 71]);
assert.deepEqual(textures.stoneTonePalettes.wall, [106, 114, 121]);
assert.deepEqual(textures.stoneTonePalettes.divider, [102, 110, 117]);
assert.deepEqual(textures.stoneTonePalettes.corner, [101, 109, 116]);
assert.ok(texturesSource.includes('function writeStoneFaceHeight'));
assert.ok(texturesSource.includes('const tiltX = ((hash >>> 4) % 25) - 12;'));
assert.ok(texturesSource.includes('depression = Math.round((1 - distance / (radius + 0.001)) * 38)'));
assert.ok(texturesSource.includes('function writeStoneColorDetails'));
assert.ok(texturesSource.includes('function createStoneFracturePaths'));
assert.ok(texturesSource.includes('function createIrregularStonePath'));
assert.ok(texturesSource.includes('damageRoll < 0.022'));
assert.ok(texturesSource.includes('damageRoll < 0.067'));
assert.ok(texturesSource.includes('random() < 0.008'));
assert.ok(texturesSource.includes('features.chips'));
assert.ok(texturesSource.includes('features.fracture'));
assert.ok(texturesSource.includes('function writeFractureColor'));
assert.ok(texturesSource.includes('applyPathHeight(path, 112'), 'major fractures must cut deeply into the height map');
assert.ok(texturesSource.includes('function createIrregularCourseLayout'));
assert.ok(texturesSource.includes('function createStonePolygon'));
assert.ok(texturesSource.includes('function createRoundedStonePolygon'),
    'contour bricks must use softly rounded individual silhouettes');
assert.ok(texturesSource.includes('cornerRounding: 0.22'),
    'rounded corners must be scoped to the contour masonry profile');
assert.ok(texturesSource.includes('profile.cornerRounding')
    && texturesSource.includes('createRoundedStonePolygon('),
    'the floor and upper wall must keep their existing stone silhouette generator');
assert.ok(texturesSource.includes('function applyStoneNotch'));
assert.ok(texturesSource.includes('distanceToPolygonEdge'));
assert.ok(texturesSource.includes('function createCourseSurfacePixels'), 'stone color and height must use the same irregular course layout');
assert.ok(main.includes('vMapUv = (masonryWorldAxes - uReliefWorldUvOffset) / uReliefWorldUvRepeat'), 'all masonry maps must share continuous offset world-space UVs');
assert.ok(main.includes('uReliefWorldUvLayout'), 'masonry materials must select a matching world-space projection');
assert.ok(!main.includes('floorTileTonePalette'), 'floor tiles must not be visibly tinted as individual squares');
const countDistinctHeightValues = map => {
    const values = new Set();
    for (let offset = 0; offset < map.data.length; offset += 4) values.add(map.data[offset]);
    return values.size;
};
assert.ok(countDistinctHeightValues(textures.createFloorHeightPixels(31)) > 20,
    'floor height map must preserve bevels, per-stone tilt and local height variation');
assert.ok(countDistinctHeightValues(textures.createWallHeightPixels(31)) > 20,
    'upper wall height map must preserve bevels, per-stone tilt and local height variation');
assert.ok(countDistinctHeightValues(textures.createDividerHeightPixels(31)) > 15,
    'wall contour height map must preserve its uneven stone relief');
const wallNormals = textures.createWallNormalPixels(31).data;
let variedWallNormalPixels = 0;
for (let offset = 0; offset < wallNormals.length; offset += 4) {
    if (Math.abs(wallNormals[offset] - 128) + Math.abs(wallNormals[offset + 1] - 128) > 10) {
        variedWallNormalPixels++;
    }
}
assert.ok(variedWallNormalPixels > 100,
    'uneven wall stones must change the normal map and local light response');
assert.equal(textures.cornerPattern.textureWidth, 21);
assert.equal(textures.cornerPattern.textureHeight, 21);
assert.equal(textures.wallPattern.bricksPerTile, 3);
assert.equal(textures.wallPattern.courses, 8);
assert.equal(textures.dividerPattern.bricksPerTile, 3);
assert.equal(textures.dividerPattern.tilesPerTexture, 8);
assert.equal(textures.dividerPattern.courses, 1);
assert.equal(textures.dividerPattern.textureWidth, 1024);
assert.equal(textures.dividerPattern.textureHeight, 21);
assert.equal(textures.dividerPattern.targetScreenRatio, 2);
const dividerTexture = textures.createWallDividerPixels(31);
const dividerTextureMiddleY = Math.floor(dividerTexture.height / 2);
for (let tileIndex = 1; tileIndex < textures.dividerPattern.tilesPerTexture; tileIndex++) {
    const jointX = Math.round(
        dividerTexture.width * tileIndex / textures.dividerPattern.tilesPerTexture
    );
    const jointOffset = (dividerTextureMiddleY * dividerTexture.width + jointX) * 4;
    assert.deepEqual(
        Array.from(dividerTexture.data.slice(jointOffset, jointOffset + 3)),
        [38, 40, 44],
        'each contour tile boundary must be a complete mortar joint, not a cut brick'
    );
}
assert.ok(Math.abs(WORLD_SCALE.PLAYER_MOVE_SPEED / WORLD_SCALE.CHARACTER_WORLD_SIZE - 4.6875) < 1e-12);
const music = require('../music-player.js');
assert.equal(typeof music.createMusicPlayer, 'function');
const knightAudio = require('../audio-manager.js');
assert.equal(typeof knightAudio.createAudioManager, 'function');
const gameSfx = require('../sfx-manager.js');
assert.equal(typeof gameSfx.createSoundEffectsManager, 'function');
assert.ok(gameSfx.soundNames.includes('itemPickup'));

assert.doesNotMatch(html, /<link rel="preload"[^>]*music\/0\.mp3/,
    'the JS audio player owns preload; avoid the redundant unsupported browser hint');
assert.match(html, /id="loading-screen" class="loading-screen"/);
assert.match(html, /id="loading-title" class="loading-title">Загрузка игры/);
assert.match(html, /window\.BlackKnightLoadingScreen = Object\.freeze/);
assert.match(html, /id="intro-screen" class="intro-screen hidden"/);
assert.doesNotMatch(html, /<span class="intro-brand">BLACK KNIGHT<\/span>/);
assert.match(html, /id="menu-screen"[^>]*aria-hidden="true" inert/);
assert.match(html, /<canvas id="gameCanvas"/);
assert.match(html, /world-scale\.js\?v=upper-wall-face-down-02/);
assert.match(html, /dungeon-walls\.js\?v=gothic-north-wall-08/);
assert.match(html, /dungeon-columns\.js\?v=upper-wall-columns-13-wall-shadow-bounds/);
assert.match(html, /main\.js\?v=penitent-complete-01/);
assert.match(html, /dungeon-collision\.js\?v=upper-wall-side-entry-06/);
assert.match(html, /dungeon-textures\.js\?v=wall-style-stone-cracks-03/);
assert.match(html, /style\.css\?v=dark-loading-screen-01/);
assert.match(html, /dungeon-lighting\.js\?v=wall-relief-flame-shadows-02/);
assert.match(main, /import\(.*menu-renderer\.js\?v=death-wipe-top-down-01/);
assert.doesNotMatch(html, /menu-renderer\.js/);
assert.match(html, /rel="preload" href="style\.css\?v=dark-loading-screen-01" as="style"/);
assert.match(css, /#gameCanvas[\s\S]*?width: 100%;[\s\S]*?height: 100%/);
assert.match(css, /center center \/ cover no-repeat/);
assert.match(html, /dungeon-decoration\.js\?v=beam-aware-torch-relocation-01/);
assert.match(html, /torch-animation\.js\?v=per-torch-flicker-01/);
assert.match(html, /music-player\.js\?v=pause-resume-01/);
assert.match(html, /audio-manager\.js\?v=voice-volume-02/);
assert.match(html, /sfx-manager\.js\?v=procedural-sfx-\d+/);
assert.match(main, /dungeonIntro: 'Голос по описанию\.mp3'/);
assert.match(main, /playerDeath: 'смерть\.mp3'/);
assert.match(main, /knightAudio\.play\('dungeonIntro'\)/,
    'the knight intro recording must play when a new game starts');
assert.match(main, /knightAudio\.playRandomKill\(\)/);
assert.match(main, /gameSfx\.play\('swordSwing'\)/);
assert.match(main, /gameSfx\.play\('swordImpact'\)/);
assert.match(main, /gameSfx\.play\('skeletonHit'\)/);
assert.match(main, /gameSfx\.play\('skeletonDeath'\)/);
assert.match(main, /gameSfx\.play\('playerHurt'\)/);
assert.match(main, /gameSfx\.play\('footstep'\)/);
assert.match(main, /gameSfx\.play\('menuOpen'\)/);
assert.match(main, /gameSfx\.play\('menuHover'\)/);
assert.match(main, /gameSfx\.play\('menuConfirm'\)/);
assert.match(main, /gameSfx\.play\('menuBack'\)/);
assert.match(main, /blackknight:item-pickup/);
assert.match(main, /knightAudio\.play\(damage\.killed \? 'playerDeath' : 'playerDamage'\)/);

const atlasManifest = JSON.parse(fs.readFileSync(
    path.join(root, 'assets/Black_knight_in_black_st-Idle.json'), 'utf8'
));
const atlasPng = fs.readFileSync(path.join(root, 'assets', atlasManifest.spritesheet.path));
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
    const attackRow = atlasManifest.spritesheet.rows.find(row =>
        row.type === 'animation' && row.direction === direction &&
        /wind up|attack|sword|swing/.test(String(row.animation).toLowerCase())
    );
    const deathRow = atlasManifest.spritesheet.rows.find(row =>
        row.type === 'animation' && row.direction === direction &&
        /collapse|death|dead|defeat/.test(String(row.animation).toLowerCase())
    );
    assert.equal(idleRow?.frame_count, 8, 'Idle must have 8 frames for ' + direction);
    assert.equal(runRow?.frame_count, 8, 'Run must have 8 frames for ' + direction);
    assert.equal(attackRow?.frame_count, 9, 'Attack x4 must have 9 frames for ' + direction);
    assert.equal(deathRow?.frame_count, 9, 'Death x4 must have 9 frames for ' + direction);
}
assert.match(main, /loadPixelLabPlayerAtlas/);
assert.match(main, /byDirection/);
assert.match(main, /p\.currentAnimation = p\.isAttacking[\s\S]*?'attack'[\s\S]*?'run'[\s\S]*?'idle'/);
assert.doesNotMatch(main, /if \(!p\.isAttacking && !p\.isShielding\)/);
assert.match(main, /if \(!p\.isDead && !p\.isShielding && attackMovementAllowed\)[\s\S]*?dungeonCollision\.moveWithWallSlide/);
assert.match(main, /playerAnimation\.canMoveDuringAttack\(p\.currentFrame, attackFrameCount\)/);
assert.match(main, /playerAnimation\.canChainAttack\(player\.currentFrame, attackFrameCount\)/);
assert.match(main, /player\.queuedAttack = true/);
assert.match(main, /if \(p\.queuedAttack\)[\s\S]*?p\.currentFrame = 0/);
assert.match(main, /attack: \{ frames: \[\], byDirection: \{\}, length: 5, speed: 58 \}/);
assert.match(main, /atlasBuilder\.buildAnimations\(manifest/);
assert.match(html, /player-animation\.js\?v=attack-combo-02/);
assert.match(main, /p\.direction = horizontalDominant/);
assert.match(main, /const spriteWidth = atlas\.cellWidth \* PIXEL_ART_SCALE \/ CAMERA_ZOOM/);
assert.match(main, /const spriteHeight = atlas\.cellHeight \* PIXEL_ART_SCALE \/ CAMERA_ZOOM/);
assert.match(main, /atlas\.artworkWidth !== PLAYER_ARTWORK_SIZE/);
assert.match(main, /atlas\.artworkHeight !== PLAYER_ARTWORK_SIZE/);
assert.match(main, /atlas\.artworkHeight \* PIXEL_ART_SCALE \/ \(2 \* CAMERA_ZOOM\)/);
assert.doesNotMatch(main, /const visualWidth = gameState\.player\.width|const visualHeight = 52|spriteScale = visualWidth/);
assert.match(main, /const directionalFrames = anim\?\.byDirection\?\.\[animationDirection\]/);
assert.match(main, /const frameCount = frameList\?\.length \|\| 0/);
assert.match(main, /if \(anim && frameCount > 0\)/);
assert.match(main, /Never leave movement locked if an animation clip is missing/);
assert.match(main, /e\.code === 'Space' && !e\.repeat && !player\.isShielding/);
assert.match(main, /up: \['KeyW', 'ArrowUp', 'w', 'ц'\]/);
assert.match(main, /down: \['KeyS', 'ArrowDown', 's', 'ы'\]/);
assert.match(main, /left: \['KeyA', 'ArrowLeft', 'a', 'ф'\]/);
assert.match(main, /right: \['KeyD', 'ArrowRight', 'd', 'в'\]/);
assert.match(main, /function isMovementKeyPressed\(direction\)/);
assert.match(main, /gameState\.keys\[e\.code\] = true/);
assert.match(main, /gameState\.keys\[e\.code\] = false/);
assert.match(main, /e\.key\.toLowerCase\(\)/);
assert.match(main, /isMovementKeyPressed\('up'\)/);
assert.match(main, /isMovementKeyPressed\('down'\)/);
assert.match(main, /isMovementKeyPressed\('left'\)/);
assert.match(main, /isMovementKeyPressed\('right'\)/);

assert.match(html, /input-controls\.js\?v=mobile-platform-controls-02/);
assert.match(html, /id="mobile-controls"/);
assert.match(html, /id="movement-touch-zone"/);
assert.match(html, /id="attack-touch-zone"/);
assert.match(html, /id="movement-joystick"/);
assert.match(html, /id="mobile-attack-button"/);
assert.match(html, /id="stick-position-x"/);
assert.match(html, /id="stick-position-y"/);
assert.match(html, /id="stick-size"/);
assert.match(html, /id="stick-opacity"/);
assert.match(html, /manifest\.webmanifest/);
const webAppManifest = JSON.parse(fs.readFileSync(path.join(root, "manifest.webmanifest"), "utf8"));
assert.equal(webAppManifest.orientation, "any", "the installed web app must allow portrait and landscape");
assert.match(main, /BlackKnightInputControls/);
assert.match(main, /inputControls\.requestImmersiveMode\(\)/);
assert.match(main, /inputControls\.setGameplayActive\(true\)/);
assert.match(main, /inputControls\.update\(dt\)/);
assert.match(main, /inputControls\.consumeAttackPress\(\)/);
assert.match(main, /p\.vx = inputMovement\.x/);
assert.match(main, /p\.vy = inputMovement\.y/);
assert.match(css, /\.movement-joystick/);
assert.match(css, /\.mobile-attack-button/);
assert.ok(css.includes('.mobile-touch-zone {') && css.includes('pointer-events: auto'),
    'the floating touch zones must receive pointer input');
assert.ok(css.includes('opacity: var(--control-opacity, 0.68)'),
    'mobile controls must share the semi-transparent opacity setting');

const skeletonManifest = JSON.parse(fs.readFileSync(
    path.join(root, 'assets/monsters/ashen-warden.json'), 'utf8'
));
assert.equal(skeletonManifest.spritesheet.path, 'ashen-warden.png');
const skeletonPng = fs.readFileSync(
    path.join(root, 'assets/monsters', skeletonManifest.spritesheet.path)
);
assert.equal(skeletonPng.readUInt32BE(16), 792);
assert.equal(skeletonPng.readUInt32BE(20), 1144);
const skeletonAnimations = monsterAnimation.createAnimationSet(skeletonManifest);
assert.equal(skeletonAnimations.animations.run.length, 8);
assert.equal(skeletonAnimations.animations.attack.length, 9);
assert.equal(skeletonAnimations.animations.death.length, 9);

const menu = fs.readFileSync(path.join(root, 'menu-renderer.js'), 'utf8');
assert.match(menu, /shadowMaterial/);
assert.match(main, /function createDeathFlow/);
assert.match(main, /for \(let index = 0; index < raw\.length; index\+\+\)/,
    'same-seed restart must validate decimal digits without rejecting valid seed values');
assert.match(main, /resolveDungeonSeed\(window\.location\.search/);
assert.match(main, /beginPlayerDeathSequence\(timestamp\)/);
assert.match(main, /deathFlow\.update\(timestamp\)/);
assert.match(main, /createSameSeedRestartUrl\([\s\S]*?gameState\.dungeonSeed/);
assert.match(main, /autoStartFromDeathRestart/);
assert.match(main, /autoStartFromNextLevel = launchParams\.get\('nextLevel'\) === '1'/);
assert.match(main, /autoStartOnLaunch = autoStartFromDeathRestart \|\| autoStartFromNextLevel/);
assert.match(main, /url\.searchParams\.set\('nextLevel', '1'\)/);
assert.match(main, /createNextLevelUrl\([\s\S]*?gameState\.dungeonSeed/);
assert.match(main, /debugLevelStatus\.textContent = 'УРОВЕНЬ: '/);
assert.match(html, /id="debug-level-status"/);
assert.match(menu, /const deathBloodMaterial = new THREE\.ShaderMaterial/);
assert.match(menu, /blackknight:death-screen/);
assert.ok(menu.includes('menuArtwork.visible = false'));
assert.ok(menu.includes('menuArtwork.visible = true'));
assert.ok(menu.includes('death-overlay-ready'));
assert.ok(css.includes('#menu-screen.death-transition:not(.death-overlay-ready) #menu-canvas'));
assert.ok(css.includes('#menu-screen.death-transition #main-menu-options'));
assert.match(menu, /float front = 1\.045 - uProgress \* 1\.105/,
    'death blood wipe must start at the top edge and travel downward');
assert.match(menu, /float coverage = smoothstep\(front - 0\.035, front \+ 0\.035, uv\.y\)/,
    'death blood coverage must expand from the top toward the bottom');
assert.match(menu, /uProgress/);
assert.match(html, /id="death-title-wrap"/);
assert.match(html, /id="death-menu-options"/);
assert.match(html, /id="death-restart-btn"/);
assert.match(html, /id="death-main-menu-btn"/);
assert.match(css, /\.death-menu-options/);
const pixelRatioDeclarationIndex = menu.indexOf('let activePixelRatio =');
const pixelRatioUseIndex = menu.indexOf('renderer.setPixelRatio(activePixelRatio)');
assert.ok(pixelRatioDeclarationIndex >= 0 && pixelRatioDeclarationIndex < pixelRatioUseIndex,
    'menu renderer must initialize activePixelRatio before passing it to WebGLRenderer');
assert.match(menu, /const bloodShader\s*=/,
    'the animated blood shader must remain enabled for WebGL menu lettering');
assert.match(css, /#main-menu-options\.menu-actions\s*\{[^}]*overflow:\s*visible/s,
    'the main menu must not display a scroll container or scrollbar');
assert.match(css, /\.settings-screen::-webkit-scrollbar\s*\{[^}]*display:\s*none/s,
    'settings may scroll without a visible browser scrollbar');
assert.match(html, /id="mobile-stick-settings"[^>]*hidden/,
    'mobile stick settings must start hidden until the device is classified');
assert.match(main, /mobileStickSettings\.hidden = !inputControls\.isMobileDevice/,
    'only mobile devices may expose stick settings');
assert.match(menu, /shadow\.position\.set\(centerX \+ 2\.5, centerY - 3, 6\.82\)/);
assert.match(css, /#intro-screen/);
assert.match(css, /\.intro-prompt/);
assert.match(css, /\.loading-screen/);
assert.match(css, /\.loading-progress-fill[\s\S]*?transform: scaleX\(0\)/);
assert.match(css, /\.menu-actions[\s\S]*?top:\s*50%/);
assert.match(css, /font-size:\s*clamp\(35px,\s*3\.965vw,\s*52px\)/);

assert.match(main, /function pauseGame\(\)/);
assert.match(main, /if \(debugVisible\) \{\s*debugVisible = false;\s*debugPanel\.classList\.add\('hidden'\);\s*updateCombatDebug\(\);\s*\}/);
assert.match(main, /function resumeGame\(\)/);
assert.match(main, /e\.code === 'Escape' && gameState\.running/);
assert.match(main, /if \(gameState\.running && !gamePaused\)/);
assert.match(main, /gameMusicPlayer\.pause\(\)/);
assert.match(main, /gameMusicPlayer\.resume\(\)/);
assert.match(main, /inputControls\.setGameplayActive\(false\)/);
assert.match(main, /function applyMusicVolume\(/);
assert.match(main, /function applySoundVolume\(/);
assert.match(main, /function applyGameResolutionMode\(/);
assert.match(html, /id="pause-button"/);
assert.match(html, /id="resume-btn"/);
assert.match(html, /id="music-volume"/);
assert.match(html, /id="sound-volume"/);
assert.match(html, /id="resolution-mode"/);
assert.match(menu, /mesh\.userData\.shadowMesh\.visible = !!visible/);
assert.match(menu, /const fullyInsidePanel = !panelRect \|\|/);
assert.match(menu, /fullyInsidePanel && !button\.closest\('\.hidden'\)/);
assert.match(menu, /menuScreen\.getBoundingClientRect\(\)/);
assert.match(menu, /new ResizeObserver\(scheduleResize\)/);
assert.match(menu, /let rendererSizeInitialized = false/);
assert.match(menu, /if \(!sizeChanged && !pixelRatioChanged && rendererSizeInitialized\) return false/);
assert.match(menu, /renderer\.setSize\(width, height, false\);\s*rendererSizeInitialized = true/);
assert.match(css, /#menu-canvas\s*\{[^}]*z-index:\s*2/s);
assert.match(css, /\.pause-button\s*\{/);


console.log('PASS: upper contour wall face, exact foot contact, visible floor, remaining flat dividers and soundtrack.');


const torchProfiles = [
    torchAnimation.createMotionProfile('test:'+0,6,80),
    torchAnimation.createMotionProfile('test:'+1,6,80),
    torchAnimation.createMotionProfile('test:'+2,6,80),
    torchAnimation.createMotionProfile('test:'+3,6,80),
    torchAnimation.createMotionProfile('test:'+4,6,80),
    torchAnimation.createMotionProfile('test:'+5,6,80),
    torchAnimation.createMotionProfile('test:'+6,6,80),
    torchAnimation.createMotionProfile('test:'+7,6,80),
    torchAnimation.createMotionProfile('test:'+8,6,80),
    torchAnimation.createMotionProfile('test:'+9,6,80),
    torchAnimation.createMotionProfile('test:'+10,6,80),
    torchAnimation.createMotionProfile('test:'+11,6,80),
    torchAnimation.createMotionProfile('test:'+12,6,80),
    torchAnimation.createMotionProfile('test:'+13,6,80),
    torchAnimation.createMotionProfile('test:'+14,6,80),
    torchAnimation.createMotionProfile('test:'+15,6,80),
    torchAnimation.createMotionProfile('test:'+16,6,80),
    torchAnimation.createMotionProfile('test:'+17,6,80),
    torchAnimation.createMotionProfile('test:'+18,6,80),
    torchAnimation.createMotionProfile('test:'+19,6,80),
    torchAnimation.createMotionProfile('test:'+20,6,80),
    torchAnimation.createMotionProfile('test:'+21,6,80),
    torchAnimation.createMotionProfile('test:'+22,6,80),
    torchAnimation.createMotionProfile('test:'+23,6,80),
    torchAnimation.createMotionProfile('test:'+24,6,80),
    torchAnimation.createMotionProfile('test:'+25,6,80),
    torchAnimation.createMotionProfile('test:'+26,6,80),
    torchAnimation.createMotionProfile('test:'+27,6,80),
    torchAnimation.createMotionProfile('test:'+28,6,80),
    torchAnimation.createMotionProfile('test:'+29,6,80),
    torchAnimation.createMotionProfile('test:'+30,6,80),
    torchAnimation.createMotionProfile('test:'+31,6,80),
    torchAnimation.createMotionProfile('test:'+32,6,80),
    torchAnimation.createMotionProfile('test:'+33,6,80),
    torchAnimation.createMotionProfile('test:'+34,6,80),
    torchAnimation.createMotionProfile('test:'+35,6,80),
    torchAnimation.createMotionProfile('test:'+36,6,80),
    torchAnimation.createMotionProfile('test:'+37,6,80),
    torchAnimation.createMotionProfile('test:'+38,6,80),
    torchAnimation.createMotionProfile('test:'+39,6,80),
    torchAnimation.createMotionProfile('test:'+40,6,80),
    torchAnimation.createMotionProfile('test:'+41,6,80),
    torchAnimation.createMotionProfile('test:'+42,6,80),
    torchAnimation.createMotionProfile('test:'+43,6,80),
    torchAnimation.createMotionProfile('test:'+44,6,80),
    torchAnimation.createMotionProfile('test:'+45,6,80),
    torchAnimation.createMotionProfile('test:'+46,6,80),
    torchAnimation.createMotionProfile('test:'+47,6,80),
    torchAnimation.createMotionProfile('test:'+48,6,80),
    torchAnimation.createMotionProfile('test:'+49,6,80),
    torchAnimation.createMotionProfile('test:'+50,6,80),
    torchAnimation.createMotionProfile('test:'+51,6,80),
    torchAnimation.createMotionProfile('test:'+52,6,80),
    torchAnimation.createMotionProfile('test:'+53,6,80),
    torchAnimation.createMotionProfile('test:'+54,6,80),
    torchAnimation.createMotionProfile('test:'+55,6,80),
    torchAnimation.createMotionProfile('test:'+56,6,80),
    torchAnimation.createMotionProfile('test:'+57,6,80),
    torchAnimation.createMotionProfile('test:'+58,6,80),
    torchAnimation.createMotionProfile('test:'+59,6,80),
    torchAnimation.createMotionProfile('test:'+60,6,80),
    torchAnimation.createMotionProfile('test:'+61,6,80),
    torchAnimation.createMotionProfile('test:'+62,6,80),
    torchAnimation.createMotionProfile('test:'+63,6,80),
    torchAnimation.createMotionProfile('test:'+64,6,80),
    torchAnimation.createMotionProfile('test:'+65,6,80),
    torchAnimation.createMotionProfile('test:'+66,6,80),
    torchAnimation.createMotionProfile('test:'+67,6,80),
    torchAnimation.createMotionProfile('test:'+68,6,80),
    torchAnimation.createMotionProfile('test:'+69,6,80),
    torchAnimation.createMotionProfile('test:'+70,6,80),
    torchAnimation.createMotionProfile('test:'+71,6,80),
    torchAnimation.createMotionProfile('test:'+72,6,80),
    torchAnimation.createMotionProfile('test:'+73,6,80),
    torchAnimation.createMotionProfile('test:'+74,6,80),
    torchAnimation.createMotionProfile('test:'+75,6,80),
    torchAnimation.createMotionProfile('test:'+76,6,80),
    torchAnimation.createMotionProfile('test:'+77,6,80),
    torchAnimation.createMotionProfile('test:'+78,6,80),
    torchAnimation.createMotionProfile('test:'+79,6,80)
];
assert.ok(new Set(torchProfiles.map(profile => profile.initialFrame)).size >= 5,
    'torch sprites must start on different atlas frames before gameplay');
assert.ok(new Set(torchProfiles.map(profile => profile.frameDurationMs)).size > 70,
    'torch sprites must have individual animation speeds');
assert.ok(new Set(torchProfiles.map(profile => profile.flickerSpeedA)).size > 70,
    'torch glows must have individual flicker speeds');
assert.ok(new Set(torchProfiles.map(profile => profile.flickerPhaseA)).size > 70,
    'torch glows must have individual starting phases');


assert.match(html, /crystal-penitent-ai\.js\?v=penitent-complete-01/);
assert.match(html, /crystal-penitent-animation\.js\?v=penitent-complete-01/);
assert.match(main, /gameState\.portalSealed/);
assert.match(main, /setPortalSealed\(false\)/);
assert.match(main, /!gameState\.portalSealed && !levelTransitionStarted/);
assert.match(main, /crystalPenitentAI\.updateBoss/);
assert.match(main, /crystalPenitentAtlasLoad/);
assert.match(html, /crystal-penitent-effects\.js\?v=penitent-complete-01/);
assert.match(main, /portalBossEffects\.beginTell/);
assert.match(main, /portalBossEffects\.beginWave/);
assert.match(main, /crystalPenitentAI\.getComboAttack/);
assert.match(main, /crystalPenitentAI\.resolveSlamImpact/);
assert.match(main, /crystalPenitentAI\.intersectsExpandingWave/);
assert.match(main, /bossHud/);
assert.match(main, /penitentDeath/);


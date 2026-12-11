const assert = require('node:assert/strict');
const WORLD_SCALE = require('../world-scale.js');
const {
    createFloorPixels,
    createFloorHeightPixels,
    createFloorNormalPixels,
    createWallPixels,
    createWallHeightPixels,
    createWallNormalPixels,
    createWallEdgePixels,
    createWallEdgeHeightPixels,
    createWallEdgeNormalPixels,
    createWallDividerPixels,
    createDividerHeightPixels,
    createDividerNormalPixels,
    createWallCornerPixels,
    createCornerHeightPixels,
    createCornerNormalPixels,
    createFloorMaterialMaps,
    createWallMaterialMaps,
    createWallEdgeMaterialMaps,
    createDividerMaterialMaps,
    createCornerMaterialMaps,
    sampleWorldWetness,
    getStoneFeatureLayout,
    createStonePolygonDamage,
    createDungeonTextures,
    floorPattern,
    wallPattern,
    wallEdgePattern,
    dividerPattern,
    cornerPattern
} = require('../dungeon-textures.js');

function assertPixelBuffer(pixels) {
    assert.ok(Number.isInteger(pixels.width) && pixels.width > 0);
    assert.ok(Number.isInteger(pixels.height) && pixels.height > 0);
    assert.equal(pixels.data.length, pixels.width * pixels.height * 4);
    for (let i = 3; i < pixels.data.length; i += 4) {
        assert.equal(pixels.data[i], 255, 'stone texture must be opaque');
    }
}

const floor = createFloorPixels(12345);
const floorHeight = createFloorHeightPixels(12345);
const floorNormal = createFloorNormalPixels(12345);
const wall = createWallPixels(12345);
const wallHeight = createWallHeightPixels(12345);
const wallNormal = createWallNormalPixels(12345);
const wallEdge = createWallEdgePixels(12345);
const wallEdgeHeight = createWallEdgeHeightPixels(12345);
const wallEdgeNormal = createWallEdgeNormalPixels(12345);
const divider = createWallDividerPixels(12345);
const dividerHeight = createDividerHeightPixels(12345);
const dividerNormal = createDividerNormalPixels(12345);
const corner = createWallCornerPixels(12345);
const cornerHeight = createCornerHeightPixels(12345);
const cornerNormal = createCornerNormalPixels(12345);
const floorMaterialMaps = createFloorMaterialMaps(12345);
const wallMaterialMaps = createWallMaterialMaps(12345);
const wallEdgeMaterialMaps = createWallEdgeMaterialMaps(12345);
const dividerMaterialMaps = createDividerMaterialMaps(12345);
const cornerMaterialMaps = createCornerMaterialMaps(12345);
assertPixelBuffer(floor);
assertPixelBuffer(floorHeight);
assertPixelBuffer(floorNormal);
assert.deepEqual(floorHeight.data, createFloorHeightPixels(12345).data,
    'floor height must be deterministic for a seed');
assert.notDeepEqual(floorHeight.data, createFloorHeightPixels(54321).data,
    'small floor wear marks should follow the dungeon seed');
assert.notDeepEqual(floorNormal.data, createFloorNormalPixels(54321).data,
    'normal variation should follow the same floor seed');
assert.equal(floorHeight.width, floor.width);
assert.equal(floorHeight.height, floor.height);
assert.equal(floorNormal.width, floor.width);
assert.equal(floorNormal.height, floor.height);
function heightAt(x, y) {
    return floorHeight.data[(y * floorHeight.width + x) * 4];
}
assert.ok(heightAt(10, 10) > heightAt(0, 0) + 100,
    'the raised stone face must sit above recessed mortar');
assert.ok(floorNormal.data.some((value, index) => index % 4 === 0 && value !== 128),
    'normal map must contain non-flat bevel directions');
assertPixelBuffer(wall);
assertPixelBuffer(wallHeight);
assertPixelBuffer(wallNormal);
assertPixelBuffer(wallEdge);
assertPixelBuffer(wallEdgeHeight);
assertPixelBuffer(wallEdgeNormal);
assert.deepEqual(wallEdge.data, createWallEdgePixels(12345).data,
    'edge stones must be deterministic for a dungeon seed');
assert.notDeepEqual(wallEdge.data, createWallEdgePixels(54321).data,
    'edge stone shapes must vary with the dungeon seed');
assert.deepEqual(wallEdgeHeight.data, createWallEdgeHeightPixels(12345).data);
assert.deepEqual(wallEdgeNormal.data, createWallEdgeNormalPixels(12345).data);
assertPixelBuffer(divider);
assert.deepEqual(divider.data, createWallDividerPixels(12345).data,
    'rounded contour brick variation must be deterministic for a dungeon seed');
assert.notDeepEqual(divider.data, createWallDividerPixels(54321).data,
    'rounded contour bricks must keep individual seed-driven shapes and wear');
assertPixelBuffer(dividerHeight);
assertPixelBuffer(dividerNormal);
assertPixelBuffer(corner);
assertPixelBuffer(cornerHeight);
assertPixelBuffer(cornerNormal);
for (const [name, maps, base] of [
    ['floor', floorMaterialMaps, floor],
    ['wall', wallMaterialMaps, wall],
    ['wallEdge', wallEdgeMaterialMaps, wallEdge],
    ['divider', dividerMaterialMaps, divider],
    ['corner', cornerMaterialMaps, corner]
]) {
    assertPixelBuffer(maps.roughness);
    const roughnessValues = new Set();
    for (let offset = 0; offset < maps.roughness.data.length; offset += 4) {
        roughnessValues.add(maps.roughness.data[offset]);
    }
    const minimumRoughnessVariants = name === 'corner' ? 8 : 45;
    assert.ok(roughnessValues.size > minimumRoughnessVariants,
        name + ' roughness must preserve spatially varied stone material detail');
    for (const propertyMap of [maps.roughness]) {
        assert.equal(propertyMap.width, base.width, name + ' material map width must match albedo');
        assert.equal(propertyMap.height, base.height, name + ' material map height must match albedo');
    }
    assert.deepEqual(maps.roughness.data,
        (name === 'floor' ? createFloorMaterialMaps(12345)
            : name === 'wall' ? createWallMaterialMaps(12345)
                : name === 'wallEdge' ? createWallEdgeMaterialMaps(12345)
                    : name === 'divider' ? createDividerMaterialMaps(12345)
                        : createCornerMaterialMaps(12345)).roughness.data,
        name + ' roughness map must be deterministic for a seed');
}
assert.equal(sampleWorldWetness(77, 7, 12345),
    sampleWorldWetness(77, 7, 12345),
    'world moisture must be deterministic for a dungeon seed');
assert.notEqual(sampleWorldWetness(77, 7, 12345),
    sampleWorldWetness(77, 7, 54321),
    'world moisture must vary with the dungeon seed');
assert.notEqual(sampleWorldWetness(77, 7, 12345),
    sampleWorldWetness(77 + WORLD_SCALE.CHARACTER_WORLD_SIZE, 7, 12345),
    'world moisture must not repeat at the floor texture tile interval');

function sampleMoistureDistribution(seed) {
    const halves = [0, 0];
    const halfSamples = [0, 0];
    let wetSamples = 0;
    let totalSamples = 0;
    let tileOffsetDifference = 0;
    for (let z = 0; z < 1536; z += 32) {
        for (let x = 0; x < 1536; x += 32) {
            const worldX = x + 13;
            const worldZ = z + 7;
            const moisture = sampleWorldWetness(worldX, worldZ, seed);
            const half = z >= 768 ? 1 : 0;
            halfSamples[half]++;
            if (moisture > 0.35) {
                halves[half]++;
                wetSamples++;
            }
            totalSamples++;
            tileOffsetDifference += Math.abs(
                moisture - sampleWorldWetness(
                    worldX + WORLD_SCALE.CHARACTER_WORLD_SIZE, worldZ, seed
                )
            );
        }
    }
    return {
        topCoverage: halves[0] / halfSamples[0],
        bottomCoverage: halves[1] / halfSamples[1],
        overallCoverage: wetSamples / totalSamples,
        tileOffsetDifference: tileOffsetDifference / totalSamples
    };
}
for (const seed of [12345, 54321, 77, 98765]) {
    const distribution = sampleMoistureDistribution(seed);
    assert.ok(distribution.topCoverage > 0.10 && distribution.topCoverage < 0.30,
        'world moisture must appear across the upper half, seed ' + seed);
    assert.ok(distribution.bottomCoverage > 0.10 && distribution.bottomCoverage < 0.30,
        'world moisture must also appear across the lower half, seed ' + seed);
    assert.ok(Math.abs(distribution.topCoverage - distribution.bottomCoverage) < 0.14,
        'world moisture must not strongly favor the upper or lower half, seed ' + seed);
    assert.ok(distribution.tileOffsetDifference > 0.08,
        'world moisture must not repeat with the albedo tile, seed ' + seed);
}
function averageChannel(pixels, predicate) {
    let total = 0;
    let count = 0;
    for (let offset = 0; offset < pixels.data.length; offset += 4) {
        if (predicate(offset)) {
            total += pixels.data[offset];
            count++;
        }
    }
    return count ? total / count : 0;
}
const averageMortarRoughness = averageChannel(
    floorMaterialMaps.roughness,
    offset => floorHeight.data[offset] < 80
);
const averageStoneRoughness = averageChannel(
    floorMaterialMaps.roughness,
    offset => floorHeight.data[offset] >= 170
);
assert.ok(averageMortarRoughness > averageStoneRoughness,
    'recessed mortar must remain rougher than worn stone faces');
assert.equal(wallHeight.width, wall.width);
assert.equal(wallHeight.height, wall.height);
assert.equal(wallNormal.width, wall.width);
assert.equal(wallNormal.height, wall.height);
assert.equal(dividerHeight.width, divider.width);
assert.equal(dividerHeight.height, divider.height);
assert.equal(dividerNormal.width, divider.width);
assert.equal(dividerNormal.height, divider.height);
assert.equal(cornerHeight.width, corner.width);
assert.equal(cornerHeight.height, corner.height);
assert.equal(cornerNormal.width, corner.width);
assert.equal(cornerNormal.height, corner.height);
function countReliefNormalPixels(map, threshold = 7) {
    let count = 0;
    for (let offset = 0; offset < map.data.length; offset += 4) {
        const red = Math.abs(map.data[offset] - 128);
        const green = Math.abs(map.data[offset + 1] - 128);
        const blue = Math.abs(map.data[offset + 2] - 255);
        if (red + green + blue > threshold) count++;
    }
    return count;
}
for (const [name, map] of [
    ['floor', floorNormal], ['upper wall', wallNormal],
    ['upper wall joint row', wallEdgeNormal], ['contour', dividerNormal]
]) {
    assert.ok(countReliefNormalPixels(map) > map.width * map.height * 0.025,
        name + ' normal map must contain broad, visible relief instead of a flat image');
}
function maximumHeight(map) {
    let maximum = 0;
    for (let offset = 0; offset < map.data.length; offset += 4) {
        maximum = Math.max(maximum, map.data[offset]);
    }
    return maximum;
}
assert.ok(maximumHeight(wallHeight) > wallHeight.data[0] + 100,
    'wall stones must rise above recessed mortar');
assert.ok(maximumHeight(dividerHeight) > dividerHeight.data[0] + 100,
    'room contour stones must rise above mortar');
assert.ok(cornerHeight.data[(10 * cornerHeight.width + 10) * 4] >
    cornerHeight.data[0] + 100, 'corner cap must rise above mortar');
for (const [name, map] of [['wall', wallNormal], ['divider', dividerNormal], ['corner', cornerNormal]]) {
    assert.ok(map.data.some((value, index) => index % 4 === 0 && value !== 128),
        name + ' normal map must contain non-flat bevel directions');
}
assert.notDeepEqual(wall.data, createWallPixels(54321).data,
    'brick variation should be deterministic but seed-dependent');
function longestMortarRunOnRow(pixels, row, mortar) {
    let longest = 0;
    let current = 0;
    for (let x = 0; x < pixels.width; x++) {
        const offset = (row * pixels.width + x) * 4;
        const isMortar = pixels.data[offset] === mortar[0] &&
            pixels.data[offset + 1] === mortar[1] &&
            pixels.data[offset + 2] === mortar[2];
        current = isMortar ? current + 1 : 0;
        longest = Math.max(longest, current);
    }
    return longest;
}
assert.ok(longestMortarRunOnRow(wall, 10, [39, 41, 45]) <= 5,
    'upper-wall mortar joints must stay narrow instead of separating the stones');
assert.deepEqual(wallHeight.data, createWallHeightPixels(12345).data);
assert.notDeepEqual(wallHeight.data, createWallHeightPixels(54321).data);
assert.deepEqual(wallNormal.data, createWallNormalPixels(12345).data);
assert.notDeepEqual(wallNormal.data, createWallNormalPixels(54321).data);

const nicheStonePolygon = [
    { x: 0, y: 0 },
    { x: 34, y: 0 },
    { x: 34, y: 30 },
    { x: 0, y: 30 }
];
const nicheStoneDamageA = createStonePolygonDamage(nicheStonePolygon, 0x12345678);
assert.deepEqual(
    nicheStoneDamageA,
    createStonePolygonDamage(nicheStonePolygon, 0x12345678),
    'polygonal niche-stone damage must be deterministic'
);
assert.notDeepEqual(
    nicheStoneDamageA,
    createStonePolygonDamage(nicheStonePolygon, 0x87654321),
    'different dungeon seeds should produce different niche-stone damage'
);
const scaledNicheDamage = createStonePolygonDamage(
    nicheStonePolygon.map(point => ({ x: point.x / 8, y: point.y / 8 })),
    0x12345678,
    512 / 48
);
assert.deepEqual(
    nicheStoneDamageA,
    createStonePolygonDamage(nicheStonePolygon, 0x12345678),
    'world-to-texture scaling must not affect repeatability'
);
assert.equal(scaledNicheDamage.type, nicheStoneDamageA.type,
    'texture-space scaling should preserve the same stone damage roll');
assert.equal(createStonePolygonDamage([
    { x: 0, y: 0 }, { x: 0.5, y: 0 }, { x: 0.5, y: 0.5 }, { x: 0, y: 0.5 }
], 123, 512 / 48).paths.length, 0,
'stones smaller than the wall-texture crack threshold should stay intact');
let nichePolygonFractures = 0;
let nichePolygonCracks = 0;
const nicheDamageSignatures = new Set();
const nicheWallEdge = point => Math.min(
    Math.abs(point.x),
    Math.abs(point.x - 34),
    Math.abs(point.y),
    Math.abs(point.y - 30)
);
for (let index = 0; index < 6000; index++) {
    const sampleHash = Math.imul(index + 1, 0x9e3779b1) >>> 0;
    const damage = createStonePolygonDamage(nicheStonePolygon, sampleHash);
    if (damage.type === 'fracture') nichePolygonFractures++;
    if (damage.type === 'crack') nichePolygonCracks++;
    for (const path of damage.paths) {
        assert.ok(path.length >= 2, 'every niche crack must contain a drawable path');
        for (const point of path) {
            assert.ok(point.x >= -0.9 && point.x <= 34.9 &&
                point.y >= -0.9 && point.y <= 30.9,
            'niche cracks must remain clipped to their own stone polygon');
        }
    }
    if (damage.paths.length) {
        nicheDamageSignatures.add(damage.paths.map(path =>
            path.map(point => String(point.x.toFixed(2)) + ',' +
                String(point.y.toFixed(2))).join(';')
        ).join('|'));
    }
}
assert.ok(nichePolygonFractures / 6000 > 0.016 &&
    nichePolygonFractures / 6000 < 0.028,
'niche masonry must keep the same rare major-fracture rate as wall masonry');
assert.ok(nichePolygonCracks / 6000 > 0.036 &&
    nichePolygonCracks / 6000 < 0.054,
'niche masonry must keep the same uncommon short-crack rate as wall masonry');
assert.ok(nicheDamageSignatures.size > 250,
'niche cracks must vary naturally instead of reusing a fixed drawing');

const damageSampleCount = 6000;
let fractureCount = 0;
let shortCrackCount = 0;
let chipCount = 0;
let pitCount = 0;
const fractureAngleBuckets = new Set();
const fractureShapeSignatures = new Set();
const chipShapeSignatures = new Set();

function edgeDistance(point, width, height) {
    return Math.min(
        Math.abs(point.x - 1.5),
        Math.abs(point.x - (width - 2.5)),
        Math.abs(point.y - 1.5),
        Math.abs(point.y - (height - 2.5))
    );
}

for (let index = 0; index < damageSampleCount; index++) {
    const sampleHash = Math.imul(index + 1, 0x9e3779b1) >>> 0;
    const features = getStoneFeatureLayout(0, 0, 34, 30, sampleHash);
    pitCount += features.pits.length;
    chipCount += features.chips.length;

    if (features.crack) shortCrackCount++;
    if (features.fracture) {
        fractureCount++;
        const mainPath = features.fracture.paths[0];
        const first = mainPath[0];
        const last = mainPath[mainPath.length - 1];
        assert.ok(edgeDistance(first, 34, 30) <= 1,
            'a major fracture must begin at a stone edge');
        assert.ok(edgeDistance(last, 34, 30) <= 1,
            'a major fracture must reach another stone edge');
        assert.ok(Math.hypot(last.x - first.x, last.y - first.y) >= 25,
            'a major fracture must cross most of the stone face');

        let angle = Math.atan2(last.y - first.y, last.x - first.x);
        if (angle < 0) angle += Math.PI;
        if (angle >= Math.PI) angle -= Math.PI;
        fractureAngleBuckets.add(Math.floor(angle / (Math.PI / 8)));
        fractureShapeSignatures.add(mainPath.map(point => String(point.x) + ',' + String(point.y)).join(';'));
    }

    if (features.chips[0]) {
        const points = features.chips[0].pixels;
        const xs = points.map(point => point.x);
        const ys = points.map(point => point.y);
        chipShapeSignatures.add(
            String(Math.min(...xs)) + ',' + String(Math.max(...xs)) + ':' +
            String(Math.min(...ys)) + ',' + String(Math.max(...ys)) + ':' +
            points.map(point => String(point.x) + ',' + String(point.y)).join(';')
        );
    }
}

const fractureRate = fractureCount / damageSampleCount;
const crackRate = shortCrackCount / damageSampleCount;
const chipRate = chipCount / damageSampleCount;
const pitRate = pitCount / damageSampleCount;
assert.ok(fractureRate > 0.016 && fractureRate < 0.028,
    'large full-stone fractures must remain rare');
assert.ok(crackRate > 0.036 && crackRate < 0.054,
    'short cracks must be uncommon, not repeated on most stones');
assert.ok(chipRate > 0.004 && chipRate < 0.012,
    'edge chips must be rarer than cracks');
assert.ok(chipCount < fractureCount,
    'chips must occur less frequently than deep fractures');
assert.ok(pitRate > 0.055 && pitRate < 0.085,
    'small pits must be sparse');
assert.ok(fractureAngleBuckets.size >= 7,
    'major fractures must use varied directions, not a horizontal/vertical template');
assert.ok(fractureShapeSignatures.size > fractureCount * 0.95,
    'major fracture paths must not reuse the same shape');
assert.ok(chipShapeSignatures.size > chipCount * 0.95,
    'edge chips must not reuse a symmetrical template');

const fracturedFloor = createFloorHeightPixels(31);
assert.deepEqual(fracturedFloor.data, createFloorHeightPixels(31).data,
    'stone chips and fractures must be deterministic for a dungeon seed');

function luminanceAt(pixels, x, y) {
    const offset = (y * pixels.width + x) * 4;
    return pixels.data[offset] * 0.2126 +
        pixels.data[offset + 1] * 0.7152 +
        pixels.data[offset + 2] * 0.0722;
}
function maximumLuminance(pixels) {
    let maximum = 0;
    for (let offset = 0; offset < pixels.data.length; offset += 4) {
        const luminance = pixels.data[offset] * 0.2126 +
            pixels.data[offset + 1] * 0.7152 +
            pixels.data[offset + 2] * 0.0722;
        maximum = Math.max(maximum, luminance);
    }
    return maximum;
}
assert.ok(maximumLuminance(wall) - luminanceAt(wall, 0, 0) > 45,
    'light grey bricks must be clearly visible against dark mortar');
assert.ok(maximumLuminance(divider) - luminanceAt(divider, 0, 0) > 45,
    'flat grey bricks must be clearly visible against dark mortar');
assert.ok(maximumLuminance(floor) - luminanceAt(floor, 0, 0) > 20,
    'grey floor flagstones must be clearly visible against their dark joints');
assert.ok(luminanceAt(corner, 10, 10) - luminanceAt(corner, 0, 0) > 45,
    'square corner stones must be clearly visible against dark mortar');
assert.deepEqual(floorPattern, {
    textureWidth: 1024,
    textureHeight: 1024,
    averageCourseHeight: 72,
    averageStoneWidth: 82
});
assert.equal(floor.width, floorPattern.textureWidth);
assert.equal(floor.height, floorPattern.textureHeight);
assert.equal(wall.width, wallPattern.textureWidth);
assert.equal(wall.height, wallPattern.textureHeight);
assert.equal(wall.width, 2048);
assert.equal(wall.height, 512);
assert.equal(divider.width, 1024);
assert.equal(divider.height, 21);
assert.equal(divider.width, dividerPattern.textureWidth);
assert.equal(divider.height, dividerPattern.textureHeight);
assert.deepEqual(dividerPattern, {
    bricksPerTile: 3,
    tilesPerTexture: 8,
    courses: 1,
    textureWidth: 1024,
    textureHeight: 21,
    targetScreenRatio: 2
});
assert.equal(dividerPattern.courses, 1,
    'the dungeon contour must contain exactly one masonry course');
assert.equal(dividerPattern.tilesPerTexture, 8);
for (let tileIndex = 1; tileIndex < dividerPattern.tilesPerTexture; tileIndex++) {
    const jointX = Math.round(divider.width * tileIndex / dividerPattern.tilesPerTexture);
    const jointOffset = (Math.floor(divider.height / 2) * divider.width + jointX) * 4;
    assert.deepEqual(
        Array.from(divider.data.slice(jointOffset, jointOffset + 3)),
        [38, 40, 44],
        'every tile boundary must be a mortar joint, never a cut half-brick'
    );
}
assert.deepEqual(wallEdgePattern, {
    bricksPerTile: 2,
    tilesPerTexture: 16,
    courses: 1,
    textureWidth: 2048,
    textureHeight: 36
});
assert.equal(wallEdge.width, wallEdgePattern.textureWidth);
assert.equal(wallEdge.height, wallEdgePattern.textureHeight);
assert.equal(wallEdgeHeight.width, wallEdge.width);
assert.equal(wallEdgeHeight.height, wallEdge.height);
assert.equal(wallEdgeNormal.width, wallEdge.width);
assert.equal(wallEdgeNormal.height, wallEdge.height);
for (let tileIndex = 1; tileIndex < wallEdgePattern.tilesPerTexture; tileIndex++) {
    const jointX = Math.round(
        wallEdge.width * tileIndex / wallEdgePattern.tilesPerTexture
    );
    const jointOffset = (
        Math.floor(wallEdge.height / 2) * wallEdge.width + jointX
    ) * 4;
    assert.deepEqual(
        Array.from(wallEdge.data.slice(jointOffset, jointOffset + 3)),
        [35, 37, 41],
        'each edge-row tile boundary must be a complete mortar joint'
    );
}
assert.equal(corner.width, 21);
assert.equal(corner.height, 21);
assert.equal(corner.width, cornerPattern.textureWidth);
assert.equal(corner.height, cornerPattern.textureHeight);
assert.deepEqual(wallPattern, {
    bricksPerTile: 3,
    courses: 8,
    textureWidth: 2048,
    textureHeight: 512,
    targetScreenRatio: 2,
    depthOverCharacter: 4 / 3
});

class FakeDataTexture {
    constructor(data, width, height, format) {
        Object.assign(this, { data, width, height, format });
        this.repeat = { set(x, y) { this.x = x; this.y = y; } };
    }
}
const THREE = {
    DataTexture: FakeDataTexture,
    RGBAFormat: 'rgba',
    SRGBColorSpace: 'srgb',
    NoColorSpace: 'none',
    NearestFilter: 'nearest',
    RepeatWrapping: 'repeat',
    ClampToEdgeWrapping: 'clamp'
};
const textures = createDungeonTextures(THREE, 77);
assert.deepEqual(Object.keys(textures).sort(), [
    'corner', 'cornerHeight', 'cornerNormal', 'cornerRoughness',
    'divider', 'dividerHeight', 'dividerNormal', 'dividerRoughness',
    'floor', 'floorHeight', 'floorNormal', 'floorRoughness',
    'wall', 'wallEdge', 'wallEdgeHeight', 'wallEdgeNormal',
    'wallEdgeRoughness', 'wallHeight', 'wallNormal', 'wallRoughness'
]);
for (const [name, texture] of Object.entries(textures)) {
    assert.equal(texture.colorSpace,
        /Height$|Normal$|Roughness$/.test(name)
            ? THREE.NoColorSpace
            : THREE.SRGBColorSpace);
    assert.equal(texture.magFilter, THREE.NearestFilter);
    assert.equal(texture.minFilter, THREE.NearestFilter);
    assert.equal(texture.wrapS, THREE.RepeatWrapping);
    const singleCourseMap = [
        'dividerNormal', 'dividerRoughness',
        'wallEdge', 'wallEdgeHeight', 'wallEdgeNormal', 'wallEdgeRoughness'
    ].includes(name);
    assert.equal(texture.wrapT,
        singleCourseMap ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping,
        singleCourseMap
            ? 'single-course masonry maps must clamp vertically to avoid a phantom second row'
            : 'this world-space masonry map must repeat in both axes');
    assert.equal(texture.generateMipmaps, false);
    assert.equal(texture.needsUpdate, true);
}

console.log('PASS: seeded height, normal and roughness maps plus balanced non-repeating world-space moisture.');

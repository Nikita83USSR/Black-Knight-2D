const assert = require('node:assert/strict');
const manifest = require('../assets/Black_knight_in_black_st-Idle.json');
const playerAtlas = require('../player-atlas.js');

const atlas = playerAtlas.buildAnimations(manifest);
assert.deepEqual(atlas.directions, ['south', 'east', 'north', 'west']);
assert.equal(atlas.artworkWidth, 64);
assert.equal(atlas.artworkHeight, 64);
assert.equal(atlas.cellWidth, 92);
assert.equal(atlas.cellHeight, 92);
assert.equal(atlas.sheetWidth, 828);
assert.equal(atlas.sheetHeight, 1748);

for (const direction of atlas.directions) {
    assert.equal(atlas.animations.idle.byDirection[direction].length, 8);
    assert.equal(atlas.animations.run.byDirection[direction].length, 8);
    assert.equal(atlas.animations.attack.byDirection[direction].length, 9);
    assert.equal(atlas.animations.death.byDirection[direction].length, 9);
}

assert.deepEqual(
    Object.keys(atlas.animations.attack.byDirection).sort(),
    ['east', 'north', 'south', 'west'],
    'unfinished diagonal attack rows must not be used as substitutes for the four-direction set'
);
assert.deepEqual(
    Object.keys(atlas.animations.death.byDirection).sort(),
    ['east', 'north', 'south', 'west'],
    'hero death animation must be available in all four gameplay directions'
);
assert.equal(atlas.animations.attack.byDirection.south[0].y, 92);
assert.equal(atlas.animations.attack.byDirection.east[0].y, 276);
assert.equal(atlas.animations.attack.byDirection.north[0].y, 368);
assert.equal(atlas.animations.attack.byDirection.west[0].y, 460);
assert.equal(atlas.animations.death.byDirection.south[0].y, 1012);
assert.equal(atlas.animations.death.byDirection.east[0].y, 1104);
assert.equal(atlas.animations.death.byDirection.north[0].y, 1196);
assert.equal(atlas.animations.death.byDirection.west[0].y, 1288);
assert.equal(atlas.animations.death.speed, 115);
assert.equal(atlas.animations.shield.byDirection, atlas.animations.idle.byDirection);

const southeast = playerAtlas.getAttackPose(1, 1, true, 'west');
assert.deepEqual(southeast, {
    direction: 'south-east',
    frameDirection: 'south',
    rotationZ: -Math.PI / 4,
    diagonal: true
});
const southwest = playerAtlas.getAttackPose(-1, 1, true, 'east');
assert.equal(southwest.direction, 'south-west');
assert.equal(southwest.frameDirection, 'south');
assert.equal(southwest.rotationZ, Math.PI / 4);
const northeast = playerAtlas.getAttackPose(1, -1, true, 'south');
assert.equal(northeast.direction, 'north-east');
assert.equal(northeast.frameDirection, 'north');
assert.equal(northeast.rotationZ, -Math.PI / 4);
const northwest = playerAtlas.getAttackPose(-1, -1, true, 'south');
assert.equal(northwest.direction, 'north-west');
assert.equal(northwest.frameDirection, 'north');
assert.equal(northwest.rotationZ, Math.PI / 4);

assert.equal(playerAtlas.getAttackPose(1, 0, true, 'south').direction, 'east');
assert.equal(playerAtlas.getAttackPose(-1, 0, true, 'south').direction, 'west');
assert.equal(playerAtlas.getAttackPose(0, 1, true, 'north').direction, 'south');
assert.equal(playerAtlas.getAttackPose(0, -1, true, 'south').direction, 'north');
assert.deepEqual(
    playerAtlas.getAttackPose(1, 1, false, 'west'),
    { direction: 'west', frameDirection: 'west', rotationZ: 0, diagonal: false },
    'the experimental pose must remain disabled unless the F3 flag is enabled'
);
assert.equal(playerAtlas.getAttackPose(1, 0.2, true, 'south').direction, 'east',
    'shallow angles must resolve to the nearest cardinal direction');

assert.throws(() => playerAtlas.buildAnimations({
    ...manifest,
    spritesheet: { ...manifest.spritesheet, sheet_size: { width: 1, height: 1 } }
}), /invalid sheet or cell dimensions/);

console.log('PASS: Black Knight player atlas loads four-direction idle/run/attack/death clips from JSON metadata.');

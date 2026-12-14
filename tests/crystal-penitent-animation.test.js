const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const animation = require('../crystal-penitent-animation.js');

const manifest = JSON.parse(fs.readFileSync(
    path.join(__dirname, '../assets/gaunt_dark_fantasy_penit-Idle.json'),
    'utf8'
));
const atlas = animation.createAnimationSet(manifest);
assert.equal(atlas.cellWidth, 84);
assert.equal(atlas.cellHeight, 84);
assert.equal(atlas.artworkWidth, 64);
assert.equal(atlas.artworkHeight, 64);
assert.equal(Object.keys(atlas.animations.idle.byDirection).length, 8);
assert.equal(atlas.animations.walk.length, 8);
assert.equal(atlas.animations.combo.length, 16);
assert.equal(atlas.animations.slam.length, 9);
assert.equal(atlas.animations.death.length, 9);
assert.equal(atlas.animations.combo.speed, 82);
assert.equal(atlas.animations.slam.speed, 200);

const entity = {
    currentAnimation: 'combo',
    direction: 'south',
    visualAnimationKey: '',
    currentFrame: 0,
    animTime: 0
};
assert.deepEqual(animation.advance(entity, atlas, 0),
    { x: 0, y: 13 * 84, w: 84, h: 84 });
assert.deepEqual(animation.advance(entity, atlas, 82),
    { x: 84, y: 13 * 84, w: 84, h: 84 });
entity.currentAnimation = 'slam';
assert.deepEqual(animation.advance(entity, atlas, 0),
    { x: 0, y: 9 * 84, w: 84, h: 84 });
entity.currentAnimation = 'death';
assert.deepEqual(animation.advance(entity, atlas, 0),
    { x: 0, y: 1 * 84, w: 84, h: 84 });

console.log('PASS: Crystal Penitent atlas maps idle, walk, combo, slam and death explicitly.');
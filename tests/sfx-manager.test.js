const assert = require('node:assert/strict');
const { createSoundEffectsManager, soundNames } = require('../sfx-manager.js');

class FakeAudioContext {
    constructor() {
        this.sampleRate = 22050;
        this.currentTime = 1;
        this.state = 'suspended';
        this.destination = {};
        this.buffers = [];
        this.sources = [];
        this.resumeCalls = 0;
    }
    createBuffer(channels, length, sampleRate) {
        const data = new Float32Array(length);
        const buffer = {
            numberOfChannels: channels,
            length,
            sampleRate,
            duration: length / sampleRate,
            getChannelData: () => data
        };
        this.buffers.push({ buffer, data });
        return buffer;
    }
    createGain() {
        return { gain: { value: 1 }, connect() {}, disconnect() {} };
    }
    createBufferSource() {
        const source = {
            buffer: null, onended: null, started: false, stopped: false,
            connect() {}, disconnect() {}, start() { this.started = true; },
            stop() { this.stopped = true; if (this.onended) this.onended(); }
        };
        this.sources.push(source);
        return source;
    }
    resume() {
        this.resumeCalls++;
        this.state = 'running';
        return Promise.resolve();
    }
}

const context = new FakeAudioContext();
const manager = createSoundEffectsManager({
    audioContextFactory: () => context,
    random: () => 0,
    volume: 0.6
});

assert.equal(manager.preload(), 13, 'all sound variants are synthesized and cached');
assert.deepEqual(soundNames, [
    'swordSwing', 'swordImpact', 'skeletonHit', 'skeletonDeath', 'playerHurt',
    'footstep', 'itemPickup', 'menuOpen', 'menuHover', 'menuConfirm', 'menuBack'
]);
assert.equal(context.buffers.length, 13);
assert.ok(context.buffers.every(entry => entry.data.every(Number.isFinite)), 'samples must be finite');
assert.ok(context.buffers.every(entry => entry.data.some(sample => Math.abs(sample) > 0.001)),
    'every sound must contain an audible signal');
assert.ok(context.buffers.every(entry => entry.buffer.duration > 0.08 && entry.buffer.duration < 1.1));

assert.equal(manager.play('swordSwing'), true);
assert.equal(context.sources[0].started, true);
assert.equal(context.resumeCalls, 1, 'first user-triggered sound resumes the suspended context');
assert.equal(manager.play('footstep'), true);
assert.equal(manager.play('footstep'), false, 'footsteps are protected against same-frame spam');
context.currentTime += 0.1;
assert.equal(manager.play('footstep'), true);
assert.notEqual(context.sources[1].buffer, context.sources[2].buffer,
    'footsteps alternate between two boot sounds');

context.currentTime += 0.1;
assert.equal(manager.play('swordImpact'), true);
assert.equal(manager.play('skeletonHit'), true);
assert.equal(manager.play('skeletonDeath'), true);
assert.equal(manager.play('playerHurt'), true);
assert.equal(manager.play('itemPickup'), true);
assert.equal(manager.play('menuOpen'), true);
assert.equal(manager.play('menuHover'), true);
assert.equal(manager.play('menuConfirm'), true);
assert.equal(manager.play('menuBack'), true);

assert.equal(manager.setVolume(0.4), 0.4);
assert.equal(manager.getState().loadedSounds, 13);
assert.equal(manager.getState().activeVoices, context.sources.length);
manager.stopAll();
assert.equal(manager.getState().activeVoices, 0);
console.log('PASS: synthesized game/menu SFX, sample integrity, polyphony and playback gating.');

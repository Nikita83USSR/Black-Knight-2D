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
    maxVoices: 40,
    volume: 0.6
});

assert.equal(manager.preload(), 36, 'all sound variants are synthesized and cached');
assert.deepEqual(soundNames, [
    'swordSwing', 'swordImpact', 'skeletonHit', 'skeletonDeath', 'playerHurt',
    'trapWarning', 'dartLaunch', 'pitCollapse', 'pitWarning', 'pitFall',
    'ghostCrossbow', 'ghostHit', 'ghostDissolve',
    'penitentPresence', 'penitentWake', 'penitentStep', 'penitentPunchWhoosh', 'penitentPunchImpact',
    'penitentSlamCharge', 'penitentSlamImpact', 'penitentWave', 'penitentShards', 'penitentHit', 'penitentEnrage', 'penitentDeath',
    'footstep', 'itemPickup', 'menuOpen', 'menuHover', 'menuConfirm', 'menuBack'
]);
assert.equal(context.buffers.length, 36);
assert.ok(context.buffers.every(entry => entry.data.every(Number.isFinite)), 'samples must be finite');
assert.ok(context.buffers.every(entry => entry.data.some(sample => Math.abs(sample) > 0.001)),
    'every sound must contain an audible signal');
assert.ok(context.buffers.every(entry => entry.buffer.duration > 0.08 && entry.buffer.duration < 1.3));
const pitWarningBuffer = context.buffers[soundNames.indexOf('pitWarning')];
assert.ok(pitWarningBuffer.buffer.duration >= 0.7,
    'the warning sound must last long enough to read as a stone groan');
assert.ok(pitWarningBuffer.data.some(sample => Math.abs(sample) > 0.04),
    'the stone rocking warning must contain an audible signal');

// The skeleton hit must carry clear upper-mid/high-frequency resonance, not only a dull low thud.
const skeletonHitBuffer = context.buffers[3];
const samples = skeletonHitBuffer.data;
function frequencyAmplitude(frequency, fromSeconds, toSeconds) {
    const start = Math.floor(fromSeconds * context.sampleRate);
    const end = Math.min(samples.length, Math.floor(toSeconds * context.sampleRate));
    let real = 0;
    let imaginary = 0;
    for (let index = start; index < end; index++) {
        const phase = 2 * Math.PI * frequency * index / context.sampleRate;
        real += samples[index] * Math.cos(phase);
        imaginary += samples[index] * Math.sin(phase);
    }
    return 2 * Math.hypot(real, imaginary) / Math.max(1, end - start);
}
const brightResonance = [910, 1480, 2310, 3180]
    .reduce((sum, frequency) => sum + frequencyAmplitude(frequency, 0.025, 0.22), 0);
const lowThud = frequencyAmplitude(118, 0.025, 0.22);
assert.ok(brightResonance > lowThud * 2,
    'skeleton hit must have a clear bright ringing edge stronger than its low thud');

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
assert.equal(manager.play('trapWarning'), true);
assert.equal(manager.play('dartLaunch'), true);
assert.equal(manager.play('pitCollapse'), true);
assert.equal(manager.play('pitWarning'), true);
assert.equal(manager.play('pitFall'), true);
assert.equal(manager.play('ghostCrossbow'), true);
assert.equal(manager.play('ghostHit'), true);
assert.equal(manager.play('ghostDissolve'), true);
for (const name of [
    'penitentPresence', 'penitentWake', 'penitentStep', 'penitentPunchWhoosh',
    'penitentPunchImpact', 'penitentSlamCharge', 'penitentSlamImpact', 'penitentWave',
    'penitentShards', 'penitentHit', 'penitentEnrage', 'penitentDeath'
]) assert.equal(manager.play(name), true, name + ' must be synthesized and playable');
assert.equal(manager.play('itemPickup'), true);
assert.equal(manager.play('menuOpen'), true);
assert.equal(manager.play('menuHover'), true);
assert.equal(manager.play('menuConfirm'), true);
assert.equal(manager.play('menuBack'), true);

assert.equal(manager.setVolume(0.4), 0.4);
assert.equal(manager.getState().loadedSounds, 36);
assert.equal(manager.getState().activeVoices, context.sources.length);
manager.stopAll();
assert.equal(manager.getState().activeVoices, 0);
console.log('PASS: synthesized game/menu SFX, sample integrity, polyphony and playback gating.');

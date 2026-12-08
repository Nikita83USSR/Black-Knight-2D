const assert = require('node:assert/strict');
const { createMusicPlayer } = require('../music-player.js');

class FakeAudio {
    constructor(failingTracks = []) {
        this.failingTracks = new Set(failingTracks);
        this.listeners = new Map();
        this.attempts = [];
        this.loadCalls = 0;
        this.src = '';
        this.preload = '';
        this.volume = 1;
        this.loop = false;
        this.paused = false;
    }
    addEventListener(type, listener) {
        const listeners = this.listeners.get(type) || [];
        listeners.push(listener);
        this.listeners.set(type, listeners);
    }
    removeEventListener(type, listener) {
        this.listeners.set(type, (this.listeners.get(type) || []).filter(item => item !== listener));
    }
    dispatch(type) {
        for (const listener of [...(this.listeners.get(type) || [])]) listener();
    }
    load() {
        this.loadCalls++;
    }
    pause() {
        this.paused = true;
    }
    removeAttribute(name) {
        if (name === 'src') this.src = '';
    }
    play() {
        this.paused = false;
        this.attempts.push(this.src);
        const match = this.src.match(/\/(\d+)\.mp3$/);
        const track = match ? Number(match[1]) : -1;
        if (this.failingTracks.has(track)) {
            const error = new Error('Missing or unsupported track');
            error.name = 'NotSupportedError';
            return Promise.reject(error);
        }
        return Promise.resolve();
    }
}

async function flushPromises() {
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
    await Promise.resolve();
}

(async () => {
    // Legacy numbered playlist continues to scan and skip missing files.
    let audio = null;
    const sequentialPlayer = createMusicPlayer({
        basePath: 'music/',
        trackCount: 20,
        volume: 0.5,
        audioFactory: () => {
            audio = new FakeAudio([1, 3]);
            return audio;
        }
    });

    assert.equal(audio, null, 'audio must remain lazy until Start');
    assert.equal(sequentialPlayer.getState().status, 'idle');
    assert.equal(sequentialPlayer.start(), true);
    await flushPromises();
    assert.deepEqual(audio.attempts, ['music/1.mp3', 'music/2.mp3']);
    assert.equal(sequentialPlayer.getState().status, 'playing');
    assert.equal(audio.preload, 'none');
    assert.equal(audio.volume, 0.5);

    audio.dispatch('ended');
    await flushPromises();
    assert.deepEqual(audio.attempts, [
        'music/1.mp3', 'music/2.mp3', 'music/3.mp3', 'music/4.mp3'
    ]);
    assert.equal(sequentialPlayer.getState().track, 4);
    assert.equal(sequentialPlayer.getState().status, 'playing');

    audio.dispatch('ended');
    await flushPromises();
    assert.equal(audio.attempts[4], 'music/5.mp3');

    sequentialPlayer.setVolume(2);
    assert.equal(audio.volume, 1);
    sequentialPlayer.stop();
    assert.equal(sequentialPlayer.getState().status, 'idle');
    assert.equal(sequentialPlayer.getState().started, false);
    assert.equal(audio.paused, true);

    // The title screen has its own looping track numbered zero.
    let menuAudio = null;
    const menuPlayer = createMusicPlayer({
        basePath: 'music/',
        tracks: [0],
        loopSingle: true,
        audioFactory: () => {
            menuAudio = new FakeAudio();
            return menuAudio;
        }
    });
    assert.equal(menuAudio, null, 'menu audio is not constructed until preload is requested');
    assert.equal(menuPlayer.preload(), true);
    assert.ok(menuAudio, 'menu audio should be created immediately for buffering');
    assert.equal(menuAudio.src, 'music/0.mp3');
    assert.equal(menuAudio.preload, 'auto');
    assert.equal(menuAudio.loadCalls, 1);
    assert.deepEqual(menuAudio.attempts, [],
        'preloading must never attempt playback or simulate a user gesture');

    assert.equal(menuPlayer.start(), true);
    await flushPromises();
    assert.deepEqual(menuAudio.attempts, ['music/0.mp3']);
    assert.equal(menuAudio.loadCalls, 1,
        'starting the preloaded track must reuse its existing media buffer');
    assert.equal(menuAudio.loop, true);
    assert.equal(menuPlayer.getState().track, 0);
    menuAudio.dispatch('ended');
    await flushPromises();
    assert.equal(menuAudio.attempts.length, 1, 'track zero loops in-place');
    assert.equal(menuPlayer.preload(), false, 'an already running player cannot restart preloading');

    // Game playlist is shuffled, plays each available item once per round,
    // and avoids repeating the previous round's final track at the boundary.
    let gameAudio = null;
    const gamePlayer = createMusicPlayer({
        basePath: 'music/',
        tracks: [1, 2, 3, 4],
        shuffle: true,
        random: () => 0,
        audioFactory: () => {
            gameAudio = new FakeAudio();
            return gameAudio;
        }
    });
    assert.equal(gamePlayer.prepare(), true,
        'preparing the gameplay playlist should start buffering its first shuffled track');
    assert.ok(gameAudio, 'preparing the playlist should construct its audio element');
    assert.equal(gameAudio.src, 'music/2.mp3',
        'the first shuffled item should be selected before preloading');
    assert.equal(gameAudio.preload, 'auto');
    assert.equal(gameAudio.loadCalls, 1);
    assert.deepEqual(gameAudio.attempts, [],
        'preparing gameplay music must not start playback');
    assert.equal(gamePlayer.getState().queue[0], 2);
    assert.equal(gamePlayer.prepare(), true, 'repeated preparation should be harmless');
    assert.equal(gameAudio.loadCalls, 1, 'repeated preparation must reuse the existing buffer');

    assert.equal(gamePlayer.start(), true);
    await flushPromises();
    assert.equal(gameAudio.attempts[0], 'music/2.mp3',
        'Start should immediately play the already-preloaded shuffled track');
    assert.equal(gameAudio.loadCalls, 1,
        'starting the preloaded track must not reload it');

    for (let index = 0; index < 3; index++) {
        gameAudio.dispatch('ended');
        await flushPromises();
    }
    const firstRound = gameAudio.attempts.slice(0, 4);
    assert.deepEqual(firstRound, [
        'music/2.mp3', 'music/3.mp3', 'music/4.mp3', 'music/1.mp3'
    ]);
    assert.equal(new Set(firstRound).size, 4, 'every track should appear once per shuffle round');

    gameAudio.dispatch('ended');
    await flushPromises();
    assert.notEqual(gameAudio.attempts[4], firstRound[3],
        'new round must not start with the previous final track');
    assert.equal(gamePlayer.getState().status, 'playing');
    assert.equal(gamePlayer.prepare(), false, 'a running player cannot be prepared again');

    menuPlayer.stop();
    gamePlayer.stop();

    // Pausing preserves the active track and resume continues the same source.
    let pauseAudio = null;
    const pausablePlayer = createMusicPlayer({
        basePath: 'music/',
        tracks: [7, 8],
        audioFactory: () => {
            pauseAudio = new FakeAudio();
            return pauseAudio;
        }
    });
    assert.equal(pausablePlayer.start(), true);
    await flushPromises();
    assert.equal(pauseAudio.src, 'music/7.mp3');
    assert.equal(pausablePlayer.pause(), true);
    assert.equal(pauseAudio.paused, true);
    assert.equal(pausablePlayer.getState().started, true,
        'pause must keep the playlist session alive');
    assert.equal(pausablePlayer.getState().status, 'paused');
    assert.equal(pausablePlayer.resume(), true);
    await flushPromises();
    assert.equal(pauseAudio.paused, false);
    assert.equal(pausablePlayer.getState().track, 7,
        'resume must continue the same track instead of selecting the next one');
    assert.equal(pausablePlayer.getState().status, 'playing');
    assert.deepEqual(pauseAudio.attempts, ['music/7.mp3', 'music/7.mp3']);
    pausablePlayer.stop();

    console.log('PASS: lazy audio, pause/resume without track loss, looping menu track 0 and shuffled game playlist.');
})().catch(error => {
    console.error(error);
    process.exitCode = 1;
});

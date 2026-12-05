(function attachBlackKnightMusic(root) {
    function createMusicPlayer(options = {}) {
        const basePath = String(options.basePath || 'music/').replace(/\/?$/, '/');
        const trackCount = Math.max(0, Math.floor(options.trackCount ?? 20));
        const audioFactory = options.audioFactory ||
            (() => typeof root.Audio === 'function' ? new root.Audio() : null);
        const onStateChange = typeof options.onStateChange === 'function'
            ? options.onStateChange
            : () => {};

        let audio = null;
        let started = false;
        let status = 'idle';
        let currentTrack = null;
        let nextCandidate = 1;
        let repeatIndex = 0;
        let attemptId = 0;
        let volume = clampVolume(options.volume ?? 0.42);
        const failed = new Set();
        const playable = [];

        function clampVolume(value) {
            const number = Number(value);
            return Number.isFinite(number) ? Math.max(0, Math.min(1, number)) : 0.42;
        }

        function emit(nextStatus, details = {}) {
            status = nextStatus;
            onStateChange({
                status,
                track: currentTrack,
                playable: playable.slice(),
                failed: Array.from(failed),
                ...details
            });
        }

        function ensureAudio() {
            if (audio) return audio;
            try {
                audio = audioFactory();
                if (!audio) return null;
                audio.preload = 'none';
                audio.loop = false;
                audio.volume = volume;
                return audio;
            } catch (error) {
                emit('unavailable', { error });
                return null;
            }
        }

        function rememberPlayable(track) {
            if (!playable.includes(track)) playable.push(track);
        }

        function startTrack(track) {
            const player = ensureAudio();
            if (!player || !started) {
                if (!player) {
                    started = false;
                    emit('unavailable');
                }
                return;
            }

            currentTrack = track;
            const thisAttempt = ++attemptId;
            let failedThisAttempt = false;
            let reportedPlaying = false;
            let onError;
            let onEnded;
            let onPlaying;

            const cleanup = () => {
                if (onError) player.removeEventListener('error', onError);
                if (onEnded) player.removeEventListener('ended', onEnded);
                if (onPlaying) player.removeEventListener('playing', onPlaying);
            };

            const markPlaying = () => {
                if (!started || thisAttempt !== attemptId || failedThisAttempt || reportedPlaying) return;
                reportedPlaying = true;
                rememberPlayable(track);
                if (onPlaying) player.removeEventListener('playing', onPlaying);
                emit('playing');
            };

            const fail = (error) => {
                if (!started || thisAttempt !== attemptId || failedThisAttempt) return;
                failedThisAttempt = true;
                cleanup();

                if (error && error.name === 'NotAllowedError') {
                    started = false;
                    emit('blocked', { error });
                    return;
                }

                failed.add(track);
                const playableIndex = playable.indexOf(track);
                if (playableIndex >= 0) playable.splice(playableIndex, 1);
                emit('skipped', { error });
                playNext();
            };

            onError = () => fail(new Error('Audio file could not be loaded.'));
            onEnded = () => {
                if (!started || thisAttempt !== attemptId || failedThisAttempt) return;
                cleanup();
                playNext();
            };
            onPlaying = markPlaying;

            player.addEventListener('error', onError, { once: true });
            player.addEventListener('ended', onEnded, { once: true });
            player.addEventListener('playing', onPlaying, { once: true });

            emit('loading');
            try {
                player.src = basePath + track + '.mp3';
                if (typeof player.load === 'function') player.load();
                const result = player.play();
                if (result && typeof result.then === 'function') {
                    result.then(markPlaying).catch(fail);
                }
            } catch (error) {
                fail(error);
            }
        }

        function playNext() {
            if (!started) return;

            while (nextCandidate <= trackCount && failed.has(nextCandidate)) {
                nextCandidate++;
            }

            if (nextCandidate <= trackCount) {
                const track = nextCandidate++;
                startTrack(track);
                return;
            }

            const available = playable.filter(track => !failed.has(track));
            if (available.length) {
                const track = available[repeatIndex % available.length];
                repeatIndex++;
                startTrack(track);
                return;
            }

            started = false;
            currentTrack = null;
            emit('unavailable', { message: 'No playable MP3 files found in music/1.mp3–20.mp3.' });
        }

        return {
            start() {
                if (started) return false;
                if (nextCandidate > trackCount && playable.length === 0) {
                    emit('unavailable', { message: 'No playable MP3 files found.' });
                    return false;
                }
                started = true;
                playNext();
                return true;
            },

            stop() {
                started = false;
                attemptId++;
                if (audio) {
                    audio.pause();
                    audio.removeAttribute('src');
                    if (typeof audio.load === 'function') audio.load();
                }
                currentTrack = null;
                emit('idle');
            },

            setVolume(value) {
                volume = clampVolume(value);
                if (audio) audio.volume = volume;
                return volume;
            },

            getState() {
                return {
                    status,
                    started,
                    track: currentTrack,
                    nextCandidate,
                    playable: playable.slice(),
                    failed: Array.from(failed)
                };
            }
        };
    }

    const api = { createMusicPlayer };
    root.BlackKnightMusic = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

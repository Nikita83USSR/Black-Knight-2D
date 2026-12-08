(function attachBlackKnightMusic(root) {
    function createMusicPlayer(options = {}) {
        const basePath = String(options.basePath || 'music/').replace(/\/?$/, '/');
        const defaultTrackCount = Math.max(0, Math.floor(options.trackCount ?? 20));
        const tracks = Array.isArray(options.tracks)
            ? [...new Set(options.tracks.map(Number).filter(track =>
                Number.isInteger(track) && track >= 0
            ))]
            : Array.from({ length: defaultTrackCount }, (_, index) => index + 1);
        const shuffle = options.shuffle === true;
        const loopSingle = options.loopSingle === true && tracks.length === 1;
        const random = typeof options.random === 'function' ? options.random : Math.random;
        const audioFactory = options.audioFactory ||
            (() => typeof root.Audio === 'function' ? new root.Audio() : null);
        const onStateChange = typeof options.onStateChange === 'function'
            ? options.onStateChange
            : () => {};

        let audio = null;
        let started = false;
        let status = 'idle';
        let currentTrack = null;
        let attemptId = 0;
        let volume = clampVolume(options.volume ?? 0.42);
        let queue = [];
        let queueIndex = 0;
        let lastTrack = null;
        let activeCleanup = null;
        let preloadedTrack = null;
        let audioSource = '';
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

        function buildQueue(source) {
            queue = source.filter(track => !failed.has(track)).slice();
            if (shuffle) {
                for (let index = queue.length - 1; index > 0; index--) {
                    const value = Number(random());
                    const safeValue = Number.isFinite(value) ? Math.max(0, Math.min(0.999999, value)) : 0;
                    const swapIndex = Math.floor(safeValue * (index + 1));
                    [queue[index], queue[swapIndex]] = [queue[swapIndex], queue[index]];
                }
                // Do not replay the final track of the previous round first.
                if (queue.length > 1 && queue[0] === lastTrack) {
                    const differentIndex = queue.findIndex((track, index) => index > 0 && track !== lastTrack);
                    if (differentIndex > 0) {
                        [queue[0], queue[differentIndex]] = [queue[differentIndex], queue[0]];
                    }
                }
            }
            queueIndex = 0;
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

            if (activeCleanup) activeCleanup();
            currentTrack = track;
            lastTrack = track;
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
                if (activeCleanup === cleanup) activeCleanup = null;
            };
            activeCleanup = cleanup;

            const markPlaying = () => {
                if (!started || thisAttempt !== attemptId || failedThisAttempt || reportedPlaying) return;
                reportedPlaying = true;
                rememberPlayable(track);
                if (onPlaying) {
                    player.removeEventListener('playing', onPlaying);
                    onPlaying = null;
                }
                emit('playing');
            };

            const fail = (error) => {
                if (!started || thisAttempt !== attemptId || failedThisAttempt) return;
                failedThisAttempt = true;
                cleanup();

                if (error && error.name === 'NotAllowedError') {
                    started = false;
                    queueIndex = Math.max(0, queueIndex - 1);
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
                if (!started || thisAttempt !== attemptId || failedThisAttempt || loopSingle) return;
                cleanup();
                playNext();
            };
            onPlaying = markPlaying;

            player.addEventListener('error', onError, { once: true });
            player.addEventListener('ended', onEnded, { once: true });
            player.addEventListener('playing', onPlaying, { once: true });

            emit('loading');
            try {
                player.loop = loopSingle;
                const source = basePath + track + '.mp3';
                const reusesPreload = preloadedTrack === track && audioSource === source;
                if (!reusesPreload) {
                    // Keep ordinary playlist tracks lazy. Only an explicitly
                    // preloaded track keeps its existing buffered media source.
                    player.preload = 'none';
                    player.src = source;
                    audioSource = source;
                    if (typeof player.load === 'function') player.load();
                }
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

            while (queueIndex < queue.length && failed.has(queue[queueIndex])) {
                queueIndex++;
            }

            if (queueIndex < queue.length) {
                startTrack(queue[queueIndex++]);
                return;
            }

            const available = playable.filter(track => !failed.has(track));
            if (available.length) {
                buildQueue(available);
                if (queue.length) {
                    playNext();
                    return;
                }
            }

            started = false;
            currentTrack = null;
            let range = 'no configured tracks';
            if (tracks.length) {
                range = 'music/' + Math.min(...tracks) + '.mp3–' + Math.max(...tracks) + '.mp3';
            }
            emit('unavailable', { message: 'No playable MP3 files found (' + range + ').' });
        }

        function preloadTrack(track) {
            const selectedTrack = Number(track);
            if (started || !tracks.includes(selectedTrack)) return false;
            const player = ensureAudio();
            if (!player) return false;

            const source = basePath + selectedTrack + '.mp3';
            player.preload = 'auto';
            if (preloadedTrack === selectedTrack && audioSource === source) return true;

            try {
                player.src = source;
                audioSource = source;
                preloadedTrack = selectedTrack;
                if (typeof player.load === 'function') player.load();
                return true;
            } catch (error) {
                preloadedTrack = null;
                emit('unavailable', { error });
                return false;
            }
        }

        function prepare() {
            if (started || !tracks.length) return false;

            // Lock in the shuffled order before loading so Start plays the
            // exact track that has already entered the browser's media buffer.
            if (!queue.length || queueIndex >= queue.length) {
                const available = playable.filter(track => !failed.has(track));
                buildQueue(available.length ? available : tracks);
            }
            while (queueIndex < queue.length && failed.has(queue[queueIndex])) {
                queueIndex++;
            }
            return queueIndex < queue.length ? preloadTrack(queue[queueIndex]) : false;
        }

        return {
            // Begin fetching the first configured track before user interaction.
            // This never calls play(), so browser autoplay policies remain intact.
            preload(track = tracks[0]) {
                return preloadTrack(track);
            },

            // Shuffle and buffer the first playlist item without playing it.
            prepare() {
                return prepare();
            },

            start() {
                if (started) return false;
                if (!tracks.length) {
                    emit('unavailable', { message: 'No MP3 tracks configured.' });
                    return false;
                }
                if (queueIndex >= queue.length) {
                    const available = playable.filter(track => !failed.has(track));
                    buildQueue(available.length ? available : tracks);
                }
                if (!queue.length) {
                    emit('unavailable', { message: 'No playable MP3 files found.' });
                    return false;
                }
                started = true;
                playNext();
                return true;
            },

            pause() {
                if (!started || !audio) return false;
                try {
                    audio.pause();
                    emit('paused');
                    return true;
                } catch (error) {
                    emit('unavailable', { error });
                    return false;
                }
            },

            resume() {
                if (!started || !audio || !currentTrack) return false;
                try {
                    const trackAtResume = currentTrack;
                    const result = audio.play();
                    if (result && typeof result.then === 'function') {
                        result.then(() => {
                            if (started && currentTrack === trackAtResume) emit('playing');
                        }).catch(error => {
                            if (started && currentTrack === trackAtResume) emit('blocked', { error });
                        });
                    } else {
                        emit('playing');
                    }
                    return true;
                } catch (error) {
                    emit('blocked', { error });
                    return false;
                }
            },

            stop() {
                started = false;
                attemptId++;
                if (activeCleanup) activeCleanup();
                if (audio) {
                    audio.pause();
                    audio.removeAttribute('src');
                    if (typeof audio.load === 'function') audio.load();
                    audioSource = '';
                    preloadedTrack = null;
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
                    queue: queue.slice(),
                    queueIndex,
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

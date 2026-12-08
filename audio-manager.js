(function attachBlackKnightAudio(root) {
    function createAudioManager(options = {}) {
        const basePath = String(options.basePath || 'assets/').replace(/\/?$/, '/');
        const files = options.files || {};
        const random = typeof options.random === 'function' ? options.random : Math.random;
        const audioFactory = options.audioFactory ||
            (src => typeof root.Audio === 'function' ? new root.Audio(src) : null);
        let volume = clampVolume(options.volume ?? 0.96);
        const clips = new Map();
        let active = null;
        let lastKillFile = null;

        function clampVolume(value) {
            const number = Number(value);
            return Number.isFinite(number) ? Math.max(0, Math.min(1, number)) : 0.96;
        }

        function getClip(file) {
            const src = basePath + file;
            if (clips.has(src)) return clips.get(src);
            let audio = null;
            try {
                audio = audioFactory(src);
                if (!audio) return null;
                if (!audio.src) audio.src = src;
                audio.preload = 'auto';
                audio.volume = volume;
                audio.addEventListener?.('ended', () => {
                    if (active?.audio === audio) active = null;
                });
                audio.addEventListener?.('error', () => {
                    if (active?.audio === audio) active = null;
                });
                clips.set(src, audio);
                return audio;
            } catch (_) {
                return null;
            }
        }

        function preload() {
            const filesToLoad = [
                files.dungeonIntro,
                files.playerDamage,
                files.playerDeath,
                ...(Array.isArray(files.enemyKills) ? files.enemyKills : [])
            ].filter(file => typeof file === 'string' && file.length > 0);
            for (const file of new Set(filesToLoad)) {
                const audio = getClip(file);
                try {
                    if (audio && typeof audio.load === 'function') audio.load();
                } catch (_) {
                    // A failed preload must never prevent the game from starting.
                }
            }
            return clips.size;
        }

        function playFile(file, priority, eventName) {
            if (typeof file !== 'string' || !file) return false;
            const audio = getClip(file);
            if (!audio) return false;

            if (active && active.audio !== audio &&
                !active.audio.paused && !active.audio.ended) {
                if (priority <= active.priority) return false;
                try {
                    active.audio.pause();
                    active.audio.currentTime = 0;
                } catch (_) {
                    // Continue with the higher-priority event if the old clip cannot stop.
                }
            } else if (active && active.audio === audio &&
                !audio.paused && !audio.ended && priority <= active.priority) {
                return false;
            }

            try {
                audio.currentTime = 0;
                audio.volume = volume;
                active = { audio, eventName, priority, file };
                const result = audio.play();
                if (result && typeof result.catch === 'function') {
                    result.catch(() => {
                        if (active?.audio === audio) active = null;
                    });
                }
                return true;
            } catch (_) {
                if (active?.audio === audio) active = null;
                return false;
            }
        }

        return Object.freeze({
            preload() {
                return preload();
            },

            play(eventName) {
                const definitions = {
                    dungeonIntro: { file: files.dungeonIntro, priority: 3 },
                    playerDamage: { file: files.playerDamage, priority: 4 },
                    playerDeath: { file: files.playerDeath, priority: 5 }
                };
                const definition = definitions[eventName];
                if (!definition) return false;
                return playFile(definition.file, definition.priority, eventName);
            },

            playRandomKill() {
                const choices = Array.isArray(files.enemyKills)
                    ? files.enemyKills.filter(file => typeof file === 'string' && file.length > 0)
                    : [];
                if (!choices.length) return false;

                let index = Math.min(choices.length - 1,
                    Math.floor(Math.max(0, Math.min(0.999999, Number(random()) || 0)) * choices.length));
                if (choices.length > 1 && choices[index] === lastKillFile) {
                    index = (index + 1) % choices.length;
                }
                const selected = choices[index];
                const started = playFile(selected, 2, 'enemyKill');
                if (started) lastKillFile = selected;
                return started;
            },

            setVolume(value) {
                volume = clampVolume(value);
                for (const audio of clips.values()) audio.volume = volume;
                return volume;
            },

            stop() {
                if (!active) return false;
                try {
                    active.audio.pause();
                    active.audio.currentTime = 0;
                } catch (_) {
                    // The active reference is still cleared even if pause fails.
                }
                active = null;
                return true;
            },

            getState() {
                return {
                    activeEvent: active?.eventName ?? null,
                    activeFile: active?.file ?? null,
                    clipCount: clips.size,
                    volume
                };
            }
        });
    }

    const api = { createAudioManager };
    root.BlackKnightAudio = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

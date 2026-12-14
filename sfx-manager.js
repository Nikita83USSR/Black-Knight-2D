(function attachBlackKnightSfx(root) {
    const PRESETS = Object.freeze({
        swordSwing: [{ duration: 0.34, gain: 0.58 }, { duration: 0.31, gain: 0.56 }],
        swordImpact: [{ duration: 0.43, gain: 0.78 }],
        skeletonHit: [{ duration: 0.38, gain: 0.68 }],
        skeletonDeath: [{ duration: 0.92, gain: 0.72 }],
        playerHurt: [{ duration: 0.40, gain: 0.72 }],
        trapWarning: [{ duration: 0.24, gain: 0.48 }],
        dartLaunch: [{ duration: 0.22, gain: 0.58 }],
        pitCollapse: [{ duration: 0.72, gain: 0.62 }],
        pitWarning: [{ duration: 0.72, gain: 0.96 }],
        pitFall: [{ duration: 1.02, gain: 0.72 }],
        ghostCrossbow: [{ duration: 0.28, gain: 0.68 }],
        ghostHit: [{ duration: 0.42, gain: 0.54 }],
        ghostDissolve: [{ duration: 1.16, gain: 0.72 }],
        penitentPresence: [{ duration: 1.05, gain: 0.42 }],
        penitentWake: [{ duration: 0.72, gain: 0.58 }],
        penitentStep: [{ duration: 0.30, gain: 0.62 }, { duration: 0.32, gain: 0.60 }],
        penitentPunchWhoosh: [{ duration: 0.34, gain: 0.52 }, { duration: 0.36, gain: 0.54 }],
        penitentPunchImpact: [{ duration: 0.48, gain: 0.72 }],
        penitentSlamCharge: [{ duration: 1.05, gain: 0.68 }],
        penitentSlamImpact: [{ duration: 0.76, gain: 0.82 }],
        penitentWave: [{ duration: 0.52, gain: 0.68 }],
        penitentShards: [{ duration: 0.78, gain: 0.58 }, { duration: 0.82, gain: 0.60 }],
        penitentHit: [{ duration: 0.42, gain: 0.66 }],
        penitentEnrage: [{ duration: 0.96, gain: 0.74 }],
        penitentDeath: [{ duration: 1.24, gain: 0.82 }],
        footstep: [{ duration: 0.19, gain: 0.55 }, { duration: 0.21, gain: 0.53 }],
        itemPickup: [{ duration: 0.72, gain: 0.55 }],
        menuOpen: [{ duration: 0.52, gain: 0.40 }],
        menuHover: [{ duration: 0.105, gain: 0.22 }],
        menuConfirm: [{ duration: 0.29, gain: 0.40 }],
        menuBack: [{ duration: 0.25, gain: 0.34 }]
    });

    function clamp(value, min, max) {
        const number = Number(value);
        return Number.isFinite(number) ? Math.max(min, Math.min(max, number)) : min;
    }

    function createSoundEffectsManager(options = {}) {
        const contextFactory = options.audioContextFactory || (() => {
            const Context = root.AudioContext || root.webkitAudioContext;
            return typeof Context === 'function' ? new Context() : null;
        });
        const random = typeof options.random === 'function' ? options.random : Math.random;
        const maxVoices = Math.max(4, Math.floor(options.maxVoices || 14));
        let volume = clamp(options.volume ?? 0.62, 0, 1);
        let context = options.context || null;
        let masterGain = null;
        const buffers = new Map();
        const activeSources = new Set();
        const lastVariant = new Map();
        const lastPlayedAt = new Map();
        const cooldowns = Object.freeze({
            menuHover: 0.045, footstep: 0.085, penitentStep: 0.13,
            penitentPresence: 2.5, penitentShards: 0.16
        });

        function getContext() {
            if (context) return context;
            try {
                context = contextFactory();
                if (!context) return null;
                masterGain = context.createGain();
                masterGain.gain.value = volume;
                masterGain.connect(context.destination);
                return context;
            } catch (_) {
                context = null;
                masterGain = null;
                return null;
            }
        }

        function noiseSource(seed) {
            let state = seed >>> 0 || 1;
            return () => {
                state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
                return state / 0x100000000 * 2 - 1;
            };
        }

        function buildBuffer(audioContext, name, variant, preset) {
            const sampleRate = Math.max(22050, audioContext.sampleRate || 44100);
            const frameCount = Math.ceil(preset.duration * sampleRate);
            const buffer = audioContext.createBuffer(1, frameCount, sampleRate);
            const data = buffer.getChannelData(0);
            const noise = noiseSource(name.length * 7919 + variant * 104729 + 0xB1AC);
            let fastNoise = 0, slowNoise = 0, phaseA = 0, phaseB = 0, phaseC = 0, peak = 0;

            for (let index = 0; index < frameCount; index++) {
                const time = index / sampleRate;
                const progress = time / preset.duration;
                const fade = Math.max(0, 1 - progress);
                const n = noise();
                const fastCutoff = name === 'swordSwing'
                    ? 2500 - progress * 1500
                    : name === 'skeletonHit' ? 7800 : 4200;
                const slowCutoff = name === 'swordSwing'
                    ? 520 - progress * 170
                    : name === 'skeletonHit' ? 920 : 180;
                fastNoise += (1 - Math.exp(-Math.PI * 2 * fastCutoff / sampleRate)) * (n - fastNoise);
                slowNoise += (1 - Math.exp(-Math.PI * 2 * slowCutoff / sampleRate)) * (n - slowNoise);
                const bandNoise = fastNoise - slowNoise;
                let sample = 0;

                if (name === 'swordSwing') {
                    const attack = Math.min(1, time / 0.025);
                    const sweep = Math.exp(-time * (variant ? 8.8 : 7.4));
                    const whistleHz = (variant ? 720 : 920) - progress * (variant ? 440 : 620);
                    phaseA += Math.PI * 2 * Math.max(90, whistleHz) / sampleRate;
                    sample = (bandNoise * 0.64 + Math.sin(phaseA) * 0.22) * attack * sweep;
                } else if (name === 'swordImpact') {
                    const crack = Math.exp(-time * 45) * (1 - Math.exp(-time * 320));
                    const thump = Math.sin(2 * Math.PI * (76 - 22 * progress) * time) * Math.exp(-time * 12);
                    phaseA += Math.PI * 2 * 410 / sampleRate;
                    phaseB += Math.PI * 2 * 683 / sampleRate;
                    phaseC += Math.PI * 2 * 1030 / sampleRate;
                    const clang = (Math.sin(phaseA) * 0.40 + Math.sin(phaseB) * 0.24 + Math.sin(phaseC) * 0.12) * Math.exp(-time * 7.5);
                    sample = bandNoise * crack * 0.86 + thump * 0.60 + clang;
                } else if (name === 'skeletonHit') {
                    // Bright, juicy bone-and-armor impact: a sharp crack up front,
                    // several inharmonic ringing partials, and only a short low body.
                    const crack = Math.exp(-time * 43) * (1 - Math.exp(-time * 360));
                    const ring = Math.exp(-time * 6.8);
                    phaseA += Math.PI * 2 * 910 / sampleRate;
                    phaseB += Math.PI * 2 * 1480 / sampleRate;
                    phaseC += Math.PI * 2 * 2310 / sampleRate;
                    const brightRing = (
                        Math.sin(phaseA) * 0.42 +
                        Math.sin(phaseB) * 0.30 +
                        Math.sin(phaseC) * 0.19 +
                        Math.sin(2 * Math.PI * 3180 * time) * 0.08
                    ) * ring;
                    const lowBody = Math.sin(2 * Math.PI * 118 * time) * Math.exp(-time * 25);
                    const snap = bandNoise * crack * 0.94 + fastNoise * Math.exp(-time * 74) * 0.20;
                    sample = snap + brightRing + lowBody * 0.24;
                } else if (name === 'skeletonDeath') {
                    let rattle = 0;
                    for (let hit = 0; hit < 9; hit++) {
                        const hitAt = 0.035 + hit * 0.086 + ((hit % 3) - 1) * 0.009;
                        const local = Math.max(0, time - hitAt);
                        const hitEnv = local > 0.12 ? 0 : Math.exp(-local * 27);
                        if (time >= hitAt && hitEnv > 0.001) {
                            const frequency = 320 + (hit % 4) * 137;
                            rattle += (Math.sin(2 * Math.PI * frequency * local) * 0.35 + bandNoise * 0.45) * hitEnv;
                        }
                    }
                    sample = rattle + bandNoise * Math.exp(-time * 2.6) * (time > 0.12 ? 0.35 : 0.12)
                        + Math.sin(2 * Math.PI * 63 * time) * Math.exp(-time * 5.5) * 0.22;
                } else if (name === 'playerHurt') {
                    const impact = Math.exp(-time * 24) * (1 - Math.exp(-time * 160));
                    const body = Math.sin(2 * Math.PI * 68 * time) * Math.exp(-time * 10.5);
                    phaseA += Math.PI * 2 * 510 / sampleRate;
                    phaseB += Math.PI * 2 * 790 / sampleRate;
                    const armor = (Math.sin(phaseA) * 0.18 + Math.sin(phaseB) * 0.12) * Math.exp(-time * 16);
                    sample = body * 0.72 + bandNoise * impact * 0.62 + armor;
                } else if (name === 'trapWarning') {
                    phaseA += Math.PI * 2 * (760 - progress * 250) / sampleRate;
                    phaseB += Math.PI * 2 * 1180 / sampleRate;
                    const metallicRing = (Math.sin(phaseA) * 0.30 + Math.sin(phaseB) * 0.12) * Math.exp(-time * 12);
                    const mechanismClick = bandNoise * Math.exp(-time * 48) * (1 - Math.exp(-time * 260));
                    sample = metallicRing + mechanismClick * 0.62;
                } else if (name === 'dartLaunch') {
                    phaseA += Math.PI * 2 * (980 - progress * 540) / sampleRate;
                    const snap = bandNoise * Math.exp(-time * 52) * (1 - Math.exp(-time * 240));
                    const shortWhistle = Math.sin(phaseA) * Math.exp(-time * 11);
                    const lowKick = Math.sin(2 * Math.PI * 118 * time) * Math.exp(-time * 34);
                    sample = snap * 0.74 + shortWhistle * 0.24 + lowKick * 0.16;
                } else if (name === 'pitCollapse') {
                    const crack = Math.exp(-time * 14) * (1 - Math.exp(-time * 95));
                    const rumble = Math.sin(2 * Math.PI * (58 - progress * 18) * time) * Math.exp(-time * 4.6);
                    const stoneRattle = bandNoise * Math.exp(-time * 5.8) * (time > 0.035 ? 0.72 : 0.28);
                    phaseA += Math.PI * 2 * (142 - progress * 42) / sampleRate;
                    const lowResonance = Math.sin(phaseA) * Math.exp(-time * 5.2);
                    sample = stoneRattle * crack * 0.78 + rumble * 0.62 + lowResonance * 0.20;
                } else if (name === 'pitWarning') {
                    // Audible low stone groan with coarse scrape; slow and uneven, not a click.
                    const pressure = Math.sin(2 * Math.PI * (76 - progress * 24) * time)
                        * Math.exp(-time * 3.8);
                    phaseA += Math.PI * 2 * (224 - progress * 52) / sampleRate;
                    phaseB += Math.PI * 2 * (386 - progress * 86) / sampleRate;
                    const stoneStress = (
                        Math.sin(phaseA) * 0.34 + Math.sin(phaseB) * 0.20
                    ) * Math.exp(-time * 4.8);
                    const scrapeEnvelope = Math.exp(-time * 4.4) *
                        (0.55 + 0.45 * Math.sin(2 * Math.PI * 3.1 * time));
                    const grit = bandNoise * scrapeEnvelope;
                    const lowGroan = slowNoise * Math.exp(-time * 3.4);
                    sample = pressure * 0.54 + stoneStress + grit * 0.82 + lowGroan * 0.38;
                } else if (name === 'pitFall') {
                    const impact = Math.exp(-time * 16) * (1 - Math.exp(-time * 85));
                    const rumble = Math.sin(2 * Math.PI * (52 + progress * 17) * time)
                        * Math.exp(-time * 3.6);
                    phaseA += Math.PI * 2 * (118 - progress * 26) / sampleRate;
                    const hollowResonance = Math.sin(phaseA) * Math.exp(-time * 4.2);
                    const debris = bandNoise * Math.exp(-time * 5.8)
                        * (time < 0.20 ? 0.9 : 0.55);
                    sample = debris * 0.52 + impact * (fastNoise * 0.48 + rumble * 0.32)
                        + rumble * 0.58 + hollowResonance * 0.24;
                } else if (name === 'ghostCrossbow') {
                    const snap = Math.exp(-time * 48) * (1 - Math.exp(-time * 260));
                    phaseA += Math.PI * 2 * (260 - progress * 72) / sampleRate;
                    phaseB += Math.PI * 2 * (510 - progress * 135) / sampleRate;
                    const woodenTwang = (Math.sin(phaseA) * 0.43 + Math.sin(phaseB) * 0.22)
                        * Math.exp(-time * 8.2);
                    const spring = Math.sin(2 * Math.PI * (118 + progress * 32) * time)
                        * Math.exp(-time * 15);
                    sample = bandNoise * snap * 0.62 + woodenTwang + spring * 0.18;
                } else if (name === 'ghostHit') {
                    phaseA += Math.PI * 2 * (360 + progress * 560) / sampleRate;
                    phaseB += Math.PI * 2 * (720 + progress * 780) / sampleRate;
                    const spectralRing = (Math.sin(phaseA) * 0.48 + Math.sin(phaseB) * 0.22)
                        * Math.exp(-time * 5.2);
                    sample = spectralRing + bandNoise * Math.exp(-time * 10) * 0.22;
                } else if (name === 'ghostDissolve') {
                    phaseA += Math.PI * 2 * (410 + progress * 720) / sampleRate;
                    phaseB += Math.PI * 2 * (625 + progress * 940) / sampleRate;
                    phaseC += Math.PI * 2 * (1040 + progress * 1180) / sampleRate;
                    const spectralTail = (
                        Math.sin(phaseA) * 0.34 + Math.sin(phaseB) * 0.24 +
                        Math.sin(phaseC) * 0.12
                    ) * Math.exp(-time * 2.55);
                    const airyBreath = (fastNoise * 0.42 + slowNoise * 0.16)
                        * Math.exp(-time * 3.5);
                    const lowUndertone = Math.sin(2 * Math.PI * (92 - progress * 28) * time)
                        * Math.exp(-time * 3.8);
                    sample = spectralTail + airyBreath + lowUndertone * 0.18;
                } else if (name === 'penitentPresence') {
                    phaseA += Math.PI * 2 * (420 + 95 * Math.sin(time * 2.2)) / sampleRate;
                    phaseB += Math.PI * 2 * 683 / sampleRate;
                    phaseC += Math.PI * 2 * 1170 / sampleRate;
                    const core = Math.sin(2 * Math.PI * 47 * time) * Math.exp(-time * 1.35);
                    const crystal = (Math.sin(phaseA) * 0.24 + Math.sin(phaseB) * 0.12
                        + Math.sin(phaseC) * 0.07) * Math.exp(-time * 1.9);
                    sample = core * 0.58 + crystal + slowNoise * Math.exp(-time * 2.5) * 0.16;
                } else if (name === 'penitentWake') {
                    const rise = 1 - Math.exp(-time * 5.5);
                    phaseA += Math.PI * 2 * (220 + rise * 560) / sampleRate;
                    phaseB += Math.PI * 2 * (440 + rise * 420) / sampleRate;
                    const glass = (Math.sin(phaseA) * 0.28 + Math.sin(phaseB) * 0.16) * Math.exp(-time * 2.8);
                    const breath = bandNoise * Math.exp(-time * 2.7) * 0.32;
                    const core = Math.sin(2 * Math.PI * (54 - progress * 12) * time) * Math.exp(-time * 3.5);
                    sample = glass + breath + core * 0.42;
                } else if (name === 'penitentStep') {
                    const impact = Math.exp(-time * 23) * (1 - Math.exp(-time * 115));
                    const thud = Math.sin(2 * Math.PI * (variant ? 67 : 59) * time) * Math.exp(-time * 13);
                    phaseA += Math.PI * 2 * (variant ? 730 : 590) / sampleRate;
                    phaseB += Math.PI * 2 * (variant ? 1180 : 940) / sampleRate;
                    const crystalTick = (Math.sin(phaseA) * 0.14 + Math.sin(phaseB) * 0.07) * Math.exp(-time * 19);
                    sample = thud * 0.72 + bandNoise * impact * 0.40 + crystalTick;
                } else if (name === 'penitentPunchWhoosh') {
                    const envelope = Math.exp(-time * (variant ? 8.2 : 7.2)) * (1 - Math.exp(-time * 24));
                    const sweepHz = (variant ? 1250 : 1020) - progress * (variant ? 690 : 560);
                    phaseA += Math.PI * 2 * sweepHz / sampleRate;
                    phaseB += Math.PI * 2 * (sweepHz * 1.73) / sampleRate;
                    const glassAir = Math.sin(phaseA) * 0.22 + Math.sin(phaseB) * 0.08;
                    sample = (bandNoise * 0.72 + glassAir) * envelope;
                } else if (name === 'penitentPunchImpact') {
                    const crack = Math.exp(-time * 51) * (1 - Math.exp(-time * 280));
                    const body = Math.sin(2 * Math.PI * (78 - progress * 24) * time) * Math.exp(-time * 12);
                    phaseA += Math.PI * 2 * 740 / sampleRate;
                    phaseB += Math.PI * 2 * 1185 / sampleRate;
                    phaseC += Math.PI * 2 * 1920 / sampleRate;
                    const shards = (Math.sin(phaseA) * 0.28 + Math.sin(phaseB) * 0.2
                        + Math.sin(phaseC) * 0.12) * Math.exp(-time * 7.5);
                    sample = bandNoise * crack * 0.86 + body * 0.56 + shards;
                } else if (name === 'penitentSlamCharge') {
                    const swell = progress * progress;
                    const pressure = Math.sin(2 * Math.PI * (42 + swell * 34) * time) * Math.exp(-time * 1.65);
                    phaseA += Math.PI * 2 * (118 + swell * 490) / sampleRate;
                    phaseB += Math.PI * 2 * (280 + swell * 680) / sampleRate;
                    const core = Math.sin(phaseA) * 0.22 + Math.sin(phaseB) * 0.10;
                    const grit = bandNoise * (0.16 + swell * 0.38) * Math.exp(-time * 1.35);
                    sample = pressure * 0.72 + core * (0.28 + swell * 0.62) + grit;
                } else if (name === 'penitentSlamImpact') {
                    const strike = Math.exp(-time * 22) * (1 - Math.exp(-time * 180));
                    const sub = Math.sin(2 * Math.PI * (48 - progress * 17) * time) * Math.exp(-time * 5.5);
                    const stone = bandNoise * Math.exp(-time * 5.2) * 0.82;
                    phaseA += Math.PI * 2 * 360 / sampleRate;
                    phaseB += Math.PI * 2 * 610 / sampleRate;
                    phaseC += Math.PI * 2 * 940 / sampleRate;
                    const glass = (Math.sin(phaseA) * 0.26 + Math.sin(phaseB) * 0.18
                        + Math.sin(phaseC) * 0.10) * Math.exp(-time * 3.2);
                    sample = strike * (fastNoise * 0.52 + sub * 0.56) + stone * strike + glass;
                } else if (name === 'penitentWave') {
                    const envelope = Math.exp(-time * 4.2) * (1 - Math.exp(-time * 18));
                    const sweep = 150 + progress * 980;
                    phaseA += Math.PI * 2 * sweep / sampleRate;
                    phaseB += Math.PI * 2 * (sweep * 1.49) / sampleRate;
                    const airyRing = Math.sin(phaseA) * 0.22 + Math.sin(phaseB) * 0.08;
                    const low = Math.sin(2 * Math.PI * (64 - progress * 22) * time) * Math.exp(-time * 5);
                    sample = (bandNoise * 0.52 + airyRing + low * 0.18) * envelope;
                } else if (name === 'penitentShards') {
                    let ticks = 0;
                    for (let hit = 0; hit < 8; hit++) {
                        const at = 0.025 + hit * 0.071 + ((hit % 3) - 1) * 0.008;
                        const local = time - at;
                        if (local >= 0 && local < 0.17) {
                            const frequency = 720 + ((hit * 379 + variant * 163) % 1700);
                            const env = Math.exp(-local * 24);
                            ticks += (Math.sin(2 * Math.PI * frequency * local) * 0.34
                                + bandNoise * 0.25) * env;
                        }
                    }
                    sample = ticks + fastNoise * Math.exp(-time * 4.8) * 0.10;
                } else if (name === 'penitentHit') {
                    const crack = Math.exp(-time * 48) * (1 - Math.exp(-time * 320));
                    phaseA += Math.PI * 2 * 940 / sampleRate;
                    phaseB += Math.PI * 2 * 1530 / sampleRate;
                    phaseC += Math.PI * 2 * 2470 / sampleRate;
                    const glass = (Math.sin(phaseA) * 0.34 + Math.sin(phaseB) * 0.21
                        + Math.sin(phaseC) * 0.13) * Math.exp(-time * 7.2);
                    const core = Math.sin(2 * Math.PI * 102 * time) * Math.exp(-time * 20);
                    sample = bandNoise * crack * 0.90 + glass + core * 0.22;
                } else if (name === 'penitentEnrage') {
                    const rise = progress * progress;
                    phaseA += Math.PI * 2 * (280 + rise * 760) / sampleRate;
                    phaseB += Math.PI * 2 * (560 + rise * 1030) / sampleRate;
                    const dissonance = Math.sin(phaseA) * 0.25 + Math.sin(phaseB) * 0.14;
                    const core = Math.sin(2 * Math.PI * (52 + rise * 26) * time) * Math.exp(-time * 2.1);
                    sample = dissonance * Math.exp(-time * 2.3) + core * 0.54
                        + bandNoise * Math.exp(-time * 2.6) * (0.12 + rise * 0.16);
                } else if (name === 'penitentDeath') {
                    const fall = Math.max(0, 1 - progress);
                    phaseA += Math.PI * 2 * (1180 - progress * 760) / sampleRate;
                    phaseB += Math.PI * 2 * (790 - progress * 480) / sampleRate;
                    phaseC += Math.PI * 2 * (420 - progress * 220) / sampleRate;
                    const crystal = (Math.sin(phaseA) * 0.25 + Math.sin(phaseB) * 0.21
                        + Math.sin(phaseC) * 0.16) * Math.exp(-time * 2.4);
                    const collapse = bandNoise * Math.exp(-time * 4.2) * (time < 0.3 ? 0.68 : 0.30);
                    const core = Math.sin(2 * Math.PI * (58 - progress * 17) * time) * Math.exp(-time * 2.6);
                    sample = crystal + collapse + core * 0.5 * fall;
                } else if (name === 'footstep') {
                    const impact = Math.exp(-time * 28) * (1 - Math.exp(-time * 150));
                    const low = Math.sin(2 * Math.PI * (variant ? 83 : 96) * time) * Math.exp(-time * 17);
                    phaseA += Math.PI * 2 * (variant ? 620 : 740) / sampleRate;
                    sample = low * 0.62 + bandNoise * impact * 0.35 + Math.sin(phaseA) * Math.exp(-time * 23) * 0.18;
                } else if (name === 'itemPickup' || name === 'menuOpen') {
                    const notes = name === 'itemPickup'
                        ? [587.33, 739.99, 880, 1174.66]
                        : [261.63, 392, 523.25, 659.25];
                    const starts = name === 'itemPickup' ? [0.02, 0.15, 0.29, 0.44] : [0.02, 0.09, 0.19, 0.31];
                    for (let note = 0; note < notes.length; note++) {
                        const local = time - starts[note];
                        if (local >= 0) {
                            const env = Math.exp(-local * (name === 'itemPickup' ? 4.6 : 5.3));
                            sample += (Math.sin(2 * Math.PI * notes[note] * local) * 0.26
                                + Math.sin(2 * Math.PI * notes[note] * 2.01 * local) * 0.06) * env;
                        }
                    }
                    sample += bandNoise * Math.exp(-time * 6) * 0.05;
                } else if (name === 'menuHover') {
                    const env = Math.exp(-time * 34) * (1 - Math.exp(-time * 240));
                    phaseA += Math.PI * 2 * 930 / sampleRate;
                    sample = Math.sin(phaseA) * env * 0.34 + bandNoise * env * 0.11;
                } else if (name === 'menuConfirm') {
                    const first = time < 0.10 ? Math.sin(2 * Math.PI * 523.25 * time) * Math.exp(-time * 16) : 0;
                    const secondTime = time - 0.075;
                    const second = secondTime > 0
                        ? Math.sin(2 * Math.PI * 783.99 * secondTime) * Math.exp(-secondTime * 9) : 0;
                    sample = first * 0.25 + second * 0.30 + bandNoise * Math.exp(-time * 30) * 0.09;
                } else if (name === 'menuBack') {
                    sample = Math.sin(2 * Math.PI * 660 * time) * Math.exp(-time * 15) * 0.18
                        + Math.sin(2 * Math.PI * 392 * time) * Math.exp(-time * 10) * 0.24
                        + bandNoise * Math.exp(-time * 28) * 0.08;
                }

                sample *= Math.min(1, fade * 12);
                sample = Math.tanh(sample * 1.35);
                data[index] = sample;
                peak = Math.max(peak, Math.abs(sample));
            }

            if (peak > 0.0001) {
                const normalization = Math.min(1, 0.82 / peak);
                for (let index = 0; index < frameCount; index++) data[index] *= normalization;
            }
            return buffer;
        }

        function preload() {
            const audioContext = getContext();
            if (!audioContext) return 0;
            for (const [name, variants] of Object.entries(PRESETS)) {
                variants.forEach((preset, variant) => {
                    const key = name + ':' + variant;
                    if (buffers.has(key)) return;
                    try { buffers.set(key, buildBuffer(audioContext, name, variant, preset)); } catch (_) {
                        // One unsupported buffer must not prevent the remaining sound bank from loading.
                    }
                });
            }
            return buffers.size;
        }

        function chooseVariant(name, variants) {
            if (variants.length === 1) return 0;
            if (name === 'footstep') {
                const next = ((lastVariant.get(name) ?? 1) + 1) % variants.length;
                lastVariant.set(name, next);
                return next;
            }
            const value = Number(random());
            const selected = Math.floor(clamp(value, 0, 0.999999) * variants.length);
            const previous = lastVariant.get(name);
            const next = selected === previous ? (selected + 1) % variants.length : selected;
            lastVariant.set(name, next);
            return next;
        }

        function play(name, playOptions = {}) {
            const variants = PRESETS[name];
            if (!variants) return false;
            const audioContext = getContext();
            if (!audioContext) return false;
            if (!buffers.size) preload();

            const now = audioContext.currentTime || 0;
            if (now - (lastPlayedAt.get(name) ?? -Infinity) < (cooldowns[name] || 0)) return false;
            if (activeSources.size >= maxVoices) return false;
            const variant = Number.isInteger(playOptions.variant)
                ? Math.max(0, Math.min(variants.length - 1, playOptions.variant))
                : chooseVariant(name, variants);
            const buffer = buffers.get(name + ':' + variant);
            if (!buffer) return false;

            try {
                if (audioContext.state === 'suspended' && typeof audioContext.resume === 'function') {
                    const result = audioContext.resume();
                    if (result && typeof result.catch === 'function') result.catch(() => {});
                }
                const source = audioContext.createBufferSource();
                const gain = audioContext.createGain();
                source.buffer = buffer;
                gain.gain.value = volume * variants[variant].gain * clamp(playOptions.gain ?? 1, 0, 1.5);
                source.connect(gain);
                gain.connect(masterGain || audioContext.destination);
                source.onended = () => {
                    activeSources.delete(source);
                    try { source.disconnect(); gain.disconnect(); } catch (_) { /* already disconnected */ }
                };
                activeSources.add(source);
                lastPlayedAt.set(name, now);
                source.start(0);
                return true;
            } catch (_) {
                return false;
            }
        }

        function stopAll() {
            for (const source of Array.from(activeSources)) {
                try { source.stop(); } catch (_) { /* source may have ended */ }
            }
            activeSources.clear();
        }

        return Object.freeze({
            preload,
            play,
            stopAll,
            setVolume(value) {
                volume = clamp(value, 0, 1);
                if (masterGain) masterGain.gain.value = volume;
                return volume;
            },
            getState() {
                return { loadedSounds: buffers.size, activeVoices: activeSources.size, volume, available: !!getContext() };
            }
        });
    }

    const api = { createSoundEffectsManager, soundNames: Object.freeze(Object.keys(PRESETS)) };
    root.BlackKnightSfx = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
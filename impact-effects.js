(function (root, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.BlackKnightImpactEffects = api;
})(globalThis, function () {
    'use strict';

    const CONFIG = Object.freeze({
        PARTICLES_PER_HIT: 5,
        MAX_PARTICLES_PER_BURST: 12,
        GRAVITY: 248,
        AIR_DRAG: 0.16,
        HORIZONTAL_BOUNCE: 0.5,
        VERTICAL_BOUNCE: 0.16,
        MIN_BOUNCE_SPEED: 12,
        GROUND_Y: 0.12,
        MAX_AGE_MS: 1450
    });

    function numberOr(value, fallback) {
        const number = Number(value);
        return Number.isFinite(number) ? number : fallback;
    }

    function clamp(value, min, max) {
        return Math.max(min, Math.min(max, value));
    }

    function createBurst(target, source, options = {}, random = Math.random, perfProfile = null) {
        const burstStart = perfProfile ? performance.now() : 0;
        if (typeof options === 'function') {
            random = options;
            options = {};
        }
        if (!target) return [];

        const count = clamp(
            Math.floor(numberOr(options.count, CONFIG.PARTICLES_PER_HIT)),
            1,
            CONFIG.MAX_PARTICLES_PER_BURST
        );
        const intensity = clamp(numberOr(options.intensity, 1), 0.55, 2.2);
        const width = Math.max(0, numberOr(target.width, 0));
        const height = Math.max(0, numberOr(target.height, 0));
        const centerX = numberOr(target.x, 0) + width / 2;
        const centerZ = numberOr(target.y, 0) + height / 2;
        const sourceX = source
            ? numberOr(source.x, 0) + Math.max(0, numberOr(source.width, 0)) / 2
            : centerX;
        const sourceZ = source
            ? numberOr(source.y, 0) + Math.max(0, numberOr(source.height, 0)) / 2
            : centerZ - 1;

        let directionX = centerX - sourceX;
        let directionZ = centerZ - sourceZ;
        const directionLength = Math.hypot(directionX, directionZ) || 1;
        directionX /= directionLength;
        directionZ /= directionLength;
        const sideX = -directionZ;
        const sideZ = directionX;
        const startHeight = Math.max(18, height * numberOr(options.startHeightFactor, 0.38));
        if (perfProfile) {
            perfProfile.precomputeMs = performance.now() - burstStart;
            perfProfile.particleArrayBuildMs = 0;
        }
        const particleBuildStart = perfProfile ? performance.now() : 0;
        const particles = Array.from({ length: count }, () => {
            const angle = (random() - 0.5) * 1.65;
            const spreadX = directionX * Math.cos(angle) + sideX * Math.sin(angle);
            const spreadZ = directionZ * Math.cos(angle) + sideZ * Math.sin(angle);
            const speed = (28 + random() * 34) * intensity;
            const lateralSpeed = (random() - 0.5) * 14 * intensity;

            return {
                position: {
                    x: centerX + (random() - 0.5) * width * 0.24,
                    y: startHeight,
                    z: centerZ + (random() - 0.5) * height * 0.24
                },
                velocity: {
                    x: spreadX * speed + sideX * lateralSpeed,
                    y: (40 + random() * 48) * intensity,
                    z: spreadZ * speed + sideZ * lateralSpeed
                },
                radius: 2.1 + random() * 1.6,
                groundY: CONFIG.GROUND_Y,
                ageMs: 0,
                maxAgeMs: CONFIG.MAX_AGE_MS,
                bounced: false,
                active: true
            };
        });
        if (perfProfile) {
            perfProfile.particleArrayBuildMs = performance.now() - particleBuildStart;
            perfProfile.internalTotalMs = performance.now() - burstStart;
        }
        return particles;
    }

    function updateParticle(particle, deltaMs) {
        if (!particle || particle.active === false) return 'expired';
        const elapsedMs = Math.max(0, numberOr(deltaMs, 0));
        if (elapsedMs === 0) return 'active';

        particle.ageMs += elapsedMs;
        let remainingSeconds = Math.min(elapsedMs, 100) / 1000;
        while (remainingSeconds > 0) {
            const step = Math.min(remainingSeconds, 1 / 120);
            const velocity = particle.velocity;
            const position = particle.position;
            velocity.y -= CONFIG.GRAVITY * step;
            const drag = Math.exp(-CONFIG.AIR_DRAG * step);
            velocity.x *= drag;
            velocity.z *= drag;
            position.x += velocity.x * step;
            position.y += velocity.y * step;
            position.z += velocity.z * step;

            const floorHeight = particle.groundY + particle.radius * 0.62;
            if (position.y <= floorHeight && velocity.y < 0) {
                position.y = floorHeight;
                if (!particle.bounced && -velocity.y > CONFIG.MIN_BOUNCE_SPEED) {
                    velocity.y = -velocity.y * CONFIG.VERTICAL_BOUNCE;
                    velocity.x *= CONFIG.HORIZONTAL_BOUNCE;
                    velocity.z *= CONFIG.HORIZONTAL_BOUNCE;
                    particle.bounced = true;
                    return 'bounce';
                }
                particle.active = false;
                return 'impact';
            }
            remainingSeconds -= step;
        }

        if (particle.ageMs >= particle.maxAgeMs) {
            particle.active = false;
            return 'expired';
        }
        return 'active';
    }

    return Object.freeze({ CONFIG, createBurst, updateParticle });
});

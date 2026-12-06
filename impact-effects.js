(function (root, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    root.BlackKnightImpactEffects = api;
})(globalThis, function () {
    'use strict';

    const CONFIG = Object.freeze({
        PARTICLES_PER_HIT: 8,
        GRAVITY: 235,
        AIR_DRAG: 0.2,
        HORIZONTAL_BOUNCE: 0.55,
        VERTICAL_BOUNCE: 0.17,
        MIN_BOUNCE_SPEED: 10,
        GROUND_Y: 0.12,
        MAX_AGE_MS: 1000
    });

    function numberOr(value, fallback) {
        const number = Number(value);
        return Number.isFinite(number) ? number : fallback;
    }

    function createBurst(target, source, random = Math.random) {
        if (!target) return [];
        const targetWidth = Math.max(0, numberOr(target.width, 0));
        const targetHeight = Math.max(0, numberOr(target.height, 0));
        const centerX = numberOr(target.x, 0) + targetWidth / 2;
        const centerZ = numberOr(target.y, 0) + targetHeight / 2;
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
        const startHeight = Math.max(12, targetHeight * 0.35);

        return Array.from({ length: CONFIG.PARTICLES_PER_HIT }, () => {
            const angle = (random() - 0.5) * 1.45;
            const spreadX = directionX * Math.cos(angle) + sideX * Math.sin(angle);
            const spreadZ = directionZ * Math.cos(angle) + sideZ * Math.sin(angle);
            const speed = 24 + random() * 36;
            const lateralSpeed = (random() - 0.5) * 12;

            return {
                position: {
                    x: centerX,
                    y: startHeight,
                    z: centerZ
                },
                velocity: {
                    x: spreadX * speed + sideX * lateralSpeed,
                    y: 42 + random() * 52,
                    z: spreadZ * speed + sideZ * lateralSpeed
                },
                radius: 2 + random() * 1.5,
                groundY: CONFIG.GROUND_Y,
                ageMs: 0,
                maxAgeMs: CONFIG.MAX_AGE_MS,
                bounced: false,
                active: true
            };
        });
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

            const floorHeight = particle.groundY + particle.radius;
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

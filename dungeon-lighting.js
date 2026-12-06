(function (root) {
    'use strict';

    const CONFIG = Object.freeze({
        DARKNESS_OPACITY: 0.85,
        GLOW_PIXEL_GRID: 144,
        ROOM_GLOW_SIZE_WORLD: 240,
        CORRIDOR_GLOW_SIZE_WORLD: 190,
        GLOW_OUTER_SCALE: 2,
        SHADOW_MAX_STRENGTH: 0.85,
        SHADOW_FULL_STRENGTH_RANGE: 0.68,
        SHADOW_FOOT_OVERLAP_PX: 1.5,
        SHADOW_ORIGIN_LIFT_PX: 4,
        SHADOW_WIDTH_SCALE: 0.72,
        SHADOW_LENGTH_MIN: 0.75,
        SHADOW_LENGTH_MAX: 2.2,
        RAY_LENGTH_WORLD: 320,
        RAY_STRENGTH: 0.58,
        RAY_BASE_WIDTH_TILES: 0.62,
        MASK_MAX_DIMENSION: 640,
        OVERLAY_DISTANCE: 1.25
    });

    const LIGHT_MASK_STOPS = Object.freeze([
        [0.00, 1.00],
        [0.18, 1.00],
        [0.30, 0.96],
        [0.42, 0.86],
        [0.54, 0.68],
        [0.66, 0.43],
        [0.80, 0.18],
        [0.92, 0.05],
        [1.00, 0.00]
    ].map(stop => Object.freeze(stop)));

    function create(THREE, scene, camera, options = {}) {
        if (!THREE || !scene || !camera) {
            throw new Error('DungeonLighting requires Three.js, a scene and a camera.');
        }
        if (!root.document?.createElement) {
            throw new Error('DungeonLighting requires browser canvas support.');
        }

        const darknessRenderOrder = Number.isFinite(options.darknessRenderOrder)
            ? options.darknessRenderOrder
            : 9;
        const glowRenderOrder = Number.isFinite(options.glowRenderOrder)
            ? options.glowRenderOrder
            : 9.1;
        const rayRenderOrder = Number.isFinite(options.rayRenderOrder)
            ? options.rayRenderOrder
            : glowRenderOrder + 0.04;
        const shadowRenderOrder = Number.isFinite(options.shadowRenderOrder)
            ? options.shadowRenderOrder
            : Math.max(darknessRenderOrder + 0.2, glowRenderOrder + 0.1);

        const floorGrid = options.floorGrid;
        const tileSize = Number(options.tileSize);
        const wallThickness = Math.max(0, Number(options.wallThickness) || 0);
        if (!Array.isArray(floorGrid) || !floorGrid.length ||
            !Number.isFinite(tileSize) || tileSize <= 0) {
            throw new Error('DungeonLighting requires the procedural floor grid and tile size.');
        }

        const floorTiles = [];
        for (let tileY = 0; tileY < floorGrid.length; tileY++) {
            const row = floorGrid[tileY];
            if (!Array.isArray(row)) continue;
            for (let tileX = 0; tileX < row.length; tileX++) {
                if (row[tileX] === 1) floorTiles.push([tileX, tileY]);
            }
        }
        if (!floorTiles.length) {
            throw new Error('DungeonLighting received an empty walkable floor grid.');
        }

        const lightMaskCanvas = root.document.createElement('canvas');
        const lightMaskContext = lightMaskCanvas.getContext('2d', { alpha: false });
        const dungeonMaskCanvas = root.document.createElement('canvas');
        const dungeonMaskContext = dungeonMaskCanvas.getContext('2d', { alpha: false });
        const shadowMaskCanvas = root.document.createElement('canvas');
        const shadowMaskContext = shadowMaskCanvas.getContext('2d', { alpha: true });
        const rayMaskCanvas = root.document.createElement('canvas');
        const rayMaskContext = rayMaskCanvas.getContext('2d', { alpha: true });
        if (!lightMaskContext || !dungeonMaskContext || !shadowMaskContext || !rayMaskContext) {
            throw new Error('DungeonLighting could not create its mask canvases.');
        }

        const lightMaskTexture = new THREE.CanvasTexture(lightMaskCanvas);
        lightMaskTexture.magFilter = THREE.NearestFilter;
        lightMaskTexture.minFilter = THREE.NearestFilter;
        lightMaskTexture.generateMipmaps = false;
        lightMaskTexture.colorSpace = THREE.NoColorSpace;

        const dungeonMaskTexture = new THREE.CanvasTexture(dungeonMaskCanvas);
        dungeonMaskTexture.magFilter = THREE.NearestFilter;
        dungeonMaskTexture.minFilter = THREE.NearestFilter;
        dungeonMaskTexture.generateMipmaps = false;
        dungeonMaskTexture.colorSpace = THREE.NoColorSpace;

        const shadowMaskTexture = new THREE.CanvasTexture(shadowMaskCanvas);
        shadowMaskTexture.magFilter = THREE.LinearFilter;
        shadowMaskTexture.minFilter = THREE.LinearFilter;
        shadowMaskTexture.generateMipmaps = false;
        shadowMaskTexture.colorSpace = THREE.NoColorSpace;

        const rayMaskTexture = new THREE.CanvasTexture(rayMaskCanvas);
        rayMaskTexture.magFilter = THREE.LinearFilter;
        rayMaskTexture.minFilter = THREE.LinearFilter;
        rayMaskTexture.generateMipmaps = false;
        rayMaskTexture.colorSpace = THREE.NoColorSpace;

        const darknessMaterial = new THREE.ShaderMaterial({
            transparent: true,
            depthTest: false,
            depthWrite: false,
            side: THREE.DoubleSide,
            toneMapped: false,
            uniforms: {
                uLightMask: { value: lightMaskTexture },
                uDungeonMask: { value: dungeonMaskTexture },
                uDarknessOpacity: { value: CONFIG.DARKNESS_OPACITY }
            },
            vertexShader: [
                'varying vec2 vMaskUv;',
                'void main() {',
                '    vMaskUv = uv;',
                '    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
                '}'
            ].join('\n'),
            fragmentShader: [
                'uniform sampler2D uLightMask;',
                'uniform sampler2D uDungeonMask;',
                'uniform float uDarknessOpacity;',
                'varying vec2 vMaskUv;',
                'void main() {',
                '    float lightCoverage = texture2D(uLightMask, vMaskUv).r;',
                '    float dungeonCoverage = texture2D(uDungeonMask, vMaskUv).r;',
                '    lightCoverage *= dungeonCoverage;',
                '    float darkness = uDarknessOpacity * (1.0 - lightCoverage);',
                '    gl_FragColor = vec4(0.0, 0.0, 0.0, darkness);',
                '}'
            ].join('\n')
        });

        const darknessMesh = new THREE.Mesh(
            new THREE.PlaneGeometry(1, 1),
            darknessMaterial
        );
        darknessMesh.name = 'Dungeon darkness with torch cutouts';
        darknessMesh.renderOrder = darknessRenderOrder;
        darknessMesh.frustumCulled = false;
        scene.add(darknessMesh);

        const glowMaterial = new THREE.ShaderMaterial({
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthTest: false,
            depthWrite: false,
            side: THREE.DoubleSide,
            toneMapped: false,
            uniforms: {
                uPixelGrid: { value: CONFIG.GLOW_PIXEL_GRID },
                uDungeonMask: { value: dungeonMaskTexture }
            },
            vertexShader: [
                'varying vec2 vGlowUv;',
                'varying vec2 vScreenUv;',
                'void main() {',
                '    vGlowUv = uv;',
                '    vec4 localPosition = instanceMatrix * vec4(position, 1.0);',
                '    gl_Position = projectionMatrix * viewMatrix * modelMatrix * localPosition;',
                '    vScreenUv = gl_Position.xy / gl_Position.w * 0.5 + 0.5;',
                '}'
            ].join('\n'),
            fragmentShader: [
                'uniform float uPixelGrid;',
                'uniform sampler2D uDungeonMask;',
                'varying vec2 vGlowUv;',
                'varying vec2 vScreenUv;',
                'void main() {',
                '    vec2 pixelUv = (floor(vGlowUv * uPixelGrid) + 0.5) / uPixelGrid;',
                '    vec2 centered = (pixelUv - 0.5) * 2.0;',
                '    float radius = length(centered);',
                '    float innerRadius = radius * 2.0;',
                '    float edgeFade = 1.0 - smoothstep(0.88, 1.0, radius);',
                '    float outerHalo = exp(-radius * radius * 2.6) * 0.13;',
                '    float warmBody = exp(-innerRadius * innerRadius * 8.0) * 0.25;',
                '    float brightCore = exp(-innerRadius * innerRadius * 24.0) * 0.18;',
                '    float intensity = (outerHalo + warmBody + brightCore) * edgeFade;',
                '    float dungeonCoverage = texture2D(uDungeonMask, vScreenUv).r;',
                '    if (dungeonCoverage < 0.01) discard;',
                '    intensity *= dungeonCoverage;',
                '    float heat = 1.0 - smoothstep(0.04, 0.78, innerRadius);',
                '    vec3 ember = vec3(1.0, 0.20, 0.035);',
                '    vec3 gold = vec3(1.0, 0.66, 0.22);',
                '    vec3 glowColor = mix(ember, gold, heat * 0.82);',
                '    gl_FragColor = vec4(glowColor, intensity);',
                '    #include <colorspace_fragment>',
                '}'
            ].join('\n')
        });

        const rayMaterial = new THREE.ShaderMaterial({
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthTest: false,
            depthWrite: false,
            side: THREE.DoubleSide,
            toneMapped: false,
            uniforms: {
                uRayMask: { value: rayMaskTexture },
                uDungeonMask: { value: dungeonMaskTexture },
                uRayStrength: { value: CONFIG.RAY_STRENGTH }
            },
            vertexShader: [
                'varying vec2 vRayUv;',
                'void main() {',
                '    vRayUv = uv;',
                '    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
                '}'
            ].join('\n'),
            fragmentShader: [
                'uniform sampler2D uRayMask;',
                'uniform sampler2D uDungeonMask;',
                'uniform float uRayStrength;',
                'varying vec2 vRayUv;',
                'void main() {',
                '    float beam = texture2D(uRayMask, vRayUv).a;',
                '    float dungeon = texture2D(uDungeonMask, vRayUv).r;',
                '    float intensity = min(1.0, beam * dungeon * uRayStrength);',
                '    if (intensity < 0.001) discard;',
                '    gl_FragColor = vec4(vec3(1.0, 0.61, 0.33), intensity);',
                '    #include <colorspace_fragment>',
                '}'
            ].join('\n')
        });

        const rayMesh = new THREE.Mesh(
            new THREE.PlaneGeometry(1, 1),
            rayMaterial
        );
        rayMesh.name = 'Candle volumetric shafts with character occlusion';
        rayMesh.renderOrder = rayRenderOrder;
        rayMesh.frustumCulled = false;
        scene.add(rayMesh);

        const shadowMaterial = new THREE.ShaderMaterial({
            transparent: true,
            depthTest: false,
            depthWrite: false,
            side: THREE.DoubleSide,
            toneMapped: false,
            uniforms: {
                uShadowMask: { value: shadowMaskTexture },
                uDungeonMask: { value: dungeonMaskTexture }
            },
            vertexShader: [
                'varying vec2 vShadowUv;',
                'void main() {',
                '    vShadowUv = uv;',
                '    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);',
                '}'
            ].join('\n'),
            fragmentShader: [
                'uniform sampler2D uShadowMask;',
                'uniform sampler2D uDungeonMask;',
                'varying vec2 vShadowUv;',
                'void main() {',
                '    float shadow = texture2D(uShadowMask, vShadowUv).a;',
                '    float dungeon = texture2D(uDungeonMask, vShadowUv).r;',
                '    float coverage = shadow * dungeon;',
                '    if (coverage < 0.002) discard;',
                '    gl_FragColor = vec4(vec3(0.0), coverage);',
                '}'
            ].join('\n')
        });

        const shadowMesh = new THREE.Mesh(
            new THREE.PlaneGeometry(1, 1),
            shadowMaterial
        );
        shadowMesh.name = 'Per-light character silhouette shadows';
        shadowMesh.renderOrder = shadowRenderOrder;
        shadowMesh.frustumCulled = false;
        scene.add(shadowMesh);

        const cameraForward = new THREE.Vector3();
        const overlayPosition = new THREE.Vector3();
        const projectedPosition = new THREE.Vector3();
        const shadowCasterProjected = new THREE.Vector3();
        const shadowSourceProjected = new THREE.Vector3();
        const shadowSourceFloor = new THREE.Vector3();
        const raySourceProjected = new THREE.Vector3();
        const rayEndpointWorld = new THREE.Vector3();
        const rayEndpointProjected = new THREE.Vector3();
        const rayOcclusionTopLeft = new THREE.Vector3();
        const rayOcclusionTopRight = new THREE.Vector3();
        const rayOcclusionBottomLeft = new THREE.Vector3();
        const rayOcclusionBottomRight = new THREE.Vector3();
        const floorOriginWorld = new THREE.Vector3(0, 0, 0);
        const floorXWorld = new THREE.Vector3(tileSize, 0, 0);
        const floorZWorld = new THREE.Vector3(0, 0, tileSize);
        const floorOriginProjected = new THREE.Vector3();
        const floorXProjected = new THREE.Vector3();
        const floorZProjected = new THREE.Vector3();
        const instanceTransform = new THREE.Object3D();
        let glowMesh = null;
        let sources = [];
        let shadowCasters = [];
        const shadowSilhouettes = new WeakMap();

        function resizeLightMask(viewWidth, viewHeight) {
            const aspect = viewWidth / viewHeight;
            const maxDimension = CONFIG.MASK_MAX_DIMENSION;
            const width = Math.max(128, Math.round(
                aspect >= 1 ? maxDimension : maxDimension * aspect
            ));
            const height = Math.max(128, Math.round(
                aspect >= 1 ? maxDimension / aspect : maxDimension
            ));

            if (lightMaskCanvas.width !== width || lightMaskCanvas.height !== height) {
                lightMaskCanvas.width = width;
                lightMaskCanvas.height = height;
                dungeonMaskCanvas.width = width;
                dungeonMaskCanvas.height = height;
                shadowMaskCanvas.width = width;
                shadowMaskCanvas.height = height;
                rayMaskCanvas.width = width;
                rayMaskCanvas.height = height;
                lightMaskTexture.needsUpdate = true;
                dungeonMaskTexture.needsUpdate = true;
                shadowMaskTexture.needsUpdate = true;
                rayMaskTexture.needsUpdate = true;
            }
        }

        function flickerFor(source, elapsedMs) {
            const fallbackPhase = (source.phaseMs || 0) * 0.001;
            const phaseA = Number.isFinite(source.flickerPhaseA)
                ? source.flickerPhaseA
                : fallbackPhase;
            const phaseB = Number.isFinite(source.flickerPhaseB)
                ? source.flickerPhaseB
                : phaseA * 1.7;
            const speedA = Number.isFinite(source.flickerSpeedA)
                ? source.flickerSpeedA
                : 0.006;
            const speedB = Number.isFinite(source.flickerSpeedB)
                ? source.flickerSpeedB
                : 0.014;
            return 1 +
                Math.sin(elapsedMs * speedA + phaseA) * 0.025 +
                Math.sin(elapsedMs * speedB + phaseB) * 0.012;
        }

        function drawDungeonMask(viewWidth, viewHeight) {
            const width = dungeonMaskCanvas.width;
            const height = dungeonMaskCanvas.height;
            const context = dungeonMaskContext;
            context.globalCompositeOperation = 'source-over';
            context.globalAlpha = 1;
            context.fillStyle = '#000000';
            context.fillRect(0, 0, width, height);

            // An orthographic camera maps the floor plane linearly. Project the
            // origin and the two tile axes once, then reuse those vectors for
            // every walkable cell in the procedural grid.
            floorOriginProjected.copy(floorOriginWorld).project(camera);
            floorXProjected.copy(floorXWorld).project(camera).sub(floorOriginProjected);
            floorZProjected.copy(floorZWorld).project(camera).sub(floorOriginProjected);

            const baseX = (floorOriginProjected.x * 0.5 + 0.5) * width;
            const baseY = (0.5 - floorOriginProjected.y * 0.5) * height;
            const xStepX = floorXProjected.x * width * 0.5;
            const xStepY = -floorXProjected.y * height * 0.5;
            const zStepX = floorZProjected.x * width * 0.5;
            const zStepY = -floorZProjected.y * height * 0.5;

            context.beginPath();
            for (const [tileX, tileY] of floorTiles) {
                const x = baseX + tileX * xStepX + tileY * zStepX;
                const y = baseY + tileX * xStepY + tileY * zStepY;
                context.moveTo(x, y);
                context.lineTo(x + xStepX, y + xStepY);
                context.lineTo(x + xStepX + zStepX, y + xStepY + zStepY);
                context.lineTo(x + zStepX, y + zStepY);
                context.closePath();
            }

            context.fillStyle = '#ffffff';
            context.fill('nonzero');

            // Expand the walkable silhouette by the actual divider thickness.
            // This keeps light on the contour itself while stopping it just
            // beyond the outside masonry into the black void.
            const xStepLength = Math.hypot(xStepX, xStepY);
            const zStepLength = Math.hypot(zStepX, zStepY);
            context.lineWidth = wallThickness * Math.max(
                xStepLength, zStepLength
            ) / tileSize;
            context.lineJoin = 'miter';
            context.strokeStyle = '#ffffff';
            if (context.lineWidth > 0) context.stroke();

            dungeonMaskTexture.needsUpdate = true;
        }

        function getShadowSilhouette(caster) {
            const frame = caster?.userData?.shadowFrame;
            const material = Array.isArray(caster?.material)
                ? caster.material[0]
                : caster?.material;
            const image = material?.map?.image;
            if (!frame || !image || !Number.isFinite(frame.x) ||
                !Number.isFinite(frame.y) || !Number.isFinite(frame.w) ||
                !Number.isFinite(frame.h) || frame.w <= 0 || frame.h <= 0) {
                return null;
            }

            let cached = shadowSilhouettes.get(caster);
            if (!cached || cached.image !== image) {
                const canvas = root.document.createElement('canvas');
                const occlusionCanvas = root.document.createElement('canvas');
                cached = {
                    image, canvas, context: canvas.getContext('2d'),
                    occlusionCanvas,
                    occlusionContext: occlusionCanvas.getContext('2d'),
                    key: '', bottomPaddingRatio: 0
                };
                if (!cached.context || !cached.occlusionContext) return null;
                shadowSilhouettes.set(caster, cached);
            }
            if (cached.canvas.width !== frame.w || cached.canvas.height !== frame.h) {
                cached.canvas.width = frame.w;
                cached.canvas.height = frame.h;
                cached.context = cached.canvas.getContext('2d');
                cached.occlusionCanvas.width = frame.w;
                cached.occlusionCanvas.height = frame.h;
                cached.occlusionContext = cached.occlusionCanvas.getContext('2d');
                if (!cached.context || !cached.occlusionContext) return null;
                cached.key = '';
            }

            const frameKey = [frame.x, frame.y, frame.w, frame.h].join(':');
            if (cached.key !== frameKey) {
                const context = cached.context;
                context.clearRect(0, 0, frame.w, frame.h);
                context.globalCompositeOperation = 'source-over';
                context.globalAlpha = 1;
                cached.occlusionContext.clearRect(0, 0, frame.w, frame.h);
                cached.occlusionContext.drawImage(
                    image,
                    frame.x, frame.y, frame.w, frame.h,
                    0, 0, frame.w, frame.h
                );
                context.drawImage(
                    image,
                    frame.x, frame.y, frame.w, frame.h,
                    0, 0, frame.w, frame.h
                );

                // Atlas cells may have transparent padding below the feet.
                // Read it once per animation frame so the visible silhouette
                // starts exactly at the ground anchor when the shadow is drawn.
                cached.bottomPaddingRatio = 0;
                try {
                    const pixels = context.getImageData(0, 0, frame.w, frame.h).data;
                    let lastVisibleRow = -1;
                    for (let y = frame.h - 1; y >= 0 && lastVisibleRow < 0; y--) {
                        const rowOffset = y * frame.w * 4;
                        for (let x = 0; x < frame.w; x++) {
                            if (pixels[rowOffset + x * 4 + 3] > 8) {
                                lastVisibleRow = y;
                                break;
                            }
                        }
                    }
                    if (lastVisibleRow >= 0) {
                        cached.bottomPaddingRatio =
                            (frame.h - lastVisibleRow - 1) / frame.h;
                    }
                } catch (error) {
                    // Retain zero offset if browser pixel readback is unavailable.
                }

                // Preserve the exact alpha silhouette of the displayed atlas
                // frame, tint it black, then fade its far end into the floor.
                context.globalCompositeOperation = 'source-in';
                context.fillStyle = '#000000';
                context.fillRect(0, 0, frame.w, frame.h);
                context.globalCompositeOperation = 'destination-in';
                const fade = context.createLinearGradient(0, 0, 0, frame.h);
                fade.addColorStop(0, 'rgba(255,255,255,0.02)');
                fade.addColorStop(0.14, 'rgba(255,255,255,0.12)');
                fade.addColorStop(0.38, 'rgba(255,255,255,0.40)');
                fade.addColorStop(0.65, 'rgba(255,255,255,0.72)');
                fade.addColorStop(0.88, 'rgba(255,255,255,0.92)');
                fade.addColorStop(1, 'rgba(255,255,255,1.0)');
                context.fillStyle = fade;
                context.fillRect(0, 0, frame.w, frame.h);
                context.globalCompositeOperation = 'source-over';
                cached.key = frameKey;
            }
            return cached;
        }

        function drawCharacterShadows(elapsedMs, viewWidth, viewHeight) {
            const width = shadowMaskCanvas.width;
            const height = shadowMaskCanvas.height;
            const context = shadowMaskContext;
            context.setTransform(1, 0, 0, 1, 0, 0);
            context.globalCompositeOperation = 'source-over';
            context.globalAlpha = 1;
            context.clearRect(0, 0, width, height);
            context.imageSmoothingEnabled = false;

            if (!sources.length || !shadowCasters.length) {
                shadowMaskTexture.needsUpdate = true;
                return;
            }

            const pixelsPerWorldX = width / viewWidth;
            const pixelsPerWorldY = height / viewHeight;
            for (const caster of shadowCasters) {
                const anchor = caster?.userData?.shadowAnchor;
                const silhouette = getShadowSilhouette(caster);
                if (!anchor || !silhouette) continue;

                shadowCasterProjected.copy(anchor).project(camera);
                if (shadowCasterProjected.z < -1 || shadowCasterProjected.z > 1) continue;
                const anchorX = (shadowCasterProjected.x * 0.5 + 0.5) * width;
                const anchorY = (0.5 - shadowCasterProjected.y * 0.5) * height;

                const geometry = caster.geometry?.parameters || {};
                const casterScaleX = Number.isFinite(caster.scale?.x)
                    ? Math.abs(caster.scale.x)
                    : 1;
                const casterScaleY = Number.isFinite(caster.scale?.y)
                    ? Math.abs(caster.scale.y)
                    : 1;
                const spriteWidth = (geometry.width || silhouette.canvas.width) *
                    casterScaleX * pixelsPerWorldX;
                const spriteHeight = (geometry.height || silhouette.canvas.height) *
                    casterScaleY * pixelsPerWorldY;
                if (spriteWidth <= 0 || spriteHeight <= 0) continue;

                for (const source of sources) {
                    const light = source.glowPosition;
                    if (!light) continue;

                    const worldDx = anchor.x - light.x;
                    const worldDz = anchor.z - light.z;
                    const distance = Math.hypot(worldDx, worldDz);
                    const radius = source.glowSizeWorld || CONFIG.CORRIDOR_GLOW_SIZE_WORLD;
                    if (!Number.isFinite(distance) || distance >= radius) continue;

                    // Project the emitter onto the floor plane for direction.
                    // Its physical height controls brightness, not an artificial
                    // screen-space vertical offset of the ground shadow.
                    shadowSourceFloor.set(light.x, anchor.y, light.z);
                    shadowSourceProjected.copy(shadowSourceFloor).project(camera);
                    if (shadowSourceProjected.z < -1 || shadowSourceProjected.z > 1) continue;
                    const sourceX = (shadowSourceProjected.x * 0.5 + 0.5) * width;
                    const sourceY = (0.5 - shadowSourceProjected.y * 0.5) * height;
                    const directionX = anchorX - sourceX;
                    const directionY = anchorY - sourceY;
                    if (Math.hypot(directionX, directionY) < 0.5) continue;

                    // A torch only casts a visible shadow while its light reaches
                    // the character. Each source contributes its own fading copy.
                    const distanceProgress = Math.min(1, distance / radius);
                    const fadeProgress = Math.min(1, Math.max(0,
                        (distanceProgress - CONFIG.SHADOW_FULL_STRENGTH_RANGE) /
                        (1 - CONFIG.SHADOW_FULL_STRENGTH_RANGE)
                    ));
                    const fadeCurve = 1 - fadeProgress * fadeProgress * (3 - 2 * fadeProgress);
                    const strength = Math.min(
                        CONFIG.SHADOW_MAX_STRENGTH,
                        fadeCurve * flickerFor(source, elapsedMs) * CONFIG.SHADOW_MAX_STRENGTH
                    );
                    if (strength < 0.012) continue;

                    const distanceScale = CONFIG.SHADOW_LENGTH_MIN +
                        (CONFIG.SHADOW_LENGTH_MAX - CONFIG.SHADOW_LENGTH_MIN) *
                        distanceProgress;
                    const shadowLength = spriteHeight * distanceScale;
                    const shadowWidth = spriteWidth * CONFIG.SHADOW_WIDTH_SCALE;
                    const angle = Math.atan2(directionX, -directionY);

                    context.save();
                    // Nudge the whole shadow centre a couple of mask pixels
                    // upward to balance the different upper/lower light views.
                    context.translate(anchorX, anchorY - CONFIG.SHADOW_ORIGIN_LIFT_PX);
                    context.rotate(angle);
                    context.globalAlpha = strength;
                    context.drawImage(
                        silhouette.canvas,
                        -shadowWidth / 2,
                        -shadowLength + silhouette.bottomPaddingRatio * shadowLength +
                            CONFIG.SHADOW_FOOT_OVERLAP_PX,
                        shadowWidth,
                        shadowLength
                    );
                    context.restore();
                }
            }

            shadowMaskTexture.needsUpdate = true;
        }

        function drawGodRayMask(elapsedMs, viewWidth, viewHeight) {
            const width = rayMaskCanvas.width;
            const height = rayMaskCanvas.height;
            const context = rayMaskContext;
            context.setTransform(1, 0, 0, 1, 0, 0);
            context.globalCompositeOperation = 'source-over';
            context.globalAlpha = 1;
            context.clearRect(0, 0, width, height);
            context.imageSmoothingEnabled = true;

            const pixelsPerWorldX = width / viewWidth;
            for (const source of sources) {
                const origin = source.glowPosition;
                const direction = source.wallSide === 'north' ||
                    source.wallSide === 'top'
                    ? { x: 0, z: 1 }
                    : source.wallSide === 'south'
                        ? { x: 0, z: -1 }
                        : source.wallSide === 'left'
                            ? { x: 1, z: 0 }
                            : source.wallSide === 'right'
                                ? { x: -1, z: 0 }
                                : null;
                if (!origin || !direction) continue;

                raySourceProjected.copy(origin).project(camera);
                const rayLengthWorld = Math.min(
                    CONFIG.RAY_LENGTH_WORLD,
                    (source.glowSizeWorld || CONFIG.RAY_LENGTH_WORLD) * 1.25
                );
                rayEndpointWorld.set(
                    origin.x + direction.x * rayLengthWorld,
                    origin.y,
                    origin.z + direction.z * rayLengthWorld
                );
                rayEndpointProjected.copy(rayEndpointWorld).project(camera);
                if (raySourceProjected.z < -1 || raySourceProjected.z > 1 ||
                    rayEndpointProjected.z < -1 || rayEndpointProjected.z > 1) continue;

                const startX = (raySourceProjected.x * 0.5 + 0.5) * width;
                const startY = (0.5 - raySourceProjected.y * 0.5) * height;
                const endX = (rayEndpointProjected.x * 0.5 + 0.5) * width;
                const endY = (0.5 - rayEndpointProjected.y * 0.5) * height;
                const deltaX = endX - startX;
                const deltaY = endY - startY;
                const length = Math.hypot(deltaX, deltaY);
                if (length < 2) continue;

                const normalX = -deltaY / length;
                const normalY = deltaX / length;
                const baseHalfWidth = tileSize * CONFIG.RAY_BASE_WIDTH_TILES *
                    pixelsPerWorldX;
                const phase = Number.isFinite(source.flickerPhaseA)
                    ? source.flickerPhaseA
                    : (source.phaseMs || 0) * 0.001;
                const flicker = flickerFor(source, elapsedMs);
                const pulse = 0.94 + Math.sin(elapsedMs * 0.00072 + phase) * 0.06;
                const halfWidth = baseHalfWidth * pulse;

                // Build a soft volumetric shaft from short tapered slices. Each
                // slice fades across its width as well as along the beam, avoiding
                // the hard-edged bright ribbon produced by a single filled polygon.
                function paintBeam(spread, widthScale, alphaScale, phaseShift) {
                    const beamHalfWidth = halfWidth * widthScale;
                    const startHalfWidth = Math.max(0.8, beamHalfWidth * 0.035);
                    const segments = 18;
                    const drift = Math.sin(elapsedMs * 0.00031 + phase + phaseShift) *
                        baseHalfWidth * 0.035;

                    function centerAt(t) {
                        const ripple = Math.sin(
                            elapsedMs * 0.00043 + phase + phaseShift + t * 3.1
                        ) * baseHalfWidth * 0.025 * t;
                        const sideShift = drift * t + ripple;
                        return {
                            x: startX + deltaX * (t + spread) + normalX * sideShift,
                            y: startY + deltaY * (t + spread) + normalY * sideShift
                        };
                    }

                    for (let segment = 0; segment < segments; segment++) {
                        const t0 = segment / segments;
                        const t1 = (segment + 1) / segments;
                        const tm = (t0 + t1) * 0.5;
                        const c0 = centerAt(t0);
                        const c1 = centerAt(t1);
                        const width0 = startHalfWidth +
                            (beamHalfWidth - startHalfWidth) * Math.pow(t0, 0.82);
                        const width1 = startHalfWidth +
                            (beamHalfWidth - startHalfWidth) * Math.pow(t1, 0.82);
                        const center = centerAt(tm);
                        const acrossWidth = (width0 + width1) * 0.5;

                        context.beginPath();
                        context.moveTo(c0.x + normalX * width0, c0.y + normalY * width0);
                        context.lineTo(c1.x + normalX * width1, c1.y + normalY * width1);
                        context.lineTo(c1.x - normalX * width1, c1.y - normalY * width1);
                        context.lineTo(c0.x - normalX * width0, c0.y - normalY * width0);
                        context.closePath();

                        const edgeX = center.x + normalX * acrossWidth;
                        const edgeY = center.y + normalY * acrossWidth;
                        const otherEdgeX = center.x - normalX * acrossWidth;
                        const otherEdgeY = center.y - normalY * acrossWidth;
                        const across = context.createLinearGradient(
                            edgeX, edgeY, otherEdgeX, otherEdgeY
                        );
                        across.addColorStop(0.00, 'rgba(255,255,255,0.0)');
                        across.addColorStop(0.20, 'rgba(255,255,255,0.035)');
                        across.addColorStop(0.50, 'rgba(255,255,255,0.30)');
                        across.addColorStop(0.80, 'rgba(255,255,255,0.035)');
                        across.addColorStop(1.00, 'rgba(255,255,255,0.0)');

                        const lengthFade = Math.pow(1 - tm, 0.72);
                        const shimmer = 0.94 + Math.sin(
                            elapsedMs * 0.0011 + phase + tm * 7 + phaseShift
                        ) * 0.06;
                        context.globalAlpha = Math.min(
                            1, flicker * alphaScale * lengthFade * shimmer
                        );
                        context.fillStyle = across;
                        context.fill();
                    }
                }

                context.globalCompositeOperation = 'lighter';
                paintBeam(0.000, 1.00, 0.48, 0.0);
                paintBeam(-0.010, 0.58, 0.20, 1.7);
                paintBeam(0.009, 0.42, 0.14, 3.1);
            }

            // Cut the light with the exact transformed billboard quad. Projecting
            // its four real 3D corners accounts for camera pitch, sprite scale and
            // mirroring; the previous estimated screen rectangle could drift away
            // from the visible atlas frame.
            context.globalCompositeOperation = 'destination-out';
            context.globalAlpha = 1;
            context.imageSmoothingEnabled = false;
            for (const caster of shadowCasters) {
                const silhouette = getShadowSilhouette(caster);
                const frame = caster?.userData?.shadowFrame;
                const geometry = caster?.geometry?.parameters || {};
                if (!silhouette?.occlusionCanvas || !frame || !caster?.position ||
                    !geometry.width || !geometry.height) continue;

                caster.updateWorldMatrix(true, false);
                const halfWidth = geometry.width / 2;
                const halfHeight = geometry.height / 2;
                rayOcclusionTopLeft.set(-halfWidth, halfHeight, 0)
                    .applyMatrix4(caster.matrixWorld).project(camera);
                rayOcclusionTopRight.set(halfWidth, halfHeight, 0)
                    .applyMatrix4(caster.matrixWorld).project(camera);
                rayOcclusionBottomLeft.set(-halfWidth, -halfHeight, 0)
                    .applyMatrix4(caster.matrixWorld).project(camera);
                rayOcclusionBottomRight.set(halfWidth, -halfHeight, 0)
                    .applyMatrix4(caster.matrixWorld).project(camera);

                if (rayOcclusionTopLeft.z < -1 || rayOcclusionTopLeft.z > 1 ||
                    rayOcclusionTopRight.z < -1 || rayOcclusionTopRight.z > 1 ||
                    rayOcclusionBottomLeft.z < -1 || rayOcclusionBottomLeft.z > 1 ||
                    rayOcclusionBottomRight.z < -1 || rayOcclusionBottomRight.z > 1) continue;

                const toMaskX = point => (point.x * 0.5 + 0.5) * width;
                const toMaskY = point => (0.5 - point.y * 0.5) * height;
                let imageTopLeft = rayOcclusionTopLeft;
                let imageTopRight = rayOcclusionTopRight;
                let imageBottomLeft = rayOcclusionBottomLeft;
                if (caster.scale?.x < 0) {
                    imageTopLeft = rayOcclusionTopRight;
                    imageTopRight = rayOcclusionTopLeft;
                    imageBottomLeft = rayOcclusionBottomRight;
                }

                const x0 = toMaskX(imageTopLeft);
                const y0 = toMaskY(imageTopLeft);
                const x1 = toMaskX(imageTopRight);
                const y1 = toMaskY(imageTopRight);
                const x2 = toMaskX(imageBottomLeft);
                const y2 = toMaskY(imageBottomLeft);
                const frameWidth = frame.w;
                const frameHeight = frame.h;
                const transformA = (x1 - x0) / frameWidth;
                const transformB = (y1 - y0) / frameWidth;
                const transformC = (x2 - x0) / frameHeight;
                const transformD = (y2 - y0) / frameHeight;

                context.save();
                context.setTransform(
                    transformA, transformB, transformC, transformD, x0, y0
                );
                context.drawImage(
                    silhouette.occlusionCanvas,
                    0, 0, frameWidth, frameHeight
                );
                context.restore();
            }

            context.setTransform(1, 0, 0, 1, 0, 0);
            context.globalCompositeOperation = 'source-over';
            context.globalAlpha = 1;
            rayMaskTexture.needsUpdate = true;
        }

        function drawLightMask        function drawLightMask(elapsedMs, viewWidth, viewHeight) {
            resizeLightMask(viewWidth, viewHeight);
            drawDungeonMask(viewWidth, viewHeight);

            const width = lightMaskCanvas.width;
            const height = lightMaskCanvas.height;
            const context = lightMaskContext;
            context.globalCompositeOperation = 'source-over';
            context.globalAlpha = 1;
            context.fillStyle = '#000000';
            context.fillRect(0, 0, width, height);

            for (const source of sources) {
                if (!source.glowPosition) continue;
                projectedPosition.copy(source.glowPosition).project(camera);
                if (projectedPosition.z < -1 || projectedPosition.z > 1) continue;

                const size = (source.glowSizeWorld || CONFIG.CORRIDOR_GLOW_SIZE_WORLD) *
                    flickerFor(source, elapsedMs);
                const radiusX = size * width / viewWidth;
                const radiusY = size * height / viewHeight;
                if (!Number.isFinite(radiusX) || !Number.isFinite(radiusY) ||
                    radiusX <= 0 || radiusY <= 0) continue;

                const centerX = (projectedPosition.x * 0.5 + 0.5) * width;
                const centerY = (0.5 - projectedPosition.y * 0.5) * height;

                context.save();
                context.translate(centerX, centerY);
                context.scale(radiusX, radiusY);
                const gradient = context.createRadialGradient(0, 0, 0, 0, 0, 1);
                for (const [offset, coverage] of LIGHT_MASK_STOPS) {
                    gradient.addColorStop(offset, 'rgba(255,255,255,' + coverage + ')');
                }
                context.fillStyle = gradient;
                context.fillRect(-1, -1, 2, 2);
                context.restore();
            }

            // Low-resolution nearest filtering keeps the reveal pixelated without
            // running a many-light loop in every full-resolution GPU fragment.
            lightMaskTexture.needsUpdate = true;
        }

        function setSources(nextSources) {
            sources = Array.isArray(nextSources) ? nextSources.slice() : [];

            if (glowMesh) {
                scene.remove(glowMesh);
                glowMesh.geometry.dispose();
                glowMesh = null;
            }
            if (!sources.length) return;

            glowMesh = new THREE.InstancedMesh(
                new THREE.PlaneGeometry(1, 1),
                glowMaterial,
                sources.length
            );
            glowMesh.name = 'Instanced pixelated torch halos';
            glowMesh.renderOrder = glowRenderOrder;
            glowMesh.frustumCulled = false;
            glowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            scene.add(glowMesh);

        }

        function setShadowCasters(nextCasters) {
            shadowCasters = Array.isArray(nextCasters) ? nextCasters.slice() : [];
        }

        function update(elapsedMs, viewWidth, viewHeight) {
            const width = Math.max(1, Number(viewWidth) || 1);
            const height = Math.max(1, Number(viewHeight) || 1);

            camera.updateMatrixWorld(true);
            camera.getWorldDirection(cameraForward);
            overlayPosition.copy(camera.position)
                .addScaledVector(cameraForward, CONFIG.OVERLAY_DISTANCE);

            darknessMesh.position.copy(overlayPosition);
            darknessMesh.quaternion.copy(camera.quaternion);
            darknessMesh.scale.set(width, height, 1);
            shadowMesh.position.copy(overlayPosition);
            shadowMesh.quaternion.copy(camera.quaternion);
            shadowMesh.scale.set(width, height, 1);
            rayMesh.position.copy(overlayPosition);
            rayMesh.quaternion.copy(camera.quaternion);
            rayMesh.scale.set(width, height, 1);
            drawLightMask(elapsedMs, width, height);
            drawCharacterShadows(elapsedMs, width, height);
            drawGodRayMask(elapsedMs, width, height);

            if (!glowMesh) return;

            glowMesh.position.copy(overlayPosition);
            glowMesh.quaternion.copy(camera.quaternion);

            for (let index = 0; index < sources.length; index++) {
                const source = sources[index];
                const position = source.glowPosition;
                if (!position) {
                    instanceTransform.position.set(0, 0, 0);
                    instanceTransform.scale.set(0.001, 0.001, 1);
                    instanceTransform.updateMatrix();
                    glowMesh.setMatrixAt(index, instanceTransform.matrix);
                    continue;
                }

                projectedPosition.copy(position).project(camera);
                if (projectedPosition.z < -1 || projectedPosition.z > 1) {
                    instanceTransform.position.set(0, 0, 0);
                    instanceTransform.scale.set(0.001, 0.001, 1);
                } else {
                    const size = (source.glowSizeWorld || CONFIG.CORRIDOR_GLOW_SIZE_WORLD) *
                        flickerFor(source, elapsedMs);

                    instanceTransform.position.set(
                        projectedPosition.x * width / 2,
                        projectedPosition.y * height / 2,
                        0
                    );
                    // Keep the central warm body and core at their old world size.
                    instanceTransform.scale.set(
                        size * CONFIG.GLOW_OUTER_SCALE,
                        size * CONFIG.GLOW_OUTER_SCALE,
                        1
                    );
                }

                instanceTransform.updateMatrix();
                glowMesh.setMatrixAt(index, instanceTransform.matrix);
            }

            glowMesh.instanceMatrix.needsUpdate = true;


        }

        function dispose() {
            scene.remove(darknessMesh);
            darknessMesh.geometry.dispose();
            darknessMaterial.dispose();
            lightMaskTexture.dispose();
            dungeonMaskTexture.dispose();
            scene.remove(shadowMesh);
            shadowMesh.geometry.dispose();
            shadowMaterial.dispose();
            shadowMaskTexture.dispose();
            scene.remove(rayMesh);
            rayMesh.geometry.dispose();
            rayMaterial.dispose();
            rayMaskTexture.dispose();
            if (glowMesh) {
                scene.remove(glowMesh);
                glowMesh.geometry.dispose();
                glowMesh = null;
            }
            glowMaterial.dispose();
            sources = [];
            shadowCasters = [];
        }

        return Object.freeze({ setSources, setShadowCasters, update, dispose });
    }

    const api = Object.freeze({ CONFIG, create });
    root.DungeonLighting = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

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
        const shadowRenderOrder = Number.isFinite(options.shadowRenderOrder)
            ? options.shadowRenderOrder
            : Math.max(darknessRenderOrder + 0.2, glowRenderOrder + 0.1);
        // Mobile profiles may update the CPU-generated lighting masks less
        // often than the scene itself. Zero preserves the original every-frame path.
        const maskUpdateIntervalMs = Number.isFinite(options.maskUpdateIntervalMs)
            ? Math.max(0, options.maskUpdateIntervalMs)
            : 0;
        let lastMaskUpdateAtMs = -Infinity;

        const floorGrid = options.floorGrid;
        const windowCutouts = Array.isArray(options.windowCutouts) ? options.windowCutouts : [];
        const coverageRegions = Array.isArray(options.coverageRegions)
            ? options.coverageRegions.filter(region =>
                region?.style === 'gothic-arch' &&
                [region.startX, region.endX, region.wallStart, region.wallFaceEnd]
                    .every(Number.isFinite)
            )
            : [];
        const coveragePlaneY = Number.isFinite(options.coveragePlaneY)
            ? options.coveragePlaneY
            : 0;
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

        // Keep the static tile silhouette as a native path. Each frame only
        // applies the current camera transform instead of issuing thousands
        // of JavaScript path commands for the same floor cells.
        const floorMaskPath = typeof root.Path2D === 'function'
            ? new root.Path2D()
            : null;
        if (floorMaskPath) {
            for (const [tileX, tileY] of floorTiles) {
                floorMaskPath.rect(tileX, tileY, 1, 1);
            }
        }

        const lightMaskCanvas = root.document.createElement('canvas');
        const lightMaskContext = lightMaskCanvas.getContext('2d', { alpha: false });
        const dungeonMaskCanvas = root.document.createElement('canvas');
        const dungeonMaskContext = dungeonMaskCanvas.getContext('2d', { alpha: false });
        const shadowMaskCanvas = root.document.createElement('canvas');
        const shadowMaskContext = shadowMaskCanvas.getContext('2d', { alpha: true });
        if (!lightMaskContext || !dungeonMaskContext || !shadowMaskContext) {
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
                '    float darkness = uDarknessOpacity * (1.0 - lightCoverage) * dungeonCoverage;',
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
        darknessMesh.userData.excludeFromBloodReflection = true;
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
        shadowMesh.userData.excludeFromBloodReflection = true;
        scene.add(shadowMesh);

        const cameraForward = new THREE.Vector3();
        const overlayPosition = new THREE.Vector3();
        const projectedPosition = new THREE.Vector3();
        const shadowCasterProjected = new THREE.Vector3();
        const shadowSourceProjected = new THREE.Vector3();
        const shadowSourceFloor = new THREE.Vector3();
        const floorOriginWorld = new THREE.Vector3(0, 0, 0);
        const floorXWorld = new THREE.Vector3(tileSize, 0, 0);
        const floorZWorld = new THREE.Vector3(0, 0, tileSize);
        const floorOriginProjected = new THREE.Vector3();
        const floorXProjected = new THREE.Vector3();
        const floorZProjected = new THREE.Vector3();
        const gothicWindowProjectedPoint = new THREE.Vector3();
        const dungeonMaskCameraState = new Float64Array(32);
        let dungeonMaskCacheValid = false;
        let dungeonMaskViewWidth = 0;
        let dungeonMaskViewHeight = 0;
        let dungeonMaskWindowCutoutCount = -1;
        let dungeonMaskCoverageRegionCount = -1;
        const instanceTransform = new THREE.Object3D();
        let glowMesh = null;
        let sources = [];
        let torchGlowSources = [];
        let shadowCasters = [];
        const registeredCharacters = new Map();
        const registeredShadowCasters = new Set();
        const shadowSilhouettesByImage = new WeakMap();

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
                lightMaskTexture.needsUpdate = true;
                dungeonMaskTexture.needsUpdate = true;
                shadowMaskTexture.needsUpdate = true;
                dungeonMaskCacheValid = false;
            }
        }

        function flickerFor(source, elapsedMs) {
            if (source.steady === true) return 1;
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
            const worldElements = camera.matrixWorld.elements;
            const projectionElements = camera.projectionMatrix.elements;
            if (dungeonMaskCacheValid &&
                dungeonMaskViewWidth === viewWidth &&
                dungeonMaskViewHeight === viewHeight &&
                dungeonMaskWindowCutoutCount === windowCutouts.length &&
                dungeonMaskCoverageRegionCount === coverageRegions.length) {
                let unchanged = true;
                for (let index = 0; index < 16; index++) {
                    if (dungeonMaskCameraState[index] !== worldElements[index] ||
                        dungeonMaskCameraState[index + 16] !== projectionElements[index]) {
                        unchanged = false;
                        break;
                    }
                }
                if (unchanged) return;
            }

            const width = dungeonMaskCanvas.width;
            const height = dungeonMaskCanvas.height;
            const context = dungeonMaskContext;
            context.globalCompositeOperation = 'source-over';
            context.globalAlpha = 1;
            context.fillStyle = '#000000';
            context.fillRect(0, 0, width, height);

            // An orthographic camera maps the floor plane linearly. Project the
            // origin and the two tile axes once, then transform the cached floor
            // path into screen space for this camera position.
            floorOriginProjected.copy(floorOriginWorld).project(camera);
            floorXProjected.copy(floorXWorld).project(camera).sub(floorOriginProjected);
            floorZProjected.copy(floorZWorld).project(camera).sub(floorOriginProjected);

            const baseX = (floorOriginProjected.x * 0.5 + 0.5) * width;
            const baseY = (0.5 - floorOriginProjected.y * 0.5) * height;
            const xStepX = floorXProjected.x * width * 0.5;
            const xStepY = -floorXProjected.y * height * 0.5;
            const zStepX = floorZProjected.x * width * 0.5;
            const zStepY = -floorZProjected.y * height * 0.5;

            let projectedPath = null;
            if (floorMaskPath && typeof root.DOMMatrix === 'function') {
                try {
                    projectedPath = new root.Path2D();
                    projectedPath.addPath(
                        floorMaskPath,
                        new root.DOMMatrix([
                            xStepX, xStepY, zStepX, zStepY, baseX, baseY
                        ])
                    );
                } catch (error) {
                    projectedPath = null;
                }
            }

            context.fillStyle = '#ffffff';
            if (projectedPath) {
                context.fill(projectedPath, 'nonzero');
            } else {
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
                context.fill('nonzero');
            }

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
            if (context.lineWidth > 0) {
                if (projectedPath) context.stroke(projectedPath);
                else context.stroke();
            }

            // Gothic wall faces extend outside the topmost room's walkable
            // footprint. Add their exact rectangles so the same mask applies
            // the configured 85% darkness and reveals nearby torch light.
            context.fillStyle = '#ffffff';
            for (const region of coverageRegions) {
                const corners = [
                    [region.startX, region.wallStart],
                    [region.endX, region.wallStart],
                    [region.endX, region.wallFaceEnd],
                    [region.startX, region.wallFaceEnd]
                ];
                context.beginPath();
                for (let index = 0; index < corners.length; index++) {
                    const [worldX, worldZ] = corners[index];
                    gothicWindowProjectedPoint
                        .set(worldX, coveragePlaneY, worldZ)
                        .project(camera);
                    const x = (gothicWindowProjectedPoint.x * 0.5 + 0.5) * width;
                    const y = (0.5 - gothicWindowProjectedPoint.y * 0.5) * height;
                    if (index === 0) context.moveTo(x, y);
                    else context.lineTo(x, y);
                }
                context.closePath();
                context.fill();
            }

            // Clear only the curved Gothic opening from the dungeon coverage mask.
            context.globalCompositeOperation = 'source-over';
            context.fillStyle = '#000000';
            for (const cutout of windowCutouts) {
                if (!Array.isArray(cutout.points) || cutout.points.length < 3) continue;
                context.beginPath();
                for (let index = 0; index < cutout.points.length; index++) {
                    const vertex = cutout.points[index];
                    gothicWindowProjectedPoint
                        .set(vertex.x, coveragePlaneY, vertex.z)
                        .project(camera);
                    const x = (gothicWindowProjectedPoint.x * 0.5 + 0.5) * width;
                    const y = (0.5 - gothicWindowProjectedPoint.y * 0.5) * height;
                    if (index === 0) context.moveTo(x, y);
                    else context.lineTo(x, y);
                }
                context.closePath();
                context.fill();
            }

            dungeonMaskTexture.needsUpdate = true;
            for (let index = 0; index < 16; index++) {
                dungeonMaskCameraState[index] = worldElements[index];
                dungeonMaskCameraState[index + 16] = projectionElements[index];
            }
            dungeonMaskViewWidth = viewWidth;
            dungeonMaskViewHeight = viewHeight;
            dungeonMaskWindowCutoutCount = windowCutouts.length;
            dungeonMaskCoverageRegionCount = coverageRegions.length;
            dungeonMaskCacheValid = true;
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

            // Every character using the same atlas frame has an identical
            // silhouette. Share its canvas across casters instead of reading
            // and rebuilding the same alpha mask once per character.
            let imageCache = shadowSilhouettesByImage.get(image);
            if (!imageCache) {
                imageCache = new Map();
                shadowSilhouettesByImage.set(image, imageCache);
            }

            const frameKey = [frame.x, frame.y, frame.w, frame.h].join(':');
            const existing = imageCache.get(frameKey);
            if (existing) return existing;

            const canvas = root.document.createElement('canvas');
            canvas.width = frame.w;
            canvas.height = frame.h;
            const context = canvas.getContext('2d');
            if (!context) return null;

            const cached = {
                image,
                canvas,
                bottomPaddingRatio: 0
            };
            context.clearRect(0, 0, frame.w, frame.h);
            context.globalCompositeOperation = 'source-over';
            context.globalAlpha = 1;
            context.drawImage(
                image,
                frame.x, frame.y, frame.w, frame.h,
                0, 0, frame.w, frame.h
            );

            // Atlas cells may have transparent padding below the feet.
            // Read the alpha edge only once for each unique atlas frame.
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

            // Preserve the exact alpha silhouette, tint it black, then fade
            // its far end into the floor.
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

            imageCache.set(frameKey, cached);
            return cached;
        }

        function buildShadowConvexHull(points) {
            if (points.length < 3) return points;
            const sorted = points.slice().sort((a, b) =>
                a.x - b.x || a.y - b.y
            );
            const cross = (origin, a, b) =>
                (a.x - origin.x) * (b.y - origin.y) -
                (a.y - origin.y) * (b.x - origin.x);
            const lower = [];
            for (const point of sorted) {
                while (lower.length >= 2 &&
                    cross(lower[lower.length - 2], lower[lower.length - 1], point) <= 0) {
                    lower.pop();
                }
                lower.push(point);
            }
            const upper = [];
            for (let index = sorted.length - 1; index >= 0; index--) {
                const point = sorted[index];
                while (upper.length >= 2 &&
                    cross(upper[upper.length - 2], upper[upper.length - 1], point) <= 0) {
                    upper.pop();
                }
                upper.push(point);
            }
            lower.pop();
            upper.pop();
            return lower.concat(upper);
        }

        function drawVerticalWallColumnShadow(
            caster, anchor, source, flicker, distanceProgress,
            strength, width, height
        ) {
            const profile = caster.userData?.shadowColumnProfile;
            if (!Array.isArray(profile) || profile.length < 2) return;
            const light = source.glowPosition;
            if (!light || !Number.isFinite(light.y)) return;

            // The upper-wall surface is the XZ plane. The half-cylinder's
            // cross-section is X/Y and its long axis follows Z.
            const baseY = anchor.y;
            // Let the flame's own low-amplitude flicker move the effective
            // point source. Its visibility/falloff is handled separately so
            // this motion cannot switch the entire shadow off at a range edge.
            const pulse = Math.max(-0.4, Math.min(0.4, (flicker - 1) * 10));
            const lightX = light.x + pulse * 1.8;
            const lightY = light.y + pulse * 4.0;
            const lightZ = light.z - pulse * 5.5;
            if (light.y <= baseY + 0.5) return;

            const columnCenterX = anchor.x;
            const columnCenterZ = anchor.z;
            const middleRing = profile[Math.floor(profile.length / 2)];
            if (!middleRing || middleRing.radiusX <= 0 || middleRing.radiusY <= 0) return;

            // A cylinder is split into a lit and an unlit half by the surface
            // normal. For a side torch, this boundary crosses the centreline
            // of the circular section (angle 0 for a purely lateral light).
            // Only the unlit half is allowed to cast this column's wall shadow.
            const columnLightDirectionX = lightX - columnCenterX;
            const columnLightDirectionY = lightY - baseY;
            const normalLightX = columnLightDirectionX / middleRing.radiusX;
            const normalLightY = columnLightDirectionY / middleRing.radiusY;
            if (Math.hypot(normalLightX, normalLightY) < 0.0001) return;

            let boundaryAngle = Math.atan2(-normalLightY, normalLightX);
            if (boundaryAngle > Math.PI / 2) boundaryAngle -= Math.PI;
            if (boundaryAngle < -Math.PI / 2) boundaryAngle += Math.PI;

            const shadowPoints = [];
            const columnScreenPoints = [];
            const angleSegments = 32;
            const configuredHeightScale = Number.isFinite(
                caster.userData?.shadowProjectionHeightScale
            )
                ? Math.max(0.18, Math.min(0.62,
                    caster.userData.shadowProjectionHeightScale
                ))
                : 0.32;
            const effectiveProjectionHeightScale = configuredHeightScale *
                (1 + pulse * 0.10);

            const pushProjected = (target, worldX, worldY, worldZ) => {
                shadowCasterProjected.set(worldX, worldY, worldZ).project(camera);
                if (shadowCasterProjected.z < -1 || shadowCasterProjected.z > 1) return;
                target.push({
                    x: (shadowCasterProjected.x * 0.5 + 0.5) * width,
                    y: (0.5 - shadowCasterProjected.y * 0.5) * height
                });
            };

            const projectCylinderSurfaceToWall = (ring, angle) => {
                const objectX = columnCenterX + ring.radiusX * Math.sin(angle);
                const objectY = baseY + ring.radiusY * Math.cos(angle);
                const shadowObjectY = baseY +
                    (objectY - baseY) * effectiveProjectionHeightScale;
                const verticalSpan = lightY - shadowObjectY;
                if (verticalSpan <= 0.05) return null;
                const rayScale = (lightY - baseY) / verticalSpan;
                if (!Number.isFinite(rayScale) || rayScale < 1) return null;
                return {
                    x: lightX + (objectX - lightX) * rayScale,
                    z: lightZ + (ring.z + columnCenterZ - lightZ) * rayScale
                };
            };

            const angles = Array.from(
                { length: angleSegments + 1 },
                (_, index) => -Math.PI / 2 + Math.PI * index / angleSegments
            );
            angles.push(boundaryAngle);
            angles.sort((a, b) => a - b);

            for (const ring of profile) {
                for (let index = 0; index < angles.length; index++) {
                    const angle = angles[index];
                    if (index > 0 && Math.abs(angle - angles[index - 1]) < 1e-6) continue;
                    const sinAngle = Math.sin(angle);
                    const cosAngle = Math.cos(angle);
                    const objectX = columnCenterX + ring.radiusX * sinAngle;
                    const objectY = baseY + ring.radiusY * cosAngle;
                    const objectZ = columnCenterZ + ring.z;

                    // Keep the full visible cylinder silhouette as a cut-out.
                    pushProjected(columnScreenPoints, objectX, objectY, objectZ);

                    // Surface normal of the elliptical half-cylinder section.
                    // Positive dot means lit: it must not contribute to shadow.
                    const facingDot =
                        sinAngle * columnLightDirectionX / ring.radiusX +
                        cosAngle * columnLightDirectionY / ring.radiusY;
                    if (facingDot > 0.0001) continue;

                    const wallPoint = projectCylinderSurfaceToWall(ring, angle);
                    if (wallPoint) {
                        pushProjected(shadowPoints, wallPoint.x, baseY, wallPoint.z);
                    }
                }
            }

            // Start at the FAR contact: the column silhouette support point
            // on the side opposite the torch. The nearest polygon pair can be a
            // different, unrelated corner and leaves the visible tangent gap.
            const initialHull = buildShadowConvexHull(shadowPoints);
            const columnHull = buildShadowConvexHull(columnScreenPoints);
            if (initialHull.length < 3 || columnHull.length < 3) return;

            shadowCasterProjected.set(lightX, baseY, lightZ).project(camera);
            const lightScreenPoint = {
                x: (shadowCasterProjected.x * 0.5 + 0.5) * width,
                y: (0.5 - shadowCasterProjected.y * 0.5) * height
            };
            shadowCasterProjected.set(columnCenterX, baseY, columnCenterZ).project(camera);
            const columnBaseScreenPoint = {
                x: (shadowCasterProjected.x * 0.5 + 0.5) * width,
                y: (0.5 - shadowCasterProjected.y * 0.5) * height
            };
            let shadowDirectionX = columnBaseScreenPoint.x - lightScreenPoint.x;
            let shadowDirectionY = columnBaseScreenPoint.y - lightScreenPoint.y;
            let shadowDirectionLength = Math.hypot(shadowDirectionX, shadowDirectionY);
            if (shadowDirectionLength < 0.001) {
                // A torch directly above the column has no preferred planar
                // direction. Use a deterministic axis rather than toggling out.
                shadowDirectionX = 0;
                shadowDirectionY = 1;
                shadowDirectionLength = 1;
            }
            shadowDirectionX /= shadowDirectionLength;
            shadowDirectionY /= shadowDirectionLength;

            const findSupportPoint = (points, maximize) => {
                let support = points[0];
                let supportProjection = support.x * shadowDirectionX +
                    support.y * shadowDirectionY;
                for (let index = 1; index < points.length; index++) {
                    const point = points[index];
                    const projection = point.x * shadowDirectionX +
                        point.y * shadowDirectionY;
                    if ((maximize && projection > supportProjection) ||
                        (!maximize && projection < supportProjection)) {
                        support = point;
                        supportProjection = projection;
                    }
                }
                return support;
            };

            // The far column edge is the actual shadow origin. Compare it with
            // the shadow hull's entry edge along the same cast direction and
            // bridge only a tiny rasterisation gap.
            const farColumnContact = findSupportPoint(columnHull, true);
            const shadowEntryContact = findSupportPoint(initialHull, false);
            const contactGap =
                (shadowEntryContact.x - farColumnContact.x) * shadowDirectionX +
                (shadowEntryContact.y - farColumnContact.y) * shadowDirectionY;
            const contactExtension = Math.min(1.35, Math.max(0, contactGap));
            const contactPoint = {
                x: farColumnContact.x + shadowDirectionX * contactExtension,
                y: farColumnContact.y + shadowDirectionY * contactExtension
            };
            // Include every point of the projected stone silhouette in the
            // outer hull before subtracting it. This guarantees the cut-out is
            // fully enclosed and the gradient joins the far tangent continuously.
            const hullPoints = [...shadowPoints, ...columnHull, contactPoint];
            const hull = buildShadowConvexHull(hullPoints);
            if (hull.length < 3) return;
            const originX = contactPoint.x;
            const originScreenY = contactPoint.y;

            let farPoint = hull[0];
            let farProjection = -Infinity;
            for (const point of hull) {
                const projection =
                    (point.x - originX) * shadowDirectionX +
                    (point.y - originScreenY) * shadowDirectionY;
                if (projection > farProjection) {
                    farProjection = projection;
                    farPoint = point;
                }
            }

            const radius = source.glowSizeWorld || CONFIG.CORRIDOR_GLOW_SIZE_WORLD;
            const lengthFade = 1 - distanceProgress * 0.35;
            const strengthScale = Number.isFinite(caster.userData.shadowStrengthScale)
                ? Math.max(0, Math.min(1, caster.userData.shadowStrengthScale))
                : 0.62;
            const alpha = Math.max(0, Math.min(0.72,
                strength * strengthScale * lengthFade
            ));
            // Only zero alpha is discarded. The distance curve itself fades
            // continuously to zero; there is no visible-range threshold snap.
            if (alpha <= 0) return;

            const context = shadowMaskContext;
            context.save();
            context.globalAlpha = 1;
            context.globalCompositeOperation = 'source-over';
            context.imageSmoothingEnabled = true;
            context.shadowColor = 'rgba(0,0,0,0.26)';
            context.shadowBlur = Math.max(3, Math.min(8, radius * 0.025));

            const gradient = context.createLinearGradient(
                originX, originScreenY, farPoint.x, farPoint.y
            );
            gradient.addColorStop(0, 'rgba(0,0,0,' + (alpha * 0.66) + ')');
            gradient.addColorStop(0.32, 'rgba(0,0,0,' + (alpha * 0.48) + ')');
            gradient.addColorStop(0.70, 'rgba(0,0,0,' + (alpha * 0.19) + ')');
            gradient.addColorStop(1, 'rgba(0,0,0,0.008)');
            context.fillStyle = gradient;

            // Subtract the real cylinder silhouette so the wall shadow begins
            // at its unlit tangent line without painting over the stone itself.
            context.beginPath();
            for (let index = 0; index < hull.length; index++) {
                const point = hull[index];
                if (index === 0) context.moveTo(point.x, point.y);
                else context.lineTo(point.x, point.y);
            }
            context.closePath();
            for (let index = 0; index < columnHull.length; index++) {
                const point = columnHull[index];
                if (index === 0) context.moveTo(point.x, point.y);
                else context.lineTo(point.x, point.y);
            }
            context.closePath();
            context.fill('evenodd');
            context.restore();
        }
        function drawVerticalWallShapeShadow(
            caster, anchor, source, flicker, distanceProgress,
            strength, width, height
        ) {
            const shapes = caster.userData?.shadowWallShapes;
            const light = source.glowPosition;
            if (!Array.isArray(shapes) || !shapes.length ||
                !light || !Number.isFinite(light.y)) return;

            const baseY = anchor.y;
            const pulse = Math.max(-0.4, Math.min(0.4, (flicker - 1) * 10));
            const lightX = light.x + pulse * 1.8;
            const lightY = light.y + pulse * 4.0;
            const lightZ = light.z - pulse * 5.5;
            if (light.y <= baseY + 0.5) return;

            const projectScreenPoint = (worldX, worldY, worldZ) => {
                shadowCasterProjected.set(worldX, worldY, worldZ).project(camera);
                if (!Number.isFinite(shadowCasterProjected.x) ||
                    !Number.isFinite(shadowCasterProjected.y) ||
                    !Number.isFinite(shadowCasterProjected.z)) return null;
                return {
                    x: (shadowCasterProjected.x * 0.5 + 0.5) * width,
                    y: (0.5 - shadowCasterProjected.y * 0.5) * height
                };
            };

            const lightScreenPoint = projectScreenPoint(lightX, baseY, lightZ);
            const anchorScreenPoint = projectScreenPoint(anchor.x, baseY, anchor.z);
            if (!lightScreenPoint || !anchorScreenPoint) return;

            let directionX = anchorScreenPoint.x - lightScreenPoint.x;
            let directionY = anchorScreenPoint.y - lightScreenPoint.y;
            let directionLength = Math.hypot(directionX, directionY);
            if (directionLength < 0.001) {
                directionX = 0;
                directionY = 1;
                directionLength = 1;
            }
            directionX /= directionLength;
            directionY /= directionLength;

            const radius = source.glowSizeWorld || CONFIG.CORRIDOR_GLOW_SIZE_WORLD;
            const lengthFade = 1 - distanceProgress * 0.35;
            const strengthScale = Number.isFinite(caster.userData.shadowStrengthScale)
                ? Math.max(0, Math.min(1, caster.userData.shadowStrengthScale))
                : 0.58;
            const alpha = Math.max(0, Math.min(0.72,
                strength * strengthScale * lengthFade
            ));
            if (alpha <= 0) return;

            const context = shadowMaskContext;
            for (const shape of shapes) {
                if (!Array.isArray(shape?.contours) || !shape.contours.length) continue;
                const surfaceY = Number.isFinite(shape.surfaceY) ? shape.surfaceY : baseY;
                const shadowHeight = Number.isFinite(shape.shadowHeight)
                    ? Math.max(0, shape.shadowHeight)
                    : 0;
                const projectionY = baseY + shadowHeight;
                const verticalSpan = lightY - projectionY;
                if (surfaceY < baseY - 0.05 || shadowHeight <= 0.001 ||
                    verticalSpan <= 0.05) continue;

                const rayScale = (lightY - baseY) / verticalSpan;
                const sweptContours = [];
                const objectContours = [];
                let contactPoint = null;
                let contactProjection = -Infinity;
                let farPoint = null;
                let farProjection = -Infinity;

                for (const contour of shape.contours) {
                    if (!Array.isArray(contour) || contour.length < 3) continue;
                    const objectContour = [];
                    const castContour = [];
                    for (const point of contour) {
                        if (!Number.isFinite(point?.x) || !Number.isFinite(point?.z)) continue;
                        const objectPoint = projectScreenPoint(point.x, surfaceY, point.z);
                        const castPoint = projectScreenPoint(
                            lightX + (point.x - lightX) * rayScale,
                            baseY,
                            lightZ + (point.z - lightZ) * rayScale
                        );
                        if (!objectPoint || !castPoint) continue;
                        objectContour.push(objectPoint);
                        castContour.push(castPoint);

                        const objectProjection = objectPoint.x * directionX +
                            objectPoint.y * directionY;
                        if (objectProjection > contactProjection) {
                            contactProjection = objectProjection;
                            contactPoint = objectPoint;
                        }
                        const castProjection = castPoint.x * directionX +
                            castPoint.y * directionY;
                        if (castProjection > farProjection) {
                            farProjection = castProjection;
                            farPoint = castPoint;
                        }
                    }
                    if (objectContour.length < 3 || castContour.length < 3) continue;
                    const sweptHull = buildShadowConvexHull([
                        ...objectContour, ...castContour
                    ]);
                    if (sweptHull.length >= 3) sweptContours.push(sweptHull);
                    objectContours.push(objectContour);
                }

                if (!sweptContours.length || !objectContours.length ||
                    !contactPoint || !farPoint ||
                    Math.hypot(farPoint.x - contactPoint.x, farPoint.y - contactPoint.y) < 0.5) {
                    continue;
                }

                const appendContours = contours => {
                    for (const contour of contours) {
                        if (!contour.length) continue;
                        context.moveTo(contour[0].x, contour[0].y);
                        for (let index = 1; index < contour.length; index++) {
                            context.lineTo(contour[index].x, contour[index].y);
                        }
                        context.closePath();
                    }
                };

                context.save();
                context.globalAlpha = 1;
                context.globalCompositeOperation = 'source-over';
                context.imageSmoothingEnabled = true;
                context.shadowColor = 'rgba(0,0,0,0.26)';
                context.shadowBlur = Math.max(3, Math.min(8, radius * 0.025));
                const gradient = context.createLinearGradient(
                    contactPoint.x, contactPoint.y, farPoint.x, farPoint.y
                );
                gradient.addColorStop(0, 'rgba(0,0,0,' + (alpha * 0.66) + ')');
                gradient.addColorStop(0.32, 'rgba(0,0,0,' + (alpha * 0.48) + ')');
                gradient.addColorStop(0.70, 'rgba(0,0,0,' + (alpha * 0.19) + ')');
                gradient.addColorStop(1, 'rgba(0,0,0,0.008)');

                // Sweep the real frame/block outlines toward the light-ray projection.
                // Even-odd filling preserves the empty centre of arched frames.
                context.beginPath();
                appendContours(sweptContours);
                context.fillStyle = gradient;
                context.fill('evenodd');

                // Do not paint over the relief itself in the fullscreen shadow overlay.
                context.globalCompositeOperation = 'destination-out';
                context.shadowBlur = 0;
                context.beginPath();
                appendContours(objectContours);
                context.fillStyle = '#ffffff';
                context.fill('evenodd');
                context.restore();
            }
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
                const isVerticalWallColumn =
                    caster?.userData?.shadowProjectionMode === 'vertical-wall-column';
                const isVerticalWallShape =
                    caster?.userData?.shadowProjectionMode === 'vertical-wall-shapes';
                const usesWallProjection = isVerticalWallColumn || isVerticalWallShape;
                const silhouette = usesWallProjection ? null : getShadowSilhouette(caster);
                if (!anchor || (!usesWallProjection && !silhouette)) continue;

                const geometry = caster.geometry?.parameters || {};
                const casterScaleX = Number.isFinite(caster.scale?.x)
                    ? Math.abs(caster.scale.x)
                    : 1;
                const casterScaleY = Number.isFinite(caster.scale?.y)
                    ? Math.abs(caster.scale.y)
                    : 1;
                const spriteWidth = usesWallProjection
                    ? 0
                    : (geometry.width || silhouette.canvas.width) *
                        casterScaleX * pixelsPerWorldX;
                const spriteHeight = usesWallProjection
                    ? 0
                    : (geometry.height || silhouette.canvas.height) *
                        casterScaleY * pixelsPerWorldY;
                if (!usesWallProjection && (spriteWidth <= 0 || spriteHeight <= 0)) continue;

                for (const source of sources) {
                    const light = source.glowPosition;
                    if (!light) continue;
                    if (caster.userData?.shadowTorchOnly === true &&
                        source.shadowFlicker !== true) continue;

                    const worldDx = anchor.x - light.x;
                    const worldDz = anchor.z - light.z;
                    const distance = Math.hypot(worldDx, worldDz);
                    const radius = source.glowSizeWorld || CONFIG.CORRIDOR_GLOW_SIZE_WORLD;
                    if (!Number.isFinite(distance) || distance >= radius) continue;

                    // A torch only casts a visible shadow while its light reaches
                    // the character. Each source contributes its own fading copy.
                    const distanceProgress = Math.min(1, distance / radius);
                    const fadeProgress = Math.min(1, Math.max(0,
                        (distanceProgress - CONFIG.SHADOW_FULL_STRENGTH_RANGE) /
                        (1 - CONFIG.SHADOW_FULL_STRENGTH_RANGE)
                    ));
                    const fadeCurve = 1 - fadeProgress * fadeProgress * (3 - 2 * fadeProgress);
                    const sourceShadowStrength = Number.isFinite(source.shadowStrength)
                        ? Math.max(0, Math.min(1, source.shadowStrength))
                        : 1;
                    // Character silhouette shape and foot anchor remain unchanged.
                    // Only explicitly tagged flame sources animate their shadows.
                    const flicker = source.shadowFlicker === true
                        ? flickerFor(source, elapsedMs)
                        : 1;
                    const unmodulatedStrength = Math.min(
                        CONFIG.SHADOW_MAX_STRENGTH,
                        fadeCurve * CONFIG.SHADOW_MAX_STRENGTH * sourceShadowStrength
                    );
                    const strength = Math.min(
                        CONFIG.SHADOW_MAX_STRENGTH,
                        unmodulatedStrength * flicker
                    );
                    // Keep the normal character-shadow cutoff, but never hard-cut
                    // a wall-relief shadow at a strength threshold: its alpha already
                    // eases smoothly to zero through the torch's distance falloff.
                    if (!isVerticalWallColumn && !isVerticalWallShape &&
                        strength < 0.012) continue;

                    if (isVerticalWallColumn) {
                        drawVerticalWallColumnShadow(
                            caster, anchor, source, flicker,
                            distanceProgress, strength, width, height
                        );
                        continue;
                    }
                    if (isVerticalWallShape) {
                        drawVerticalWallShapeShadow(
                            caster, anchor, source, flicker,
                            distanceProgress, strength, width, height
                        );
                        continue;
                    }

                    const shadowAnchorX = anchor.x;
                    const shadowAnchorZ = anchor.z;
                    shadowCasterProjected.set(shadowAnchorX, anchor.y, shadowAnchorZ).project(camera);
                    if (shadowCasterProjected.z < -1 || shadowCasterProjected.z > 1) continue;
                    const anchorX = (shadowCasterProjected.x * 0.5 + 0.5) * width;
                    const anchorY = (0.5 - shadowCasterProjected.y * 0.5) * height;
                    shadowSourceFloor.set(light.x, anchor.y, light.z);
                    shadowSourceProjected.copy(shadowSourceFloor).project(camera);
                    if (shadowSourceProjected.z < -1 || shadowSourceProjected.z > 1) continue;
                    const sourceX = (shadowSourceProjected.x * 0.5 + 0.5) * width;
                    const sourceY = (0.5 - shadowSourceProjected.y * 0.5) * height;
                    const directionX = anchorX - sourceX;
                    const directionY = anchorY - sourceY;
                    if (Math.hypot(directionX, directionY) < 0.5) continue;

                    const shadowProfile = caster.userData || {};
                    const lengthMin = Number.isFinite(shadowProfile.shadowLengthMin)
                        ? Math.max(0.05, shadowProfile.shadowLengthMin)
                        : CONFIG.SHADOW_LENGTH_MIN;
                    const lengthMax = Number.isFinite(shadowProfile.shadowLengthMax)
                        ? Math.max(lengthMin, shadowProfile.shadowLengthMax)
                        : CONFIG.SHADOW_LENGTH_MAX;
                    const widthScale = Number.isFinite(shadowProfile.shadowWidthScale)
                        ? Math.max(0.1, shadowProfile.shadowWidthScale)
                        : CONFIG.SHADOW_WIDTH_SCALE;
                    const strengthScale = Number.isFinite(shadowProfile.shadowStrengthScale)
                        ? Math.max(0, shadowProfile.shadowStrengthScale)
                        : 1;
                    const distanceScale = lengthMin + (lengthMax - lengthMin) * distanceProgress;
                    const shadowLength = spriteHeight * distanceScale;
                    const shadowWidth = spriteWidth * widthScale;
                    const angle = Math.atan2(directionX, -directionY);
                    const pulse = shadowProfile.shadowCenterAnchored === true
                        ? Math.max(-0.3, Math.min(0.3, (flicker - 1) * 8))
                        : 0;
                    const animatedShadowLength = shadowLength * (1 + pulse * 0.14);
                    const animatedShadowWidth = shadowWidth * (1 + pulse * 0.08);

                    context.save();
                    context.globalAlpha = strength * strengthScale;
                    if (shadowProfile.shadowCenterAnchored === true) {
                        context.imageSmoothingEnabled = true;
                        // Shadow direction and dimensions breathe with this torch's
                        // exact flicker phase, not with an unrelated random timer.
                        const directionLength = Math.max(0.001, Math.hypot(directionX, directionY));
                        const directionUnitX = directionX / directionLength;
                        const directionUnitY = directionY / directionLength;
                        const perpendicularX = -directionUnitY;
                        const perpendicularY = directionUnitX;
                        const lateralSway = pulse * 4.5;
                        context.translate(
                            anchorX + directionUnitX * animatedShadowLength * 0.5 + perpendicularX * lateralSway,
                            anchorY + directionUnitY * animatedShadowLength * 0.5 + perpendicularY * lateralSway
                        );
                        context.rotate(angle + pulse * 0.12);
                        context.drawImage(
                            silhouette.canvas,
                            -animatedShadowWidth / 2,
                            -animatedShadowLength / 2,
                            animatedShadowWidth,
                            animatedShadowLength
                        );
                    } else {
                        // Character shadows remain foot-anchored as before.
                        context.imageSmoothingEnabled = false;
                        context.translate(anchorX, anchorY - CONFIG.SHADOW_ORIGIN_LIFT_PX);
                        context.rotate(angle);
                        context.drawImage(
                            silhouette.canvas,
                            -shadowWidth / 2,
                            -shadowLength + silhouette.bottomPaddingRatio * shadowLength +
                                CONFIG.SHADOW_FOOT_OVERLAP_PX,
                            shadowWidth,
                            shadowLength
                        );
                    }
                    context.restore();
                }
            }

            // Erase the same aperture from the separate full-screen shadow overlay.
            context.globalCompositeOperation = 'destination-out';
            context.globalAlpha = 1;
            context.fillStyle = '#ffffff';
            for (const cutout of windowCutouts) {
                if (!Array.isArray(cutout.points) || cutout.points.length < 3) continue;
                context.beginPath();
                for (let index = 0; index < cutout.points.length; index++) {
                    const vertex = cutout.points[index];
                    gothicWindowProjectedPoint.set(vertex.x, 0, vertex.z).project(camera);
                    const x = (gothicWindowProjectedPoint.x * 0.5 + 0.5) * width;
                    const y = (0.5 - gothicWindowProjectedPoint.y * 0.5) * height;
                    if (index === 0) context.moveTo(x, y);
                    else context.lineTo(x, y);
                }
                context.closePath();
                context.fill();
            }
            context.globalCompositeOperation = 'source-over';
            shadowMaskTexture.needsUpdate = true;
        }

        function drawLightMask(elapsedMs, viewWidth, viewHeight) {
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

                const lightStrength = Number.isFinite(source.lightStrength)
                    ? Math.max(0, Math.min(1, source.lightStrength))
                    : 1;
                if (lightStrength <= 0) continue;
                context.save();
                context.globalAlpha = lightStrength;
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

        function applyCharacterLightingMaterial(material) {
            if (!material || typeof material !== 'object') {
                throw new TypeError('Character lighting requires a Three.js material.');
            }

            material.userData = material.userData || {};
            if (material.userData.blackKnightCharacterLighting) return material;

            const previousOnBeforeCompile = material.onBeforeCompile;
            const previousProgramCacheKey = material.customProgramCacheKey;
            material.onBeforeCompile = function (shader, renderer) {
                if (typeof previousOnBeforeCompile === 'function') {
                    previousOnBeforeCompile.call(this, shader, renderer);
                }

                shader.uniforms.uDungeonLightMask = { value: lightMaskTexture };
                shader.uniforms.uDungeonDarknessOpacity = {
                    value: CONFIG.DARKNESS_OPACITY
                };

                shader.vertexShader = shader.vertexShader
                    .replace(
                        '#include <common>',
                        '#include <common>\nvarying vec2 vDungeonLightUv;'
                    )
                    .replace(
                        '#include <project_vertex>',
                        '#include <project_vertex>\nvDungeonLightUv = gl_Position.xy / gl_Position.w * 0.5 + 0.5;'
                    );

                shader.fragmentShader = shader.fragmentShader
                    .replace(
                        '#include <common>',
                        '#include <common>\nuniform sampler2D uDungeonLightMask;\nuniform float uDungeonDarknessOpacity;\nvarying vec2 vDungeonLightUv;'
                    )
                    .replace(
                        '#include <color_fragment>',
                        '#include <color_fragment>\nfloat characterLightCoverage = texture2D(uDungeonLightMask, vDungeonLightUv).r;\nfloat characterLightFactor = 1.0 - uDungeonDarknessOpacity * (1.0 - characterLightCoverage);\ndiffuseColor.rgb *= characterLightFactor;'
                    );
            };

            material.customProgramCacheKey = function () {
                const previousKey = typeof previousProgramCacheKey === 'function'
                    ? previousProgramCacheKey.call(this)
                    : '';
                return previousKey + '|black-knight-character-light-v1';
            };
            material.userData.blackKnightCharacterLighting = true;
            material.needsUpdate = true;
            return material;
        }

        function refreshShadowCasters() {
            const nextCasters = [];
            for (const meshes of registeredCharacters.values()) {
                for (const mesh of meshes) {
                    if (!nextCasters.includes(mesh)) nextCasters.push(mesh);
                }
            }
            for (const caster of registeredShadowCasters) {
                if (!nextCasters.includes(caster)) nextCasters.push(caster);
            }
            shadowCasters = nextCasters;
        }

        function registerCharacter(character) {
            if (!character || typeof character !== 'object') {
                throw new TypeError('DungeonLighting.registerCharacter requires a Three.js object.');
            }
            if (registeredCharacters.has(character)) {
                return () => unregisterCharacter(character);
            }

            const meshes = [];
            const visit = object => {
                if (!object?.isMesh || !object.material) return;
                const materials = Array.isArray(object.material)
                    ? object.material
                    : [object.material];
                for (const material of materials) {
                    if (material) applyCharacterLightingMaterial(material);
                }
                meshes.push(object);
            };

            if (character.isMesh) {
                visit(character);
            } else if (typeof character.traverse === 'function') {
                character.traverse(visit);
            } else {
                throw new TypeError('Registered characters must be a Mesh or a Group containing meshes.');
            }

            if (!meshes.length) {
                throw new Error('Registered character contains no meshes with materials.');
            }

            registeredCharacters.set(character, meshes);
            refreshShadowCasters();
            return () => unregisterCharacter(character);
        }

        function unregisterCharacter(character) {
            if (!registeredCharacters.delete(character)) return false;
            refreshShadowCasters();
            return true;
        }

        // Decorative world objects can reuse the exact character-shadow pass
        // without receiving character lighting materials or being added to scene.
        function registerShadowCaster(caster) {
            if (!caster || typeof caster !== 'object') {
                throw new TypeError('DungeonLighting.registerShadowCaster requires a shadow proxy object.');
            }
            if (registeredShadowCasters.has(caster)) {
                return () => unregisterShadowCaster(caster);
            }
            registeredShadowCasters.add(caster);
            refreshShadowCasters();
            return () => unregisterShadowCaster(caster);
        }

        function unregisterShadowCaster(caster) {
            if (!registeredShadowCasters.delete(caster)) return false;
            refreshShadowCasters();
            return true;
        }

        function setSources(nextSources) {
            sources = Array.isArray(nextSources) ? nextSources.slice() : [];
            torchGlowSources = sources.filter(source => source.moonlight !== true);

            if (glowMesh) {
                scene.remove(glowMesh);
                glowMesh.geometry.dispose();
                glowMesh = null;
            }
            // Original orange torch shader and mesh remain a separate untouched batch.
            if (torchGlowSources.length) {
                glowMesh = new THREE.InstancedMesh(
                    new THREE.PlaneGeometry(1, 1),
                    glowMaterial,
                    torchGlowSources.length
                );
                glowMesh.name = 'Instanced warm torch halos';
                glowMesh.renderOrder = glowRenderOrder;
                glowMesh.frustumCulled = false;
                glowMesh.userData.excludeFromBloodReflection = true;
                glowMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
                scene.add(glowMesh);
            }

        }

        function registerSource(source) {
            if (!source || typeof source !== 'object') {
                throw new TypeError('DungeonLighting.registerSource requires a light source object.');
            }
            if (sources.includes(source)) return () => unregisterSource(source);
            setSources([...sources, source]);
            return () => unregisterSource(source);
        }

        function unregisterSource(source) {
            if (!sources.includes(source)) return false;
            setSources(sources.filter(candidate => candidate !== source));
            return true;
        }

        function updateGlowInstances(mesh, glowSources, elapsedMs, width, height) {
            if (!mesh) return;
            mesh.position.copy(overlayPosition);
            mesh.quaternion.copy(camera.quaternion);
            for (let index = 0; index < glowSources.length; index++) {
                const source = glowSources[index];
                const position = source.glowPosition;
                if (!position) {
                    instanceTransform.position.set(0, 0, 0);
                    instanceTransform.scale.set(0.001, 0.001, 1);
                    instanceTransform.updateMatrix();
                    mesh.setMatrixAt(index, instanceTransform.matrix);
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
                    instanceTransform.scale.set(
                        size * CONFIG.GLOW_OUTER_SCALE,
                        size * CONFIG.GLOW_OUTER_SCALE,
                        1
                    );
                }
                instanceTransform.updateMatrix();
                mesh.setMatrixAt(index, instanceTransform.matrix);
            }
            mesh.instanceMatrix.needsUpdate = true;
        }

        function invalidateViewport() {
            dungeonMaskCacheValid = false;
            dungeonMaskViewWidth = 0;
            dungeonMaskViewHeight = 0;
            lastMaskUpdateAtMs = -Infinity;

            // These masks are generated in Canvas2D but sampled by WebGL.
            // Force Three.js to upload fresh copies after resize or context restore.
            lightMaskTexture.needsUpdate = true;
            dungeonMaskTexture.needsUpdate = true;
            shadowMaskTexture.needsUpdate = true;
        }

        function update(elapsedMs, viewWidth, viewHeight) {
            // The orthographic camera is the source of truth for the screen-space
            // masks. DOM/canvas sizes can settle on a different frame after F11;
            // using caller-supplied dimensions here can make the mask drift against
            // the scene even after the camera projection has already changed.
            const cameraWidth = Math.abs(camera.right - camera.left);
            const cameraHeight = Math.abs(camera.top - camera.bottom);
            const width = Math.max(1, Number.isFinite(cameraWidth) && cameraWidth > 0
                ? cameraWidth
                : Number(viewWidth) || 1);
            const height = Math.max(1, Number.isFinite(cameraHeight) && cameraHeight > 0
                ? cameraHeight
                : Number(viewHeight) || 1);
            const currentElapsedMs = Number.isFinite(elapsedMs) ? elapsedMs : 0;
            const viewportChanged = dungeonMaskViewWidth <= 0 ||
                dungeonMaskViewHeight <= 0 ||
                Math.abs(width - dungeonMaskViewWidth) > 0.5 ||
                Math.abs(height - dungeonMaskViewHeight) > 0.5;
            const elapsedTimeRewound = Number.isFinite(lastMaskUpdateAtMs) &&
                currentElapsedMs < lastMaskUpdateAtMs;

            // A browser may skip resize events, and mobile lifecycle changes can
            // reset the animation clock. Detect both here instead of trusting events.
            if (viewportChanged || elapsedTimeRewound) invalidateViewport();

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
            if (maskUpdateIntervalMs <= 0 ||
                currentElapsedMs - lastMaskUpdateAtMs >= maskUpdateIntervalMs) {
                drawLightMask(currentElapsedMs, width, height);
                drawCharacterShadows(currentElapsedMs, width, height);
                lastMaskUpdateAtMs = currentElapsedMs;
            }

            updateGlowInstances(glowMesh, torchGlowSources, elapsedMs, width, height);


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
            registeredCharacters.clear();
            registeredShadowCasters.clear();
            shadowCasters = [];
            if (glowMesh) {
                scene.remove(glowMesh);
                glowMesh.geometry.dispose();
                glowMesh = null;
            }
            glowMaterial.dispose();
            sources = [];
            torchGlowSources = [];
            shadowCasters = [];
        }

        return Object.freeze({
            dungeonMaskTexture,
            applyMaterialLighting: applyCharacterLightingMaterial,
            setSources,
            registerSource,
            unregisterSource,
            registerCharacter,
            unregisterCharacter,
            registerShadowCaster,
            unregisterShadowCaster,
            invalidateViewport,
            update,
            dispose
        });
    }

    const api = Object.freeze({ CONFIG, create });
    root.DungeonLighting = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

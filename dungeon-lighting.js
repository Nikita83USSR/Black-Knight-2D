(function (root) {
    'use strict';

    const CONFIG = Object.freeze({
        DARKNESS_OPACITY: 0.85,
        GLOW_PIXEL_GRID: 144,
        ROOM_GLOW_SIZE_WORLD: 240,
        CORRIDOR_GLOW_SIZE_WORLD: 190,
        GLOW_OUTER_SCALE: 2,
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

        const lightMaskCanvas = root.document.createElement('canvas');
        const lightMaskContext = lightMaskCanvas.getContext('2d', { alpha: false });
        if (!lightMaskContext) {
            throw new Error('DungeonLighting could not create its light-mask canvas.');
        }

        const lightMaskTexture = new THREE.CanvasTexture(lightMaskCanvas);
        lightMaskTexture.magFilter = THREE.NearestFilter;
        lightMaskTexture.minFilter = THREE.NearestFilter;
        lightMaskTexture.generateMipmaps = false;
        lightMaskTexture.colorSpace = THREE.NoColorSpace;

        const darknessMaterial = new THREE.ShaderMaterial({
            transparent: true,
            depthTest: false,
            depthWrite: false,
            side: THREE.DoubleSide,
            toneMapped: false,
            uniforms: {
                uLightMask: { value: lightMaskTexture },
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
                'uniform float uDarknessOpacity;',
                'varying vec2 vMaskUv;',
                'void main() {',
                '    float lightCoverage = texture2D(uLightMask, vMaskUv).r;',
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
                uPixelGrid: { value: CONFIG.GLOW_PIXEL_GRID }
            },
            vertexShader: [
                'varying vec2 vGlowUv;',
                'void main() {',
                '    vGlowUv = uv;',
                '    vec4 localPosition = instanceMatrix * vec4(position, 1.0);',
                '    gl_Position = projectionMatrix * viewMatrix * modelMatrix * localPosition;',
                '}'
            ].join('\n'),
            fragmentShader: [
                'uniform float uPixelGrid;',
                'varying vec2 vGlowUv;',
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
                '    float heat = 1.0 - smoothstep(0.04, 0.78, innerRadius);',
                '    vec3 ember = vec3(1.0, 0.20, 0.035);',
                '    vec3 gold = vec3(1.0, 0.66, 0.22);',
                '    vec3 glowColor = mix(ember, gold, heat * 0.82);',
                '    gl_FragColor = vec4(glowColor, intensity);',
                '    #include <colorspace_fragment>',
                '}'
            ].join('\n')
        });

        const cameraForward = new THREE.Vector3();
        const overlayPosition = new THREE.Vector3();
        const projectedPosition = new THREE.Vector3();
        const instanceTransform = new THREE.Object3D();
        let glowMesh = null;
        let sources = [];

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
                lightMaskTexture.needsUpdate = true;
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

        function drawLightMask(elapsedMs, viewWidth, viewHeight) {
            resizeLightMask(viewWidth, viewHeight);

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
            drawLightMask(elapsedMs, width, height);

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
            if (glowMesh) {
                scene.remove(glowMesh);
                glowMesh.geometry.dispose();
                glowMesh = null;
            }
            glowMaterial.dispose();
            sources = [];
        }

        return Object.freeze({ setSources, update, dispose });
    }

    const api = Object.freeze({ CONFIG, create });
    root.DungeonLighting = api;
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);

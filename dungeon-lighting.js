(function (root) {
    'use strict';

    const CONFIG = Object.freeze({
        DARKNESS_OPACITY: 0.85,
        GLOW_PIXEL_GRID: 144,
        ROOM_GLOW_SIZE_WORLD: 240,
        CORRIDOR_GLOW_SIZE_WORLD: 190,
        OVERLAY_DISTANCE: 1.25
    });

    function create(THREE, scene, camera, options = {}) {
        if (!THREE || !scene || !camera) {
            throw new Error('DungeonLighting requires Three.js, a scene and a camera.');
        }

        const darknessRenderOrder = Number.isFinite(options.darknessRenderOrder)
            ? options.darknessRenderOrder
            : 9;
        const glowRenderOrder = Number.isFinite(options.glowRenderOrder)
            ? options.glowRenderOrder
            : 9.1;

        const darknessMesh = new THREE.Mesh(
            new THREE.PlaneGeometry(1, 1),
            new THREE.MeshBasicMaterial({
                color: 0x000000,
                transparent: true,
                opacity: CONFIG.DARKNESS_OPACITY,
                depthTest: false,
                depthWrite: false,
                side: THREE.DoubleSide,
                toneMapped: false
            })
        );
        darknessMesh.name = 'Dungeon 85 percent darkness';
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
                'attribute mat4 instanceMatrix;',
                'varying vec2 vGlowUv;',
                'void main() {',
                '    vGlowUv = uv;',
                '    vec4 localPosition = instanceMatrix * vec4(position, 1.0);',
                '    gl_Position = projectionMatrix * modelViewMatrix * localPosition;',
                '}'
            ].join('\n'),
            fragmentShader: [
                'uniform float uPixelGrid;',
                'varying vec2 vGlowUv;',
                'void main() {',
                '    vec2 pixelUv = (floor(vGlowUv * uPixelGrid) + 0.5) / uPixelGrid;',
                '    vec2 centered = (pixelUv - 0.5) * 2.0;',
                '    float radius = length(centered);',
                '    float edgeFade = 1.0 - smoothstep(0.88, 1.0, radius);',
                '    float outerHalo = exp(-radius * radius * 2.6) * 0.13;',
                '    float warmBody = exp(-radius * radius * 8.0) * 0.25;',
                '    float brightCore = exp(-radius * radius * 24.0) * 0.18;',
                '    float intensity = (outerHalo + warmBody + brightCore) * edgeFade;',
                '    float heat = 1.0 - smoothstep(0.04, 0.78, radius);',
                '    vec3 ember = vec3(1.0, 0.20, 0.035);',
                '    vec3 gold = vec3(1.0, 0.66, 0.22);',
                '    vec3 glowColor = mix(ember, gold, heat * 0.82);',
                '    gl_FragColor = vec4(glowColor, intensity);',
                '    #include <tonemapping_fragment>',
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
                    const phase = (source.phaseMs || 0) * 0.001;
                    const flicker =
                        Math.sin(elapsedMs * 0.006 + phase) * 0.025 +
                        Math.sin(elapsedMs * 0.014 + phase * 1.7) * 0.012;
                    const size = (source.glowSizeWorld || CONFIG.CORRIDOR_GLOW_SIZE_WORLD) *
                        (1 + flicker);

                    instanceTransform.position.set(
                        projectedPosition.x * width / 2,
                        projectedPosition.y * height / 2,
                        0
                    );
                    instanceTransform.scale.set(size, size, 1);
                }

                instanceTransform.updateMatrix();
                glowMesh.setMatrixAt(index, instanceTransform.matrix);
            }

            glowMesh.instanceMatrix.needsUpdate = true;
        }

        function dispose() {
            scene.remove(darknessMesh);
            darknessMesh.geometry.dispose();
            darknessMesh.material.dispose();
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

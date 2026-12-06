(function (root, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.BlackKnightBloodReflection = api;
})(globalThis, function () {
    'use strict';

    function create(THREE, renderer, sourceScene, camera, options = {}) {
        if (!THREE || !renderer || !sourceScene || !camera) {
            throw new TypeError('Blood reflection requires Three.js, renderer, scene and camera.');
        }

        const mirrorY = Number.isFinite(options.mirrorY) ? options.mirrorY : 0.02;
        const resolutionScale = Number.isFinite(options.resolutionScale)
            ? Math.max(0.2, Math.min(1, options.resolutionScale))
            : 0.5;
        const maxWidth = Number.isFinite(options.maxWidth) ? options.maxWidth : 1024;
        const maxHeight = Number.isFinite(options.maxHeight) ? options.maxHeight : 768;
        const minSize = Number.isFinite(options.minSize) ? options.minSize : 256;
        const updateIntervalMs = Number.isFinite(options.updateIntervalMs)
            ? Math.max(0, options.updateIntervalMs)
            : 100;
        let lastRenderTime = -Infinity;

        const target = new THREE.WebGLRenderTarget(512, 512, {
            minFilter: THREE.LinearFilter,
            magFilter: THREE.LinearFilter,
            format: THREE.RGBAFormat,
            depthBuffer: true,
            stencilBuffer: false
        });
        target.texture.colorSpace = THREE.SRGBColorSpace;
        target.texture.generateMipmaps = false;

        // Render only explicit character billboards. This avoids clipping-plane
        // sign ambiguity and prevents the floor/walls/puddle from entering the mirror.
        const reflectionScene = new THREE.Scene();
        const reflectedObjects = [];
        const reflectedCamera = camera.clone();
        reflectedCamera.matrixAutoUpdate = false;
        reflectedCamera.matrixWorldAutoUpdate = false;

        // Reflect the viewpoint across the blood surface. The reflected camera
        // already creates the vertical inversion; the puddle shader must not flip UV.y again.
        const mirrorTransform = new THREE.Matrix4().makeRotationZ(Math.PI);
        mirrorTransform.elements[13] = mirrorY * 2;
        const reflectionTextureMatrix = new THREE.Matrix4();
        const biasMatrix = new THREE.Matrix4().set(
            0.5, 0, 0, 0.5,
            0, 0.5, 0, 0.5,
            0, 0, 0.5, 0.5,
            0, 0, 0, 1
        );
        const drawingBufferSize = new THREE.Vector2();
        let targetWidth = 0;
        let targetHeight = 0;

        function registerObject(source) {
            if (!source || typeof source.clone !== 'function' ||
                !source.position || !source.quaternion || !source.scale) {
                throw new TypeError('Blood reflection participants must be cloneable Three.js objects.');
            }
            const existing = reflectedObjects.find(entry => entry.source === source);
            if (existing) return existing.reflection;

            const reflection = source.clone();
            reflection.geometry = source.geometry;
            reflection.material = source.material;
            reflectionScene.add(reflection);
            reflectedObjects.push({ source, reflection });
            return reflection;
        }

        function syncReflectedObjects() {
            for (const entry of reflectedObjects) {
                const source = entry.source;
                const reflection = entry.reflection;
                source.updateMatrixWorld?.(true);
                reflection.position.copy(source.position);
                reflection.quaternion.copy(source.quaternion);
                reflection.scale.copy(source.scale);
                reflection.visible = source.visible;
                reflection.renderOrder = source.renderOrder;
                reflection.frustumCulled = source.frustumCulled;
                reflection.geometry = source.geometry;
                reflection.material = source.material;
                reflection.layers.mask = source.layers.mask;
                reflection.updateMatrix();
                reflection.updateMatrixWorld(true);
            }
        }

        function resizeTarget() {
            renderer.getDrawingBufferSize(drawingBufferSize);
            const width = Math.max(
                minSize,
                Math.min(maxWidth, Math.ceil(drawingBufferSize.x * resolutionScale))
            );
            const height = Math.max(
                minSize,
                Math.min(maxHeight, Math.ceil(drawingBufferSize.y * resolutionScale))
            );
            if (width === targetWidth && height === targetHeight) return;
            targetWidth = width;
            targetHeight = height;
            target.setSize(width, height);
        }

        function updateReflectedCamera() {
            camera.updateMatrixWorld(true);
            mirrorTransform.elements[12] = camera.position.x * 2;
            mirrorTransform.elements[13] = mirrorY * 2;
            reflectedCamera.matrixWorld.copy(camera.matrixWorld).premultiply(mirrorTransform);
            reflectedCamera.matrixWorldInverse.copy(reflectedCamera.matrixWorld).invert();
            reflectedCamera.projectionMatrix.copy(camera.projectionMatrix);
            reflectedCamera.projectionMatrix.elements[0] *= -1;
            reflectedCamera.projectionMatrixInverse.copy(
                reflectedCamera.projectionMatrix
            ).invert();

            reflectionTextureMatrix
                .copy(biasMatrix)
                .multiply(reflectedCamera.projectionMatrix)
                .multiply(reflectedCamera.matrixWorldInverse);
        }

        function render(timestamp) {
            const now = Number.isFinite(timestamp)
                ? timestamp
                : (globalThis.performance?.now?.() ?? Date.now());
            if (now - lastRenderTime < updateIntervalMs || reflectedObjects.length === 0) {
                return false;
            }

            resizeTarget();
            updateReflectedCamera();
            syncReflectedObjects();

            const previousTarget = renderer.getRenderTarget();
            const previousClippingPlanes = renderer.clippingPlanes;
            const previousLocalClipping = renderer.localClippingEnabled;
            const previousAutoClear = renderer.autoClear;

            try {
                // No global clipping: only registered character meshes are present in this scene.
                renderer.clippingPlanes = [];
                renderer.localClippingEnabled = false;
                renderer.autoClear = true;
                renderer.setRenderTarget(target);
                renderer.clear(true, true, true);
                renderer.render(reflectionScene, reflectedCamera);
                lastRenderTime = now;
            } finally {
                renderer.setRenderTarget(previousTarget);
                renderer.clippingPlanes = previousClippingPlanes;
                renderer.localClippingEnabled = previousLocalClipping;
                renderer.autoClear = previousAutoClear;
            }
            return true;
        }

        function applyTo(material) {
            if (!material || material.userData?.bloodReflectionApplied) return material;

            const previousCompile = material.onBeforeCompile;
            const previousCacheKey = material.customProgramCacheKey;
            material.onBeforeCompile = function (shader, activeRenderer) {
                if (previousCompile) previousCompile.call(this, shader, activeRenderer);

                shader.uniforms.bloodReflectionMap = { value: target.texture };
                shader.uniforms.bloodReflectionMatrix = { value: reflectionTextureMatrix };

                shader.vertexShader = shader.vertexShader.replace(
                    '#include <common>',
                    '#include <common>\\nuniform mat4 bloodReflectionMatrix;\\nvarying vec4 vBloodReflectionCoord;'
                );
                shader.vertexShader = shader.vertexShader.replace(
                    '#include <begin_vertex>',
                    '#include <begin_vertex>\\nvec4 bloodWorldPosition = modelMatrix * vec4(transformed, 1.0);\\nvBloodReflectionCoord = bloodReflectionMatrix * bloodWorldPosition;'
                );

                shader.fragmentShader = shader.fragmentShader.replace(
                    '#include <common>',
                    '#include <common>\\nuniform sampler2D bloodReflectionMap;\\nvarying vec4 vBloodReflectionCoord;'
                );
                shader.fragmentShader = shader.fragmentShader.replace(
                    '#include <map_fragment>',
                    '#include <map_fragment>\\n' +
                    'vec2 bloodReflectionUv = vBloodReflectionCoord.xy / max(vBloodReflectionCoord.w, 0.0001);\\n' +
                    'float bloodReflectionInside =\\n' +
                    '    step(0.001, bloodReflectionUv.x) *\\n' +
                    '    step(0.001, bloodReflectionUv.y) *\\n' +
                    '    step(bloodReflectionUv.x, 0.999) *\\n' +
                    '    step(bloodReflectionUv.y, 0.999);\\n' +
                    'vec3 bloodSceneReflection = texture2D(bloodReflectionMap, bloodReflectionUv).rgb;\\n' +
                    'vec3 bloodRedMirror = bloodSceneReflection * vec3(0.9, 0.11, 0.16);\\n' +
                    'vec3 bloodMirrorColor = vec3(0.055, 0.0015, 0.006) + bloodRedMirror * 0.98;\\n' +
                    'diffuseColor.rgb = mix(diffuseColor.rgb, bloodMirrorColor, 0.9 * bloodReflectionInside);'
                );
            };
            material.customProgramCacheKey = function () {
                const previous = previousCacheKey ? previousCacheKey.call(this) : '';
                return previous + '|black-knight-blood-mirror-v3';
            };
            material.userData = material.userData || {};
            material.userData.bloodReflectionApplied = true;
            material.needsUpdate = true;
            return material;
        }

        function dispose() {
            target.dispose();
            for (const entry of reflectedObjects) reflectionScene.remove(entry.reflection);
            reflectedObjects.length = 0;
        }

        return Object.freeze({
            texture: target.texture,
            textureMatrix: reflectionTextureMatrix,
            registerObject,
            applyTo,
            render,
            resize: resizeTarget,
            dispose
        });
    }

    return Object.freeze({ create });
});

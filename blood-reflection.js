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

        // Reflected billboards live in an isolated scene. Each one is mirrored
        // in its own screen-facing plane around its floor/feet anchor, so the
        // image starts at the feet and extends downward like a 2D floor mirror.
        const reflectionScene = new THREE.Scene();
        const reflectedObjects = [];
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
            const anchor = source?.userData?.shadowAnchor;
            if (!source || typeof source.clone !== 'function' ||
                !source.position || !source.quaternion || !source.scale ||
                !anchor || ![anchor.x, anchor.y, anchor.z].every(Number.isFinite)) {
                throw new TypeError('Blood reflection participants require a cloneable billboard and a finite floor anchor.');
            }

            const existing = reflectedObjects.find(entry => entry.source === source);
            if (existing) return existing.reflection;

            const reflection = source.clone();
            reflection.geometry = source.geometry;
            reflection.material = source.material;
            reflection.userData = { ...reflection.userData, isBloodReflection: true };
            reflectionScene.add(reflection);
            reflectedObjects.push({ source, reflection, anchor });
            return reflection;
        }

        function syncReflectedObjects() {
            for (const entry of reflectedObjects) {
                const { source, reflection, anchor } = entry;
                source.updateMatrixWorld?.(true);

                // The source billboard centre sits one half-height above its
                // feet. Move its mirrored centre the same distance below them.
                const offsetX = source.position.x - anchor.x;
                const offsetY = source.position.y - anchor.y;
                const offsetZ = source.position.z - anchor.z;
                reflection.position.set(
                    anchor.x - offsetX,
                    anchor.y - offsetY,
                    anchor.z - offsetZ
                );
                reflection.quaternion.copy(source.quaternion);
                reflection.scale.copy(source.scale);
                reflection.scale.y *= -1;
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

        function updateReflectionCamera() {
            camera.updateMatrixWorld(true);
            reflectionTextureMatrix
                .copy(biasMatrix)
                .multiply(camera.projectionMatrix)
                .multiply(camera.matrixWorldInverse);
        }

        function render(timestamp) {
            const now = Number.isFinite(timestamp)
                ? timestamp
                : (globalThis.performance?.now?.() ?? Date.now());
            if (now - lastRenderTime < updateIntervalMs || reflectedObjects.length === 0) {
                return false;
            }

            resizeTarget();
            updateReflectionCamera();
            syncReflectedObjects();

            const previousTarget = renderer.getRenderTarget();
            const previousClippingPlanes = renderer.clippingPlanes;
            const previousLocalClipping = renderer.localClippingEnabled;
            const previousAutoClear = renderer.autoClear;

            try {
                renderer.clippingPlanes = [];
                renderer.localClippingEnabled = false;
                renderer.autoClear = true;
                renderer.setRenderTarget(target);
                renderer.clear(true, true, true);
                renderer.render(reflectionScene, camera);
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
                return previous + '|black-knight-blood-mirror-v4-feet';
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

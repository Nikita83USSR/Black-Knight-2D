(function (root, factory) {
    const api = factory();
    if (typeof module !== 'undefined' && module.exports) module.exports = api;
    else root.BlackKnightBloodReflection = api;
})(globalThis, function () {
    'use strict';

    function create(THREE, renderer, scene, camera, options = {}) {
        if (!THREE || !renderer || !scene || !camera) {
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

        const reflectedCamera = camera.clone();
        reflectedCamera.matrixAutoUpdate = false;
        reflectedCamera.matrixWorldAutoUpdate = false;

        // A 180-degree world rotation plus a flipped projection X axis produces
        // a proper (non-negative determinant) camera looking at the mirrored world.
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
        // Three.js clips the negative side of its view-space plane. Keep the
        // positive world-Y half-space so sprites and enemies above the puddle survive.
        const clipPlane = new THREE.Plane(
            new THREE.Vector3(0, 1, 0),
            -mirrorY - 0.001
        );
        let targetWidth = 0;
        let targetHeight = 0;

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
            if (now - lastRenderTime < updateIntervalMs) return false;

            resizeTarget();
            updateReflectedCamera();

            const hiddenObjects = [];
            scene.traverse(object => {
                if (!object.visible || object.userData?.excludeFromBloodReflection !== true) return;
                hiddenObjects.push(object);
                object.visible = false;
            });

            const previousTarget = renderer.getRenderTarget();
            const previousClippingPlanes = renderer.clippingPlanes;
            const previousLocalClipping = renderer.localClippingEnabled;
            const previousAutoClear = renderer.autoClear;

            try {
                renderer.clippingPlanes = [clipPlane];
                renderer.localClippingEnabled = true;
                renderer.autoClear = true;
                renderer.setRenderTarget(target);
                renderer.clear(true, true, true);
                renderer.render(scene, reflectedCamera);
                lastRenderTime = now;
            } finally {
                renderer.setRenderTarget(previousTarget);
                renderer.clippingPlanes = previousClippingPlanes;
                renderer.localClippingEnabled = previousLocalClipping;
                renderer.autoClear = previousAutoClear;
                for (const object of hiddenObjects) object.visible = true;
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
                    '#include <common>\nuniform mat4 bloodReflectionMatrix;\nvarying vec4 vBloodReflectionCoord;'
                );
                // MeshBasicMaterial does not always declare worldPosition in
                // <worldpos_vertex>. Build the puddle vertex world position directly
                // from the universally available transformed vertex instead.
                shader.vertexShader = shader.vertexShader.replace(
                    '#include <begin_vertex>',
                    '#include <begin_vertex>\nvec4 bloodWorldPosition = modelMatrix * vec4(transformed, 1.0);\nvBloodReflectionCoord = bloodReflectionMatrix * bloodWorldPosition;'
                );

                shader.fragmentShader = shader.fragmentShader.replace(
                    '#include <common>',
                    '#include <common>\nuniform sampler2D bloodReflectionMap;\nvarying vec4 vBloodReflectionCoord;'
                );
                shader.fragmentShader = shader.fragmentShader.replace(
                    '#include <map_fragment>',
                    `#include <map_fragment>
                    vec2 bloodReflectionUv = vBloodReflectionCoord.xy / max(vBloodReflectionCoord.w, 0.0001);
                    // Flip the projected vertical axis so a figure above the puddle
                    // appears below its mirror line, as a real floor reflection should.
                    bloodReflectionUv.y = 1.0 - bloodReflectionUv.y;
                    float bloodReflectionInside =
                        step(0.001, bloodReflectionUv.x) *
                        step(0.001, bloodReflectionUv.y) *
                        step(bloodReflectionUv.x, 0.999) *
                        step(bloodReflectionUv.y, 0.999);
                    vec3 bloodSceneReflection = texture2D(bloodReflectionMap, bloodReflectionUv).rgb;
                    // Keep reflected silhouettes readable through the dark-red blood tint.
                    vec3 bloodRedMirror = bloodSceneReflection * vec3(0.9, 0.11, 0.16);
                    vec3 bloodMirrorColor = vec3(0.055, 0.0015, 0.006) + bloodRedMirror * 0.98;
                    diffuseColor.rgb = mix(
                        diffuseColor.rgb,
                        bloodMirrorColor,
                        0.9 * bloodReflectionInside
                    );`
                );
            };
            material.customProgramCacheKey = function () {
                const previous = previousCacheKey ? previousCacheKey.call(this) : '';
                return previous + '|black-knight-blood-mirror-v2';
            };
            material.userData = material.userData || {};
            material.userData.bloodReflectionApplied = true;
            material.needsUpdate = true;
            return material;
        }

        function dispose() {
            target.dispose();
        }

        return Object.freeze({
            texture: target.texture,
            textureMatrix: reflectionTextureMatrix,
            applyTo,
            render,
            resize: resizeTarget,
            dispose
        });
    }

    return Object.freeze({ create });
});

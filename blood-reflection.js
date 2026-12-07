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
        let lastCameraState = null;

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

        function registerObject(source, options = {}) {
            const anchor = options.anchor ||
                source?.userData?.waterReflectionAnchor ||
                source?.userData?.shadowAnchor;
            const mode = options.mode === 'object' ? 'object' : 'billboard';
            if (!source || typeof source.clone !== 'function' ||
                !source.position || !source.quaternion || !source.scale ||
                !anchor || ![anchor.x, anchor.y, anchor.z].every(Number.isFinite)) {
                throw new TypeError('Water reflection participants require a cloneable object and a finite reflection anchor.');
            }

            const existing = reflectedObjects.find(entry => entry.source === source);
            if (existing) return existing.reflection;

            const reflection = source.clone(true);
            reflection.userData = { ...reflection.userData, isWaterReflection: true };
            reflection.traverse?.(node => {
                node.userData = { ...node.userData, isWaterReflection: true };
            });
            reflectionScene.add(reflection);
            const sourceNodes = [];
            const reflectionNodes = [];
            source.traverse?.(node => sourceNodes.push(node));
            reflection.traverse?.(node => reflectionNodes.push(node));
            if (!sourceNodes.length) sourceNodes.push(source);
            if (!reflectionNodes.length) reflectionNodes.push(reflection);
            if (sourceNodes.length !== reflectionNodes.length) {
                reflectionScene.remove(reflection);
                throw new Error('Water reflection clone hierarchy does not match its source.');
            }
            reflectedObjects.push({
                source,
                reflection,
                anchor,
                mode,
                kind: typeof options.kind === 'string' && options.kind
                    ? options.kind
                    : 'prop',
                nodes: sourceNodes.map((node, index) => ({
                    source: node,
                    reflection: reflectionNodes[index]
                })),
                lastState: null
            });
            return reflection;
        }

        function appendVectorState(values, vector, componentNames) {
            for (const name of componentNames) {
                const value = vector?.[name];
                values.push(Number.isFinite(value) ? value : 0);
            }
        }

        function captureObjectState(entry) {
            const values = [];
            const references = [];
            appendVectorState(values, entry.anchor, ['x', 'y', 'z']);
            for (const { source } of entry.nodes) {
                appendVectorState(values, source.position, ['x', 'y', 'z']);
                appendVectorState(values, source.quaternion, ['x', 'y', 'z', 'w']);
                appendVectorState(values, source.scale, ['x', 'y', 'z']);
                if (Array.isArray(source.matrixWorld?.elements)) {
                    values.push(...source.matrixWorld.elements);
                }
                values.push(
                    source.visible === false ? 0 : 1,
                    Number.isFinite(source.renderOrder) ? source.renderOrder : 0,
                    source.frustumCulled === false ? 0 : 1,
                    Number.isFinite(source.layers?.mask) ? source.layers.mask : 0
                );
                references.push(source, source.geometry || null);
                const materials = Array.isArray(source.material)
                    ? source.material
                    : [source.material];
                for (const material of materials) {
                    const map = material?.map;
                    references.push(material || null, map || null);
                    values.push(
                        Number.isFinite(material?.opacity) ? material.opacity : 1,
                        material?.transparent ? 1 : 0,
                        material?.visible === false ? 0 : 1,
                        Number.isFinite(material?.alphaTest) ? material.alphaTest : 0,
                        material?.depthTest === false ? 0 : 1,
                        material?.depthWrite === false ? 0 : 1,
                        material?.toneMapped === false ? 1 : 0
                    );
                    appendVectorState(values, material?.color, ['r', 'g', 'b']);
                    appendVectorState(values, map?.offset, ['x', 'y']);
                    appendVectorState(values, map?.repeat, ['x', 'y']);
                    values.push(
                        Number.isFinite(map?.rotation) ? map.rotation : 0,
                        Number.isFinite(map?.version) ? map.version : 0
                    );
                    if (Array.isArray(map?.matrix?.elements)) {
                        values.push(...map.matrix.elements);
                    } else {
                        values.push(...Array(16).fill(0));
                    }
                }
            }
            return { values, references };
        }

        function sameState(previous, next) {
            if (!previous || previous.values.length !== next.values.length ||
                previous.references.length !== next.references.length) return false;
            for (let index = 0; index < next.values.length; index++) {
                if (previous.values[index] !== next.values[index]) return false;
            }
            for (let index = 0; index < next.references.length; index++) {
                if (previous.references[index] !== next.references[index]) return false;
            }
            return true;
        }

        const reflectionMatrix = new THREE.Matrix4();
        const reflectionTranslation = new THREE.Matrix4();
        const reflectionScale = new THREE.Matrix4();
        const reflectionInverseTranslation = new THREE.Matrix4();

        function syncReflectedObjects() {
            let changed = false;
            const snapshots = [];
            for (const entry of reflectedObjects) {
                const { source, reflection, anchor, mode, nodes } = entry;
                source.updateMatrixWorld?.(true);
                const state = captureObjectState(entry);
                if (!sameState(entry.lastState, state)) {
                    changed = true;

                    for (const { source: sourceNode, reflection: reflectionNode } of nodes) {
                        reflectionNode.visible = sourceNode.visible;
                        reflectionNode.renderOrder = sourceNode.renderOrder;
                        reflectionNode.frustumCulled = sourceNode.frustumCulled;
                        reflectionNode.layers.mask = sourceNode.layers.mask;
                        reflectionNode.geometry = sourceNode.geometry;
                        reflectionNode.material = sourceNode.material;
                        if (sourceNode !== source) {
                            reflectionNode.position.copy(sourceNode.position);
                            reflectionNode.quaternion.copy(sourceNode.quaternion);
                            reflectionNode.scale.copy(sourceNode.scale);
                        }
                    }

                    if (mode === 'object') {
                        reflectionTranslation.makeTranslation(anchor.x, anchor.y, anchor.z);
                        reflectionScale.makeScale(1, -1, 1);
                        reflectionInverseTranslation.makeTranslation(-anchor.x, -anchor.y, -anchor.z);
                        reflectionMatrix
                            .copy(reflectionTranslation)
                            .multiply(reflectionScale)
                            .multiply(reflectionInverseTranslation)
                            .multiply(source.matrixWorld);
                        reflection.matrixAutoUpdate = false;
                        reflection.matrix.copy(reflectionMatrix);
                        reflection.matrixWorldNeedsUpdate = true;
                    } else {
                        // Billboard mode mirrors the sprite in its screen-facing
                        // plane around a foot/mount anchor, preserving the 2D art.
                        const offsetX = source.position.x - anchor.x;
                        const offsetY = source.position.y - anchor.y;
                        const offsetZ = source.position.z - anchor.z;
                        reflection.matrixAutoUpdate = true;
                        reflection.position.set(
                            anchor.x - offsetX,
                            anchor.y - offsetY,
                            anchor.z - offsetZ
                        );
                        reflection.quaternion.copy(source.quaternion);
                        reflection.scale.copy(source.scale);
                        reflection.scale.y *= -1;
                        reflection.updateMatrix();
                    }
                    reflection.updateMatrixWorld(true);
                }
                snapshots.push({ entry, state });
            }
            return { changed, snapshots };
        }

        function captureCameraState() {
            const values = [];
            appendVectorState(values, camera.position, ['x', 'y', 'z']);
            values.push(...camera.matrixWorld.elements);
            values.push(...camera.projectionMatrix.elements);
            return values;
        }

        function sameCameraState(first, second) {
            if (!first || first.length !== second.length) return false;
            for (let index = 0; index < second.length; index++) {
                if (first[index] !== second[index]) return false;
            }
            return true;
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
            if (width === targetWidth && height === targetHeight) return false;
            targetWidth = width;
            targetHeight = height;
            target.setSize(width, height);
            return true;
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

            const targetResized = resizeTarget();
            camera.updateMatrixWorld(true);
            const cameraState = captureCameraState();
            const objects = syncReflectedObjects();
            const cameraChanged = !sameCameraState(lastCameraState, cameraState);
            if (!targetResized && !cameraChanged && !objects.changed) {
                return false;
            }

            updateReflectionCamera();

            const previousTarget = renderer.getRenderTarget();
            const previousClippingPlanes = renderer.clippingPlanes;
            const previousLocalClipping = renderer.localClippingEnabled;
            const previousAutoClear = renderer.autoClear;
            const previousClearAlpha = renderer.getClearAlpha?.();

            try {
                renderer.clippingPlanes = [];
                renderer.localClippingEnabled = false;
                renderer.autoClear = true;
                // The capture texture is sampled by its alpha channel on the wet
                // floor. An opaque clear destroys the silhouette mask entirely.
                renderer.setClearAlpha?.(0);
                renderer.setRenderTarget(target);
                renderer.clear(true, true, true);
                renderer.render(reflectionScene, camera);
                lastRenderTime = now;
                lastCameraState = cameraState;
                for (const snapshot of objects.snapshots) {
                    snapshot.entry.lastState = snapshot.state;
                }
            } finally {
                renderer.setRenderTarget(previousTarget);
                renderer.clippingPlanes = previousClippingPlanes;
                renderer.localClippingEnabled = previousLocalClipping;
                renderer.autoClear = previousAutoClear;
                if (Number.isFinite(previousClearAlpha)) {
                    renderer.setClearAlpha?.(previousClearAlpha);
                }
            }
            return true;
        }

        // Test-only readback: verify that the offscreen capture contains actual
        // object pixels, not just an allocated texture or a successful shader.
        function inspectCapture() {
            if (targetWidth <= 0 || targetHeight <= 0 ||
                typeof renderer.readRenderTargetPixels !== 'function') {
                return null;
            }
            const pixels = new Uint8Array(targetWidth * targetHeight * 4);
            renderer.readRenderTargetPixels(
                target, 0, 0, targetWidth, targetHeight, pixels
            );
            let coveredPixels = 0;
            let coloredPixels = 0;
            let maxAlpha = 0;
            let minX = targetWidth;
            let minY = targetHeight;
            let maxX = -1;
            let maxY = -1;
            for (let y = 0; y < targetHeight; y++) {
                for (let x = 0; x < targetWidth; x++) {
                    const offset = (y * targetWidth + x) * 4;
                    const alpha = pixels[offset + 3];
                    if (alpha > 8) {
                        coveredPixels++;
                        maxAlpha = Math.max(maxAlpha, alpha);
                        minX = Math.min(minX, x);
                        minY = Math.min(minY, y);
                        maxX = Math.max(maxX, x);
                        maxY = Math.max(maxY, y);
                        if (pixels[offset] + pixels[offset + 1] +
                            pixels[offset + 2] > 24) {
                            coloredPixels++;
                        }
                    }
                }
            }
            return {
                width: targetWidth,
                height: targetHeight,
                coveredPixels,
                coloredPixels,
                coverage: coveredPixels / (targetWidth * targetHeight),
                maxAlpha,
                bounds: maxX >= 0
                    ? { minX, minY, maxX, maxY }
                    : null
            };
        }

        function applyTo(material, options = {}) {
            if (!material || material.userData?.bloodReflectionApplied) return material;
            const maskAttribute = typeof options.maskAttribute === 'string' &&
                /^[A-Za-z_][A-Za-z0-9_]*$/.test(options.maskAttribute)
                ? options.maskAttribute
                : null;
            const sharedSurfaceReflection = options.sharedSurfaceReflection || {};

            const previousCompile = material.onBeforeCompile;
            const previousCacheKey = material.customProgramCacheKey;
            material.onBeforeCompile = function (shader, activeRenderer) {
                if (previousCompile) previousCompile.call(this, shader, activeRenderer);

                shader.uniforms.bloodReflectionMap = { value: target.texture };
                shader.uniforms.bloodReflectionMatrix = { value: reflectionTextureMatrix };
                shader.uniforms.bloodUnifiedSurfaceMap = {
                    value: sharedSurfaceReflection.texture || null
                };
                shader.uniforms.bloodUnifiedSurfaceEnabled =
                    sharedSurfaceReflection.enabledUniform || { value: 0 };
                shader.uniforms.bloodUnifiedSurfaceTime =
                    sharedSurfaceReflection.timeUniform || { value: 0 };
                shader.uniforms.bloodUnifiedSurfaceWorldRepeat =
                    sharedSurfaceReflection.worldRepeatUniform || { value: { x: 256, y: 256 } };
                shader.uniforms.bloodUnifiedVirtualCeilingHeight =
                    sharedSurfaceReflection.virtualCeilingHeightUniform || { value: 640 };
                shader.uniforms.bloodUnifiedCameraDirection =
                    sharedSurfaceReflection.cameraDirectionUniform || { value: { x: 0, y: -1, z: 0 } };
                shader.uniforms.bloodUnifiedCameraCenter =
                    sharedSurfaceReflection.cameraCenterUniform || { value: { x: 0, y: 0 } };
                shader.uniforms.bloodUnifiedParallax =
                    sharedSurfaceReflection.parallaxUniform || { value: 0.58 };

                const maskVertexDeclarations = maskAttribute
                    ? `\nattribute float ${maskAttribute};\nvarying float vBloodReflectionMask;`
                    : '';
                shader.vertexShader = shader.vertexShader.replace(
                    '#include <common>',
                    '#include <common>\nuniform mat4 bloodReflectionMatrix;\nvarying vec4 vBloodReflectionCoord;\nvarying vec3 vBloodReflectionWorldPosition;' + maskVertexDeclarations
                );
                shader.vertexShader = shader.vertexShader.replace(
                    '#include <begin_vertex>',
                    '#include <begin_vertex>\nvec4 bloodWorldPosition = modelMatrix * vec4(transformed, 1.0);\nvBloodReflectionCoord = bloodReflectionMatrix * bloodWorldPosition;\nvBloodReflectionWorldPosition = bloodWorldPosition.xyz;' +
                    (maskAttribute ? `\nvBloodReflectionMask = ${maskAttribute};` : '')
                );

                shader.fragmentShader = shader.fragmentShader.replace(
                    '#include <common>',
                    '#include <common>\nuniform sampler2D bloodReflectionMap;\nuniform sampler2D bloodUnifiedSurfaceMap;\nuniform float bloodUnifiedSurfaceEnabled;\nuniform float bloodUnifiedSurfaceTime;\nuniform vec2 bloodUnifiedSurfaceWorldRepeat;\nuniform float bloodUnifiedVirtualCeilingHeight;\nuniform vec3 bloodUnifiedCameraDirection;\nuniform vec2 bloodUnifiedCameraCenter;\nuniform float bloodUnifiedParallax;\nvarying vec4 vBloodReflectionCoord;\nvarying vec3 vBloodReflectionWorldPosition;' +
                    (maskAttribute ? '\nvarying float vBloodReflectionMask;' : '')
                );
                shader.fragmentShader = shader.fragmentShader.replace(
                    '#include <map_fragment>',
                    '#include <map_fragment>\n' +
                    'vec2 bloodReflectionUv = vBloodReflectionCoord.xy / max(vBloodReflectionCoord.w, 0.0001);\n' +
                    'float bloodReflectionInside =\n' +
                    '    step(0.001, bloodReflectionUv.x) *\n' +
                    '    step(0.001, bloodReflectionUv.y) *\n' +
                    '    step(bloodReflectionUv.x, 0.999) *\n' +
                    '    step(bloodReflectionUv.y, 0.999);\n' +
                    'vec3 bloodSceneReflection = texture2D(bloodReflectionMap, bloodReflectionUv).rgb;\n' +
                    'bloodSceneReflection = clamp((bloodSceneReflection - vec3(0.5)) * 1.2 + vec3(0.5), 0.0, 1.0);\n' +
                    'vec3 bloodRedMirror = bloodSceneReflection * vec3(0.9, 0.11, 0.16);\n' +
                    'vec3 bloodMirrorColor = vec3(0.055, 0.0015, 0.006) + bloodRedMirror * 0.98;\n' +
                    'if (bloodUnifiedSurfaceEnabled > 0.5) {\n' +
                    '    vec3 virtualCeilingRay = reflect(bloodUnifiedCameraDirection, vec3(0.0, 1.0, 0.0));\n' +
                    '    float virtualCeilingDistance = (bloodUnifiedVirtualCeilingHeight - vBloodReflectionWorldPosition.y) / max(virtualCeilingRay.y, 0.001);\n' +
                    '    vec2 virtualCeilingWorldXZ = vBloodReflectionWorldPosition.xz + virtualCeilingRay.xz * virtualCeilingDistance;\n' +
                    '    vec2 parallaxCeilingWorldXZ = virtualCeilingWorldXZ - bloodUnifiedCameraCenter * (1.0 - bloodUnifiedParallax);\n' +
                    '    vec2 sharedSurfaceUv = parallaxCeilingWorldXZ / max(bloodUnifiedSurfaceWorldRepeat, vec2(1.0));\n' +
                    '    vec2 sharedSurfaceRipple = vec2(sin(vBloodReflectionWorldPosition.z * 0.055 + bloodUnifiedSurfaceTime), cos(vBloodReflectionWorldPosition.x * 0.049 - bloodUnifiedSurfaceTime * 0.8)) * 0.0028;\n' +
                    '    vec2 sharedSurfaceSampleUv = fract(sharedSurfaceUv + sharedSurfaceRipple);\n' +
                    '    vec2 sharedSurfaceBlurOffset = vec2(0.0021, 0.0016);\n' +
                    '    vec3 sharedSurfaceBlur = texture2D(bloodUnifiedSurfaceMap, sharedSurfaceSampleUv).rgb * 0.28;\n' +
                    '    sharedSurfaceBlur += texture2D(bloodUnifiedSurfaceMap, sharedSurfaceSampleUv + vec2(sharedSurfaceBlurOffset.x, 0.0)).rgb * 0.18;\n' +
                    '    sharedSurfaceBlur += texture2D(bloodUnifiedSurfaceMap, sharedSurfaceSampleUv - vec2(sharedSurfaceBlurOffset.x, 0.0)).rgb * 0.18;\n' +
                    '    sharedSurfaceBlur += texture2D(bloodUnifiedSurfaceMap, sharedSurfaceSampleUv + vec2(0.0, sharedSurfaceBlurOffset.y)).rgb * 0.18;\n' +
                    '    sharedSurfaceBlur += texture2D(bloodUnifiedSurfaceMap, sharedSurfaceSampleUv - vec2(0.0, sharedSurfaceBlurOffset.y)).rgb * 0.18;\n' +
                    '    vec3 sharedBloodReflection = sharedSurfaceBlur * vec3(0.72, 0.18, 0.22) + vec3(0.018, 0.002, 0.006);\n' +
                    '    bloodMirrorColor = mix(bloodMirrorColor, sharedBloodReflection, 0.58);\n' +
                    '}\n' +
                    `diffuseColor.rgb = mix(diffuseColor.rgb, bloodMirrorColor, 0.9 * bloodReflectionInside${maskAttribute ? ' * vBloodReflectionMask' : ''});`
                );
            };
            material.customProgramCacheKey = function () {
                const previous = previousCacheKey ? previousCacheKey.call(this) : '';
                return previous + '|black-knight-blood-mirror-v7-puddle-contrast20-shared-surface-feet-mask-' + (maskAttribute || 'none');
            };
            material.userData = material.userData || {};
            material.userData.bloodReflectionApplied = true;
            material.needsUpdate = true;
            return material;
        }

        function getRegisteredObjectCountsByKind() {
            const counts = {};
            for (const entry of reflectedObjects) {
                counts[entry.kind] = (counts[entry.kind] || 0) + 1;
            }
            return counts;
        }

        // Isolate one participant category for browser diagnostics. This path
        // is used only by the smoke test, never by the normal frame loop.
        function inspectCategoryCapture(kind) {
            if (typeof kind !== 'string' || !kind) return null;
            const now = Math.max(
                lastRenderTime + 1,
                globalThis.performance?.now?.() ?? Date.now()
            );
            const saved = reflectedObjects.map(entry => ({
                entry,
                visible: entry.source.visible,
                lastState: entry.lastState
            }));
            try {
                for (const entry of reflectedObjects) {
                    entry.source.visible = entry.kind === kind;
                    entry.lastState = null;
                }
                render(now);
                return inspectCapture();
            } finally {
                for (const item of saved) {
                    item.entry.source.visible = item.visible;
                    item.entry.lastState = null;
                }
                // Restore the complete shared capture before gameplay continues.
                render(now + 1);
            }
        }

        function dispose() {
            target.dispose();
            for (const entry of reflectedObjects) reflectionScene.remove(entry.reflection);
            reflectedObjects.length = 0;
        }

        return Object.freeze({
            texture: target.texture,
            textureMatrix: reflectionTextureMatrix,
            getRegisteredObjectCount: () => reflectedObjects.length,
            getRegisteredObjectCountsByKind,
            registerObject,
            applyTo,
            render,
            inspectCapture,
            inspectCategoryCapture,
            resize: resizeTarget,
            dispose
        });
    }

    return Object.freeze({ create });
});

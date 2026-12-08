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

        let resolutionScale = Number.isFinite(options.resolutionScale)
            ? Math.max(0.2, Math.min(1, options.resolutionScale))
            : 0.5;
        const maxWidth = Number.isFinite(options.maxWidth) ? options.maxWidth : 1024;
        const maxHeight = Number.isFinite(options.maxHeight) ? options.maxHeight : 768;
        const minSize = Number.isFinite(options.minSize) ? options.minSize : 256;
        let updateIntervalMs = Number.isFinite(options.updateIntervalMs)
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

        function applyReflectedObjectState(entry) {
            const { source, reflection, anchor, mode, nodes } = entry;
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

        function syncReflectedObjects(forceSync = false) {
            let changed = false;
            const snapshots = [];
            for (const entry of reflectedObjects) {
                const { source } = entry;
                source.updateMatrixWorld?.(true);

                // When the camera moves, a fresh capture is mandatory anyway.
                // Sync participants directly rather than allocating per-object
                // state/value/reference arrays just to detect changes.
                if (forceSync) {
                    applyReflectedObjectState(entry);
                    changed = true;
                    continue;
                }

                const state = captureObjectState(entry);
                if (!sameState(entry.lastState, state)) {
                    changed = true;
                    applyReflectedObjectState(entry);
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

        function setResolutionScale(value) {
            if (!Number.isFinite(value)) return false;
            const nextScale = Math.max(0.2, Math.min(1, value));
            if (Math.abs(nextScale - resolutionScale) < 0.0001) return false;
            resolutionScale = nextScale;
            targetWidth = 0;
            targetHeight = 0;
            lastCameraState = null;
            resizeTarget();
            return true;
        }

        function setUpdateIntervalMs(value) {
            if (!Number.isFinite(value)) return false;
            const nextInterval = Math.max(0, Math.min(200, value));
            if (nextInterval === updateIntervalMs) return false;
            updateIntervalMs = nextInterval;
            lastRenderTime = -Infinity;
            return true;
        }

        function invalidate() {
            targetWidth = 0;
            targetHeight = 0;
            lastCameraState = null;
            lastRenderTime = -Infinity;

            // A render target may hold an attachment allocated for an obsolete
            // drawing buffer or WebGL context. Release it so the next capture
            // creates a clean GPU allocation before the puddle shader samples it.
            target.dispose();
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
            const cameraChanged = !sameCameraState(lastCameraState, cameraState);
            const objects = syncReflectedObjects(cameraChanged || targetResized);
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
            const settings = sharedSurfaceReflection.settings || {};

            const previousCompile = material.onBeforeCompile;
            const previousCacheKey = material.customProgramCacheKey;
            material.onBeforeCompile = function (shader, activeRenderer) {
                if (previousCompile) previousCompile.call(this, shader, activeRenderer);

                shader.uniforms.bloodReflectionMap = { value: target.texture };
                shader.uniforms.bloodReflectionMatrix = { value: reflectionTextureMatrix };
                shader.uniforms.bloodUnifiedSurfaceMap = {
                    value: sharedSurfaceReflection.texture || null
                };
                shader.uniforms.bloodUnifiedRoomCeilingMap = { value: sharedSurfaceReflection.roomTexture || sharedSurfaceReflection.texture || null };
                shader.uniforms.bloodUnifiedCorridorCeilingMap = { value: sharedSurfaceReflection.corridorTexture || sharedSurfaceReflection.texture || null };
                shader.uniforms.bloodUnifiedLayoutMap = { value: sharedSurfaceReflection.layoutMap || null };
                shader.uniforms.bloodUnifiedTransitionMask = { value: sharedSurfaceReflection.transitionMask || null };
                shader.uniforms.bloodUnifiedCeilingGridSize = sharedSurfaceReflection.gridSizeUniform || { value: { x: 96, y: 54 } };
                shader.uniforms.bloodUnifiedCeilingTileSize = sharedSurfaceReflection.tileSizeUniform || { value: 64 };
                shader.uniforms.bloodUnifiedRoomTextureAspect = sharedSurfaceReflection.roomTextureAspectUniform || { value: 1456 / 720 };
                shader.uniforms.bloodUnifiedSurfaceEnabled = sharedSurfaceReflection.enabledUniform || { value: 0 };
                shader.uniforms.bloodUnifiedSurfaceTime = sharedSurfaceReflection.timeUniform || { value: 0 };
                shader.uniforms.bloodUnifiedSurfaceWorldRepeat = sharedSurfaceReflection.worldRepeatUniform || { value: { x: 256, y: 256 } };
                shader.uniforms.bloodUnifiedCameraGridPosition = sharedSurfaceReflection.cameraGridPositionUniform || { value: { x: 0, y: 0 } };
                shader.uniforms.bloodUnifiedParallax = sharedSurfaceReflection.parallaxUniform || { value: 0.30 };
                shader.uniforms.bloodReflectionStrength = settings.strength || { value: 0.9 };
                shader.uniforms.bloodSceneReflectionTint = settings.sceneTint || { value: 0.98 };
                shader.uniforms.bloodSceneReflectionBlur = settings.sceneBlur || { value: 0 };
                shader.uniforms.bloodUnifiedCeilingMix = settings.ceilingMix || { value: 0.58 };
                shader.uniforms.bloodUnifiedCeilingBrightness = settings.ceilingBrightness || { value: 1 };
                shader.uniforms.bloodUnifiedRipple = settings.ceilingRipple || { value: 1 };
                shader.uniforms.bloodUnifiedCeilingBlur = settings.ceilingBlur || { value: 1 };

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
                    '#include <common>\nuniform sampler2D bloodReflectionMap;\nuniform sampler2D bloodUnifiedSurfaceMap;\nuniform sampler2D bloodUnifiedRoomCeilingMap;\nuniform sampler2D bloodUnifiedCorridorCeilingMap;\nuniform sampler2D bloodUnifiedLayoutMap;\nuniform sampler2D bloodUnifiedTransitionMask;\nuniform vec2 bloodUnifiedCeilingGridSize;\nuniform float bloodUnifiedCeilingTileSize;\nuniform float bloodUnifiedRoomTextureAspect;\nuniform float bloodUnifiedSurfaceEnabled;\nuniform float bloodUnifiedSurfaceTime;\nuniform vec2 bloodUnifiedSurfaceWorldRepeat;\nuniform vec2 bloodUnifiedCameraGridPosition;\nuniform float bloodUnifiedParallax;\nuniform float bloodReflectionStrength;\nuniform float bloodSceneReflectionTint;\nuniform float bloodSceneReflectionBlur;\nuniform float bloodUnifiedCeilingMix;\nuniform float bloodUnifiedCeilingBrightness;\nuniform float bloodUnifiedRipple;\nuniform float bloodUnifiedCeilingBlur;\nvarying vec4 vBloodReflectionCoord;\nvarying vec3 vBloodReflectionWorldPosition;' +
                    (maskAttribute ? '\nvarying float vBloodReflectionMask;' : '')
                );
                const ceilingShaderFunctions = `
vec3 blurBloodUnifiedCeilingTexture(sampler2D t,vec2 uv){vec2 s=clamp(uv,vec2(.001),vec2(.999)),o=vec2(.0021,.0016)*bloodUnifiedCeilingBlur;vec3 c=texture2D(t,s).rgb*.28;c+=texture2D(t,s+vec2(o.x,0.)).rgb*.18;c+=texture2D(t,s-vec2(o.x,0.)).rgb*.18;c+=texture2D(t,s+vec2(0.,o.y)).rgb*.18;c+=texture2D(t,s-vec2(0.,o.y)).rgb*.18;return c;}
float bloodUnifiedCeilingTransitionFade(vec2 p){vec2 gp=p/max(bloodUnifiedCeilingTileSize,1.),cell=floor(gp),mu=clamp((cell+vec2(.5))/bloodUnifiedCeilingGridSize,vec2(.001),vec2(.999));vec4 e=texture2D(bloodUnifiedTransitionMask,mu);vec2 l=fract(gp);float d=1.;if(e.r>.5)d=min(d,l.x);if(e.g>.5)d=min(d,1.-l.x);if(e.b>.5)d=min(d,l.y);if(e.a>.5)d=min(d,1.-l.y);return smoothstep(0.,.16,d);}
vec3 sampleBloodUnifiedCeiling(vec2 p,vec2 rg){vec2 gp=p/max(bloodUnifiedCeilingTileSize,1.),cell=floor(gp),mu=clamp((cell+vec2(.5))/bloodUnifiedCeilingGridSize,vec2(.001),vec2(.999));vec4 i=texture2D(bloodUnifiedLayoutMap,mu);float sh=1.-bloodUnifiedParallax;
if(i.a>0.){vec2 sz=max(i.ba,vec2(1.)),l=gp-i.rg;float ar=sz.x/sz.y;vec2 cam=clamp((bloodUnifiedCameraGridPosition-(i.rg+sz*.5))/sz,vec2(-.5),vec2(.5));vec2 uv,co,ri;
if(ar>1.15){uv=vec2(l.x/sz.x,l.y/sz.y);co=cam*sh;ri=rg/sz;}else if(ar<.85){uv=vec2(l.y/sz.y,1.-l.x/sz.x);co=vec2(cam.y,-cam.x)*sh;ri=vec2(rg.y/sz.y,-rg.x/sz.x);}else{uv=vec2(.5+(l.x-sz.x*.5)/sz.y/max(bloodUnifiedRoomTextureAspect,.001),l.y/sz.y);co=vec2(cam.x*ar/max(bloodUnifiedRoomTextureAspect,.001),cam.y)*sh;ri=vec2(rg.x/sz.y/max(bloodUnifiedRoomTextureAspect,.001),rg.y/sz.y);}return blurBloodUnifiedCeilingTexture(bloodUnifiedRoomCeilingMap,uv-co+ri);}
if(i.a<0.){float run=max(i.b,1.);vec2 uv,co,ri;if(i.a>-1.5){uv=vec2((gp.x-i.r)/run,(gp.y-i.g)/3.);co=vec2(clamp((bloodUnifiedCameraGridPosition.x-(i.r+run*.5))/run,-.5,.5),clamp((bloodUnifiedCameraGridPosition.y-(i.g+1.5))/3.,-.5,.5))*sh;ri=vec2(rg.x/run,rg.y/3.);}else{uv=vec2((gp.y-i.r)/run,(gp.x-i.g)/3.);co=vec2(clamp((bloodUnifiedCameraGridPosition.y-(i.r+run*.5))/run,-.5,.5),clamp((bloodUnifiedCameraGridPosition.x-(i.g+1.5))/3.,-.5,.5))*sh;ri=vec2(rg.y/run,rg.x/3.);}return blurBloodUnifiedCeilingTexture(bloodUnifiedCorridorCeilingMap,uv-co+ri);}
return blurBloodUnifiedCeilingTexture(bloodUnifiedSurfaceMap,fract(p/max(bloodUnifiedSurfaceWorldRepeat,vec2(1.)))+rg);}
`;
                shader.fragmentShader = shader.fragmentShader.replace(
                    'void main() {',
                    ceilingShaderFunctions + '\nvoid main() {'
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
                    'vec2 bloodSceneBlurOffset = vec2(.0015, .0011) * bloodSceneReflectionBlur;\n' +
                    'vec3 bloodSceneReflection = texture2D(bloodReflectionMap, bloodReflectionUv).rgb * 0.5;\n' +
                    'bloodSceneReflection += texture2D(bloodReflectionMap, clamp(bloodReflectionUv + vec2(bloodSceneBlurOffset.x, 0.0), vec2(0.001), vec2(0.999))).rgb * 0.125;\n' +
                    'bloodSceneReflection += texture2D(bloodReflectionMap, clamp(bloodReflectionUv - vec2(bloodSceneBlurOffset.x, 0.0), vec2(0.001), vec2(0.999))).rgb * 0.125;\n' +
                    'bloodSceneReflection += texture2D(bloodReflectionMap, clamp(bloodReflectionUv + vec2(0.0, bloodSceneBlurOffset.y), vec2(0.001), vec2(0.999))).rgb * 0.125;\n' +
                    'bloodSceneReflection += texture2D(bloodReflectionMap, clamp(bloodReflectionUv - vec2(0.0, bloodSceneBlurOffset.y), vec2(0.001), vec2(0.999))).rgb * 0.125;\n' +
                    '' +
                    'vec3 bloodRedMirror = bloodSceneReflection * vec3(0.9, 0.11, 0.16) * bloodSceneReflectionTint;\n' +
                    'vec3 bloodMirrorColor = vec3(0.055, 0.0015, 0.006) + bloodRedMirror * 0.98;\n' +
                    'if (bloodUnifiedSurfaceEnabled > 0.5) {\n' +
                    '    vec2 sharedSurfaceRipple = vec2(sin(vBloodReflectionWorldPosition.z * 0.055 + bloodUnifiedSurfaceTime), cos(vBloodReflectionWorldPosition.x * 0.049 - bloodUnifiedSurfaceTime * 0.8)) * (0.0028 * bloodUnifiedRipple);\n' +
                    '    vec2 rippleGrid = sharedSurfaceRipple * 120.0 / max(bloodUnifiedCeilingTileSize, 1.0);\n' +
                    '    vec3 sharedSurfaceBlur = sampleBloodUnifiedCeiling(vBloodReflectionWorldPosition.xz, rippleGrid);\n' +
                    '    float transitionFade = bloodUnifiedCeilingTransitionFade(vBloodReflectionWorldPosition.xz);\n' +
                    '    vec3 sharedBloodReflection = sharedSurfaceBlur * vec3(0.72, 0.18, 0.22) * bloodUnifiedCeilingBrightness + vec3(0.018, 0.002, 0.006);\n' +
                    '    bloodMirrorColor = mix(bloodMirrorColor, sharedBloodReflection, bloodUnifiedCeilingMix * transitionFade);\n' +
                    '}\n' +
                    `diffuseColor.rgb = mix(diffuseColor.rgb, bloodMirrorColor, clamp(bloodReflectionStrength, 0.0, 1.0) * bloodReflectionInside${maskAttribute ? ' * vBloodReflectionMask' : ''});`
                );
            };
            material.customProgramCacheKey = function () {
                const previous = previousCacheKey ? previousCacheKey.call(this) : '';
                return previous + '|black-knight-blood-mirror-v11-adjustable-reflections-feet-mask-' + (maskAttribute || 'none');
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
            setResolutionScale,
            setUpdateIntervalMs,
            invalidate,
            dispose
        });
    }

    return Object.freeze({ create });
});

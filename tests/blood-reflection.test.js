const assert = require('node:assert/strict');
const bloodReflection = require('../blood-reflection.js');

class Matrix4 {
    constructor() {
        this.elements = [1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1];
    }
    set(...values) { this.elements = values.slice(); return this; }
    copy(other) { this.elements = other.elements.slice(); return this; }
    multiply(other) {
        const a = this.elements.slice();
        const b = other.elements;
        const result = Array(16).fill(0);
        for (let column = 0; column < 4; column++) {
            for (let row = 0; row < 4; row++) {
                for (let index = 0; index < 4; index++) {
                    result[column * 4 + row] +=
                        a[index * 4 + row] * b[column * 4 + index];
                }
            }
        }
        this.elements = result;
        return this;
    }
    makeTranslation(x, y, z) {
        this.elements = [1,0,0,0, 0,1,0,0, 0,0,1,0, x,y,z,1];
        return this;
    }
    makeScale(x, y, z) {
        this.elements = [x,0,0,0, 0,y,0,0, 0,0,z,0, 0,0,0,1];
        return this;
    }
}

class Vector2 {
    constructor(x = 0, y = 0) { this.x = x; this.y = y; }
}

class Vector3 {
    constructor(x = 0, y = 0, z = 0) {
        this.x = x; this.y = y; this.z = z;
    }
    set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
    copy(other) { this.x = other.x; this.y = other.y; this.z = other.z; return this; }
}

class Quaternion {
    constructor(x = 0, y = 0, z = 0, w = 1) {
        this.x = x; this.y = y; this.z = z; this.w = w;
    }
    copy(other) {
        this.x = other.x; this.y = other.y; this.z = other.z; this.w = other.w;
        return this;
    }
}

class Scene {
    constructor() { this.children = []; }
    add(object) {
        if (object.parent) object.parent.remove(object);
        this.children.push(object);
        object.parent = this;
    }
    remove(object) {
        const index = this.children.indexOf(object);
        if (index >= 0) this.children.splice(index, 1);
        object.parent = null;
    }
}

class ReflectableObject {
    constructor() {
        this.position = new Vector3();
        this.quaternion = new Quaternion();
        this.scale = new Vector3(1, 1, 1);
        this.geometry = { id: 'shared-geometry' };
        this.matrix = new Matrix4();
        this.matrixWorld = new Matrix4();
        this.matrixAutoUpdate = true;
        this.matrixWorldNeedsUpdate = false;
        this.children = [];
        this.material = {
            id: 'shared-material',
            opacity: 1,
            transparent: false,
            color: { r: 1, g: 1, b: 1 },
            map: {
                offset: { x: 0, y: 0 },
                repeat: { x: 1, y: 1 },
                rotation: 0,
                matrix: { elements: Array(16).fill(0) }
            }
        };
        this.visible = true;
        this.renderOrder = 10;
        this.frustumCulled = false;
        this.layers = { mask: 1 };
        this.userData = { shadowAnchor: new Vector3() };
        this.parent = null;
    }
    traverse(callback) {
        callback(this);
        for (const child of this.children) child.traverse(callback);
    }
    add(child) {
        this.children.push(child);
        child.parent = this;
    }
    clone(recursive = true) {
        const copy = new ReflectableObject();
        copy.position.copy(this.position);
        copy.quaternion.copy(this.quaternion);
        copy.scale.copy(this.scale);
        copy.geometry = this.geometry;
        copy.matrix.copy(this.matrix);
        copy.matrixWorld.copy(this.matrixWorld);
        copy.matrixAutoUpdate = this.matrixAutoUpdate;
        copy.matrixWorldNeedsUpdate = this.matrixWorldNeedsUpdate;
        copy.material = this.material;
        copy.visible = this.visible;
        copy.renderOrder = this.renderOrder;
        copy.frustumCulled = this.frustumCulled;
        copy.layers.mask = this.layers.mask;
        copy.userData.shadowAnchor.copy(this.userData.shadowAnchor);
        if (recursive) {
            for (const child of this.children) copy.add(child.clone(true));
        }
        return copy;
    }
    updateMatrix() {}
    updateMatrixWorld() {}
}

let lastCreatedRenderTarget = null;
class WebGLRenderTarget {
    constructor(width, height) {
        this.width = width; this.height = height;
        this.texture = {}; this.disposed = false;
        lastCreatedRenderTarget = this;
    }
    setSize(width, height) { this.width = width; this.height = height; }
    dispose() { this.disposed = true; }
}

const THREE = {
    WebGLRenderTarget, Matrix4, Vector2, Vector3, Scene,
    LinearFilter: 1, RGBAFormat: 2, SRGBColorSpace: 'srgb'
};

const camera = {
    position: { x: 0 },
    matrixWorld: new Matrix4(),
    matrixWorldInverse: new Matrix4(),
    projectionMatrix: new Matrix4(),
    projectionMatrixInverse: new Matrix4(),
    updateMatrixWorld() { this.matrixWorldInverse.elements[0] = 123; }
};
camera.projectionMatrix.elements[0] = 1;

const sourceScene = new Scene();
const knight = new ReflectableObject();
const puddleThatMustNotBeCaptured = new ReflectableObject();
sourceScene.add(knight);
sourceScene.add(puddleThatMustNotBeCaptured);

const initialTarget = { id: 'previous-render-target' };
const initialClippingPlanes = [{ id: 'existing-clip' }];
let reflectedRenderCount = 0;
let capturedScene = null;
let capturedCharacter = null;
let expectedReflectedChildren = 1;
let clearAlpha = 0.75;
const renderer = {
    clippingPlanes: initialClippingPlanes,
    localClippingEnabled: true,
    autoClear: false,
    currentTarget: initialTarget,
    getDrawingBufferSize(size) { size.x = 800; size.y = 600; return size; },
    getRenderTarget() { return this.currentTarget; },
    setRenderTarget(target) { this.currentTarget = target; },
    getClearAlpha() { return clearAlpha; },
    setClearAlpha(value) { clearAlpha = value; },
    clear() {},
    render(renderedScene, renderedCamera) {
        assert.equal(clearAlpha, 0,
            'the reflection target must preserve transparent pixels outside sprite silhouettes');
        assert.notEqual(renderedScene, sourceScene);
        assert.equal(renderedCamera, camera,
            'the reflection uses the main camera after explicitly flipping the billboard around its feet');
        assert.equal(renderedCamera.projectionMatrix.elements[0], 1,
            'the main camera projection must not be modified for the 2D reflection');
        assert.deepEqual(renderer.clippingPlanes, []);
        assert.equal(renderer.localClippingEnabled, false);
        assert.equal(renderedScene.children.length, expectedReflectedChildren,
            'only explicitly registered reflection participants may enter the capture');
        capturedScene = renderedScene;
        capturedCharacter = renderedScene.children[0];
        reflectedRenderCount++;
    }
};

const reflection = bloodReflection.create(THREE, renderer, sourceScene, camera, {
    resolutionScale: 0.5,
    maxWidth: 1024,
    maxHeight: 768,
    updateIntervalMs: 0
});
const reflectionRenderTarget = lastCreatedRenderTarget;
assert.ok(reflectionRenderTarget, 'reflection system must allocate its render target');
assert.equal(typeof reflection.render, 'function');
assert.equal(typeof reflection.applyTo, 'function');
assert.equal(typeof reflection.registerObject, 'function');
assert.equal(typeof reflection.inspectCapture, 'function');
assert.equal(typeof reflection.setResolutionScale, 'function');
assert.equal(typeof reflection.setUpdateIntervalMs, 'function');
assert.equal(reflection.texture.colorSpace, 'srgb');

const reflectedKnight = reflection.registerObject(knight);
assert.equal(reflection.registerObject(knight), reflectedKnight,
    'registering the same character twice must reuse its mirror object');
knight.position.set(7, 32, 3);
knight.userData.shadowAnchor.set(7, 0, 3);
knight.renderOrder = 12.5;
knight.visible = true;

const material = { userData: {}, needsUpdate: false };
reflection.applyTo(material);
assert.equal(material.needsUpdate, true);
const shader = {
    uniforms: {},
    vertexShader: '#include <common>\nvoid main() {\n#include <begin_vertex>\n#include <worldpos_vertex>\n}',
    fragmentShader: '#include <common>\nvoid main() {\n#include <map_fragment>\n}'
};
material.onBeforeCompile(shader, renderer);
assert.ok(shader.uniforms.bloodReflectionMap);
assert.ok(shader.uniforms.bloodReflectionMatrix);
assert.match(shader.vertexShader, /vec4 bloodWorldPosition = modelMatrix \* vec4\(transformed, 1\.0\)/);
assert.match(shader.vertexShader, /vBloodReflectionCoord = bloodReflectionMatrix \* bloodWorldPosition/);
assert.match(shader.fragmentShader, /bloodSceneReflection/);
assert.match(shader.fragmentShader, /bloodRedMirror/);
assert.doesNotMatch(shader.fragmentShader, /bloodReflectionUv\.y\s*=/,
    'UV must not receive another vertical flip; the registered billboard geometry is already mirrored');
assert.match(material.customProgramCacheKey(), /blood-mirror-v11-adjustable-reflections-feet-mask-none/);

const maskedMaterial = { userData: {}, needsUpdate: false };
reflection.applyTo(maskedMaterial, { maskAttribute: 'bloodPuddleReflection' });
const maskedShader = {
    uniforms: {},
    vertexShader: '#include <common>\\nvoid main() {\\n#include <begin_vertex>\\n}',
    fragmentShader: '#include <common>\\nvoid main() {\\n#include <map_fragment>\\n}'
};
maskedMaterial.onBeforeCompile(maskedShader, renderer);
assert.match(maskedShader.vertexShader, /attribute float bloodPuddleReflection/);
assert.match(maskedShader.vertexShader, /vBloodReflectionMask = bloodPuddleReflection/);
assert.match(maskedShader.fragmentShader, /bloodReflectionInside \* vBloodReflectionMask/);
assert.match(maskedMaterial.customProgramCacheKey(), /blood-mirror-v11-adjustable-reflections-feet-mask-bloodPuddleReflection/);

const sharedSurfaceTexture = { id: 'shared-floor-texture-placeholder' };
const sharedRoomCeilingTexture = { id: 'room-ceiling' };
const sharedCorridorCeilingTexture = { id: 'corridor-ceiling' };
const sharedLayoutMap = { id: 'ceiling-layout-map' };
const sharedTransitionMask = { id: 'ceiling-transition-mask' };
const sharedGridSizeUniform = { value: new Vector2(96, 54) };
const sharedTileSizeUniform = { value: 64 };
const sharedRoomAspectUniform = { value: 1456 / 720 };
const sharedSurfaceEnabledUniform = { value: 1 };
const sharedSurfaceTimeUniform = { value: 12.5 };
const sharedSurfaceWorldRepeatUniform = { value: new Vector2(256, 256) };
const sharedSurfaceCameraGridPositionUniform = { value: new Vector2(8.5, 6.5) };
const sharedSurfaceParallaxUniform = { value: 0.30 };
const bloodSettings = {
    strength: { value: 0.75 },
    sceneTint: { value: 1.1 },
    sceneBlur: { value: 0.5 },
    ceilingMix: { value: 0.42 },
    ceilingBrightness: { value: 1.2 },
    ceilingRipple: { value: 0.8 },
    ceilingBlur: { value: 1.4 }
};
const sharedSurfaceMaterial = { userData: {}, needsUpdate: false };
reflection.applyTo(sharedSurfaceMaterial, {
    sharedSurfaceReflection: {
        texture: sharedSurfaceTexture,
        roomTexture: sharedRoomCeilingTexture,
        corridorTexture: sharedCorridorCeilingTexture,
        layoutMap: sharedLayoutMap,
        transitionMask: sharedTransitionMask,
        gridSizeUniform: sharedGridSizeUniform,
        tileSizeUniform: sharedTileSizeUniform,
        roomTextureAspectUniform: sharedRoomAspectUniform,
        enabledUniform: sharedSurfaceEnabledUniform,
        timeUniform: sharedSurfaceTimeUniform,
        worldRepeatUniform: sharedSurfaceWorldRepeatUniform,
        cameraGridPositionUniform: sharedSurfaceCameraGridPositionUniform,
        parallaxUniform: sharedSurfaceParallaxUniform,
        settings: bloodSettings
    }
});
const sharedSurfaceShader = {
    uniforms: {},
    vertexShader: '#include <common>\nvoid main() {\n#include <begin_vertex>\n}',
    fragmentShader: '#include <common>\nvoid main() {\n#include <map_fragment>\n}'
};
sharedSurfaceMaterial.onBeforeCompile(sharedSurfaceShader, renderer);
assert.equal(sharedSurfaceShader.uniforms.bloodUnifiedSurfaceMap.value, sharedSurfaceTexture);
assert.equal(sharedSurfaceShader.uniforms.bloodUnifiedRoomCeilingMap.value, sharedRoomCeilingTexture);
assert.equal(sharedSurfaceShader.uniforms.bloodUnifiedCorridorCeilingMap.value, sharedCorridorCeilingTexture);
assert.equal(sharedSurfaceShader.uniforms.bloodUnifiedLayoutMap.value, sharedLayoutMap);
assert.equal(sharedSurfaceShader.uniforms.bloodUnifiedTransitionMask.value, sharedTransitionMask);
assert.equal(sharedSurfaceShader.uniforms.bloodUnifiedCeilingGridSize, sharedGridSizeUniform);
assert.equal(sharedSurfaceShader.uniforms.bloodUnifiedCeilingTileSize, sharedTileSizeUniform);
assert.equal(sharedSurfaceShader.uniforms.bloodUnifiedRoomTextureAspect, sharedRoomAspectUniform);
assert.equal(sharedSurfaceShader.uniforms.bloodUnifiedSurfaceEnabled, sharedSurfaceEnabledUniform);
assert.equal(sharedSurfaceShader.uniforms.bloodUnifiedSurfaceTime, sharedSurfaceTimeUniform);
assert.equal(sharedSurfaceShader.uniforms.bloodUnifiedSurfaceWorldRepeat, sharedSurfaceWorldRepeatUniform);
assert.equal(sharedSurfaceShader.uniforms.bloodUnifiedCameraGridPosition, sharedSurfaceCameraGridPositionUniform);
assert.equal(sharedSurfaceShader.uniforms.bloodUnifiedParallax, sharedSurfaceParallaxUniform);
assert.equal(sharedSurfaceShader.uniforms.bloodReflectionStrength, bloodSettings.strength);
assert.equal(sharedSurfaceShader.uniforms.bloodSceneReflectionTint, bloodSettings.sceneTint);
assert.equal(sharedSurfaceShader.uniforms.bloodSceneReflectionBlur, bloodSettings.sceneBlur);
assert.equal(sharedSurfaceShader.uniforms.bloodUnifiedCeilingMix, bloodSettings.ceilingMix);
assert.equal(sharedSurfaceShader.uniforms.bloodUnifiedCeilingBrightness, bloodSettings.ceilingBrightness);
assert.equal(sharedSurfaceShader.uniforms.bloodUnifiedRipple, bloodSettings.ceilingRipple);
assert.equal(sharedSurfaceShader.uniforms.bloodUnifiedCeilingBlur, bloodSettings.ceilingBlur);
assert.match(sharedSurfaceShader.vertexShader, /vBloodReflectionWorldPosition = bloodWorldPosition\.xyz/);
assert.match(sharedSurfaceShader.fragmentShader, /sampleBloodUnifiedCeiling\(vBloodReflectionWorldPosition\.xz, rippleGrid\)/);
assert.match(sharedSurfaceShader.fragmentShader, /bloodUnifiedCeilingTransitionFade/);
assert.doesNotMatch(sharedSurfaceShader.fragmentShader, /virtualCeilingWorldXZ|bloodUnifiedCameraOffset/);
assert.match(sharedSurfaceShader.fragmentShader, /sharedSurfaceBlur/);
assert.match(sharedSurfaceShader.fragmentShader, /bloodUnifiedSurfaceMap/);
assert.match(sharedSurfaceShader.fragmentShader, /bloodSceneReflectionBlur/);
assert.match(sharedSurfaceShader.fragmentShader, /bloodUnifiedCeilingBrightness/);
assert.match(sharedSurfaceShader.fragmentShader, /bloodUnifiedCeilingMix/);
assert.match(sharedSurfaceShader.fragmentShader, /bloodUnifiedRoomCeilingMap/);
assert.match(sharedSurfaceShader.fragmentShader, /bloodUnifiedCorridorCeilingMap/);
assert.match(sharedSurfaceShader.fragmentShader, /bloodUnifiedLayoutMap/);
assert.match(sharedSurfaceShader.fragmentShader, /bloodUnifiedTransitionMask/);
assert.ok(sharedSurfaceShader.fragmentShader.includes('vec4 i=texture2D(bloodUnifiedLayoutMap,mu)'));
assert.doesNotMatch(sharedSurfaceShader.fragmentShader, /vec4 layout =/);
assert.match(sharedSurfaceShader.fragmentShader, /sampleBloodUnifiedCeiling/);
assert.match(sharedSurfaceShader.fragmentShader, /float sh=1\.-bloodUnifiedParallax/);
assert.match(sharedSurfaceShader.fragmentShader, /uv=vec2\(l\.x\/sz\.x,l\.y\/sz\.y\)/);
assert.match(sharedSurfaceShader.fragmentShader, /if\(i\.a>-1\.5\)/);
assert.match(sharedSurfaceShader.fragmentShader, /vec2 s=clamp\(uv,vec2\(\.001\),vec2\(\.999\)\)/);

assert.equal(reflection.render(0), true);
assert.equal(reflectedRenderCount, 1);
assert.equal(clearAlpha, 0.75,
    'the main scene clear alpha must be restored after the offscreen capture');
assert.equal(capturedScene.children[0], reflectedKnight);
assert.equal(capturedCharacter.position.x, 7);
assert.equal(capturedCharacter.position.y, -32,
    'the mirrored billboard centre must be the same height below the feet anchor');
assert.equal(capturedCharacter.position.z, 3);
assert.equal(capturedCharacter.scale.y, -1,
    'the sprite quad itself must be vertically flipped');
assert.equal(capturedCharacter.renderOrder, 12.5);
assert.equal(capturedCharacter.geometry, knight.geometry);
assert.equal(capturedCharacter.material, knight.material);
assert.equal(capturedScene.children.includes(puddleThatMustNotBeCaptured), false);
assert.equal(sourceScene.children.includes(puddleThatMustNotBeCaptured), true);

knight.position.set(7, 40, 3);
assert.equal(reflection.render(16), true,
    'the reflection must update on the very next rendered frame');
assert.equal(capturedCharacter.position.y, -40,
    'the reflected copy must follow the animated/current billboard position without a 100 ms delay');
assert.equal(reflectedRenderCount, 2);
knight.position.set(7, 48, 3);
assert.equal(reflection.render(32), true,
    'every frame must refresh the reflected sprite transform');
assert.equal(capturedCharacter.position.y, -48);
assert.equal(reflectedRenderCount, 3);
assert.equal(reflection.render(48), false,
    'a stationary scene must reuse the existing reflection instead of rendering it again');
assert.equal(reflectedRenderCount, 3);

knight.material.map.offset.x = 0.25;
assert.equal(reflection.render(64), true,
    'changing the atlas UV offset must refresh the reflected animation frame');
assert.equal(reflectedRenderCount, 4);

assert.equal(reflection.render(80), false,
    'the updated animation frame must remain cached while it is unchanged');
knight.position.set(7, 56, 3);
camera.position.x = 5;
assert.equal(reflection.render(96), true,
    'moving the camera must refresh the reflection projection');
assert.equal(capturedCharacter.position.y, -56,
    'camera movement must still synchronize the latest character transform');
assert.equal(reflectedRenderCount, 5);

reflection.invalidate();
assert.equal(reflectionRenderTarget.disposed, true,
    'invalidating viewport or context must release the stale GPU render target');
assert.equal(reflection.render(97), true,
    'viewport invalidation must force a fresh reflected capture');
assert.equal(reflectedRenderCount, 6);

const prop = new ReflectableObject();
prop.position.set(4, 24, 8);
prop.matrixWorld.makeTranslation(4, 24, 8);
const propReflection = reflection.registerObject(prop, {
    mode: 'object',
    anchor: new Vector3(4, 0, 8)
});
expectedReflectedChildren = 2;
assert.ok(propReflection, 'generic 3D props must use the shared reflection registry');
assert.equal(reflection.render(112), true,
    'registering a new prop must refresh the shared capture');
assert.equal(propReflection.matrixAutoUpdate, false,
    'generic 3D props use a world-space floor mirror matrix');
assert.equal(propReflection.matrix.elements[5], -1,
    'generic 3D props must be mirrored over the horizontal floor plane');
assert.equal(propReflection.matrix.elements[13], -24,
    'the reflected prop must extend below its ground anchor');
assert.equal(reflection.getRegisteredObjectCount(), 2,
    'the shared registry exposes the number of reflected objects');

assert.equal(renderer.currentTarget, initialTarget);
assert.equal(renderer.clippingPlanes, initialClippingPlanes);
assert.equal(renderer.localClippingEnabled, true);
assert.equal(renderer.autoClear, false);
reflection.dispose();

console.log('PASS: billboard reflection is vertically flipped and anchored exactly at each character floor point.');

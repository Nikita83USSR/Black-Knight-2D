const assert = require('node:assert/strict');
const bloodReflection = require('../blood-reflection.js');

class Matrix4 {
    constructor() {
        this.elements = Array(16).fill(0);
    }
    set(...values) {
        this.elements = values.slice();
        return this;
    }
    makeRotationZ() {
        this.elements = Array(16).fill(0);
        this.elements[0] = -1;
        this.elements[5] = -1;
        this.elements[10] = 1;
        this.elements[15] = 1;
        return this;
    }
    copy(other) {
        this.elements = other.elements.slice();
        return this;
    }
    premultiply() { return this; }
    multiply() { return this; }
    invert() { return this; }
}

class Vector2 {
    constructor(x = 0, y = 0) { this.x = x; this.y = y; }
}

class Vector3 {
    constructor(x = 0, y = 0, z = 0) {
        this.x = x;
        this.y = y;
        this.z = z;
    }
    copy(other) {
        this.x = other.x;
        this.y = other.y;
        this.z = other.z;
        return this;
    }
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
    constructor() { this.children = []; this.background = null; }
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
        this.material = { id: 'shared-material' };
        this.visible = true;
        this.renderOrder = 10;
        this.frustumCulled = false;
        this.layers = { mask: 1 };
        this.parent = null;
        this.matrixUpdates = 0;
    }
    clone() {
        const copy = new ReflectableObject();
        copy.position.copy(this.position);
        copy.quaternion.copy(this.quaternion);
        copy.scale.copy(this.scale);
        copy.geometry = this.geometry;
        copy.material = this.material;
        copy.visible = this.visible;
        copy.renderOrder = this.renderOrder;
        copy.frustumCulled = this.frustumCulled;
        copy.layers.mask = this.layers.mask;
        return copy;
    }
    updateMatrix() {}
    updateMatrixWorld() { this.matrixUpdates++; }
}

class WebGLRenderTarget {
    constructor(width, height) {
        this.width = width;
        this.height = height;
        this.texture = {};
        this.disposed = false;
    }
    setSize(width, height) { this.width = width; this.height = height; }
    dispose() { this.disposed = true; }
}

const THREE = {
    WebGLRenderTarget,
    Matrix4,
    Vector2,
    Vector3,
    Scene,
    LinearFilter: 1,
    RGBAFormat: 2,
    SRGBColorSpace: 'srgb'
};

const camera = {
    position: { x: 0 },
    matrixWorld: new Matrix4(),
    matrixWorldInverse: new Matrix4(),
    projectionMatrix: new Matrix4(),
    projectionMatrixInverse: new Matrix4(),
    updateMatrixWorld() {},
    clone() {
        return {
            matrixAutoUpdate: true,
            matrixWorldAutoUpdate: true,
            matrixWorld: new Matrix4(),
            matrixWorldInverse: new Matrix4(),
            projectionMatrix: new Matrix4(),
            projectionMatrixInverse: new Matrix4()
        };
    }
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
const renderer = {
    clippingPlanes: initialClippingPlanes,
    localClippingEnabled: true,
    autoClear: false,
    currentTarget: initialTarget,
    getDrawingBufferSize(size) {
        size.x = 800;
        size.y = 600;
        return size;
    },
    getRenderTarget() { return this.currentTarget; },
    setRenderTarget(target) { this.currentTarget = target; },
    clear() {},
    render(renderedScene, renderedCamera) {
        assert.notEqual(renderedScene, sourceScene,
            'reflection capture must use an isolated character-only scene');
        assert.equal(renderedCamera.matrixAutoUpdate, false);
        assert.ok(renderedCamera.projectionMatrix.elements[0] < 0,
            'the reflected camera must reverse the horizontal projection');
        assert.deepEqual(renderer.clippingPlanes, [],
            'reflection capture must not depend on a world clipping plane');
        assert.equal(renderer.localClippingEnabled, false);
        assert.equal(renderedScene.children.length, 1,
            'only registered character billboards may enter the reflection');
        capturedScene = renderedScene;
        capturedCharacter = renderedScene.children[0];
        reflectedRenderCount++;
    }
};

const reflection = bloodReflection.create(THREE, renderer, sourceScene, camera, {
    mirrorY: 0.172,
    resolutionScale: 0.5,
    maxWidth: 1024,
    maxHeight: 768,
    updateIntervalMs: 100
});
assert.equal(typeof reflection.render, 'function');
assert.equal(typeof reflection.applyTo, 'function');
assert.equal(typeof reflection.registerObject, 'function');
assert.equal(reflection.texture.colorSpace, 'srgb');

const reflectedKnight = reflection.registerObject(knight);
assert.equal(reflection.registerObject(knight), reflectedKnight,
    'registering the same character twice must reuse its mirror object');
knight.position.set?.(7, 0, 3);
knight.position.x = 7;
knight.position.z = 3;
knight.renderOrder = 12.5;
knight.visible = true;
assert.equal(reflection.registerObject(puddleThatMustNotBeCaptured), null,
    'test sentinel: the puddle is deliberately not registered');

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
assert.doesNotMatch(shader.vertexShader, /vBloodReflectionCoord = bloodReflectionMatrix \* worldPosition/);
assert.match(shader.fragmentShader, /bloodSceneReflection/);
assert.match(shader.fragmentShader, /bloodRedMirror/);
assert.doesNotMatch(shader.fragmentShader, /bloodReflectionUv\.y\s*=\s*1\.0\s*-/,
    'the reflected camera already supplies the vertical inversion; a second UV flip cancels it');
assert.match(shader.fragmentShader, /vec3\(0\.9, 0\.11, 0\.16\)/);
assert.match(material.customProgramCacheKey(), /blood-mirror-v3/);

assert.equal(reflection.render(0), true);
assert.equal(reflectedRenderCount, 1);
assert.equal(capturedScene.children[0], reflectedKnight);
assert.equal(capturedCharacter.position.x, 7);
assert.equal(capturedCharacter.position.z, 3);
assert.equal(capturedCharacter.renderOrder, 12.5);
assert.equal(capturedCharacter.geometry, knight.geometry);
assert.equal(capturedCharacter.material, knight.material);
assert.equal(sourceScene.children.includes(puddleThatMustNotBeCaptured), true);
assert.equal(reflection.render(50), false,
    'reflection work must be throttled between capture intervals');
assert.equal(reflectedRenderCount, 1);
assert.equal(reflection.render(100), true);
assert.equal(reflectedRenderCount, 2);
assert.equal(renderer.currentTarget, initialTarget);
assert.equal(renderer.clippingPlanes, initialClippingPlanes);
assert.equal(renderer.localClippingEnabled, true);
assert.equal(renderer.autoClear, false);
reflection.dispose();

console.log('PASS: isolated character-only reflection capture, vertical mirror camera, throttling and renderer-state restoration.');

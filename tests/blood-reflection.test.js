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
    premultiply() {
        return this;
    }
    multiply() {
        return this;
    }
    invert() {
        return this;
    }
}

class Vector2 {
    constructor(x = 0, y = 0) {
        this.x = x;
        this.y = y;
    }
}

class Vector3 {
    constructor(x = 0, y = 0, z = 0) {
        this.x = x;
        this.y = y;
        this.z = z;
    }
}

class Plane {
    constructor(normal, constant) {
        this.normal = normal;
        this.constant = constant;
    }
}

class WebGLRenderTarget {
    constructor(width, height) {
        this.width = width;
        this.height = height;
        this.texture = {};
        this.disposed = false;
    }
    setSize(width, height) {
        this.width = width;
        this.height = height;
    }
    dispose() {
        this.disposed = true;
    }
}

const THREE = {
    WebGLRenderTarget,
    Matrix4,
    Vector2,
    Vector3,
    Plane,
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

const reflectedObject = {
    visible: true,
    userData: { excludeFromBloodReflection: true }
};
const regularObject = { visible: true, userData: {} };
const scene = {
    traverse(callback) {
        callback(reflectedObject);
        callback(regularObject);
    }
};

const initialTarget = { id: 'previous-render-target' };
const initialClippingPlanes = [{ id: 'existing-clip' }];
let reflectedRenderCount = 0;
let sawPuddleHiddenDuringCapture = false;
const renderer = {
    clippingPlanes: initialClippingPlanes,
    localClippingEnabled: false,
    autoClear: false,
    currentTarget: initialTarget,
    getDrawingBufferSize(size) {
        size.x = 800;
        size.y = 600;
        return size;
    },
    getRenderTarget() {
        return this.currentTarget;
    },
    setRenderTarget(target) {
        this.currentTarget = target;
    },
    clear() {},
    render(renderedScene, renderedCamera) {
        assert.equal(renderedScene, scene);
        assert.equal(renderedCamera.matrixAutoUpdate, false);
        assert.ok(renderedCamera.projectionMatrix.elements[0] < 0,
            'the reflected camera must reverse the horizontal projection');
        const activeClipPlane = renderer.clippingPlanes[0];
        assert.equal(activeClipPlane.normal.y, 1,
            'reflection capture must keep geometry above the blood mirror');
        assert.ok(activeClipPlane.constant < -0.172);
        sawPuddleHiddenDuringCapture = !reflectedObject.visible;
        reflectedRenderCount++;
    }
};

const reflection = bloodReflection.create(THREE, renderer, scene, camera, {
    mirrorY: 0.172,
    resolutionScale: 0.5,
    maxWidth: 1024,
    maxHeight: 768,
    updateIntervalMs: 100
});
assert.equal(typeof reflection.render, 'function');
assert.equal(typeof reflection.applyTo, 'function');
assert.equal(reflection.texture.colorSpace, 'srgb');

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
assert.match(shader.fragmentShader, /bloodReflectionUv\.y = 1\.0 - bloodReflectionUv\.y/,
    'the reflection must flip vertically so the image extends down from the mirror line');
assert.match(shader.fragmentShader, /vec3\(0\.9, 0\.11, 0\.16\)/,
    'reflected silhouettes must be tinted saturated dark red rather than pale pink');
assert.match(shader.fragmentShader, /0\.9 \* bloodReflectionInside/);

assert.equal(reflection.render(0), true);
assert.equal(reflectedRenderCount, 1);
assert.equal(reflection.render(50), false,
    'reflection work must be throttled between capture intervals');
assert.equal(reflectedRenderCount, 1);
assert.equal(reflection.render(100), true);
assert.equal(reflectedRenderCount, 2);
assert.equal(sawPuddleHiddenDuringCapture, true,
    'a puddle must not reflect itself recursively');
assert.equal(reflectedObject.visible, true,
    'hidden puddles must be restored after the reflection pass');
assert.equal(regularObject.visible, true);
assert.equal(renderer.currentTarget, initialTarget);
assert.equal(renderer.clippingPlanes, initialClippingPlanes);
assert.equal(renderer.localClippingEnabled, false);
assert.equal(renderer.autoClear, false);
reflection.dispose();

console.log('PASS: safe MeshBasicMaterial mirror shader, throttled reflection capture and renderer-state restoration.');
